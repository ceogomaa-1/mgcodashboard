import { randomUUID } from "node:crypto";
import { AgentPermanentError, AgentRetryableError } from "./retry";
import { requireBudget, RueBudgetError } from "./budget";
import { dispatchJarvisJob, loadWorkerState, saveWorkerState, type WorkerState } from "./checkpoint";
import { readDashboardSettings } from "@/lib/client-controls-server";
import { featureAllowed } from "@/lib/client-controls";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { runCodingAgent, AgentCannotCompleteError, AgentGuardrailError, type AgentAttachment } from "./agent";
import { websiteDeployment, websiteProject, publicWebsiteAlias, ensureWebsiteDeployment, ensurePreviewAccess, previewEnvironmentIssues, VercelAccessError } from "@/lib/vercel/api";
import { createPreviewBranch, getBranchHeadSha, publishVerifiedCommit, restoreWebsiteTree } from "@/lib/github/api";
import { downloadJarvisAttachmentBase64 } from "./storage";
import { capturePage, assessEvidence, verifiedPaths, VerificationPageError } from "./verification";
import { rebasePreview } from "./rebase";

type Connection = { github_repo: string; github_branch: string; vercel_project_id: string; vercel_team_id: string|null; is_enabled: boolean; notes?: string|null; website_url?:string|null };
const HELP = "Your update needs our team's attention. Your request and progress are saved.";
class PreviewConfigurationError extends Error {}

/** One leased, checkpointed phase per invocation. The scheduler also recovers dead workers. */
export async function processJarvisJob(jobId: string): Promise<void> {
  const token = randomUUID();
  const { data: claimed, error: claimError } = await supabaseAdmin.rpc("rue_claim_job", { job_id: jobId, token });
  if (claimError) throw new Error("Could not claim website job.");
  if (!claimed) return;
  const mark = async (patch: Record<string, unknown>) => {
    const { data, error } = await supabaseAdmin.from("jarvis_change_requests").update(patch).eq("id",jobId).eq("lease_token",token).select("id").maybeSingle();
    if (error || !data) throw new Error("Website job lease was lost.");
  };
  let state: WorkerState = { retries: 0 };
  let connection: Connection | null = null;
  const persist = async (delay = 0, wakeAfterDelay = false) => {
    if (!delay) state.retries = 0;
    await saveWorkerState(jobId, state);
    await mark({ phase: state.pipeline?.phase || "editing", next_attempt_at: new Date(Date.now()+delay).toISOString(), lease_until: null, lease_token: null });
    // Continue ready phases immediately. The scheduler remains the fallback if
    // dispatch fails or the phase deliberately waits for a deployment/provider.
    if (wakeAfterDelay) await new Promise(resolve => setTimeout(resolve, delay));
    if (!delay || wakeAfterDelay) await dispatchJarvisJob(jobId).catch(error => console.warn("Rue continuation deferred", jobId, error instanceof Error ? error.message : "Dispatch unavailable"));
  };
  const finish = async (patch: Record<string, unknown>) => {
    await saveWorkerState(jobId,state);
    await mark({ ...patch, lease_until:null, lease_token:null, completed_at:new Date().toISOString() });
  };
  try {
    state = await loadWorkerState(jobId);
    const budget = state.budget ??= { calls: 0, usd: 0, cachedInputTokens: 0 };
    const { data: job, error } = await supabaseAdmin.from("jarvis_change_requests").select("client_id,user_message,attachments,website_connection").eq("id",jobId).single();
    if (error || !job) throw new Error("Could not load website request.");
    connection = job.website_connection as Connection;
    if (!connection) throw new AgentGuardrailError("Missing assigned website.");
    const { data: current } = await supabaseAdmin.from("client_website_connections").select("github_repo,github_branch,vercel_project_id,vercel_team_id,website_url,is_enabled").eq("client_id",job.client_id).maybeSingle();
    const { data: client } = await supabaseAdmin.from("clients").select("industry").eq("id",job.client_id).single();
    const settings = await readDashboardSettings(job.client_id);
    if (state.pipeline?.phase !== "rollback_build" && (!current?.is_enabled || !featureAllowed(settings,"rue",client?.industry) || (["github_repo","github_branch","vercel_project_id","vercel_team_id"] as const).some(key => current[key] !== connection![key]) || (current.website_url || null) !== (connection.website_url || null))) throw new AgentGuardrailError("Website access changed.");
    const team = connection.vercel_team_id || undefined;
    const project = await websiteProject(connection.vercel_project_id, team);
    if (project.repo !== connection.github_repo || project.productionBranch !== connection.github_branch) throw new AgentGuardrailError("Assigned repository and production branch do not match the hosting project.");
    const currentPublicAlias = async () => {
      const websiteUrl = connection!.website_url || project.websiteUrl;
      return websiteUrl ? publicWebsiteAlias(websiteUrl, connection!.vercel_project_id, team) : null;
    };
    if (!state.pipeline) {
      if (!await currentPublicAlias()) throw new PreviewConfigurationError("The assigned public website isn't connected to this hosting project.");
      const missing = await previewEnvironmentIssues(connection.vercel_project_id, `rue/${jobId}`, team);
      if (missing.length) throw new PreviewConfigurationError(`Preview settings missing: ${missing.join(", ")}`);
      await ensurePreviewAccess(connection.vercel_project_id,team);
      state.pipeline = { branch:`rue/${jobId}`,baseSha:await getBranchHeadSha(connection.github_repo,connection.github_branch),phase:"editing",attempts:0,started:Date.now() };
      await saveWorkerState(jobId,state);
    }
    const p = state.pipeline;
    if (p.phase !== "rollback_build" && Date.now()-p.started > 90*60_000) throw new AgentCannotCompleteError("Verification exceeded its recovery window.");
    const repair = async (findings: string) => {
      if (p.attempts >= 3) throw new AgentCannotCompleteError(findings);
      p.attempts++; p.findings = findings.slice(0,20000);
      p.phase = "editing"; p.evidence = []; p.deployment = undefined; state.agent = undefined;
      await persist();
    };
    const attachments = (job.attachments || []) as (AgentAttachment & {storagePath?:string})[];
    if (p.phase === "editing") {
      await mark({ phase: "editing", agent_steps: state.agent?.step || 0 });
      await createPreviewBranch(connection.github_repo,p.branch,p.baseSha);
      const result = await runCodingAgent({
        budget,
        requestId:`${jobId}-${p.attempts}`, checkpoint:state.agent,
        saveCheckpoint:async agent => { state.agent=agent; await saveWorkerState(jobId,state); await mark({agent_steps:agent.step}); },
        repo:connection.github_repo,branch:p.branch,clientMessage:job.user_message+(p.findings?`\nIndependent verification found the following issues. Correct them in the preview while preserving the original request:\n${p.findings}`:""),
        isRestaurant:(client?.industry||"").toLowerCase()==="restaurant",notes:connection.notes,attachments,
        resolveAttachment:async name => { const entry=attachments.find(a=>a.name===name); return entry?.storagePath ? downloadJarvisAttachmentBase64(entry.storagePath) : null; },
      });
      if (!result.lastCommitSha || !result.filesChanged.length) throw new AgentCannotCompleteError("No website changes were produced.");
      p.paths = verifiedPaths([...(p.paths||[]),...(result.verificationPaths||[])],[...(p.result?.filesChanged||[]),...result.filesChanged]);
      p.result = result; p.phase = "preview_build";
      await mark({files_changed:result.filesChanged,agent_steps:result.steps,error_message:null});
      await persist(); return;
    }
    if (p.phase === "preview_build" || p.phase === "live_build" || p.phase === "rollback_build") {
      const production = p.phase !== "preview_build";
      const sha = p.phase === "rollback_build" ? p.rollbackSha! : p.result!.lastCommitSha;
      const branch = production ? connection.github_branch : p.branch;
      const deploy = await websiteDeployment(connection.vercel_project_id,sha,branch,production,team)
        || await ensureWebsiteDeployment(connection.vercel_project_id,sha,branch,production,team);
      if (deploy.state === "ERROR" || deploy.state === "CANCELED") {
        if (!production) { await repair("The preview did not build successfully. Inspect and correct the changed files for compilation, imports and syntax errors."); return; }
        throw new AgentCannotCompleteError("Published deployment failed.");
      }
      if (deploy.state !== "READY") { await persist(10_000, true); return; }
      const alias = production ? await currentPublicAlias() : null;
      if (production && (project.productionId !== deploy.id || alias?.deploymentId !== deploy.id)) {
        p.aliasWaitStarted ??= Date.now();
        if (Date.now() - p.aliasWaitStarted > 5 * 60_000) throw new AgentCannotCompleteError("The public domain did not switch to the expected deployment.");
        await persist(10_000, true);
        return;
      }
      p.aliasWaitStarted = undefined;
      if (p.phase === "rollback_build") {
        await finish({status:"failed",phase:"restored",error_message:"The update did not pass its live checks. The previous website version has been restored; your request is saved for review."}); return;
      }
      p.deployment = deploy;
      p.publicAlias = alias || undefined;
      p.evidence = []; p.phase = production ? "live_check" : "preview_check";
      await persist(); return;
    }
    if (p.phase === "live_check" || p.phase === "live_assess") {
      if (project.productionId !== p.deployment?.id) throw new AgentGuardrailError("The live deployment changed during verification.");
      const alias = await currentPublicAlias();
      if (!alias || alias.deploymentId !== p.deployment?.id || alias.origin !== p.publicAlias?.origin) {
        // Capture fresh browser evidence once the expected deployment is public again.
        p.evidence = [];
        p.phase = "live_build";
        await persist();
        return;
      }
    }
    if (p.phase === "preview_check" || p.phase === "live_check") {
      const live = p.phase === "live_check";
      const path = p.paths!.find(path => !p.evidence?.some(e=>e.path===path && e.viewport==="desktop"));
      if (path) {
        let evidence;
        try {
          evidence = await capturePage({url:live?p.publicAlias!.origin:p.deployment!.url,path,jobId,stage:`${live?"live":"preview"}-${p.attempts}`,bypass:live?undefined:project.bypass});
        } catch (error) {
          if (!live && error instanceof VerificationPageError) {
            const missing = await previewEnvironmentIssues(connection.vercel_project_id, p.branch, team);
            if (missing.length) throw new PreviewConfigurationError(`Preview settings missing: ${missing.join(", ")}`);
            if ([401,403].includes(error.status)) throw new PreviewConfigurationError(error.message);
            if (![408,429,502,503,504].includes(error.status)) { await repair(error.message + " Inspect the affected page and its imports for runtime errors; do not remove existing functionality."); return; }
          }
          throw error;
        }
        p.evidence = [...(p.evidence||[]),...evidence];
      }
      if (p.paths!.every(path=>p.evidence?.some(e=>e.path===path && e.viewport==="desktop"))) p.phase = live?"live_assess":"preview_assess";
      state.retries = 0;
      await persist(); return;
    }
    if (p.phase === "preview_assess" || p.phase === "live_assess") {
      const references=[];
      for(const attachment of attachments.filter(a=>a.mimeType.startsWith('image/') && a.storagePath)) {
        const ref=await downloadJarvisAttachmentBase64(attachment.storagePath!);
        if(!ref)throw new Error("Reference media is unavailable for verification.");
        references.push({name:attachment.name,...ref});
      }
      const assessment = await assessEvidence(job.user_message, p.evidence || [], references, { budget, saveBeforeCall: () => saveWorkerState(jobId, state) });
      if (!assessment.passed) {
        if (p.phase === "preview_assess") { await repair(assessment.findings); return; }
        throw new AgentCannotCompleteError(assessment.findings);
      }
      if (p.phase === "preview_assess") { p.phase="publish"; await persist(); return; }
      const [finalHead, finalProject, finalAlias] = await Promise.all([
        getBranchHeadSha(connection.github_repo, connection.github_branch),
        websiteProject(connection.vercel_project_id, team),
        currentPublicAlias(),
      ]);
      if (finalHead !== p.result!.lastCommitSha || finalProject.productionId !== p.deployment?.id) throw new AgentGuardrailError("The live version changed before verification completed.");
      if (!finalAlias || finalAlias.deploymentId !== p.deployment?.id || finalAlias.origin !== p.publicAlias?.origin) {
        p.evidence = [];
        p.phase = "live_build";
        await persist();
        return;
      }
      const checkedAt = new Date().toISOString();
      await finish({status:"deployed",phase:"verified",commit_sha:p.result!.lastCommitSha,commit_url:p.result!.lastCommitUrl,deployment_id:p.deployment!.id,deployment_url:finalAlias.origin,
        summary:"Your update is live. Rue checked the requested changes in desktop and mobile browsers.",error_message:null,
        verification:{sha:p.result!.lastCommitSha,deploymentId:p.deployment!.id,checkedAt,publicOrigin:finalAlias.origin,paths:p.paths,viewports:["mobile","desktop"],checked:assessment.checked,evidence:p.evidence?.map(e=>e.screenshot)}}); return;
    }
    if (p.phase === "publish") {
      const latest = await getBranchHeadSha(connection.github_repo, connection.github_branch);
      if (latest !== p.baseSha && latest !== p.result!.lastCommitSha) {
        const branch = `rue/${jobId}-sync-${randomUUID().slice(0,8)}`;
        const rebased = await rebasePreview(connection.github_repo,p.baseSha,p.result!.lastCommitSha,latest,branch);
        p.baseSha=latest; p.branch=branch; p.result={...p.result!,lastCommitSha:rebased.commitSha,lastCommitUrl:rebased.commitUrl};
        p.phase="preview_build"; p.evidence=[]; p.deployment=undefined; state.agent=undefined;
        await persist(); return;
      }
      requireBudget(budget);
      if (!await currentPublicAlias()) throw new PreviewConfigurationError("The assigned public website isn't connected to this hosting project.");
      await publishVerifiedCommit(connection.github_repo,connection.github_branch,p.baseSha,p.result!.lastCommitSha);
      p.phase="live_build";
      await mark({commit_sha:p.result!.lastCommitSha,commit_url:p.result!.lastCommitUrl});
      await persist(); return;
    }
  } catch (error) {
    const p = state.pipeline;
    const detail = error instanceof Error ? error.message : "Unknown worker failure";
    console.error("Rue job needs recovery",jobId,detail);
    await mark({internal_error:detail.slice(0,20000)});
    const confirmedFailure = error instanceof AgentCannotCompleteError || error instanceof AgentGuardrailError || error instanceof VerificationPageError || error instanceof AgentPermanentError || error instanceof VercelAccessError;
    if (connection && p?.result && (confirmedFailure || state.retries >= 4) && ["publish","live_build","live_check","live_assess"].includes(p.phase)) {
      const head = await getBranchHeadSha(connection.github_repo,connection.github_branch);
      if (head === p.result.lastCommitSha) {
        p.rollbackSha = await restoreWebsiteTree(connection.github_repo,connection.github_branch,p.result.lastCommitSha,p.baseSha,jobId);
        p.phase="rollback_build"; await persist(); return;
      }
    }
    if (error instanceof PreviewConfigurationError) {
      await finish({status:"failed",error_message:"Rue’s preview connection needs a configuration fix from our team. Your request is saved; your live website has not been changed.",phase:"configuration"}); return;
    }
    if (error instanceof RueBudgetError) {
      await finish({ status: "failed", phase: "budget", error_message: error.message });
      return;
    }
    if (!(error instanceof AgentCannotCompleteError || error instanceof AgentGuardrailError || error instanceof AgentPermanentError || error instanceof VercelAccessError) && state.retries < 4) {
      state.retries++;
      await persist(Math.min(120_000,error instanceof AgentRetryableError ? error.retryAfterMs : 3000*2**Math.min(state.retries,6))); return;
    }
    await finish({status:"failed",error_message:HELP,phase:p?.phase||"editing"});
  }
}
