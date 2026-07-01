// app/api/techops/clients/[id]/login-link/route.ts
// TechOps-only support tool: generates a one-time client login link without
// sending an email, so an admin can test/support a client account directly.
// Same generateLink() mechanism as app/api/auth/send-client-magic-link, just
// returned to the authenticated TechOps caller instead of emailed out.
import { NextResponse } from "next/server";
import { requireTechOps } from "@/lib/auth/access";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireTechOps();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id: clientId } = await params;
  if (!clientId) return NextResponse.json({ error: "Missing client id" }, { status: 400 });

  const { data: client, error: clientErr } = await supabaseAdmin
    .from("clients")
    .select("owner_email")
    .eq("id", clientId)
    .maybeSingle();

  if (clientErr) return NextResponse.json({ error: clientErr.message }, { status: 500 });
  if (!client?.owner_email) return NextResponse.json({ error: "Client has no owner email." }, { status: 404 });

  const origin = req.headers.get("origin") || "https://www.mgcodashboard.com";

  const { data, error } = await supabaseAdmin.auth.admin.generateLink({
    type: "magiclink",
    email: client.owner_email,
    options: { redirectTo: `${origin}/client/auth/callback` },
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const tokenHash = data.properties?.hashed_token;
  if (!tokenHash) return NextResponse.json({ error: "Failed to generate link." }, { status: 500 });

  const link = `${origin}/client/auth/callback?token_hash=${tokenHash}&type=email`;

  return NextResponse.json({ ok: true, link, expiresInHours: 24 }, { status: 200 });
}
