import { NextResponse } from "next/server";
import { requireTechOps } from "@/lib/auth/access";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { defaultFeatures, featureLabels } from "@/lib/client-controls";
import { emptyBilling, validateBilling } from "@/lib/billing/model";
import { squareCatalog, squareConnected, squareCustomer, squareSubscriptions } from "@/lib/billing/square";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
const isId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export async function GET(_req: Request, { params }: Context) {
  const staff = await requireTechOps();
  if (!staff.ok) return NextResponse.json({ error: staff.error }, { status: staff.status });
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Invalid client ID" }, { status: 400 });
  const { data: client, error: clientError } = await supabaseAdmin.from("clients").select("id,industry").eq("id", id).maybeSingle();
  if (clientError) return NextResponse.json({ error: "Client lookup failed." }, { status: 503 });
  if (!client) return NextResponse.json({ error: "Client not found" }, { status: 404 });
  const { data, error } = await supabaseAdmin.from("client_dashboard_settings").select("features,frozen,revision,billing,updated_at").eq("client_id", id).maybeSingle();
  if (error) return NextResponse.json({ error: "Dashboard settings are unavailable. Check that the database migration is installed." }, { status: 503 });
  return NextResponse.json({ features: { ...defaultFeatures, ...data?.features }, frozen: data?.frozen || false, revision: data?.revision || 0, billing: { ...emptyBilling, ...data?.billing }, updatedAt: data?.updated_at || null, squareConnected: squareConnected() }, { headers: { "Cache-Control": "private, no-store" } });
}
export async function PUT(req: Request, { params }: Context) {
  const staff = await requireTechOps();
  if (!staff.ok) return NextResponse.json({ error: staff.error }, { status: staff.status });
  // Session-cookie writes must come from this application, not a third-party form.
  if (req.headers.get("origin") && req.headers.get("origin") !== new URL(req.url).origin) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const { id } = await params;
  if (!isId(id)) return NextResponse.json({ error: "Invalid client ID" }, { status: 400 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body.frozen !== "boolean" || !Number.isInteger(body.revision) || body.revision < 0 || !body.features || Array.isArray(body.features) ||
    Object.keys(body.features).length !== Object.keys(featureLabels).length || Object.keys(body.features).some(key => !Object.hasOwn(featureLabels, key) || typeof body.features[key] !== "boolean")) return NextResponse.json({ error: "Invalid dashboard settings" }, { status: 400 });
  let billing;
  try { billing = validateBilling(body.billing); }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Invalid billing settings" }, { status: 400 }); }
  if (body.features.billing && billing.source === "none") return NextResponse.json({ error: "Configure a membership before enabling client billing." }, { status: 400 });
  const { data: old, error: readError } = await supabaseAdmin.from("client_dashboard_settings").select("billing").eq("client_id", id).maybeSingle();
  if (readError) return NextResponse.json({ error: "Settings are temporarily unavailable." }, { status: 503 });
  // Visibility and freeze changes work even when Square is temporarily down.
  if (JSON.stringify({ ...emptyBilling, ...old?.billing }) !== JSON.stringify(billing)) {
    try {
      if (billing.square_customer_id) await squareCustomer(billing.square_customer_id);
      if (billing.source === "square") {
        const choices = await squareCatalog();
        if (billing.square_catalog_id && !choices.some(choice => choice.id === billing.square_catalog_id)) throw new Error("Choose a current Square catalog item or monthly plan from this location.");
      }
      if (billing.square_subscription_id) {
        const subscriptions = await squareSubscriptions(billing.square_customer_id);
        const subscription = subscriptions.find(s => s.id === billing.square_subscription_id);
        if (!subscription) throw new Error("This subscription does not belong to the selected customer and location.");
        if (billing.square_catalog_id && subscription.plan_variation_id !== billing.square_catalog_id) throw new Error("The selected plan differs from the existing subscription. Choose its actual plan or leave the catalog selection empty.");
      }
    } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Couldn't verify Square billing." }, { status: 422 }); }
  }
  const { data, error } = await supabaseAdmin.rpc("save_client_dashboard_settings", { p_client_id: id, p_actor_id: staff.auth.userId, p_revision: body.revision, p_features: body.features, p_frozen: body.frozen, p_billing: billing });
  if (error) return NextResponse.json({ error: error.code === "40001" ? "Another teammate changed these settings. Reload before saving." : error.code === "23505" ? "That Square customer is already assigned to another client." : error.code === "23503" ? "Client not found." : "Settings could not be saved. Please retry." }, { status: error.code === "40001" || error.code === "23505" ? 409 : 503 });
  return NextResponse.json({ features: { ...defaultFeatures, ...data.features }, frozen: data.frozen, revision: data.revision, billing: { ...emptyBilling, ...data.billing }, updatedAt: data.updated_at, squareConnected: squareConnected() }, { headers: { "Cache-Control": "private, no-store" } });
}
