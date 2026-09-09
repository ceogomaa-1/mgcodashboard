// lib/jarvis/process-job.ts
// Single orchestrator for a Rue change request: runs the coding agent,
// then confirms the resulting Vercel deployment. Called both from the
// fire-and-forget trigger in the chat route and from the manual retry route.

import { readDashboardSettings } from "@/lib/client-controls-server";
import { featureAllowed } from "@/lib/client-controls";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { runCodingAgent, AgentCannotCompleteError, AgentGuardrailError, type AgentAttachment } from "@/lib/jarvis/agent";
import { pollDeploymentUntilReady } from "@/lib/vercel/api";
import { downloadJarvisAttachmentBase64 } from "@/lib/jarvis/storage";

const DEPLOY_POLL_TIMEOUT_MS = Number(process.env.JARVIS_DEPLOY_POLL_TIMEOUT_MS || 180_000);
const DEPLOY_POLL_INTERVAL_MS = Number(process.env.JARVIS_DEPLOY_POLL_INTERVAL_MS || 5_000);

type AttachmentManifestEntry = AgentAttachment & { storagePath?: string };

type JarvisChangeRequestRow = {
  id: string;
  client_id: string;
  user_message: string;
  attachments: AttachmentManifestEntry[];
  status: string;
};

type WebsiteConnectionRow = {
  client_id: string;
  github_repo: string;
  github_branch: string;
  vercel_project_id: string;
  vercel_team_id: string | null;
  is_enabled: boolean;
};

async function markJob(id: string, patch: Record<string, unknown>) {
  await supabaseAdmin.from("jarvis_change_requests").update(patch).eq("id", id);
}

export async function processJarvisJob(jobId: string): Promise<void> {
  const { data: job } = await supabaseAdmin
    .from("jarvis_change_requests")
    .select("id,client_id,user_message,attachments,status")
    .eq("id", jobId)
    .maybeSingle<JarvisChangeRequestRow>();

  if (!job) return;
  if (job.status !== "queued") return; // already picked up or terminal — idempotent no-op

  const { data: connection } = await supabaseAdmin
    .from("client_website_connections")
    .select("client_id,github_repo,github_branch,vercel_project_id,vercel_team_id,is_enabled")
    .eq("client_id", job.client_id)
    .maybeSingle<WebsiteConnectionRow>();

  if (!connection || !connection.is_enabled) {
    await markJob(jobId, {
      status: "failed",
      error_message: "No active website connection for this client.",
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

  await markJob(jobId, { status: "working", started_at: new Date().toISOString() });

  const attachments = job.attachments || [];

  try {
    const result = await runCodingAgent({
      repo: connection.github_repo,
      branch: connection.github_branch,
      clientMessage: job.user_message,
      isRestaurant,
      attachments: attachments.map((a) => ({ name: a.name, mimeType: a.mimeType, size: a.size })),
      resolveAttachment: async (name) => {
        const entry = attachments.find((a) => a.name === name);
        if (!entry?.storagePath) return null;
        return downloadJarvisAttachmentBase64(entry.storagePath);
      },
    });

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
    const isSoftFailure = error instanceof AgentCannotCompleteError || error instanceof AgentGuardrailError;
    const message = error instanceof Error ? error.message : "Rue automation failed unexpectedly.";
    await markJob(jobId, {
      status: "failed",
      error_message: isSoftFailure ? message : `Automation error: ${message}`,
      completed_at: new Date().toISOString(),
    });
  }
}
