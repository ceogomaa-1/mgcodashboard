// lib/vercel/api.ts
// Thin wrapper around the Vercel REST API, used to confirm a Jarvis-triggered
// GitHub push actually resulted in a live deployment.

const VERCEL_API_BASE = "https://api.vercel.com";
export class VercelAccessError extends Error {
  constructor(message: string, public readonly status?: number) { super(message); }
}

export type VercelDeployment = {
  id: string;
  url: string;
  state: string;
};

export type VercelPollResult =
  | { status: "READY"; url: string; deploymentId: string }
  | { status: "ERROR" | "CANCELED"; deploymentId?: string }
  | { status: "TIMEOUT" };

export type VercelProjectSummary = {
  id: string;
  name: string;
  accountId: string;
  repo: string | null;
  websiteUrl: string | null;
  productionBranch: string | null;
};

function getToken() {
  const token = process.env.VERCEL_API_TOKEN;
  if (!token) throw new Error("Missing VERCEL_API_TOKEN.");
  return token;
}

type ProviderProject = { id: string; name: string; accountId: string; link?: { org?: string; repo?: string; productionBranch?: string }; targets?: { production?: { alias?: string[] } } };

async function vercelJson(path: string) {
  const res = await fetch(`${VERCEL_API_BASE}${path}`, { headers: { Authorization: `Bearer ${getToken()}` }, signal: AbortSignal.timeout(15_000), cache: "no-store" });
  const json = await res.json();
  if([401,403,404].includes(res.status))throw new VercelAccessError(`Website hosting access unavailable (${res.status}).`, res.status);
  if (!res.ok) throw new Error(json.error?.message || `Vercel request failed (${res.status})`);
  return json;
}

function projectSummary(p: ProviderProject): VercelProjectSummary {
  const domain = p.targets?.production?.alias?.[0];
  return { id: p.id, name: p.name, accountId: p.accountId,
    repo: p.link?.org && p.link?.repo ? `${p.link.org}/${p.link.repo}` : null,
    productionBranch: p.link?.productionBranch || null,
    websiteUrl: domain ? `https://${domain}` : null };
}

/** Discover personal and team projects, following every pagination cursor. */
export async function listProjects(warnings: string[] = []): Promise<VercelProjectSummary[]> {
  const scopes = new Set<string>(["", ...(process.env.VERCEL_TEAM_ID ? [process.env.VERCEL_TEAM_ID] : [])]);
  let cursor: string | undefined;
  try {
    do {
      const page = await vercelJson(`/v2/teams?limit=100${cursor ? `&until=${cursor}` : ""}`);
      for (const team of page.teams || []) scopes.add(team.id);
      cursor = page.pagination?.next ? String(page.pagination.next) : undefined;
    } while (cursor);
  } catch (error) {
    // Team-scoped tokens may not list memberships; the configured scope still works.
    warnings.push(`Could not discover Vercel teams: ${error instanceof Error ? error.message : "check token access"}`);
  }
  const projects = new Map<string, VercelProjectSummary>();
  for (const teamId of scopes) {
    cursor = undefined;
    try { do {
      const search = new URLSearchParams({ limit: "100" });
      if (teamId) search.set("teamId", teamId);
      if (cursor) search.set("until", cursor);
      const page = await vercelJson(`/v9/projects?${search}`);
      for (const project of page.projects || []) projects.set(project.id, projectSummary(project));
      cursor = page.pagination?.next ? String(page.pagination.next) : undefined;
    } while (cursor); } catch (error) {
      warnings.push(`Could not list projects in ${teamId || "personal scope"}: ${error instanceof Error ? error.message : "check token access"}`);
    }
  }
  if (!projects.size && warnings.length) throw new Error(warnings.join(" "));
  return [...projects.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function getProject(projectId: string, teamId?: string): Promise<VercelProjectSummary> {
  const search = new URLSearchParams();
  if (teamId) search.set("teamId", teamId);
  return projectSummary(await vercelJson(`/v9/projects/${encodeURIComponent(projectId)}?${search}`));
}

export async function websiteProject(projectId: string, teamId?: string) {
  const query = teamId ? `?teamId=${encodeURIComponent(teamId)}` : "";
  const project = await vercelJson(`/v9/projects/${encodeURIComponent(projectId)}${query}`);
  const bypass = Object.entries(project.protectionBypass || {}).find(([,entry]) => (entry as {scope?:string}).scope === "automation-bypass")?.[0];
  return {...projectSummary(project), bypass: bypass || undefined, productionId: project.targets?.production?.id as string | undefined, aliases:(project.targets?.production?.alias||[]) as string[]};
}

/** Resolve the public hostname's active alias, including redirects within this project. */
export async function publicWebsiteAlias(websiteUrl: string, projectId: string, teamId?: string) {
  let url = new URL(websiteUrl);
  const visited = new Set<string>();
  const query = teamId ? `?teamId=${encodeURIComponent(teamId)}` : "";
  while (visited.size < 4) {
    if (url.protocol !== "https:" || url.username || url.password || url.port || visited.has(url.hostname)) return null;
    visited.add(url.hostname);
    const alias = await vercelJson(`/v4/aliases/${encodeURIComponent(url.hostname)}${query}`).catch(error => {
      if (error instanceof VercelAccessError && error.status === 404) return null;
      throw error;
    });
    if (!alias || alias.projectId !== projectId || typeof alias.alias !== "string" || alias.alias.toLowerCase() !== url.hostname) return null;
    if (alias.redirect) {
      if (typeof alias.redirect !== "string") return null;
      try { url = new URL(alias.redirect.includes("://") ? alias.redirect : `https://${alias.redirect}`); }
      catch { return null; }
      continue;
    }
    if (typeof alias.deployment?.id !== "string" || !alias.deployment.id) return null;
    return { origin: url.origin, deploymentId: alias.deployment.id };
  }
  return null;
}

export async function ensurePreviewAccess(projectId:string,teamId?:string) {
  const project=await websiteProject(projectId,teamId);
  if(project.bypass)return;
  const query=teamId?`?teamId=${encodeURIComponent(teamId)}`:"";
  const res=await fetch(`${VERCEL_API_BASE}/v1/projects/${encodeURIComponent(projectId)}/protection-bypass${query}`,{method:"PATCH",headers:{Authorization:`Bearer ${getToken()}`,"Content-Type":"application/json"},signal:AbortSignal.timeout(15000),body:JSON.stringify({generate:{note:"Rue private preview verification"}})});
  if(!res.ok)throw new Error("Private preview verification access could not be configured.");
}

/** Check required site data settings before spending time editing a preview. */
export async function previewEnvironmentIssues(projectId: string, branch: string, teamId?: string) {
  const query = new URLSearchParams({ decrypt: "false" });
  if (teamId) query.set("teamId", teamId);
  const result = await vercelJson(`/v10/projects/${encodeURIComponent(projectId)}/env?${query}`);
  const envs = (result.envs || []) as {key:string;target?:string[];gitBranch?:string|null}[];
  const required = envs.filter(e => e.target?.includes("production") && /^(NEXT_PUBLIC_|SUPABASE_(SECRET_KEY|SERVICE_ROLE_KEY)$|DATABASE_URL$)/.test(e.key));
  return required.filter(e => !envs.some(p => p.key === e.key && p.target?.includes("preview") && (!p.gitBranch || p.gitBranch === branch))).map(e => e.key);
}

/** Used when the Git integration did not enqueue a build. Never changes project settings. */
export async function ensureWebsiteDeployment(projectId:string,sha:string,branch:string,production:boolean,teamId?:string):Promise<VercelDeployment> {
  const query=teamId?`?teamId=${encodeURIComponent(teamId)}`:"";
  const project=await vercelJson(`/v9/projects/${encodeURIComponent(projectId)}${query}`);
  if (project.link?.type!=="github" || !project.link.repoId) throw new Error("Website Git integration is unavailable.");
  if (production && branch!==project.link.productionBranch || !production && branch===project.link.productionBranch) throw new Error("Unexpected deployment branch.");
  const res=await fetch(`${VERCEL_API_BASE}/v13/deployments${query}`,{method:"POST",headers:{Authorization:`Bearer ${getToken()}`,"Content-Type":"application/json"},signal:AbortSignal.timeout(20000),body:JSON.stringify({name:project.name,project:projectId,...(production?{target:"production"}:{}),gitSource:{type:"github",repoId:String(project.link.repoId),ref:branch,sha}})});
  const deploy=await res.json();
  if(!res.ok)throw new Error(`Could not start website build (${res.status}).`);
  return {id:deploy.id,url:`https://${deploy.url}`,state:deploy.readyState||deploy.state};
}

export async function websiteDeployment(projectId: string, sha: string, branch: string, production: boolean, teamId?: string): Promise<VercelDeployment|null> {
  const search = new URLSearchParams({projectId,sha,limit:"20"});
  if(teamId) search.set("teamId",teamId);
  const body = await vercelJson(`/v6/deployments?${search}`);
  const deployment = (body.deployments || []).find((d: {target?:string;meta?:Record<string,string>}) => d.meta?.githubCommitSha === sha && d.meta?.githubCommitRef === branch && (production ? d.target === "production" : d.target !== "production"));
  return deployment ? {id:deployment.uid||deployment.id,url:`https://${deployment.url}`,state:deployment.state||deployment.readyState} : null;
}

/** Looks up the most recent deployment for a project matching a given commit sha. */
export async function getDeploymentByCommitSha(
  projectId: string,
  commitSha: string,
  teamId?: string
): Promise<VercelDeployment | null> {
  const search = new URLSearchParams({ projectId, sha: commitSha, limit: "5" });
  if (teamId) search.set("teamId", teamId);

  const res = await fetch(`${VERCEL_API_BASE}/v6/deployments?${search.toString()}`, {
    headers: { Authorization: `Bearer ${getToken()}` },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });

  const json = (await res.json().catch(() => ({}))) as {
    deployments?: Array<{ uid?: string; url?: string; state?: string; readyState?: string; meta?: Record<string, string> }>;
    error?: { message?: string };
  };

  if (!res.ok) throw new Error(json.error?.message || `Vercel deployments lookup failed (${res.status})`);

  const deployments = json.deployments || [];
  const match =
    deployments.find((d) => d.meta?.githubCommitSha === commitSha) || null;
  if (!match) return null;

  return {
    id: match.uid || "",
    url: match.url ? `https://${match.url}` : "",
    state: match.state || match.readyState || "UNKNOWN",
  };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Polls Vercel until the deployment for a commit reaches a terminal state, or times out. */
export async function pollDeploymentUntilReady(
  projectId: string,
  commitSha: string,
  opts: { timeoutMs: number; intervalMs: number; teamId?: string }
): Promise<VercelPollResult> {
  const deadline = Date.now() + opts.timeoutMs;

  while (Date.now() < deadline) {
    const deployment = await getDeploymentByCommitSha(projectId, commitSha, opts.teamId);

    if (deployment) {
      if (deployment.state === "READY") {
        return { status: "READY", url: deployment.url, deploymentId: deployment.id };
      }
      if (deployment.state === "ERROR") {
        return { status: "ERROR", deploymentId: deployment.id };
      }
      if (deployment.state === "CANCELED") {
        return { status: "CANCELED", deploymentId: deployment.id };
      }
      // BUILDING / QUEUED / INITIALIZING — keep polling.
    }

    await sleep(opts.intervalMs);
  }

  return { status: "TIMEOUT" };
}
