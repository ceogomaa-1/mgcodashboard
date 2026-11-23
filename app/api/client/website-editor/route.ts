import { NextResponse } from "next/server";
import { isMissingStorageObject } from "@/lib/storage-errors";
import { requireClientFeature } from "@/lib/client-controls-server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { safeWebsiteUrl } from "@/lib/website-url";
import { readEditor, installEditor, CONTENT_PATH, type EditorConnection } from "@/lib/website-editor/server";
import { EDITOR_BRIDGE } from "@/lib/website-editor/bridge";
import { validateDocument } from "@/lib/website-editor/schema";
import { commitFiles, getBranchHeadSha, toBase64 } from "@/lib/github/api";
import { BUCKET, downloadJarvisAttachmentBase64 } from "@/lib/jarvis/storage";
import { mediaTypeMatches, MAX_MEDIA_BYTES } from "@/lib/jarvis/guardrails";
import { editorPublishStatus } from "@/lib/website-editor/publish-status";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
const STATE_BUCKET = "rue-worker-state";
type Asset = { storagePath: string; path: string };
async function context() {
  const auth = await requireClientFeature("rue");
  if (!auth.ok) return { response: NextResponse.json({ error: auth.error }, { status: auth.status }) };
  const { data, error } = await supabaseAdmin.from("client_website_connections").select("github_repo,github_branch,website_url,vercel_project_id,vercel_team_id,is_enabled").eq("client_id", auth.client.id).maybeSingle();
  if (error) return { response: NextResponse.json({ error: "Website connection is temporarily unavailable." }, { status: 503 }) };
  if (!data?.is_enabled || !safeWebsiteUrl(data.website_url)) return { response: NextResponse.json({ error: "Your team needs to connect and enable your website first." }, { status: 409 }) };
  return { clientId: auth.client.id, connection: data as EditorConnection };
}
function assetPath(clientId: string, storagePath: string) {
  const prefix = `${clientId}/uploads/`;
  if (typeof storagePath !== "string" || !storagePath.startsWith(prefix) || !/^[a-f0-9-]{36}-[a-zA-Z0-9._-]+$/.test(storagePath.slice(prefix.length))) throw new Error("That upload does not belong to your website.");
  return "/mgco-media/" + storagePath.slice(prefix.length);
}
async function draft(clientId: string) {
  const { data, error } = await supabaseAdmin.storage.from(STATE_BUCKET).download(`editor/${clientId}.json`);
  if (error && !(await isMissingStorageObject(error))) throw new Error("Your saved draft is temporarily unavailable.");
  return data ? JSON.parse(await data.text()) : null;
}
export async function GET(req: Request) {
  const ctx = await context(); if (ctx.response) return ctx.response;
  try {
    const sha = new URL(req.url).searchParams.get("deployment");
    if (sha) {
      if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error("Invalid publish reference.");
      const result = await editorPublishStatus(ctx.connection, sha);
      if (result.status === "READY") {
        const saved = await draft(ctx.clientId);
        if (saved?.pendingHead === sha) await supabaseAdmin.storage.from(STATE_BUCKET).remove([`editor/${ctx.clientId}.json`]);
      } else if (["ERROR", "CANCELED"].includes(result.status)) {
        const saved = await draft(ctx.clientId);
        if (saved?.pendingHead === sha) {
          delete saved.pendingHead;
          await supabaseAdmin.storage.from(STATE_BUCKET).upload(`editor/${ctx.clientId}.json`, JSON.stringify(saved), { upsert: true, contentType: "application/json" });
        }
      }
      return NextResponse.json(result);
    }
    const [current, saved] = await Promise.all([readEditor(ctx.connection), draft(ctx.clientId)]);
    const matching = saved?.repo === ctx.connection.github_repo && saved?.branch === ctx.connection.github_branch ? saved : null;
    return NextResponse.json({ ...current, websiteUrl: ctx.connection.website_url, draft: matching });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load the editor." }, { status: 503 }); }
}
export async function POST(req: Request) {
  const ctx = await context(); if (ctx.response) return ctx.response;
  try {
    const body = await req.json();
    if (body.action === "install") return NextResponse.json(await installEditor(ctx.connection));
    if (body.action === "media") {
      const path = assetPath(ctx.clientId, body.storagePath);
      const { data, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(body.storagePath, 3600);
      if (error) throw new Error("Could not preview this upload.");
      return NextResponse.json({ path, previewUrl: data.signedUrl, storagePath: body.storagePath });
    }
    if (!["draft", "publish"].includes(body.action)) throw new Error("Unknown editor action.");
    const document = validateDocument(body.document);
    if (typeof body.baseSha !== "string" || !/^[a-f0-9]{40}$/.test(body.baseSha)) throw new Error("Reload the editor before publishing.");
    const assets: Asset[] = Array.isArray(body.assets) ? body.assets : [];
    if (assets.length > 20) throw new Error("Upload at most 20 media files per publish.");
    for (const asset of assets) if (asset.path !== assetPath(ctx.clientId, asset.storagePath)) throw new Error("Invalid media destination.");
    if (body.action === "draft") {
      const { error } = await supabaseAdmin.storage.from(STATE_BUCKET).upload(`editor/${ctx.clientId}.json`, JSON.stringify({ document, assets, baseSha: body.baseSha, repo: ctx.connection.github_repo, branch: ctx.connection.github_branch, savedAt: new Date().toISOString() }), { upsert: true, contentType: "application/json" });
      if (error) throw new Error("Your draft could not be saved. Please retry.");
      return NextResponse.json({ saved: true });
    }
    const { count, error: activeError } = await supabaseAdmin.from("jarvis_change_requests").select("id", { count: "exact", head: true }).eq("client_id", ctx.clientId).in("status", ["queued", "working"]);
    if (activeError) throw new Error("Could not verify whether Rue is editing this website.");
    if (count) return NextResponse.json({ error: "Rue is currently editing your website. Your draft is safe; publish once Rue finishes." }, { status: 409 });
    const head = await getBranchHeadSha(ctx.connection.github_repo, ctx.connection.github_branch);
    if (head !== body.baseSha) return NextResponse.json({ error: "Your website changed since this draft started. Reload and review the latest version before publishing." }, { status: 409 });
    const files = [{ path: CONTENT_PATH, contentBase64: toBase64(JSON.stringify({ ...document, publishId: crypto.randomUUID() }, null, 2)) }, { path: "public/mgco-editor.js", contentBase64: toBase64(EDITOR_BRIDGE) }];
    let total = 0;
    for (const asset of assets) {
      if (!JSON.stringify(document).includes(asset.path)) continue;
      const media = await downloadJarvisAttachmentBase64(asset.storagePath);
      if (!media || !mediaTypeMatches(asset.path, media.mimeType)) throw new Error("An uploaded photo or video is unavailable or has an unsupported type.");
      const size = Buffer.from(media.contentBase64, "base64").length; total += size;
      if (size > MAX_MEDIA_BYTES || total > 40 * 1024 * 1024) throw new Error("Publish at most 40 MB of media at a time, with 25 MB per file.");
      files.push({ path: "public" + asset.path, contentBase64: media.contentBase64 });
    }
    const snapshot = { document, assets, baseSha: body.baseSha, repo: ctx.connection.github_repo, branch: ctx.connection.github_branch, savedAt: new Date().toISOString() };
    const backup = await supabaseAdmin.storage.from(STATE_BUCKET).upload(`editor/${ctx.clientId}.json`, JSON.stringify(snapshot), { upsert: true, contentType: "application/json" });
    if (backup.error) throw new Error("Could not protect your draft. Please retry publishing.");
    const result = await commitFiles(ctx.connection.github_repo, ctx.connection.github_branch, head, files, "Publish visual website edits from the client dashboard");
    const recovery = await supabaseAdmin.storage.from(STATE_BUCKET).upload(`editor/${ctx.clientId}.json`, JSON.stringify({ ...snapshot, baseSha: result.commitSha, pendingHead: result.commitSha }), { upsert: true, contentType: "application/json" });
    return NextResponse.json({ published: true, head: result.commitSha, status: "BUILDING", recoverySaved: !recovery.error });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not save website changes." }, { status: 400 }); }
}
