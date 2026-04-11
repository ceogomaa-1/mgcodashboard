import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { verifySessionToken, COOKIE_NAME } from '@/lib/admin/totp';

const CEO_PROFIT_RATE = 0.7; // 70%

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(url, key, { auth: { persistSession: false } });
}

// ── Stripe helpers (REST, no SDK needed) ──────────────────────────────────────
async function fetchStripeRevenue() {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) return null;

  try {
    // Last 12 months of balance transactions (payouts received)
    const now = Math.floor(Date.now() / 1000);
    const yearAgo = now - 365 * 24 * 60 * 60;

    const params = new URLSearchParams({
      limit: '100',
      type: 'charge',
      'created[gte]': String(yearAgo),
    });

    const res = await fetch(
      `https://api.stripe.com/v1/balance_transactions?${params}`,
      {
        headers: {
          Authorization: `Bearer ${stripeKey}`,
          'Stripe-Version': '2024-11-20.acacia',
        },
      }
    );

    if (!res.ok) return null;
    const data = await res.json();

    // Build monthly buckets
    const monthly: Record<string, number> = {};
    let totalRevenue = 0;

    for (const txn of data.data || []) {
      if (txn.status !== 'available') continue;
      const amount = txn.net / 100; // cents → dollars
      totalRevenue += amount;
      const date = new Date(txn.created * 1000);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      monthly[key] = (monthly[key] || 0) + amount;
    }

    // MTD
    const now2 = new Date();
    const mtdKey = `${now2.getFullYear()}-${String(now2.getMonth() + 1).padStart(2, '0')}`;
    const revenueMtd = monthly[mtdKey] || 0;

    // Build sorted array for chart (last 12 months)
    const months: { month: string; revenue: number; profit: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const key2 = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const rev = monthly[key2] || 0;
      months.push({
        month: d.toLocaleString('en-US', { month: 'short', year: '2-digit' }),
        revenue: Math.round(rev * 100) / 100,
        profit: Math.round(rev * CEO_PROFIT_RATE * 100) / 100,
      });
    }

    return {
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      revenueMtd: Math.round(revenueMtd * 100) / 100,
      profitMtd: Math.round(revenueMtd * CEO_PROFIT_RATE * 100) / 100,
      monthlyChart: months,
      hasMore: data.has_more,
    };
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  // Auth check
  const token = req.cookies.get(COOKIE_NAME)?.value;
  if (!token || !verifySessionToken(token)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const sb = getSupabase();

  // ── Parallel fetch all data ────────────────────────────────────────────────
  const [
    salesRepsRes,
    onboardingRes,
    commissionsRes,
    clientsRes,
    stripeData,
  ] = await Promise.all([
    sb.from('sales_reps').select('*').order('created_at', { ascending: false }),
    sb.from('onboarding_submissions').select('*').order('created_at', { ascending: false }),
    sb.from('sales_commissions').select('*').order('created_at', { ascending: false }),
    sb.from('clients').select('id,business_name,owner_email,industry,status,created_at'),
    fetchStripeRevenue(),
  ]);

  const salesReps = salesRepsRes.data || [];
  const submissions = onboardingRes.data || [];
  const commissions = commissionsRes.data || [];
  const clients = clientsRes.data || [];

  // ── Sales rep performance ──────────────────────────────────────────────────
  const salesRepPerformance = salesReps.map((rep) => {
    const repSubmissions = submissions.filter(
      (s) => s.sales_rep_id === rep.id || s.sales_rep_email === rep.email
    );
    const repCommissions = commissions.filter(
      (c) => c.sales_rep_id === rep.id || c.sales_rep_email === rep.email
    );
    const totalDeals = repCommissions.reduce((sum, c) => sum + (c.deal_value || 0), 0);
    const totalCommission = repCommissions.reduce((sum, c) => sum + (c.commission_amount || 0), 0);
    const paidCommission = repCommissions
      .filter((c) => c.status === 'paid')
      .reduce((sum, c) => sum + (c.commission_amount || 0), 0);

    const converted = repSubmissions.filter((s) => s.status === 'converted').length;
    const convRate =
      repSubmissions.length > 0
        ? Math.round((converted / repSubmissions.length) * 100)
        : 0;

    return {
      ...rep,
      submissionsCount: repSubmissions.length,
      convertedCount: converted,
      conversionRate: convRate,
      totalDeals: Math.round(totalDeals * 100) / 100,
      totalCommission: Math.round(totalCommission * 100) / 100,
      paidCommission: Math.round(paidCommission * 100) / 100,
    };
  });

  // ── TechOps team from env ──────────────────────────────────────────────────
  const techOpsEmails = (process.env.TECHOPS_EMAILS || '')
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);

  const techOpsTeam = techOpsEmails.map((email, i) => ({
    id: String(i),
    email,
    name: email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    role: 'TechOps Engineer',
    clientsManaged: clients.filter((c) => {
      // approximate: all active clients divided by team size
      return true;
    }).length,
    activeClients: clients.filter((c) => c.status === 'active').length,
  }));

  // ── Company-wide stats ─────────────────────────────────────────────────────
  const totalClients = clients.length;
  const activeClients = clients.filter((c) => c.status === 'active').length;
  const pendingSubmissions = submissions.filter((s) => s.status === 'pending').length;
  const convertedSubmissions = submissions.filter((s) => s.status === 'converted').length;
  const conversionRate =
    submissions.length > 0
      ? Math.round((convertedSubmissions / submissions.length) * 100)
      : 0;

  // Monthly submissions for funnel chart (last 6 months)
  const submissionsByMonth: Record<string, { submitted: number; converted: number }> = {};
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    submissionsByMonth[key] = { submitted: 0, converted: 0 };
  }
  for (const s of submissions) {
    const d = new Date(s.created_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (submissionsByMonth[key]) {
      submissionsByMonth[key].submitted++;
      if (s.status === 'converted') submissionsByMonth[key].converted++;
    }
  }
  const submissionsChart = Object.entries(submissionsByMonth).map(([k, v]) => {
    const [year, month] = k.split('-');
    const d = new Date(Number(year), Number(month) - 1);
    return {
      month: d.toLocaleString('en-US', { month: 'short' }),
      ...v,
    };
  });

  // Recent activity (last 10 submissions)
  const recentActivity = submissions.slice(0, 10).map((s) => ({
    id: s.id,
    businessName: s.business_name,
    ownerName: s.owner_name,
    status: s.status,
    repName: s.sales_rep_name,
    industry: s.industry,
    createdAt: s.created_at,
  }));

  // Clients by industry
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
      totalClients,
      activeClients,
      totalSalesReps: salesReps.length,
      activeSalesReps: salesReps.filter((r) => r.status === 'active').length,
      techOpsCount: techOpsEmails.length,
      pendingSubmissions,
      convertedSubmissions,
      totalSubmissions: submissions.length,
      conversionRate,
    },
    stripe: stripeData,
    salesRepPerformance,
    techOpsTeam,
    submissionsChart,
    recentActivity,
    industryBreakdown,
  });
}
