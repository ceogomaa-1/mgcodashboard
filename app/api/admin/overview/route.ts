import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { verifySessionToken, COOKIE_NAME } from '@/lib/admin/totp';

const CEO_PROFIT_RATE = 0.7;

function getSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );
}

async function fetchStripeData() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;

  try {
    const yearAgo = Math.floor(Date.now() / 1000) - 365 * 24 * 3600;

    // Fetch charges (works for all Stripe account types)
    const params = new URLSearchParams({
      limit: '100',
      'created[gte]': String(yearAgo),
    });

    const res = await fetch(`https://api.stripe.com/v1/charges?${params}`, {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) return null;

    const { data: charges = [] } = await res.json();
    const succeeded = charges.filter((c: any) => c.status === 'succeeded');

    // Monthly buckets
    const buckets: Record<string, number> = {};
    let totalRevenue = 0;

    for (const charge of succeeded) {
      const amount = charge.amount / 100; // cents → $
      totalRevenue += amount;
      const d = new Date(charge.created * 1000);
      const key2 = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      buckets[key2] = (buckets[key2] || 0) + amount;
    }

    // Last 12 months chart
    const months = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const rev = Math.round((buckets[k] || 0) * 100) / 100;
      months.push({
        month: d.toLocaleString('en-US', { month: 'short' }),
        year: String(d.getFullYear()).slice(2),
        revenue: rev,
        profit: Math.round(rev * CEO_PROFIT_RATE * 100) / 100,
      });
    }

    // MTD
    const now = new Date();
    const mtdKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const revMtd = Math.round((buckets[mtdKey] || 0) * 100) / 100;

    return {
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      revenueMtd: revMtd,
      profitMtd: Math.round(revMtd * CEO_PROFIT_RATE * 100) / 100,
      monthlyChart: months,
    };
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  if (!token || !verifySessionToken(token)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const sb = getSupabase();

  const [salesRes, submissionsRes, commissionsRes, clientsRes, techOpsRes, stripeData] =
    await Promise.all([
      sb.from('sales_reps').select('*').order('created_at', { ascending: false }),
      sb.from('onboarding_submissions').select('*').order('created_at', { ascending: false }),
      sb.from('sales_commissions').select('*').order('created_at', { ascending: false }),
      sb.from('clients').select('id,business_name,owner_email,industry,status,created_at'),
      sb.from('techops_members').select('*').order('joined_at', { ascending: false }),
      fetchStripeData(),
    ]);

  const salesReps = salesRes.data || [];
  const submissions = submissionsRes.data || [];
  const commissions = commissionsRes.data || [];
  const clients = clientsRes.data || [];
  const techOpsMembers = techOpsRes.data || [];

  // Sales rep performance
  const salesRepPerformance = salesReps.map((rep) => {
    const repSubs = submissions.filter(
      (s) => s.sales_rep_id === rep.id || s.sales_rep_email === rep.email
    );
    const repComms = commissions.filter(
      (c) => c.sales_rep_id === rep.id || c.sales_rep_email === rep.email
    );
    const totalDeals = repComms.reduce((s, c) => s + (c.deal_value || 0), 0);
    const totalCommission = repComms.reduce((s, c) => s + (c.commission_amount || 0), 0);
    const paidCommission = repComms
      .filter((c) => c.status === 'paid')
      .reduce((s, c) => s + (c.commission_amount || 0), 0);
    const converted = repSubs.filter((s) => s.status === 'converted').length;
    const convRate = repSubs.length > 0 ? Math.round((converted / repSubs.length) * 100) : 0;

    return {
      ...rep,
      submissionsCount: repSubs.length,
      convertedCount: converted,
      conversionRate: convRate,
      totalDeals: Math.round(totalDeals * 100) / 100,
      totalCommission: Math.round(totalCommission * 100) / 100,
      paidCommission: Math.round(paidCommission * 100) / 100,
    };
  });

  // Overview stats
  const activeClients = clients.filter((c) => c.status === 'active').length;
  const converted = submissions.filter((s) => s.status === 'converted').length;
  const convRate = submissions.length > 0 ? Math.round((converted / submissions.length) * 100) : 0;

  // Submissions funnel (last 6 months)
  const funnelBuckets: Record<string, { submitted: number; converted: number }> = {};
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    funnelBuckets[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`] = {
      submitted: 0,
      converted: 0,
    };
  }
  for (const s of submissions) {
    const d = new Date(s.created_at);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (funnelBuckets[k]) {
      funnelBuckets[k].submitted++;
      if (s.status === 'converted') funnelBuckets[k].converted++;
    }
  }
  const submissionsChart = Object.entries(funnelBuckets).map(([k, v]) => {
    const [y, m] = k.split('-');
    return {
      month: new Date(Number(y), Number(m) - 1).toLocaleString('en-US', { month: 'short' }),
      ...v,
    };
  });

  // Industry breakdown
  const byIndustry: Record<string, number> = {};
  for (const c of clients) {
    if (c.industry) byIndustry[c.industry] = (byIndustry[c.industry] || 0) + 1;
  }
  const industryBreakdown = Object.entries(byIndustry)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, count]) => ({ name, count }));

  return NextResponse.json({
    overview: {
      totalClients: clients.length,
      activeClients,
      totalSalesReps: salesReps.length,
      activeSalesReps: salesReps.filter((r) => r.status === 'active').length,
      techOpsCount: techOpsMembers.length,
      activeTechOps: techOpsMembers.filter((m) => m.status === 'active').length,
      pendingSubmissions: submissions.filter((s) => s.status === 'pending').length,
      convertedSubmissions: converted,
      totalSubmissions: submissions.length,
      conversionRate: convRate,
    },
    stripe: stripeData,
    salesRepPerformance,
    techOpsTeam: techOpsMembers,
    submissionsChart,
    recentActivity: submissions.slice(0, 10).map((s) => ({
      id: s.id,
      businessName: s.business_name,
      ownerName: s.owner_name,
      status: s.status,
      repName: s.sales_rep_name,
      industry: s.industry,
      createdAt: s.created_at,
    })),
    industryBreakdown,
  });
}
