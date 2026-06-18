import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { requireTechOps } from "@/lib/auth/access";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// GET — return the current site_visit_token for this client (creating one if missing).
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTechOps();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id: clientId } = await params;
  if (!clientId) return NextResponse.json({ error: "Missing client id." }, { status: 400 });

  const { data: existing, error: selErr } = await supabaseAdmin
    .from("integrations")
    .select("client_id, site_visit_token")
    .eq("client_id", clientId)
    .maybeSingle();

  if (selErr) return NextResponse.json({ error: selErr.message }, { status: 500 });

  let token = existing?.site_visit_token || null;

  if (!token) {
    token = randomBytes(16).toString("hex");
    if (existing?.client_id) {
      const { error: updErr } = await supabaseAdmin
        .from("integrations")
        .update({ site_visit_token: token })
        .eq("client_id", clientId);
      if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });
    } else {
      const { error: insErr } = await supabaseAdmin
        .from("integrations")
        .insert({ client_id: clientId, site_visit_token: token });
      if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });
    }
  }

  return NextResponse.json({ token }, { status: 200 });
}

// POST — regenerate a fresh token (invalidates the old beacon snippet).
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTechOps();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id: clientId } = await params;
  if (!clientId) return NextResponse.json({ error: "Missing client id." }, { status: 400 });

  const token = randomBytes(16).toString("hex");

  const { data: existing, error: selErr } = await supabaseAdmin
    .from("integrations")
    .select("client_id")
    .eq("client_id", clientId)
    .maybeSingle();

  if (selErr) return NextResponse.json({ error: selErr.message }, { status: 500 });

  if (existing?.client_id) {
    const { error: updErr } = await supabaseAdmin
      .from("integrations")
      .update({ site_visit_token: token })
      .eq("client_id", clientId);
    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });
  } else {
    const { error: insErr } = await supabaseAdmin
      .from("integrations")
      .insert({ client_id: clientId, site_visit_token: token });
    if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });
  }

  return NextResponse.json({ token }, { status: 200 });
}
