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
};

function getToken() {
  const token = process.env.VERCEL_API_TOKEN;
  if (!token) throw new Error("Missing VERCEL_API_TOKEN.");
  return token;
}

/** Lists every project visible to VERCEL_API_TOKEN, with its linked GitHub repo (if any). */
export async function listProjects(): Promise<VercelProjectSummary[]> {
  const search = new URLSearchParams({ limit: "100" });
  if (process.env.VERCEL_TEAM_ID) search.set("teamId", process.env.VERCEL_TEAM_ID);

  const res = await fetch(`${VERCEL_API_BASE}/v9/projects?${search.toString()}`, {
    headers: { Authorization: `Bearer ${getToken()}` },
    cache: "no-store",
  });

  const json = (await res.json().catch(() => ({}))) as {
    projects?: Array<{ id?: string; name?: string; accountId?: string; link?: { org?: string; repo?: string } }>;
    error?: { message?: string };
  };
  if (!res.ok) throw new Error(json.error?.message || `Vercel project listing failed (${res.status})`);

  return (json.projects || []).map((p) => ({
    id: p.id || "",
    name: p.name || "",
    accountId: p.accountId || "",
    repo: p.link?.org && p.link?.repo ? `${p.link.org}/${p.link.repo}` : null,
  }));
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
    cache: "no-store",
  });

  const json = (await res.json().catch(() => ({}))) as {
    deployments?: Array<{ uid?: string; url?: string; state?: string; readyState?: string; meta?: Record<string, string> }>;
    error?: { message?: string };
  };

  if (!res.ok) throw new Error(json.error?.message || `Vercel deployments lookup failed (${res.status})`);

  const deployments = json.deployments || [];
  const match =
    deployments.find((d) => d.meta?.githubCommitSha === commitSha) || deployments[0] || null;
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
