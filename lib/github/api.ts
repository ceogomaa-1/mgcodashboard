// lib/github/api.ts
// Thin wrapper around the GitHub REST API, scoped to a single org-level token.
// Used by the Jarvis coding agent to read/write files in client website repos
// without cloning a repo to disk (works fine inside a serverless function).
import { createHash } from "node:crypto";

const GITHUB_API_BASE = "https://api.github.com";

export type GithubFile = {
  path: string;
  sha: string;
  size: number;
  contentBase64: string;
};

export type GithubTreeEntry = {
  path: string;
  type: "blob" | "tree" | "commit";
  size?: number;
  sha: string;
};

export type GithubCommitResult = {
  commitSha: string;
  commitUrl: string;
  contentSha: string;
};

function getToken() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("Missing GITHUB_TOKEN.");
  return token;
}

async function githubFetch(path: string, init?: RequestInit) {
  const res = await fetch(`${GITHUB_API_BASE}${path}`, {
    signal: AbortSignal.timeout(15_000),
    ...init,
    headers: {
      Authorization: `Bearer ${getToken()}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  return res;
}

export function toBase64(text: string) {
  return Buffer.from(text, "utf-8").toString("base64");
}

export function fromBase64(base64: string) {
  return Buffer.from(base64, "base64").toString("utf-8");
}

/** Reads a single file from a repo. Returns null if the file does not exist. */
export async function getFile(repo: string, path: string, ref: string): Promise<GithubFile | null> {
  const res = await githubFetch(`/repos/${repo}/contents/${encodeURI(path)}?ref=${encodeURIComponent(ref)}`);
  if (res.status === 404) return null;

  const json = (await res.json().catch(() => ({}))) as {
    sha?: string;
    size?: number;
    content?: string;
    encoding?: string;
    message?: string;
  };

  if (!res.ok) throw new Error(json.message || `GitHub getFile failed (${res.status}) for ${path}`);
  if (Array.isArray(json)) throw new Error(`${path} is a directory, not a file.`);
  if (json.encoding !== "base64" || typeof json.content !== "string") {
    throw new Error(`Unexpected content encoding for ${path}.`);
  }

  return {
    path,
    sha: json.sha || "",
    size: json.size || 0,
    contentBase64: json.content.replace(/\n/g, ""),
  };
}

/** Creates or updates a single file via the Contents API. Pass `sha` when updating an existing file. */
export async function putFile(
  repo: string,
  path: string,
  params: { contentBase64: string; message: string; branch: string; sha?: string }
): Promise<GithubCommitResult> {
  const res = await githubFetch(`/repos/${repo}/contents/${encodeURI(path)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: params.message,
      content: params.contentBase64,
      branch: params.branch,
      ...(params.sha ? { sha: params.sha } : {}),
    }),
  });

  const json = (await res.json().catch(() => ({}))) as {
    commit?: { sha?: string; html_url?: string };
    content?: { sha?: string };
    message?: string;
  };

  if (!res.ok) throw new Error(json.message || `GitHub putFile failed (${res.status}) for ${path}`);

  return {
    commitSha: json.commit?.sha || "",
    commitUrl: json.commit?.html_url || "",
    contentSha: json.content?.sha || "",
  };
}

export async function getBranchHeadSha(repo: string, branch: string): Promise<string> {
  const res = await githubFetch(`/repos/${repo}/git/ref/heads/${encodeURIComponent(branch)}`);
  const json = (await res.json().catch(() => ({}))) as { object?: { sha?: string }; message?: string };
  if (!res.ok) throw new Error(json.message || `GitHub getBranchHeadSha failed (${res.status}) for ${branch}`);
  return json.object?.sha || "";
}

/** Idempotent isolated branch creation; never changes the production ref. */
export async function createPreviewBranch(repo: string, branch: string, baseSha: string) {
  const res = await githubFetch(`/repos/${repo}/git/refs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: baseSha }) });
  if (res.ok) return;
  if (res.status === 422 && await getBranchHeadSha(repo, branch)) return;
  throw new Error("Could not create the website preview branch.");
}

export async function publishVerifiedCommit(repo: string, branch: string, baseSha: string, sha: string) {
  const head = await getBranchHeadSha(repo, branch);
  if (head === sha) return;
  if (head !== baseSha) throw new Error("The website changed during verification. A fresh preview is needed.");
  const res = await githubFetch(`/repos/${repo}/git/refs/heads/${encodeURIComponent(branch)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sha, force: false }) });
  if (!res.ok) throw new Error("The verified website could not be published.");
}

/** Restore the previous tree with a new commit; never force-push or erase concurrent work. */
export async function restoreWebsiteTree(repo: string, branch: string, expectedHead: string, previousSha: string, requestId: string) {
  const head = await getBranchHeadSha(repo, branch);
  const headCommit = await getCommit(repo, head);
  if (headCommit.message === `Rue restore [${requestId}]`) return head;
  if (head !== expectedHead) throw new Error("Website changed after publication; automatic restoration requires team review.");
  const base = await githubFetch(`/repos/${repo}/git/commits/${previousSha}`);
  if (!base.ok) throw new Error("Previous website version is unavailable.");
  const tree = (await base.json()).tree.sha;
  const response = await githubFetch(`/repos/${repo}/git/commits`, {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:`Rue restore [${requestId}]`,tree,parents:[head]})});
  if (!response.ok) throw new Error("Could not prepare the previous website version.");
  const commit = await response.json();
  await publishVerifiedCommit(repo,branch,head,commit.sha);
  return commit.sha as string;
}

/** Publish an entire request atomically. A concurrent branch update aborts instead of overwriting it. */
export async function commitFiles(repo: string, branch: string, baseSha: string, files: Array<{ path: string; contentBase64: string | null }>, message: string) {
  async function request(path: string, method = "GET", body?: unknown) {
    const res = await githubFetch(`/repos/${repo}${path}`, {
      method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || "GitHub commit failed.");
    return json;
  }
  const base = await request(`/git/commits/${baseSha}`);
  const distinct = new Map<string, string>();
  const keys = files.map(file => {
    if (file.contentBase64 === null) return null;
    const key = createHash("sha256").update(file.contentBase64).digest("hex");
    if (!distinct.has(key)) distinct.set(key, file.contentBase64);
    return key;
  });
  const jobs = [...distinct];
  const blobs = new Map<string, string>();
  let next = 0;
  async function uploadWorker() {
    while (next < jobs.length) {
      const [key, content] = jobs[next++];
      const blob = await request("/git/blobs", "POST", { content, encoding: "base64" });
      blobs.set(key, blob.sha);
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, uploadWorker));
  const tree = files.map((file, index) => ({ path: file.path, mode: "100644", type: "blob", sha: keys[index] ? blobs.get(keys[index]) : null }));
  const nextTree = await request("/git/trees", "POST", { base_tree: base.tree.sha, tree });
  const commit = await request("/git/commits", "POST", { message, tree: nextTree.sha, parents: [baseSha] });
  await request(`/git/refs/heads/${encodeURIComponent(branch)}`, "PATCH", { sha: commit.sha, force: false });
  return { commitSha: commit.sha as string, commitUrl: `https://github.com/${repo}/commit/${commit.sha}` };
}

/** Full recursive file tree for a branch/ref. Used to power the agent's list_dir/search_repo tools. */
export async function getTree(repo: string, ref: string): Promise<GithubTreeEntry[]> {
  const res = await githubFetch(`/repos/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`);
  const json = (await res.json().catch(() => ({}))) as {
    tree?: GithubTreeEntry[];
    truncated?: boolean;
    message?: string;
  };
  if (!res.ok) throw new Error(json.message || `GitHub getTree failed (${res.status}) for ${ref}`);
  return json.tree || [];
}

export type GithubRepoSummary = {
  fullName: string;
  defaultBranch: string;
  private: boolean;
  updatedAt: string;
};

/** Lists every repo visible to GITHUB_TOKEN under the configured account (org or user). */
export async function listRepos(): Promise<GithubRepoSummary[]> {
  const account = process.env.GITHUB_ORG?.toLowerCase();
  const list: Record<string, unknown>[] = [];
  for (let page = 1; ; page++) {
    // /users/:name/repos only returns public repositories, even with authentication.
    const res = await githubFetch(`/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member&page=${page}`);
    const json = await res.json();
    if (!res.ok || !Array.isArray(json)) throw new Error(json.message || "Could not list repositories. Check GITHUB_TOKEN repository access.");
    list.push(...json.filter((r) => !account || r.owner?.login?.toLowerCase() === account));
    if (!res.headers.get("link")?.includes('rel="next"')) break;
  }

  return list.map((repo) => {
    const r = repo as Record<string, unknown>;
    return {
      fullName: String(r.full_name || ""),
      defaultBranch: String(r.default_branch || "main"),
      private: Boolean(r.private),
      updatedAt: String(r.updated_at || ""),
    };
  });
}

export async function getCommit(repo: string, sha: string): Promise<{ sha: string; htmlUrl: string; message: string }> {
  const res = await githubFetch(`/repos/${repo}/commits/${encodeURIComponent(sha)}`);
  const json = (await res.json().catch(() => ({}))) as {
    sha?: string;
    html_url?: string;
    commit?: { message?: string };
    message?: string;
  };
  if (!res.ok) throw new Error(json.message || `GitHub getCommit failed (${res.status}) for ${sha}`);
  return { sha: json.sha || sha, htmlUrl: json.html_url || "", message: json.commit?.message || "" };
}
