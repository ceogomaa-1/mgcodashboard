import { invoicePayments, type BillingConfig, type BillingSnapshot, type CatalogChoice, type Money, type SquareInvoice } from "./model";

const VERSION = "2026-08-19";
export function squareConnected() { return Boolean(process.env.SQUARE_ACCESS_TOKEN && process.env.SQUARE_LOCATION_ID); }
export async function squareRequest<T>(path: string, body?: unknown): Promise<T> {
  if (!squareConnected()) throw new Error("Square is not connected. Add SQUARE_ACCESS_TOKEN and SQUARE_LOCATION_ID to the server environment.");
  const base = process.env.SQUARE_ENVIRONMENT === "sandbox" ? "https://connect.squareupsandbox.com" : "https://connect.squareup.com";
  const response = await fetch(base + path, { method: body === undefined ? "GET" : "POST", headers: { Authorization: `Bearer ${process.env.SQUARE_ACCESS_TOKEN}`, "Square-Version": VERSION, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(15000) });
  const result = await response.json();
  if (!response.ok || result.errors?.length) {
    // Never return raw provider errors containing customer details or credentials.
    throw new Error(response.status === 401 || response.status === 403 ? "Square access was denied. Check the server connection and permissions." : response.status === 429 ? "Square is busy. Please retry shortly." : "Square could not complete the request. Please retry.");
  }
  return result as T;
}
type Phase = { cadence?: string; recurring_price_money?: Money; pricing?: { type?: string; price_money?: Money } };
type CatalogObject = { id: string; type: string; is_deleted?: boolean; present_at_all_locations?: boolean; present_at_location_ids?: string[]; absent_at_location_ids?: string[];
  item_data?: { name?: string; variations?: CatalogObject[] }; item_variation_data?: { name?: string; item_id?: string; price_money?: Money; pricing_type?: string };
  subscription_plan_data?: { name?: string }; subscription_plan_variation_data?: { name?: string; subscription_plan_id?: string; phases?: Phase[] } };
export type SquareSubscription = { id: string; customer_id: string; location_id: string; plan_variation_id?: string; status: string; start_date: string; charged_through_date?: string; paid_until_date?: string; card_id?: string; price_override_money?: Money; phases?: unknown[] };
export type SquareCustomer = { id: string; given_name?: string; family_name?: string; company_name?: string; email_address?: string };
async function paged<T>(get: (cursor?: string) => Promise<{ rows: T[]; cursor?: string }>): Promise<T[]> {
  const rows: T[] = []; let cursor: string | undefined;
  const seen = new Set<string>();
  for (let page = 0; page < 50; page++) {
    const result = await get(cursor); rows.push(...result.rows); cursor = result.cursor;
    if (!cursor) return rows;
    if (seen.has(cursor)) break;
    seen.add(cursor);
  }
  throw new Error("Square returned too many records to load completely. No partial billing totals were shown.");
}
export async function squareCatalog(): Promise<CatalogChoice[]> {
  const objects = await paged<CatalogObject>(async cursor => {
    const query = new URLSearchParams({ types: "ITEM,ITEM_VARIATION,SUBSCRIPTION_PLAN,SUBSCRIPTION_PLAN_VARIATION" });
    if (cursor) query.set("cursor", cursor);
    const data = await squareRequest<{ objects?: CatalogObject[]; cursor?: string }>("/v2/catalog/list?" + query);
    return { rows: data.objects || [], cursor: data.cursor };
  });
  const all = new Map(objects.flatMap(item => [item, ...(item.item_data?.variations || [])]).map(item => [item.id, item]));
  const choices: CatalogChoice[] = [];
  const location = process.env.SQUARE_LOCATION_ID!;
  for (const item of all.values()) {
    if (item.is_deleted || item.absent_at_location_ids?.includes(location) || (item.present_at_all_locations === false && !item.present_at_location_ids?.includes(location))) continue;
    if (item.subscription_plan_variation_data) {
      const v = item.subscription_plan_variation_data; const phases = v.phases || [];
      if (!phases.length || phases.some(phase => phase.cadence !== "MONTHLY")) continue;
      const price = phases.length === 1 ? phases[0].pricing?.price_money || phases[0].recurring_price_money || null : null;
      choices.push({ id: item.id, name: [all.get(v.subscription_plan_id || "")?.subscription_plan_data?.name, v.name].filter(Boolean).join(" · ") || item.id, type: "subscription", money: price, cadence: "MONTHLY", description: phases.length > 1 ? "Multiple pricing phases; actual charges appear on invoices." : price ? "Monthly subscription plan" : "Variable pricing; actual charges appear on invoices." });
    } else if (item.item_variation_data) {
      const v = item.item_variation_data;
      choices.push({ id: item.id, name: [all.get(v.item_id || "")?.item_data?.name, v.name].filter(Boolean).join(" · ") || item.id, type: "item", money: v.price_money || null, cadence: "MONTHLY_DISPLAY", description: "Catalog item used as your monthly membership reference; this does not create recurring charges." });
    }
  }
  return choices.sort((a,b) => a.name.localeCompare(b.name));
}
export async function squareCustomers(email: string) {
  return paged<SquareCustomer>(async cursor => {
    const data = await squareRequest<{ customers?: SquareCustomer[]; cursor?: string }>("/v2/customers/search", { limit: 100, cursor, query: { filter: { email_address: { exact: email } } } });
    return { rows: data.customers || [], cursor: data.cursor };
  });
}
export async function squareCustomer(id: string) {
  const data = await squareRequest<{ customer: SquareCustomer }>("/v2/customers/" + encodeURIComponent(id)); return data.customer;
}
export async function squareSubscriptions(customerId: string) {
  return paged<SquareSubscription>(async cursor => {
    const data = await squareRequest<{ subscriptions?: SquareSubscription[]; cursor?: string }>("/v2/subscriptions/search", { cursor, limit: 100, query: { filter: { customer_ids: [customerId], location_ids: [process.env.SQUARE_LOCATION_ID!] } } });
    return { rows: (data.subscriptions || []).filter(s => s.customer_id === customerId && s.location_id === process.env.SQUARE_LOCATION_ID), cursor: data.cursor };
  });
}
export async function squareInvoices(customerId: string) {
  return paged<SquareInvoice>(async cursor => {
    const data = await squareRequest<{ invoices?: SquareInvoice[]; cursor?: string }>("/v2/invoices/search", { cursor, limit: 200, query: { filter: { customer_ids: [customerId], location_ids: [process.env.SQUARE_LOCATION_ID!] }, sort: { field: "INVOICE_SORT_DATE", order: "DESC" } } });
    return { rows: (data.invoices || []).filter(i => i.primary_recipient?.customer_id === customerId && i.location_id === process.env.SQUARE_LOCATION_ID), cursor: data.cursor };
  });
}
export async function billingSnapshot(config: BillingConfig): Promise<BillingSnapshot> {
  const result: BillingSnapshot = { configured: config.source !== "none", membership: null, subscription: null, payments: [], checkedAt: new Date().toISOString(), squareConnected: squareConnected() };
  if (config.source === "none") return result;
  result.membership = { name: config.name, money: config.amount === null ? null : { amount: config.amount, currency: config.currency }, source: config.source, cadence: "Monthly", firstDueDate: config.first_due_date || null, instructions: config.instructions };
  if (config.source === "square" || config.square_customer_id) {
    try {
      const [catalog, subscriptions, invoices] = await Promise.all([
        config.source === "square" ? squareCatalog() : Promise.resolve([]),
        config.square_customer_id ? squareSubscriptions(config.square_customer_id) : Promise.resolve([]),
        config.square_customer_id ? squareInvoices(config.square_customer_id) : Promise.resolve([]),
      ]);
      const subscription = subscriptions.find(s => s.id === config.square_subscription_id);
      if (config.square_subscription_id && !subscription) throw new Error("The linked Square subscription is no longer available for this customer.");
      const selected = catalog.find(c => c.id === (subscription?.plan_variation_id || config.square_catalog_id));
      if (config.source === "square") {
        if (!selected && !subscription) throw new Error("The selected membership is no longer available in Square.");
        result.membership = { ...result.membership, name: selected?.name || "Square subscription", money: subscription?.price_override_money || selected?.money || null, firstDueDate: null };
      }
      if (subscription) result.subscription = { id: subscription.id, status: subscription.status, startDate: subscription.start_date, chargedThroughDate: subscription.charged_through_date || null, paidUntilDate: subscription.paid_until_date || null, paymentMethod: subscription.card_id ? "Card on file with Square" : "Pay Square invoices" };
      // Display all of the explicitly linked customer's invoices, including one-off fees.
      result.payments = invoices.flatMap(invoice => invoicePayments(invoice, new Date()));
      result.checkedAt = new Date().toISOString();
    } catch (e) {
      result.error = e instanceof Error ? e.message : "Square billing is temporarily unavailable.";
      // Do not replace a failed live read with an old price or a fabricated paid status.
      if (config.source === "square") result.membership = null;
    }
  }
  return result;
}
