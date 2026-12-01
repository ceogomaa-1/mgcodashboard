import { getFile, fromBase64 } from "@/lib/github/api";
import { getDeploymentByCommitSha } from "@/lib/vercel/api";
import { CONTENT_PATH, type EditorConnection } from "./server";

// A finished build is not proof that the client's public domain serves it yet.
export async function editorPublishStatus(connection: EditorConnection, sha: string) {
  const deployment = await getDeploymentByCommitSha(connection.vercel_project_id, sha, connection.vercel_team_id || undefined);
  if (deployment?.state !== "READY") return { status: deployment?.state || "PENDING" };
  const expected = await getFile(connection.github_repo, CONTENT_PATH, sha);
  if (!expected) return { status: "VERIFYING" };
  try {
    const url = new URL("/mgco-content.json", connection.website_url);
    url.searchParams.set("publish", sha);
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!response.ok) return { status: "VERIFYING" };
    const document = JSON.parse(fromBase64(expected.contentBase64));
    if (JSON.stringify(await response.json()) !== JSON.stringify(document)) return { status: "VERIFYING" };
    const media = new Set<string>();
    for (const patch of document.patches || []) {
      for (const path of [patch.src, patch.backgroundSrc, ...(patch.blocks || []).map((block: { url?: string }) => block.url)]) {
        if (typeof path === "string" && path.startsWith("/mgco-media/")) media.add(path);
      }
      for (const block of patch.blocks || []) for (const path of (block.html || "").match(/\/mgco-media\/[a-zA-Z0-9._-]+/g) || []) media.add(path);
    }
    const results = await Promise.all([...media].map(path => fetch(new URL(path, connection.website_url), {
      method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(8000),
    }).then(result => result.ok)));
    return { status: results.every(Boolean) ? "READY" : "VERIFYING" };
  } catch { return { status: "VERIFYING" }; }
}
