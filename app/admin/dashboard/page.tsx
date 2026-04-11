'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  TrendingUp, TrendingDown, Users, DollarSign,
  BarChart2, Activity, RefreshCw, LogOut,
  Building2, Target, Zap, ChevronRight,
  ArrowUpRight, ArrowDownRight, Crown,
} from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────────
type MonthPoint = { month: string; revenue: number; profit: number };
type SalesRep = {
  id: string; full_name: string; email: string; status: string;
  commission_rate: number; monthly_goal: number;
  submissionsCount: number; convertedCount: number;
  conversionRate: number; totalDeals: number;
  totalCommission: number; paidCommission: number;
};
type TechOpsTeam = { id: string; email: string; name: string; role: string; activeClients: number };
type ActivityItem = {
  id: string; businessName: string; ownerName: string;
  status: string; repName: string; industry: string; createdAt: string;
};
type OverviewData = {
  overview: {
    totalClients: number; activeClients: number; totalSalesReps: number;
    activeSalesReps: number; techOpsCount: number; pendingSubmissions: number;
    convertedSubmissions: number; totalSubmissions: number; conversionRate: number;
  };
  stripe: {
    totalRevenue: number; revenueMtd: number; profitMtd: number;
    monthlyChart: MonthPoint[];
  } | null;
  salesRepPerformance: SalesRep[];
  techOpsTeam: TechOpsTeam[];
  submissionsChart: { month: string; submitted: number; converted: number }[];
  recentActivity: ActivityItem[];
  industryBreakdown: { name: string; count: number }[];
};

// ── Helpers ────────────────────────────────────────────────────────────────────
function fmt(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}
function fmtShort(n: number) {
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}
function timeAgo(iso: string) {
  const ms = Date.now() - new Date(iso).getTime();
  const h = Math.floor(ms / 3_600_000);
  const d = Math.floor(h / 24);
  if (d > 0) return `${d}d ago`;
  if (h > 0) return `${h}h ago`;
  return 'Just now';
}

const STATUS_COLORS: Record<string, string> = {
  pending: 'text-amber-300 bg-amber-400/10 border-amber-400/20',
  reviewing: 'text-blue-300 bg-blue-400/10 border-blue-400/20',
  approved: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/20',
  rejected: 'text-red-300 bg-red-400/10 border-red-400/20',
  converted: 'text-purple-300 bg-purple-400/10 border-purple-400/20',
  active: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/20',
  inactive: 'text-neutral-400 bg-neutral-400/10 border-neutral-400/20',
};

// ── Mini bar chart ─────────────────────────────────────────────────────────────
function BarChart({ data, valueKey, color = '#F59E0B' }: {
  data: Record<string, number | string>[]; valueKey: string; color?: string;
}) {
  const vals = data.map((d) => Number(d[valueKey]));
  const max = Math.max(...vals, 1);
  return (
    <div className="flex items-end gap-1 h-16">
      {data.map((d, i) => {
        const h = Math.max((Number(d[valueKey]) / max) * 100, 4);
        return (
          <div key={i} className="flex-1 flex flex-col items-center gap-1 group">
            <div className="relative flex-1 flex items-end w-full">
              <div
                className="w-full rounded-sm transition-all duration-300 group-hover:opacity-90"
                style={{ height: `${h}%`, background: color, opacity: 0.7 }}
              />
              {/* tooltip */}
              <div className="absolute -top-7 left-1/2 -translate-x-1/2 hidden group-hover:flex whitespace-nowrap rounded bg-zinc-800 px-1.5 py-0.5 text-[9px] text-white border border-white/10 z-10">
                {typeof d[valueKey] === 'number' && (d[valueKey] as number) >= 100
                  ? fmt(Number(d[valueKey]))
                  : d[valueKey]}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Line mini chart ────────────────────────────────────────────────────────────
function LineChart({ data, color = '#F59E0B' }: { data: number[]; color?: string }) {
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = max - min || 1;
  const w = 100;
  const h = 40;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - ((v - min) / range) * h;
    return `${x},${y}`;
  });
  const areaPath = `M${pts.join(' L')} L${w},${h} L0,${h} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-10" preserveAspectRatio="none">
      <defs>
        <linearGradient id={`lg-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#lg-${color.replace('#', '')})`} />
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth="1.5" />
    </svg>
  );
}

// ── Stat card ──────────────────────────────────────────────────────────────────
function StatCard({
  label, value, sub, trend, trendUp, children,
}: {
  label: string; value: string | number; sub?: string;
  trend?: string; trendUp?: boolean; children?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-white/6 bg-white/[0.025] p-5 flex flex-col gap-3 hover:border-white/10 transition-all duration-300">
      <p className="text-[10px] font-medium tracking-widest text-neutral-500 uppercase">{label}</p>
      <p className="text-3xl font-semibold text-white tracking-tight">{value}</p>
      <div className="flex items-center justify-between">
        {sub && <p className="text-xs text-neutral-500">{sub}</p>}
        {trend && (
          <span className={`inline-flex items-center gap-1 text-xs font-medium ${trendUp ? 'text-emerald-400' : 'text-red-400'}`}>
            {trendUp ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
            {trend}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

// ── Main Dashboard ─────────────────────────────────────────────────────────────
export default function AdminDashboard() {
  const router = useRouter();
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(new Date());

  // Clock
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/overview');
      if (res.status === 401) { router.push('/admin/login'); return; }
      if (!res.ok) { setError('Failed to load data'); return; }
      const d = await res.json();
      setData(d);
    } catch {
      setError('Network error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => { load(); }, [load]);

  const handleLogout = async () => {
    await fetch('/api/admin/auth/logout', { method: 'POST' });
    router.push('/admin/login');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 rounded-full border border-amber-400/20 border-t-amber-400/80 animate-spin" />
          <p className="text-xs text-neutral-600 tracking-widest uppercase">Loading</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="text-center">
          <p className="text-neutral-400 mb-4">{error}</p>
          <button onClick={() => load()} className="text-sm text-amber-300 hover:text-amber-200">Retry</button>
        </div>
      </div>
    );
  }

  const { overview, stripe, salesRepPerformance, techOpsTeam, submissionsChart, recentActivity, industryBreakdown } = data!;
  const revenueChart = stripe?.monthlyChart || [];
  const revenueValues = revenueChart.map((m) => m.revenue);
  const profitValues = revenueChart.map((m) => m.profit);

  const currentMonth = now.toLocaleString('en-US', { month: 'long', year: 'numeric' });

  return (
    <div className="min-h-screen bg-[#030303] text-white">
      {/* Ambient */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] rounded-full bg-amber-500/4 blur-[150px]" />
      </div>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 border-b border-white/5 bg-[#030303]/90 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-6 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-400/20 bg-amber-400/8">
              <Crown className="h-4 w-4 text-amber-300" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white tracking-tight">MG&CO Admin</p>
              <p className="text-[10px] text-neutral-600 tracking-wide">CEO Command Center</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <p className="hidden md:block text-xs text-neutral-600 font-mono">
              {now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </p>
            <button
              onClick={() => load(true)}
              disabled={refreshing}
              className="flex items-center gap-1.5 rounded-lg border border-white/8 bg-white/[0.03] px-3 py-1.5 text-xs text-neutral-400 hover:text-white hover:border-white/15 transition-all disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-lg border border-white/8 bg-white/[0.03] px-3 py-1.5 text-xs text-red-400 hover:text-red-300 hover:border-red-500/20 transition-all"
            >
              <LogOut className="h-3 w-3" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8 space-y-8">

        {/* ── Section label ─────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-semibold text-white tracking-tight">{currentMonth}</h2>
            <p className="text-xs text-neutral-500 mt-0.5">Live company overview — refreshes on demand</p>
          </div>
          <div className="hidden md:flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/8 px-3 py-1">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[10px] text-emerald-300 font-medium tracking-wide">Live</span>
          </div>
        </div>

        {/* ── Row 1: KPIs ───────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Revenue MTD"
            value={stripe ? fmt(stripe.revenueMtd) : '—'}
            sub="From Stripe"
          >
            {revenueValues.length > 1 && <LineChart data={revenueValues} color="#F59E0B" />}
          </StatCard>

          <StatCard
            label="My Profit MTD"
            value={stripe ? fmt(stripe.profitMtd) : '—'}
            sub="70% of revenue"
          >
            {profitValues.length > 1 && <LineChart data={profitValues} color="#A78BFA" />}
          </StatCard>

          <StatCard
            label="Active Clients"
            value={overview.activeClients}
            sub={`${overview.totalClients} total`}
          />

          <StatCard
            label="Conversion Rate"
            value={`${overview.conversionRate}%`}
            sub={`${overview.convertedSubmissions} / ${overview.totalSubmissions} leads`}
          />
        </div>

        {/* ── Row 2: Revenue Chart + Funnel ─────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Revenue area chart */}
          <div className="lg:col-span-2 rounded-2xl border border-white/6 bg-white/[0.025] p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <p className="text-xs text-neutral-500 tracking-widest uppercase">Revenue & Profit</p>
                <p className="text-lg font-semibold text-white mt-0.5">Last 12 months</p>
              </div>
              {stripe && (
                <p className="text-xs text-neutral-500">
                  Total: <span className="text-amber-300 font-medium">{fmt(stripe.totalRevenue)}</span>
                </p>
              )}
            </div>

            {revenueChart.length > 0 ? (
              <div className="space-y-3">
                {/* Chart bars */}
                <div className="flex items-end gap-1.5 h-40">
                  {revenueChart.map((pt, i) => {
                    const maxRev = Math.max(...revenueValues, 1);
                    const revH = Math.max((pt.revenue / maxRev) * 100, 3);
                    const profH = Math.max((pt.profit / maxRev) * 100, 3);
                    return (
                      <div key={i} className="flex-1 flex items-end gap-0.5 group relative">
                        {/* Revenue bar */}
                        <div
                          className="w-full rounded-t-sm opacity-60 transition-all group-hover:opacity-100"
                          style={{ height: `${revH}%`, background: '#F59E0B' }}
                        />
                        {/* Profit bar */}
                        <div
                          className="w-full rounded-t-sm opacity-80 transition-all group-hover:opacity-100"
                          style={{ height: `${profH}%`, background: '#8B5CF6' }}
                        />
                        {/* Tooltip */}
                        <div className="absolute -top-16 left-1/2 -translate-x-1/2 hidden group-hover:block z-10 min-w-[90px] rounded-lg bg-zinc-900 border border-white/10 p-2 text-[10px]">
                          <p className="text-neutral-400 mb-1">{pt.month}</p>
                          <p className="text-amber-300">Rev: {fmt(pt.revenue)}</p>
                          <p className="text-purple-300">Profit: {fmt(pt.profit)}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {/* X labels */}
                <div className="flex gap-1.5">
                  {revenueChart.map((pt, i) => (
                    <p key={i} className="flex-1 text-center text-[9px] text-neutral-600">{pt.month}</p>
                  ))}
                </div>
                {/* Legend */}
                <div className="flex gap-4 justify-end mt-2">
                  <div className="flex items-center gap-1.5 text-[10px] text-neutral-400">
                    <span className="w-2.5 h-2.5 rounded-sm bg-amber-400/70" />Revenue
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-neutral-400">
                    <span className="w-2.5 h-2.5 rounded-sm bg-purple-500/80" />My Profit
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center h-40 text-neutral-600 text-sm">
                {stripe === null ? 'Add STRIPE_SECRET_KEY to see revenue data' : 'No revenue data yet'}
              </div>
            )}
          </div>

          {/* Lead funnel */}
          <div className="rounded-2xl border border-white/6 bg-white/[0.025] p-6">
            <div className="mb-6">
              <p className="text-xs text-neutral-500 tracking-widest uppercase">Lead Funnel</p>
              <p className="text-lg font-semibold text-white mt-0.5">Submissions → Clients</p>
            </div>
            <div className="space-y-3">
              {submissionsChart.map((m, i) => {
                const rate = m.submitted > 0 ? Math.round((m.converted / m.submitted) * 100) : 0;
                return (
                  <div key={i} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-neutral-400">{m.month}</span>
                      <span className="text-neutral-500">{m.converted}/{m.submitted} · <span className="text-amber-300">{rate}%</span></span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-400/80 to-amber-400/40 transition-all"
                        style={{ width: `${Math.max(rate, 2)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              {submissionsChart.length === 0 && (
                <p className="text-center text-sm text-neutral-600 py-8">No submissions yet</p>
              )}
            </div>
          </div>
        </div>

        {/* ── Row 3: Sales Team ─────────────────────────────────────────────── */}
        <div className="rounded-2xl border border-white/6 bg-white/[0.025] overflow-hidden">
          <div className="px-6 py-5 border-b border-white/5 flex items-center justify-between">
            <div>
              <p className="text-xs text-neutral-500 tracking-widest uppercase">Sales Team</p>
              <p className="text-lg font-semibold text-white mt-0.5">
                {overview.activeSalesReps} active reps
              </p>
            </div>
            <TrendingUp className="h-5 w-5 text-neutral-700" />
          </div>

          {salesRepPerformance.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-neutral-600">No sales reps found</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/5">
                    {['Rep', 'Status', 'Submissions', 'Converted', 'Conv. Rate', 'Total Deals', 'Commission', 'Goal'].map((h) => (
                      <th key={h} className="px-6 py-3 text-left text-[10px] font-medium text-neutral-600 uppercase tracking-widest whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {salesRepPerformance.map((rep) => {
                    const goalPct = rep.monthly_goal > 0
                      ? Math.min(Math.round((rep.totalDeals / rep.monthly_goal) * 100), 100)
                      : 0;
                    return (
                      <tr key={rep.id} className="border-b border-white/4 hover:bg-white/[0.015] transition-colors">
                        <td className="px-6 py-4">
                          <p className="font-medium text-white">{rep.full_name || rep.email}</p>
                          <p className="text-[10px] text-neutral-600 mt-0.5">{rep.email}</p>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${STATUS_COLORS[rep.status] || STATUS_COLORS.inactive}`}>
                            {rep.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-neutral-300">{rep.submissionsCount}</td>
                        <td className="px-6 py-4 text-neutral-300">{rep.convertedCount}</td>
                        <td className="px-6 py-4">
                          <span className={`font-semibold ${rep.conversionRate >= 50 ? 'text-emerald-400' : rep.conversionRate >= 25 ? 'text-amber-400' : 'text-neutral-400'}`}>
                            {rep.conversionRate}%
                          </span>
                        </td>
                        <td className="px-6 py-4 text-amber-300 font-medium">{fmt(rep.totalDeals)}</td>
                        <td className="px-6 py-4">
                          <p className="text-neutral-300">{fmt(rep.totalCommission)}</p>
                          <p className="text-[10px] text-neutral-600 mt-0.5">{fmt(rep.paidCommission)} paid</p>
                        </td>
                        <td className="px-6 py-4 min-w-[120px]">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 bg-white/5 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full bg-amber-400/60"
                                style={{ width: `${goalPct}%` }}
                              />
                            </div>
                            <span className="text-[10px] text-neutral-500 w-8 text-right">{goalPct}%</span>
                          </div>
                          <p className="text-[9px] text-neutral-700 mt-0.5">of {fmt(rep.monthly_goal)}</p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── Row 4: TechOps + Industry + Activity ──────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* TechOps Team */}
          <div className="rounded-2xl border border-white/6 bg-white/[0.025] overflow-hidden">
            <div className="px-5 py-5 border-b border-white/5">
              <p className="text-xs text-neutral-500 tracking-widest uppercase">TechOps Team</p>
              <p className="text-lg font-semibold text-white mt-0.5">{overview.techOpsCount} engineers</p>
            </div>
            <div className="divide-y divide-white/4">
              {techOpsTeam.length === 0 ? (
                <p className="px-5 py-8 text-sm text-center text-neutral-600">
                  Set TECHOPS_EMAILS in env
                </p>
              ) : techOpsTeam.map((member) => (
                <div key={member.id} className="px-5 py-4 flex items-center justify-between hover:bg-white/[0.015] transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
                      <span className="text-xs font-bold text-blue-300">{member.name.charAt(0)}</span>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">{member.name}</p>
                      <p className="text-[10px] text-neutral-600">{member.email}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-neutral-300">{member.activeClients}</p>
                    <p className="text-[9px] text-neutral-600">clients</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Industry breakdown */}
          <div className="rounded-2xl border border-white/6 bg-white/[0.025] p-5">
            <div className="mb-5">
              <p className="text-xs text-neutral-500 tracking-widest uppercase">Clients by Industry</p>
              <p className="text-lg font-semibold text-white mt-0.5">Vertical mix</p>
            </div>
            {industryBreakdown.length === 0 ? (
              <p className="text-sm text-center text-neutral-600 py-8">No data yet</p>
            ) : (
              <div className="space-y-3">
                {industryBreakdown.map((ind) => {
                  const pct = overview.totalClients > 0
                    ? Math.round((ind.count / overview.totalClients) * 100)
                    : 0;
                  return (
                    <div key={ind.name} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-neutral-300 capitalize">{ind.name}</span>
                        <span className="text-neutral-500">{ind.count} · {pct}%</span>
                      </div>
                      <div className="h-1 rounded-full bg-white/5 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-400/50"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent Activity */}
          <div className="rounded-2xl border border-white/6 bg-white/[0.025] overflow-hidden">
            <div className="px-5 py-5 border-b border-white/5">
              <p className="text-xs text-neutral-500 tracking-widest uppercase">Recent Activity</p>
              <p className="text-lg font-semibold text-white mt-0.5">Latest submissions</p>
            </div>
            <div className="divide-y divide-white/4 max-h-72 overflow-y-auto">
              {recentActivity.length === 0 ? (
                <p className="px-5 py-8 text-sm text-center text-neutral-600">No activity yet</p>
              ) : recentActivity.map((item) => (
                <div key={item.id} className="px-5 py-3.5 hover:bg-white/[0.015] transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white truncate">{item.businessName}</p>
                      <p className="text-[10px] text-neutral-600 mt-0.5">
                        {item.repName ? `via ${item.repName}` : 'Direct'} · {item.industry || 'Unknown'}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className={`inline-flex rounded-full border px-2 py-0.5 text-[9px] font-medium ${STATUS_COLORS[item.status] || STATUS_COLORS.pending}`}>
                        {item.status}
                      </span>
                      <span className="text-[9px] text-neutral-700">{timeAgo(item.createdAt)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Row 5: Quick stats footer ──────────────────────────────────────── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { icon: Target, label: 'Pending Review', value: overview.pendingSubmissions, color: 'text-amber-300' },
            { icon: Users, label: 'Total Submissions', value: overview.totalSubmissions, color: 'text-blue-300' },
            { icon: Building2, label: 'Total Clients', value: overview.totalClients, color: 'text-emerald-300' },
            { icon: Zap, label: 'Sales Reps', value: overview.totalSalesReps, color: 'text-purple-300' },
          ].map(({ icon: Icon, label, value, color }) => (
            <div key={label} className="rounded-2xl border border-white/6 bg-white/[0.025] px-5 py-4 flex items-center gap-3 hover:border-white/10 transition-all">
              <Icon className={`h-5 w-5 ${color} shrink-0`} />
              <div>
                <p className="text-lg font-semibold text-white">{value}</p>
                <p className="text-[10px] text-neutral-500">{label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Footer note */}
        <p className="text-center text-[10px] text-neutral-700 pb-4 tracking-widest uppercase">
          MG&CO Admin Portal · CEO Access Only · {now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
        </p>
      </main>
    </div>
  );
}
