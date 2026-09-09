export type Money = { amount: number; currency: string };
export type BillingConfig = {
  source: "none" | "manual" | "square";
  name: string;
  amount: number | null;
  currency: string;
  first_due_date: string;
  instructions: string;
  square_customer_id: string;
  square_catalog_id: string;
  square_subscription_id: string;
};
export const emptyBilling: BillingConfig = { source: "none", name: "", amount: null, currency: "CAD", first_due_date: "", instructions: "", square_customer_id: "", square_catalog_id: "", square_subscription_id: "" };
export type CatalogChoice = { id: string; name: string; type: "subscription" | "item"; money: Money | null; cadence: string; description: string };
export type BillingPayment = {
  id: string; invoiceId: string; title: string; status: string; dueDate: string | null;
  money: Money | null; paid: number | null; outstanding: number | null; overdue: boolean;
  url: string | null; methods: string[];
};
export type BillingSnapshot = {
  configured: boolean; membership: { name: string; money: Money | null; source: string; cadence: string; firstDueDate: string | null; instructions: string } | null;
  subscription: { id: string; status: string; startDate: string; chargedThroughDate: string | null; paidUntilDate: string | null; paymentMethod: string } | null;
  payments: BillingPayment[]; checkedAt: string; squareConnected: boolean; error?: string;
};
export function moneyLabel(money: Money | null) {
  if (!money) return "Amount set on invoice";
  const digits = new Intl.NumberFormat("en", { style: "currency", currency: money.currency }).resolvedOptions().maximumFractionDigits ?? 2;
  return new Intl.NumberFormat("en-CA", { style: "currency", currency: money.currency, currencyDisplay: "code" }).format(money.amount / 10 ** digits);
}
export function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T12:00:00Z");
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value && +value.slice(0, 4) >= 2000;
}
export function dateInZone(now: Date, timezone = "America/Toronto") {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  return ["year", "month", "day"].map(type => p.find(part => part.type === type)!.value).join("-");
}
// Preserve the original anchor (31st returns after February), never add 30 days.
export function monthlyDueDate(anchor: string, year: number, month: number) {
  if (!validDate(anchor)) return null;
  const day = Math.min(+anchor.slice(8), new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
  const value = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return value >= anchor ? value : null;
}
export function safeSquareUrl(value?: string | null) {
  try {
    const url = new URL(value || "");
    return url.protocol === "https:" && !url.username && !url.password && ["squareup.com", "www.squareup.com", "square.link", "checkout.square.site", "connect.squareup.com"].includes(url.hostname) ? url.href : null;
  } catch { return null; }
}
type RawPaymentRequest = { uid?: string; due_date?: string; computed_amount_money?: Money; total_completed_amount_money?: Money };
export type SquareInvoice = { id: string; invoice_number?: string; title?: string; status: string; timezone?: string; public_url?: string; primary_recipient?: { customer_id?: string }; location_id: string; subscription_id?: string; payment_requests?: RawPaymentRequest[]; accepted_payment_methods?: Record<string, boolean> };
export function invoicePayments(invoice: SquareInvoice, now: Date): BillingPayment[] {
  if (invoice.status === "DRAFT") return [];
  return (invoice.payment_requests || []).map((request, index) => {
    const money = request.computed_amount_money && Number.isSafeInteger(request.computed_amount_money.amount) && request.computed_amount_money.amount >= 0 ? request.computed_amount_money : null;
    const completed = request.total_completed_amount_money;
    const paid = completed && money && completed.currency === money.currency && Number.isSafeInteger(completed.amount) && completed.amount >= 0 ? completed.amount : null;
    const outstanding = money && paid !== null ? Math.max(0, money.amount - paid) : null;
    const dueDate = validDate(request.due_date) ? request.due_date : null;
    const collectible = ["UNPAID", "PARTIALLY_PAID"].includes(invoice.status);
    const overdue = collectible && outstanding !== null && outstanding > 0 && Boolean(dueDate && dueDate < dateInZone(now, invoice.timezone || "America/Toronto"));
    return { id: `${invoice.id}:${request.uid || index}`, invoiceId: invoice.id, title: invoice.title || `Invoice ${invoice.invoice_number || invoice.id}`, status: invoice.status, dueDate, money, paid, outstanding, overdue,
      url: safeSquareUrl(invoice.public_url), methods: Object.entries(invoice.accepted_payment_methods || {}).filter(([,enabled]) => enabled).map(([key]) => key.replaceAll("_", " ")) };
  });
}
export function validateBilling(value: unknown): BillingConfig {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid billing settings.");
  const v = value as Record<string, unknown>;
  if (Object.keys(v).some(key => !Object.hasOwn(emptyBilling, key))) throw new Error("Unknown billing field.");
  const out = { ...emptyBilling, ...v } as BillingConfig;
  if (!["none", "manual", "square"].includes(out.source)) throw new Error("Choose a billing source.");
  for (const key of ["name", "currency", "first_due_date", "instructions", "square_customer_id", "square_catalog_id", "square_subscription_id"] as const) {
    if (typeof out[key] !== "string" || out[key].length > (key === "instructions" ? 1500 : 200)) throw new Error(`Invalid ${key.replaceAll("_", " ")}.`);
    out[key] = out[key].trim();
  }
  if (!/^[A-Z]{3}$/.test(out.currency)) throw new Error("Invalid currency.");
  if (out.amount !== null && (!Number.isSafeInteger(out.amount) || out.amount < 0 || out.amount > 100000000)) throw new Error("Enter a valid monthly amount.");
  if (out.first_due_date && !validDate(out.first_due_date)) throw new Error("Enter a valid first due date.");
  if (out.source === "manual" && (!out.name || out.amount === null || !["CAD", "USD"].includes(out.currency) || !out.first_due_date)) throw new Error("Manual membership needs a name, amount, CAD/USD currency, and first due date.");
  if (out.source === "square" && !out.square_catalog_id && !out.square_subscription_id) throw new Error("Select a Square membership or an existing subscription.");
  if (out.square_subscription_id && !out.square_customer_id) throw new Error("Select the Square customer first.");
  if (out.source === "none") return { ...emptyBilling };
  return out;
}
