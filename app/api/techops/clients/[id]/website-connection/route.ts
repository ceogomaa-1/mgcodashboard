// app/api/techops/clients/[id]/website-connection/route.ts
import { NextResponse } from "next/server";
import { requireTechOps } from "@/lib/auth/access";
import { supabaseAdmin } from "@/lib/supabase/admin";

function jsonErr(msg: string, status = 400) {
  return NextResponse.json({ error: msg }, { status });
}

const GITHUB_ORG = process.env.GITHUB_ORG || "mgco-business";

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
  return NextResponse.json({ connection: data ?? null }, { status: 200 });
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

  if (!githubRepo.includes("/")) {
    return jsonErr(`GitHub repo must be in "owner/repo" form, e.g. "${GITHUB_ORG}/client-site".`);
  }
  if (!githubRepo.toLowerCase().startsWith(`${GITHUB_ORG.toLowerCase()}/`)) {
    return jsonErr(`GitHub repo must belong to the ${GITHUB_ORG} org.`);
  }
  if (!vercelProjectId) {
    return jsonErr("Vercel project ID is required.");
  }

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
    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });
  } else {
    const { error: insErr } = await supabaseAdmin
      .from("client_website_connections")
      .insert({ client_id: clientId, ...payload });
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
