import { NextResponse } from "next/server";
import { requireTechOps } from "@/lib/auth/access";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTechOps();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id: clientId } = await params;
  if (!clientId) return NextResponse.json({ error: "Missing client id." }, { status: 400 });

  const { data, error } = await supabaseAdmin
    .from("integrations")
    .select("elevenlabs_agent_id, elevenlabs_agent_name, elevenlabs_connected")
    .eq("client_id", clientId)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json(
    {
      elevenlabs_agent_id: data?.elevenlabs_agent_id ?? null,
      elevenlabs_agent_name: data?.elevenlabs_agent_name ?? null,
      elevenlabs_connected: !!data?.elevenlabs_connected,
    },
    { status: 200 }
  );
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTechOps();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id: clientId } = await params;
  if (!clientId) return NextResponse.json({ error: "Missing client id." }, { status: 400 });

  let body: { agent_id?: string | null; agent_name?: string | null } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const agentId = body.agent_id ? String(body.agent_id).trim() : null;
  const agentName = body.agent_name ? String(body.agent_name).trim() : null;

  const payload = {
    elevenlabs_agent_id: agentId,
    elevenlabs_agent_name: agentId ? agentName : null,
    elevenlabs_connected: Boolean(agentId),
  };

  // Ensure integrations row exists, then update it.
  const { data: existing, error: selErr } = await supabaseAdmin
    .from("integrations")
    .select("client_id")
    .eq("client_id", clientId)
    .maybeSingle();

  if (selErr) return NextResponse.json({ error: selErr.message }, { status: 500 });

  if (existing?.client_id) {
    const { error: updErr } = await supabaseAdmin
      .from("integrations")
      .update(payload)
      .eq("client_id", clientId);
    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });
  } else {
    const { error: insErr } = await supabaseAdmin
      .from("integrations")
      .insert({ client_id: clientId, ...payload });
    if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });
  }

  // Re-fetch the saved assignment so the UI can update without a full reload.
  const { data: saved, error: refErr } = await supabaseAdmin
    .from("integrations")
    .select("elevenlabs_agent_id, elevenlabs_agent_name, elevenlabs_connected")
    .eq("client_id", clientId)
    .maybeSingle();

  if (refErr) return NextResponse.json({ error: refErr.message }, { status: 500 });

  return NextResponse.json(
    {
      ok: true,
      elevenlabs_agent_id: saved?.elevenlabs_agent_id ?? null,
      elevenlabs_agent_name: saved?.elevenlabs_agent_name ?? null,
      elevenlabs_connected: !!saved?.elevenlabs_connected,
    },
    { status: 200 }
  );
}
