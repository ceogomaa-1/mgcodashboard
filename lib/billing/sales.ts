import { squareRequest } from '@/lib/billing/square';

export type SalesCustomer = { id: string; name: string; contact: string; email: string; phone: string };
export type SalesProduct = { id: string; name: string; variation: string; amount: number | null; currency: string; kind: string };
type Money = { amount: number; currency: string };
type Payment = { id: string; status: string; created_at: string; total_money?: Money; refunded_money?: Money };
type Item = { id: string; is_deleted?: boolean; present_at_all_locations?: boolean; present_at_location_ids?: string[]; absent_at_location_ids?: string[]; item_data?: { name?: string; variations?: Item[] }; item_variation_data?: { name?: string; price_money?: Money }; subscription_plan_data?: { name?: string }; subscription_plan_variation_data?: { name?: string; subscription_plan_id?: string; phases?: { cadence?: string; pricing?: { price_money?: Money }; recurring_price_money?: Money }[] } };

async function allPages<T>(path: string, key: string): Promise<T[]> {
  const rows: T[] = [];
  const seen = new Set<string>();
  let cursor = '';
  for (let page = 0; page < 100; page++) {
    const result = await squareRequest<Record<string, unknown>>(path + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''));
    rows.push(...((result[key] as T[] | undefined) || []));
    cursor = typeof result.cursor === 'string' ? result.cursor : '';
    if (!cursor) return rows;
    if (seen.has(cursor)) break;
    seen.add(cursor);
  }
  throw new Error('Square returned more records than can be loaded. Please contact your administrator.');
}

export async function salesCustomers(): Promise<SalesCustomer[]> {
  const rows = await allPages<{ id: string; company_name?: string; given_name?: string; family_name?: string; email_address?: string; phone_number?: string }>('/v2/customers?limit=100', 'customers');
  return rows.map(c => ({ id: c.id, name: c.company_name || [c.given_name, c.family_name].filter(Boolean).join(' ') || 'Unnamed client', contact: [c.given_name, c.family_name].filter(Boolean).join(' '), email: c.email_address || '', phone: c.phone_number || '' })).sort((a,b) => a.name.localeCompare(b.name));
}

export async function salesProducts(): Promise<SalesProduct[]> {
  const objects = await allPages<Item>('/v2/catalog/list?types=ITEM,SUBSCRIPTION_PLAN,SUBSCRIPTION_PLAN_VARIATION', 'objects');
  const location = process.env.SQUARE_LOCATION_ID!;
  const available = (o: Item) => !o.is_deleted && !o.absent_at_location_ids?.includes(location) && (o.present_at_all_locations !== false || o.present_at_location_ids?.includes(location));
  return objects.filter(available).flatMap((o): SalesProduct[] => {
    if (o.item_data) return (o.item_data.variations || []).filter(available).map(v => ({ id: v.id, name: o.item_data?.name || 'Untitled product', variation: v.item_variation_data?.name || '', amount: v.item_variation_data?.price_money?.amount ?? null, currency: v.item_variation_data?.price_money?.currency || '', kind: 'Product' }));
    const v = o.subscription_plan_variation_data;
    if (!v) return [];
    const phase = v.phases?.length === 1 ? v.phases[0] : null;
    const price = phase?.pricing?.price_money || phase?.recurring_price_money;
    return [{ id: o.id, name: objects.find(p => p.id === v.subscription_plan_id)?.subscription_plan_data?.name || 'Subscription', variation: v.name || '', amount: price?.amount ?? null, currency: price?.currency || '', kind: phase?.cadence?.toLowerCase().replaceAll('_', ' ') || 'Subscription' }];
  }).sort((a,b) => a.name.localeCompare(b.name));
}

export function summarizePayments(payments: Payment[], start: Date, end: Date) {
  const totals: Record<string, { currency: string; gross: number; refunds: number; net: number; count: number; days: { date: string; amount: number }[] }> = {};
  for (const p of payments) {
    if (p.status !== 'COMPLETED' || !p.total_money) continue;
    const { currency, amount } = p.total_money;
    const total = totals[currency] ||= { currency, gross: 0, refunds: 0, net: 0, count: 0, days: Array.from({ length: 30 }, (_, i) => ({ date: new Date(start.getTime() + i * 86400000).toISOString().slice(0,10), amount: 0 })) };
    const refund = p.refunded_money?.currency === currency ? p.refunded_money.amount : 0;
    total.gross += amount; total.refunds += refund; total.net += amount - refund; total.count++;
    const day = total.days.find(d => d.date === p.created_at.slice(0,10));
    if (day) day.amount += amount - refund;
  }
  return { start: start.toISOString(), end: end.toISOString(), totals: Object.values(totals) };
}

export async function salesTotals() {
  const end = new Date();
  const start = new Date(end); start.setUTCHours(0,0,0,0); start.setUTCDate(start.getUTCDate() - 29);
  const query = new URLSearchParams({ location_id: process.env.SQUARE_LOCATION_ID!, begin_time: start.toISOString(), end_time: end.toISOString(), limit: '100' });
  return summarizePayments(await allPages<Payment>('/v2/payments?' + query, 'payments'), start, end);
}
