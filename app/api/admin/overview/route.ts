import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken, COOKIE_NAME } from '@/lib/admin/totp';
import { supabaseAdmin } from '@/lib/supabase/admin';

const CEO_PROFIT_RATE = 0.7;
const TECHOPS_EMAILS = (process.env.TECHOPS_EMAILS || '')
  .split(',')
  .map((value) => value.trim().toLowerCase())
  .filter(Boolean);

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type StripeOverview = {
  totalRevenue: number;
  revenueMtd: number;
  profitMtd: number;
  monthlyChart: {
    month: string;
    year: string;
    revenue: number;
    profit: number;
  }[];
};

type StripeStatus = {
  ok: boolean;
  reason: 'ok' | 'missing' | 'invalid_key' | 'request_failed';
  message: string;
};

type StripeFetchResult = {
  data: StripeOverview | null;
  status: StripeStatus;
};

type TechOpsMember = {
  id: string;
  email: string;
  full_name: string;
  role: string;
  status: string;
  joined_at: string;
  source: 'directory' | 'auth' | 'env';
  auth_user_id?: string | null;
  last_sign_in_at?: string | null;
};

type TechOpsPerformance = TechOpsMember & {
  reportsUploaded: number;
  managedClients: number;
  agentsCreated: number;
  activeAgents: number;
  bookedCalls: number;
  performanceScore: number;
};

type StripeCharge = {
  amount: number;
  created: number;
  status: string;
};

type AuthUser = {
  id: string;
  email?: string | null;
  created_at?: string | null;
  banned_until?: string | null;
  last_sign_in_at?: string | null;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
};

function fallbackNameFromEmail(email: string) {
  const localPart = email.split('@')[0] || 'TechOps';
  return localPart
    .split(/[._-]+/)
    .filter(Boolean)
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(' ');
}

async function fetchStripeData(): Promise<StripeFetchResult> {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    return {
      data: null,
      status: {
        ok: false,
        reason: 'missing',
        message: 'Server is missing STRIPE_SECRET_KEY.',
      },
    };
  }

  if (!key.startsWith('sk_')) {
    return {
      data: null,
      status: {
        ok: false,
        reason: 'invalid_key',
        message: 'Stripe secret key must start with sk_.',
      },
    };
  }

  try {
    const yearAgo = Math.floor(Date.now() / 1000) - 365 * 24 * 3600;

    // Fetch charges (works for all Stripe account types)
    const params = new URLSearchParams({
      limit: '100',
      'created[gte]': String(yearAgo),
    });

    const res = await fetch(`https://api.stripe.com/v1/charges?${params}`, {
      headers: { Authorization: `Bearer ${key}` },
      cache: 'no-store',
    });
    if (!res.ok) {
      let detail = `Stripe API request failed (${res.status}).`;
      try {
        const body = await res.json();
        const stripeMessage = body?.error?.message;
        if (stripeMessage) detail = stripeMessage;
      } catch {}
      return {
        data: null,
        status: {
          ok: false,
          reason: 'request_failed',
          message: detail,
        },
      };
    }

    const body = await res.json() as { data?: StripeCharge[] };
    const charges = body.data || [];
    const succeeded = charges.filter((c) => c.status === 'succeeded');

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
      data: {
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        revenueMtd: revMtd,
        profitMtd: Math.round(revMtd * CEO_PROFIT_RATE * 100) / 100,
        monthlyChart: months,
      },
      status: {
        ok: true,
        reason: 'ok',
        message: succeeded.length > 0 ? 'Stripe connected.' : 'Stripe connected, no charges yet.',
      },
    };
  } catch {
    return {
      data: null,
      status: {
        ok: false,
        reason: 'request_failed',
        message: 'Stripe request failed unexpectedly.',
      },
    };
  }
}

async function listAuthUsers() {
  const users: AuthUser[] = [];
  let page = 1;
  let lastPage = 1;

  do {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error) break;
    const batch = (data?.users || []) as AuthUser[];
    users.push(...batch);
    lastPage = data?.lastPage || page;
    if (batch.length === 0) break;
    page += 1;
  } while (page <= lastPage);

  return users;
}

async function getTechOpsMembers(): Promise<TechOpsMember[]> {
  const { data: storedMembers } = await supabaseAdmin
    .from('techops_members')
    .select('*')
    .order('joined_at', { ascending: false });

  const membersByEmail = new Map<string, TechOpsMember>();

  for (const member of storedMembers || []) {
    const email = String(member.email || '').trim().toLowerCase();
    if (!email) continue;
    membersByEmail.set(email, {
      id: member.id,
      email,
      full_name: member.full_name || fallbackNameFromEmail(email),
      role: member.role || 'TechOps Engineer',
      status: member.status || 'active',
      joined_at: member.joined_at || member.created_at || new Date().toISOString(),
      source: 'directory',
      auth_user_id: null,
      last_sign_in_at: null,
    });
  }

  const authUsers = await listAuthUsers();

  for (const user of authUsers) {
    const email = String(user?.email || '').trim().toLowerCase();
    if (!email) continue;

    const appRole = String(user?.app_metadata?.role || '').toLowerCase();
    const userRole = String(user?.user_metadata?.role || '').toLowerCase();
    const isTechOps =
      appRole === 'techops' ||
      userRole === 'techops' ||
      TECHOPS_EMAILS.includes(email);

    if (!isTechOps) continue;

    const fullName =
      user?.user_metadata?.full_name ||
      user?.user_metadata?.name ||
      fallbackNameFromEmail(email);

    const existing = membersByEmail.get(email);
    if (existing) {
      membersByEmail.set(email, {
        ...existing,
        full_name: existing.full_name || String(fullName),
        status: existing.status || (user?.banned_until ? 'inactive' : 'active'),
        auth_user_id: user.id,
        last_sign_in_at: user.last_sign_in_at || existing.last_sign_in_at || null,
      });
      continue;
    }

    membersByEmail.set(email, {
      id: user.id,
      email,
      full_name: String(fullName),
      role: appRole === 'techops' || userRole === 'techops' ? 'TechOps Engineer' : 'TechOps Access',
      status: user?.banned_until ? 'inactive' : 'active',
      joined_at: user?.created_at || new Date().toISOString(),
      source: 'auth',
      auth_user_id: user.id,
      last_sign_in_at: user.last_sign_in_at || null,
    });
  }

  for (const email of TECHOPS_EMAILS) {
    if (membersByEmail.has(email)) continue;
    membersByEmail.set(email, {
      id: `env:${email}`,
      email,
      full_name: fallbackNameFromEmail(email),
      role: 'TechOps Access',
      status: 'active',
      joined_at: new Date().toISOString(),
      source: 'env',
      auth_user_id: null,
      last_sign_in_at: null,
    });
  }

  return Array.from(membersByEmail.values()).sort((a, b) => {
    if (a.status === 'active' && b.status !== 'active') return -1;
    if (a.status !== 'active' && b.status === 'active') return 1;
    return new Date(b.joined_at).getTime() - new Date(a.joined_at).getTime();
  });
}

export async function GET(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  if (!token || !verifySessionToken(token)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const [salesRes, submissionsRes, commissionsRes, clientsRes, techOpsMembers, clientReportsRes, agentsRes, callsRes, stripeResult] =
    await Promise.all([
      supabaseAdmin.from('sales_reps').select('*').order('created_at', { ascending: false }),
      supabaseAdmin.from('onboarding_submissions').select('*').order('created_at', { ascending: false }),
      supabaseAdmin.from('sales_commissions').select('*').order('created_at', { ascending: false }),
      supabaseAdmin.from('clients').select('id,business_name,owner_email,industry,status,created_at'),
      getTechOpsMembers(),
      supabaseAdmin.from('client_reports').select('client_id,uploaded_by_user_id,created_at'),
      supabaseAdmin.from('agents').select('id,client_id,status,created_by_user_id,created_at'),
      supabaseAdmin.from('calls').select('agent_id,client_id,outcome,created_at'),
      fetchStripeData(),
    ]);

  const salesReps = salesRes.data || [];
  const submissions = submissionsRes.data || [];
  const commissions = commissionsRes.data || [];
  const clients = clientsRes.data || [];
  const clientReports = clientReportsRes.data || [];
  const agents = agentsRes.data || [];
  const calls = callsRes.data || [];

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

  const techOpsPerformance: TechOpsPerformance[] = techOpsMembers.map((member) => {
    const authId = member.auth_user_id;
    const memberReports = authId
      ? clientReports.filter((report) => report.uploaded_by_user_id === authId)
      : [];
    const memberAgents = authId
      ? agents.filter((agent) => agent.created_by_user_id === authId)
      : [];
    const agentIds = new Set(memberAgents.map((agent) => agent.id));
    const memberCalls = calls.filter((call) => agentIds.has(call.agent_id));
    const managedClients = new Set<string>();

    for (const report of memberReports) {
      if (report.client_id) managedClients.add(report.client_id);
    }
    for (const agent of memberAgents) {
      if (agent.client_id) managedClients.add(agent.client_id);
    }

    const reportsUploaded = memberReports.length;
    const agentsCreated = memberAgents.length;
    const activeAgents = memberAgents.filter((agent) => agent.status === 'published').length;
    const bookedCalls = memberCalls.filter((call) => call.outcome === 'booked').length;
    const performanceScore = reportsUploaded * 8 + managedClients.size * 14 + activeAgents * 18 + bookedCalls * 10;

    return {
      ...member,
      reportsUploaded,
      managedClients: managedClients.size,
      agentsCreated,
      activeAgents,
      bookedCalls,
      performanceScore,
    };
  }).sort((a, b) => {
    if (b.performanceScore !== a.performanceScore) return b.performanceScore - a.performanceScore;
    if (b.managedClients !== a.managedClients) return b.managedClients - a.managedClients;
    return a.full_name.localeCompare(b.full_name);
  });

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
    stripe: stripeResult.data,
    stripeStatus: stripeResult.status,
    salesRepPerformance,
    techOpsTeam: techOpsMembers,
    techOpsPerformance,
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
