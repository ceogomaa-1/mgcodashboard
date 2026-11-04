// app/api/techops/clients/[id]/website-connection/route.ts
import { NextResponse } from "next/server";
import { requireTechOps } from "@/lib/auth/access";
import { getBranchHeadSha } from "@/lib/github/api";
import { getProject } from "@/lib/vercel/api";
import { safeWebsiteUrl } from "@/lib/website-url";
import { supabaseAdmin } from "@/lib/supabase/admin";

function jsonErr(msg: string, status = 400) {
  return NextResponse.json({ error: msg }, { status });
}

const GITHUB_ORG = process.env.GITHUB_ORG || "";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireTechOps();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id: clientId } = await params;
  if (!clientId) return jsonErr("Missing client id");

  const { data, error } = await supabaseAdmin
    .from("client_website_connections")
    .select("*")
    .eq("client_id", clientId)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const {data:requests,error:requestsError}=await supabaseAdmin.from("jarvis_change_requests")
    .select("id,user_message,status,phase,internal_error,created_at,verification")
    .eq("client_id",clientId).order("created_at",{ascending:false}).limit(10);
  return NextResponse.json({ connection: data ?? null, requests:requests||[], requestsUnavailable:!!requestsError }, { status: 200 });
}

/**
 * POST body:
 * { github_repo: string, github_branch?: string, vercel_project_id: string, vercel_team_id?: string, notes?: string, is_enabled?: boolean }
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireTechOps();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id: clientId } = await params;
  if (!clientId) return jsonErr("Missing client id");

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return jsonErr("Invalid JSON body");
  }

  const githubRepo = String(body.github_repo || "").trim();
  const githubBranch = String(body.github_branch || "main").trim() || "main";
  const vercelProjectId = String(body.vercel_project_id || "").trim();
  const vercelTeamId = body.vercel_team_id ? String(body.vercel_team_id).trim() : null;
  const notes = body.notes ? String(body.notes).trim() : null;
  const isEnabled = body.is_enabled !== false;

  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(githubRepo)) {
    return jsonErr(`GitHub repo must be in "owner/repo" form, e.g. "${GITHUB_ORG}/client-site".`);
  }
  if (GITHUB_ORG && !githubRepo.toLowerCase().startsWith(`${GITHUB_ORG.toLowerCase()}/`)) {
    return jsonErr(`GitHub repo must belong to the ${GITHUB_ORG} org.`);
  }
  if (!vercelProjectId) {
    return jsonErr("Vercel project ID is required.");
  }

  let websiteUrl = safeWebsiteUrl(body.website_url);
  if (body.website_url && !websiteUrl) return jsonErr("Website URL must be a valid http or https address.");
  try {
    const [project] = await Promise.all([getProject(vercelProjectId, vercelTeamId || undefined), getBranchHeadSha(githubRepo, githubBranch)]);
    if (!project.repo || project.repo.toLowerCase() !== githubRepo.toLowerCase()) return jsonErr("The Vercel project must be linked to the selected GitHub repository.");
    if (project.productionBranch && project.productionBranch !== githubBranch) return jsonErr(`This project's production branch is ${project.productionBranch}. Select that branch for live website updates.`);
    websiteUrl ||= project.websiteUrl;
  } catch (error) { return jsonErr(error instanceof Error ? error.message : "Could not verify the website connection."); }

  const { data: client, error: clientErr } = await supabaseAdmin
    .from("clients")
    .select("id")
    .eq("id", clientId)
    .maybeSingle();
  if (clientErr) return NextResponse.json({ error: clientErr.message }, { status: 500 });
  if (!client) return jsonErr("Client not found.", 404);

  const { data: existing, error: selErr } = await supabaseAdmin
    .from("client_website_connections")
    .select("id")
    .eq("client_id", clientId)
    .maybeSingle();
  if (selErr) return NextResponse.json({ error: selErr.message }, { status: 500 });

  const payload = {
    website_url: websiteUrl,
    github_repo: githubRepo,
    github_branch: githubBranch,
    vercel_project_id: vercelProjectId,
    vercel_team_id: vercelTeamId,
    notes,
    is_enabled: isEnabled,
    mapped_by_user_id: auth.auth.userId,
    mapped_at: new Date().toISOString(),
  };

  if (existing?.id) {
    const { error: updErr } = await supabaseAdmin
      .from("client_website_connections")
      .update(payload)
      .eq("client_id", clientId);
    if (updErr?.code === "23505") return jsonErr("This repository or project is already assigned to another client.", 409);
    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });
  } else {
    const { error: insErr } = await supabaseAdmin
      .from("client_website_connections")
      .insert({ client_id: clientId, ...payload });
    if (insErr?.code === "23505") return jsonErr("This repository or project is already assigned to another client.", 409);
    if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true }, { status: 200 });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireTechOps();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id: clientId } = await params;
  if (!clientId) return jsonErr("Missing client id");

  const { error } = await supabaseAdmin.from("client_website_connections").delete().eq("client_id", clientId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true }, { status: 200 });
}
