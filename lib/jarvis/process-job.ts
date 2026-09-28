// lib/jarvis/process-job.ts
// Single orchestrator for a Rue change request: runs the coding agent,
// then confirms the resulting Vercel deployment. Called both from the
// fire-and-forget trigger in the chat route and from the manual retry route.

import { AgentRetryableError } from "@/lib/jarvis/retry";
import { loadWorkerState, saveWorkerState, dispatchJarvisJob } from "@/lib/jarvis/checkpoint";
import { readDashboardSettings } from "@/lib/client-controls-server";
import { featureAllowed } from "@/lib/client-controls";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { runCodingAgent, AgentCannotCompleteError, AgentGuardrailError, type AgentAttachment } from "@/lib/jarvis/agent";
import { pollDeploymentUntilReady } from "@/lib/vercel/api";
import { downloadJarvisAttachmentBase64 } from "@/lib/jarvis/storage";

const DEPLOY_POLL_TIMEOUT_MS = Number(process.env.JARVIS_DEPLOY_POLL_TIMEOUT_MS || 45_000);
const DEPLOY_POLL_INTERVAL_MS = Number(process.env.JARVIS_DEPLOY_POLL_INTERVAL_MS || 5_000);

type AttachmentManifestEntry = AgentAttachment & { storagePath?: string };

type JarvisChangeRequestRow = {
  id: string;
  client_id: string;
  user_message: string;
  attachments: AttachmentManifestEntry[];
  status: string;
  website_connection: WebsiteConnectionRow | null;
};

type WebsiteConnectionRow = {
  client_id: string;
  github_repo: string;
  github_branch: string;
  vercel_project_id: string;
  vercel_team_id: string | null;
  is_enabled: boolean;
  notes: string | null;
};

async function markJob(id: string, patch: Record<string, unknown>) {
  const { error } = await supabaseAdmin.from("jarvis_change_requests").update(patch).eq("id", id);
  if (error) throw new Error("Could not save the website update status.");
}

export async function processJarvisJob(jobId: string): Promise<void> {
  const { data: job } = await supabaseAdmin
    .from("jarvis_change_requests")
    .select("id,client_id,user_message,attachments,status,website_connection")
    .eq("id", jobId)
    .maybeSingle<JarvisChangeRequestRow>();

  if (!job) return;
  if (job.status !== "queued") return; // already picked up or terminal — idempotent no-op

  const { data: connection } = await supabaseAdmin
    .from("client_website_connections")
    .select("client_id,github_repo,github_branch,vercel_project_id,vercel_team_id,is_enabled,notes")
    .eq("client_id", job.client_id)
    .maybeSingle<WebsiteConnectionRow>();

  if (!connection || !connection.is_enabled || (job.website_connection && (job.website_connection.github_repo !== connection.github_repo || job.website_connection.github_branch !== connection.github_branch || job.website_connection.vercel_project_id !== connection.vercel_project_id || job.website_connection.vercel_team_id !== connection.vercel_team_id))) {
    await markJob(jobId, {
      status: "failed",
      error_message: "The website connection is inactive or has changed. Please submit a new request.",
      completed_at: new Date().toISOString(),
    });
    return;
  }

  const { data: client } = await supabaseAdmin
    .from("clients")
    .select("industry")
    .eq("id", job.client_id)
    .maybeSingle<{ industry: string | null }>();
  const isRestaurant = (client?.industry || "").trim().toLowerCase() === "restaurant";

  try {
    const settings = await readDashboardSettings(job.client_id);
    if (!featureAllowed(settings, "rue", client?.industry)) {
      await markJob(jobId, { status: "failed", error_message: "Rue access is disabled or the client profile is frozen.", completed_at: new Date().toISOString() });
      return;
    }
  } catch {
    await markJob(jobId, { status: "failed", error_message: "Client access could not be verified. Please retry later.", completed_at: new Date().toISOString() });
    return;
  }

  const state = await loadWorkerState(jobId);
  if ((state.nextAttemptAt || 0) > Date.now()) return;

  const { data: claimed, error: claimError } = await supabaseAdmin.from("jarvis_change_requests")
    .update({ status: "working", started_at: new Date().toISOString() }).eq("id", jobId).eq("status", "queued").select("id").maybeSingle();
  if (claimError || !claimed) return;

  const attachments = job.attachments || [];

  let committed = false;
  try {
    const result = await runCodingAgent({
      requestId: jobId,
      checkpoint: state.agent,
      saveCheckpoint: async (agent) => {
        state.agent = agent;
        await saveWorkerState(jobId, state);
        await markJob(jobId, { agent_steps: agent.step });
      },
      repo: connection.github_repo,
      branch: connection.github_branch,
      clientMessage: job.user_message,
      isRestaurant,
      notes: connection.notes,
      attachments: attachments.map((a) => ({ name: a.name, mimeType: a.mimeType, size: a.size })),
      resolveAttachment: async (name) => {
        const entry = attachments.find((a) => a.name === name);
        if (!entry?.storagePath) return null;
        return downloadJarvisAttachmentBase64(entry.storagePath);
      },
    });

    committed = true;
    await markJob(jobId, {
      status: "committed",
      commit_sha: result.lastCommitSha,
      commit_url: result.lastCommitUrl,
      files_changed: result.filesChanged,
      summary: result.summary,
      agent_steps: result.steps,
    });

    if (!result.lastCommitSha) {
      await markJob(jobId, { completed_at: new Date().toISOString() });
      return;
    }

    const deployResult = await pollDeploymentUntilReady(connection.vercel_project_id, result.lastCommitSha, {
      timeoutMs: DEPLOY_POLL_TIMEOUT_MS,
      intervalMs: DEPLOY_POLL_INTERVAL_MS,
      teamId: connection.vercel_team_id || undefined,
    });

    if (deployResult.status === "READY") {
      await markJob(jobId, {
        status: "deployed",
        deployment_id: deployResult.deploymentId,
        deployment_url: deployResult.url,
        completed_at: new Date().toISOString(),
      });
    } else {
      const note =
        deployResult.status === "TIMEOUT"
          ? "Code committed, but the deployment did not finish confirming in time. Check Vercel for status."
          : `Code committed, but the deployment ${deployResult.status.toLowerCase()}. Check Vercel for details.`;
      await markJob(jobId, { error_message: note, completed_at: new Date().toISOString() });
    }
  } catch (error) {
    if (error instanceof AgentRetryableError && state.retries < 8) {
      state.retries += 1;
      const delay = Math.min(120_000, Math.max(error.retryAfterMs, 2000 * 2 ** (state.retries - 1)));
      state.nextAttemptAt = Date.now() + delay;
      await saveWorkerState(jobId, state);
      await markJob(jobId, { status: "queued", error_message: null, summary: "Rue is continuing your update. Progress is saved while the AI provider catches up." });
      // The next request returns immediately and owns the delay in its after() callback.
      await dispatchJarvisJob(jobId).catch(() => undefined);
      return;
    }
    const isSoftFailure = error instanceof AgentCannotCompleteError || error instanceof AgentGuardrailError;
    const message = error instanceof Error ? error.message : "Rue automation failed unexpectedly.";
    await markJob(jobId, {
      status: committed ? "committed" : "failed",
      error_message: isSoftFailure ? message : `Automation error: ${message}`,
      completed_at: new Date().toISOString(),
    });
  }
}
