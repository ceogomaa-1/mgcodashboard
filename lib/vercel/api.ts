// lib/vercel/api.ts
// Thin wrapper around the Vercel REST API, used to confirm a Jarvis-triggered
// GitHub push actually resulted in a live deployment.

const VERCEL_API_BASE = "https://api.vercel.com";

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
