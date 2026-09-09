import { NextResponse } from "next/server";
import { requireTechOps } from "@/lib/auth/access";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { emptyBilling } from "@/lib/billing/model";
import { billingSnapshot } from "@/lib/billing/square";
export const dynamic = "force-dynamic";
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireTechOps();
  if (!staff.ok) return NextResponse.json({ error: staff.error }, { status: staff.status });
  const { id } = await params;
  const { data, error } = await supabaseAdmin.from("client_dashboard_settings").select("billing").eq("client_id", id).maybeSingle();
  if (error) return NextResponse.json({ error: "Billing is temporarily unavailable." }, { status: 503 });
  return NextResponse.json(await billingSnapshot({ ...emptyBilling, ...data?.billing }), { headers: { "Cache-Control": "private, no-store" } });
}
