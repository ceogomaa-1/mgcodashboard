// app/api/techops/clients/[id]/field-access/route.ts
// TechOps grant/revoke of a contractor's access to the MG&CO Field app.
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireTechOps } from "@/lib/auth/access";
import { fieldStatus, grantField, revokeField, fieldOpenUrl } from "@/lib/field/access";

async function clientEmail(id: string): Promise<string> {
  const { data } = await supabaseAdmin
    .from("clients")
    .select("owner_email")
    .eq("id", id)
    .maybeSingle();
  return (data?.owner_email || "").trim().toLowerCase();
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireTechOps();
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  const { id } = await params;
  const email = await clientEmail(id);
  if (!email) return NextResponse.json({ error: "This client has no owner email." }, { status: 400 });

  const st = await fieldStatus(email);
  if (st.error && st.granted === undefined) {
    return NextResponse.json({ error: st.error, email }, { status: 502 });
  }
  return NextResponse.json({ granted: !!st.granted, email, openUrl: fieldOpenUrl(email) });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireTechOps();
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  const { id } = await params;
  const email = await clientEmail(id);
  if (!email) return NextResponse.json({ error: "This client has no owner email." }, { status: 400 });

  const body = (await req.json().catch(() => ({}))) as { grant?: boolean };
  const res = body.grant ? await grantField(email) : await revokeField(email);
  if (!res.ok) {
    return NextResponse.json({ ok: false, error: res.error || "Field admin call failed." }, { status: 502 });
  }
  return NextResponse.json({ ok: true, granted: !!res.granted, email, openUrl: fieldOpenUrl(email) });
}
