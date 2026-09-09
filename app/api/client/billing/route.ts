import { NextResponse } from "next/server";
import { requireClientFeature } from "@/lib/client-controls-server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { emptyBilling } from "@/lib/billing/model";
import { billingSnapshot } from "@/lib/billing/square";
export const dynamic = "force-dynamic";
export async function GET() {
  const access = await requireClientFeature("billing");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  const { data, error } = await supabaseAdmin.from("client_dashboard_settings").select("billing").eq("client_id", access.client.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Billing is temporarily unavailable." }, { status: 503 });
  const result = await billingSnapshot({ ...emptyBilling, ...data?.billing });
  if (result.error) result.error = "We couldn't refresh your Square billing. Please retry or contact your MG&CO team.";
  return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
}
