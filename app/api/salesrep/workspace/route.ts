import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/auth/access';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { salesCustomers, salesProducts, salesTotals } from '@/lib/billing/sales';

export const dynamic = 'force-dynamic';
export async function GET() {
  const auth = await requireAuthenticatedUser('salesrep');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { data: rep, error } = await supabaseAdmin.from('sales_reps').select('id,full_name,status').ilike('email', auth.auth.email.replace(/[\\%_]/g, '\\$&')).maybeSingle();
  if (error) return NextResponse.json({ error: 'Sales access is temporarily unavailable.' }, { status: 503 });
  if (!rep || rep.status?.toLowerCase() !== 'active') return NextResponse.json({ error: 'An active sales team account is required.' }, { status: 403 });
  const results = await Promise.allSettled([salesCustomers(), salesProducts(), salesTotals()]);
  const section = (i: number) => results[i].status === 'fulfilled' ? { data: results[i].value, error: null } : { data: null, error: results[i].reason instanceof Error ? results[i].reason.message : 'Square is temporarily unavailable.' };
  return NextResponse.json({ rep: { name: rep.full_name || auth.auth.email, email: auth.auth.email }, customers: section(0), products: section(1), sales: section(2), checkedAt: new Date().toISOString(), sandbox: process.env.SQUARE_ENVIRONMENT === 'sandbox' }, { headers: { 'Cache-Control': 'private, no-store' } });
}
