import { NextResponse } from "next/server";
import { requireTechOps } from "@/lib/auth/access";
import { squareCatalog, squareCustomer, squareCustomers, squareSubscriptions } from "@/lib/billing/square";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const staff = await requireTechOps();
  if (!staff.ok) return NextResponse.json({ error: staff.error }, { status: staff.status });
  const params = new URL(req.url).searchParams;
  const email = params.get("email")?.trim() || ""; const customerId = params.get("customerId")?.trim() || "";
  if (email.length > 254 || customerId.length > 200) return NextResponse.json({ error: "Invalid search." }, { status: 400 });
  try {
    const [catalog, customers, subscriptions, selectedCustomer] = await Promise.all([
      squareCatalog(), email ? squareCustomers(email) : [], customerId ? squareSubscriptions(customerId) : [], customerId ? squareCustomer(customerId) : null,
    ]);
    const customerRows = [...customers, ...(selectedCustomer ? [selectedCustomer] : [])];
    return NextResponse.json({ catalog, customers: [...new Map(customerRows.map(c => [c.id, { id: c.id, name: c.company_name || [c.given_name,c.family_name].filter(Boolean).join(" ") || "Square customer", email: c.email_address || "" }])).values()], subscriptions: subscriptions.map(s => ({ id: s.id, status: s.status, planId: s.plan_variation_id, startDate: s.start_date })) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Square is unavailable." }, { status: 503 }); }
}
