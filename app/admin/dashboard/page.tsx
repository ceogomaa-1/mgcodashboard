'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  RefreshCw, LogOut, Crown, TrendingUp, Users,
  Building2, Target, ChevronRight, Zap, Activity,
} from 'lucide-react';

// ── Types ────────────────────────────────────────────────────────────────────
type MonthPoint = { month: string; year: string; revenue: number; profit: number };
type SalesRep = {
  id: string; full_name: string; email: string; status: string;
  commission_rate: number; monthly_goal: number; submissionsCount: number;
  convertedCount: number; conversionRate: number; totalDeals: number;
  totalCommission: number; paidCommission: number;
};
type TechOpsMember = {
  id: string; full_name: string; email: string; role: string;
  status: string; joined_at: string;
};
type ActivityItem = {
  id: string; businessName: string; status: string;
  repName: string; industry: string; createdAt: string;
};
type Data = {
  overview: {
    totalClients: number; activeClients: number; totalSalesReps: number;
    activeSalesReps: number; techOpsCount: number; activeTechOps: number;
    pendingSubmissions: number; convertedSubmissions: number;
    totalSubmissions: number; conversionRate: number;
  };
  stripe: { totalRevenue: number; revenueMtd: number; profitMtd: number; monthlyChart: MonthPoint[] } | null;
  salesRepPerformance: SalesRep[];
  techOpsTeam: TechOpsMember[];
  submissionsChart: { month: string; submitted: number; converted: number }[];
  recentActivity: ActivityItem[];
  industryBreakdown: { name: string; count: number }[];
};

// ── Formatters ───────────────────────────────────────────────────────────────
function fmt(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}
function timeAgo(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (d === 0) return 'Today';
  if (d === 1) return 'Yesterday';
  return `${d}d ago`;
}
const STATUS: Record<string, string> = {
  pending: 'bg-amber-400/10 text-amber-300 border-amber-400/20',
  reviewing: 'bg-sky-400/10 text-sky-300 border-sky-400/20',
  approved: 'bg-emerald-400/10 text-emerald-300 border-emerald-400/20',
  rejected: 'bg-red-400/10 text-red-300 border-red-400/20',
  converted: 'bg-violet-400/10 text-violet-300 border-violet-400/20',
  active: 'bg-emerald-400/10 text-emerald-300 border-emerald-400/20',
  inactive: 'bg-zinc-400/10 text-zinc-400 border-zinc-400/20',
};

// ── Animated counter ─────────────────────────────────────────────────────────
function useCountUp(target: number, duration = 1200) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!target) { setVal(0); return; }
    const start = Date.now();
    const tick = () => {
      const t = Math.min((Date.now() - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 4);
      setVal(Math.floor(target * eased));
      if (t < 1) requestAnimationFrame(tick);
      else setVal(target);
    };
    requestAnimationFrame(tick);
  }, [target, duration]);
  return val;
}

// ── Smooth SVG area chart ────────────────────────────────────────────────────
function AreaChart({ data, revenueColor = '#F59E0B', profitColor = '#8B5CF6' }: {
  data: MonthPoint[]; revenueColor?: string; profitColor?: string;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; pt: MonthPoint } | null>(null);
  const W = 800; const H = 160; const pad = { t: 10, b: 28, l: 0, r: 0 };
  const maxVal = Math.max(...data.map(d => d.revenue), 1);

  const xPos = (i: number) => pad.l + (i / (data.length - 1)) * (W - pad.l - pad.r);
  const yPos = (v: number) => pad.t + (1 - v / maxVal) * (H - pad.t - pad.b);

  function smoothPath(pts: [number, number][]) {
    if (pts.length < 2) return '';
    let d = `M ${pts[0][0]},${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const cp1x = (pts[i - 1][0] + pts[i][0]) / 2;
      d += ` C ${cp1x},${pts[i - 1][1]} ${cp1x},${pts[i][1]} ${pts[i][0]},${pts[i][1]}`;
    }
    return d;
  }

  const revPts: [number, number][] = data.map((d, i) => [xPos(i), yPos(d.revenue)]);
  const profPts: [number, number][] = data.map((d, i) => [xPos(i), yPos(d.profit)]);
  const revLine = smoothPath(revPts);
  const profLine = smoothPath(profPts);
  const revArea = revLine + ` L ${xPos(data.length - 1)},${H - pad.b} L ${xPos(0)},${H - pad.b} Z`;
  const profArea = profLine + ` L ${xPos(data.length - 1)},${H - pad.b} L ${xPos(0)},${H - pad.b} Z`;

  return (
    <div className="relative w-full select-none">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        preserveAspectRatio="none"
        onMouseMove={(e) => {
          const rect = svgRef.current!.getBoundingClientRect();
          const mx = ((e.clientX - rect.left) / rect.width) * W;
          const idx = Math.round((mx / W) * (data.length - 1));
          const clampedIdx = Math.max(0, Math.min(data.length - 1, idx));
          setTooltip({ x: e.clientX - rect.left, y: e.clientY - rect.top, pt: data[clampedIdx] });
        }}
        onMouseLeave={() => setTooltip(null)}
      >
        <defs>
          <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={revenueColor} stopOpacity="0.25" />
            <stop offset="100%" stopColor={revenueColor} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="profGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={profitColor} stopOpacity="0.2" />
            <stop offset="100%" stopColor={profitColor} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Grid lines */}
        {[0.25, 0.5, 0.75].map((t) => (
          <line key={t} x1={0} y1={yPos(maxVal * t)} x2={W} y2={yPos(maxVal * t)}
            stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
        ))}

        {/* Areas */}
        <path d={revArea} fill="url(#revGrad)" />
        <path d={profArea} fill="url(#profGrad)" />

        {/* Lines */}
        <motion.path
          d={revLine}
          fill="none"
          stroke={revenueColor}
          strokeWidth="2"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.2, ease: 'easeInOut' }}
        />
        <motion.path
          d={profLine}
          fill="none"
          stroke={profitColor}
          strokeWidth="2"
          strokeDasharray="5 3"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.4, ease: 'easeInOut', delay: 0.1 }}
        />

        {/* X axis labels */}
        {data.map((d, i) => (
          <text key={i} x={xPos(i)} y={H - 4} textAnchor="middle"
            className="fill-zinc-600 text-[9px]" fontSize="9" fontFamily="inherit">
            {d.month}
          </text>
        ))}

        {/* Hover dot */}
        {tooltip && (() => {
          const idx = Math.round((tooltip.x / (svgRef.current?.getBoundingClientRect().width || 1)) * (data.length - 1));
          const ci = Math.max(0, Math.min(data.length - 1, idx));
          return (
            <>
              <line x1={xPos(ci)} y1={pad.t} x2={xPos(ci)} y2={H - pad.b}
                stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
              <circle cx={xPos(ci)} cy={yPos(data[ci].revenue)} r="4"
                fill={revenueColor} stroke="#000" strokeWidth="2" />
              <circle cx={xPos(ci)} cy={yPos(data[ci].profit)} r="4"
                fill={profitColor} stroke="#000" strokeWidth="2" />
            </>
          );
        })()}
      </svg>

      {/* Tooltip */}
      <AnimatePresence>
        {tooltip && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute top-0 left-0 z-20"
            style={{ transform: `translate(${Math.min(tooltip.x + 12, window.innerWidth - 180)}px, 4px)` }}
          >
            <div className="rounded-xl border border-white/10 bg-zinc-900/95 backdrop-blur px-3.5 py-2.5 text-xs shadow-xl">
              <p className="text-zinc-400 mb-1.5 font-medium">{tooltip.pt.month} '{tooltip.pt.year}</p>
              <p className="text-amber-300">Rev: {fmt(tooltip.pt.revenue)}</p>
              <p className="text-violet-300">Profit: {fmt(tooltip.pt.profit)}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Glowing KPI card ─────────────────────────────────────────────────────────
function GlowCard({
  label, rawValue, display, sub, color, icon: Icon, delay = 0,
}: {
  label: string; rawValue: number; display: string; sub?: string;
  color: string; icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>; delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="group relative overflow-hidden rounded-2xl border border-white/6 bg-white/[0.025] p-5 hover:border-white/12 transition-all duration-500"
    >
      {/* Moving halo */}
      <motion.div
        className="pointer-events-none absolute w-32 h-32 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"
        style={{ background: color }}
        animate={{ x: ['-40%', '140%', '140%', '-40%'], y: ['-40%', '-40%', '140%', '-40%'] }}
        transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}
      />
      <div className="relative z-10">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[10px] font-medium tracking-widest text-zinc-500 uppercase">{label}</p>
          <div className="rounded-lg p-1.5" style={{ background: `${color}20` }}>
            <Icon className="h-3.5 w-3.5" style={{ color } as React.CSSProperties} />
          </div>
        </div>
        <p className="text-3xl font-bold text-white tracking-tight mb-1">{display}</p>
        {sub && <p className="text-xs text-zinc-600">{sub}</p>}
      </div>
    </motion.div>
  );
}

// ── Main ─────────────────────────────────────────────────────────────────────
export default function AdminDashboard() {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch('/api/admin/overview');
      if (res.status === 401) { router.push('/admin/login'); return; }
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => { load(); }, [load]);

  const revenueCount = useCountUp(data?.stripe?.revenueMtd ?? 0);
  const profitCount = useCountUp(data?.stripe?.profitMtd ?? 0);

  const logout = async () => {
    await fetch('/api/admin/auth/logout', { method: 'POST' });
    router.push('/admin/login');
  };

  if (loading) return (
    <div className="min-h-screen bg-black flex items-center justify-center">
      <div className="flex flex-col items-center gap-5">
        <div className="relative h-14 w-14">
          <div className="absolute inset-0 rounded-full border border-amber-400/20 border-t-amber-400 animate-spin" />
          <div className="absolute inset-3 rounded-full border border-amber-400/10 border-b-amber-400/40 animate-spin" style={{ animationDuration: '1.5s', animationDirection: 'reverse' }} />
          <Crown className="absolute inset-0 m-auto h-5 w-5 text-amber-400/60" />
        </div>
        <p className="text-xs text-zinc-600 tracking-[0.3em] uppercase">Loading</p>
      </div>
    </div>
  );

  if (!data) return (
    <div className="min-h-screen bg-black flex items-center justify-center">
      <div className="text-center space-y-3">
        <p className="text-zinc-400">Failed to load dashboard</p>
        <button onClick={() => load()} className="text-sm text-amber-300 hover:text-amber-200">Retry</button>
      </div>
    </div>
  );

  const { overview, stripe, salesRepPerformance, techOpsTeam, submissionsChart, recentActivity, industryBreakdown } = data;

  const greeting = (() => {
    const h = now.getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  })();

  return (
    <div className="min-h-screen bg-[#050505] text-white">
      {/* ── Fixed ambient bg ───────────────────────────────────────────────── */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-64 left-1/2 -translate-x-1/2 w-[900px] h-[600px] rounded-full bg-amber-500/4 blur-[160px]" />
        <div className="absolute top-1/2 -right-64 w-[500px] h-[500px] rounded-full bg-violet-500/3 blur-[120px]" />
        <div className="absolute bottom-0 -left-64 w-[500px] h-[500px] rounded-full bg-sky-500/3 blur-[120px]" />
      </div>

      {/* ── Sticky header ──────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 border-b border-white/5 bg-[#050505]/80 backdrop-blur-2xl">
        <div className="mx-auto max-w-7xl px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-amber-400/25 bg-amber-400/8 shadow-[0_0_20px_rgba(251,191,36,0.15)]">
              <Crown className="h-4 w-4 text-amber-300" />
            </div>
            <div className="hidden sm:block">
              <p className="text-sm font-semibold text-white">MG&CO</p>
              <p className="text-[10px] text-zinc-600">CEO Command Center</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Live badge */}
            <div className="hidden md:flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/8 px-2.5 py-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[10px] text-emerald-300 font-medium tracking-wide">Live</span>
            </div>
            <p className="hidden lg:block font-mono text-xs text-zinc-600">
              {now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </p>
            <button
              onClick={() => load(true)}
              disabled={refreshing}
              className="flex items-center gap-1.5 rounded-lg border border-white/8 bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-400 hover:text-white transition-all disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:block">Refresh</span>
            </button>
            <button
              onClick={logout}
              className="flex items-center gap-1.5 rounded-lg border border-red-500/15 bg-red-500/5 px-3 py-1.5 text-xs text-red-400 hover:text-red-300 hover:border-red-500/25 transition-all"
            >
              <LogOut className="h-3 w-3" />
              <span className="hidden sm:block">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-10 space-y-10">

        {/* ── Hero ───────────────────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="relative overflow-hidden rounded-3xl border border-white/6 bg-white/[0.02] p-8 md:p-12"
        >
          {/* Animated orb behind the number */}
          <motion.div
            className="pointer-events-none absolute right-0 top-0 w-[500px] h-[300px] rounded-full bg-amber-500/8 blur-[100px]"
            animate={{ x: ['0%', '20%', '0%'], y: ['-20%', '10%', '-20%'] }}
            transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
          />
          <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-8">
            <div>
              <p className="text-xs text-zinc-500 mb-2 tracking-widest uppercase">
                {greeting} · {now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
              </p>
              <div className="flex items-baseline gap-3 flex-wrap">
                <h1
                  className="text-5xl md:text-7xl font-black tracking-tighter bg-gradient-to-r from-white via-amber-100 to-amber-400 bg-clip-text text-transparent"
                >
                  {stripe ? fmt(revenueCount) : '—'}
                </h1>
                <span className="text-zinc-500 text-lg font-medium">revenue this month</span>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <span className="text-zinc-500 text-sm">Your profit:</span>
                <span className="text-2xl font-bold text-violet-300">
                  {stripe ? fmt(profitCount) : '—'}
                </span>
                <span className="rounded-full border border-violet-400/20 bg-violet-400/10 px-2 py-0.5 text-[10px] text-violet-300 font-medium">70%</span>
              </div>
              {!stripe && (
                <p className="mt-2 text-xs text-zinc-600">Connect Stripe to see live revenue</p>
              )}
            </div>

            {/* Right: key numbers */}
            <div className="flex gap-6 md:gap-10 shrink-0">
              {[
                { label: 'Total Revenue', value: stripe ? fmt(stripe.totalRevenue) : '—', color: 'text-amber-300' },
                { label: 'Active Clients', value: overview.activeClients, color: 'text-emerald-300' },
                { label: 'Conv. Rate', value: `${overview.conversionRate}%`, color: 'text-sky-300' },
              ].map(({ label, value, color }) => (
                <div key={label} className="text-center">
                  <p className={`text-2xl font-bold ${color}`}>{value}</p>
                  <p className="text-[10px] text-zinc-600 mt-0.5 uppercase tracking-wider">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        {/* ── KPI cards ──────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <GlowCard label="Revenue MTD" rawValue={stripe?.revenueMtd ?? 0}
            display={stripe ? fmt(stripe.revenueMtd) : '—'}
            sub="From Stripe payments" color="#F59E0B" icon={TrendingUp} delay={0} />
          <GlowCard label="My Profit MTD" rawValue={stripe?.profitMtd ?? 0}
            display={stripe ? fmt(stripe.profitMtd) : '—'}
            sub="Your 70% cut" color="#8B5CF6" icon={Zap} delay={0.08} />
          <GlowCard label="Active Clients" rawValue={overview.activeClients}
            display={String(overview.activeClients)}
            sub={`${overview.totalClients} total`} color="#06B6D4" icon={Building2} delay={0.16} />
          <GlowCard label="Sales Reps" rawValue={overview.activeSalesReps}
            display={String(overview.activeSalesReps)}
            sub={`${overview.totalSalesReps} total`} color="#10B981" icon={Users} delay={0.24} />
        </div>

        {/* ── Revenue chart + Funnel ──────────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

          {/* Area chart */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.6 }}
            className="lg:col-span-2 rounded-2xl border border-white/6 bg-white/[0.02] p-6 overflow-hidden"
          >
            <div className="flex items-start justify-between mb-6">
              <div>
                <p className="text-xs text-zinc-500 tracking-widest uppercase mb-0.5">12-Month Overview</p>
                <p className="text-lg font-semibold text-white">Revenue vs Profit</p>
              </div>
              <div className="flex items-center gap-4 text-[10px] text-zinc-500">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-amber-400 rounded-full inline-block" />Revenue
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-violet-400 rounded-full inline-block border-dashed" style={{borderTop: '2px dashed #8B5CF6', background: 'transparent'}} />Profit
                </span>
              </div>
            </div>
            {stripe && stripe.monthlyChart.length > 1 ? (
              <AreaChart data={stripe.monthlyChart} />
            ) : (
              <div className="flex items-center justify-center h-40">
                <div className="text-center">
                  <Activity className="h-8 w-8 text-zinc-700 mx-auto mb-2" />
                  <p className="text-sm text-zinc-600">
                    {!stripe ? 'STRIPE_SECRET_KEY not configured' : 'No revenue data yet'}
                  </p>
                </div>
              </div>
            )}
          </motion.div>

          {/* Lead Funnel */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35, duration: 0.6 }}
            className="rounded-2xl border border-white/6 bg-white/[0.02] p-6"
          >
            <p className="text-xs text-zinc-500 tracking-widest uppercase mb-0.5">Lead Funnel</p>
            <p className="text-lg font-semibold text-white mb-6">Last 6 months</p>
            <div className="space-y-4">
              {submissionsChart.map((m, i) => {
                const rate = m.submitted > 0 ? Math.round((m.converted / m.submitted) * 100) : 0;
                return (
                  <div key={i}>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-zinc-400 font-medium">{m.month}</span>
                      <span className="text-zinc-600">
                        {m.converted}/{m.submitted} <span className="text-amber-300/80">· {rate}%</span>
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/4 overflow-hidden">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-400/40"
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(rate, 2)}%` }}
                        transition={{ delay: 0.5 + i * 0.08, duration: 0.7, ease: 'easeOut' }}
                      />
                    </div>
                  </div>
                );
              })}
              {submissionsChart.length === 0 && (
                <p className="text-sm text-zinc-600 text-center py-6">No submissions yet</p>
              )}
            </div>
            {/* Summary */}
            <div className="mt-6 pt-5 border-t border-white/5 grid grid-cols-2 gap-3">
              <div>
                <p className="text-lg font-bold text-white">{overview.totalSubmissions}</p>
                <p className="text-[10px] text-zinc-600 uppercase tracking-wide">Total leads</p>
              </div>
              <div>
                <p className="text-lg font-bold text-emerald-300">{overview.conversionRate}%</p>
                <p className="text-[10px] text-zinc-600 uppercase tracking-wide">Overall conv.</p>
              </div>
            </div>
          </motion.div>
        </div>

        {/* ── Sales team table ────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.6 }}
          className="rounded-2xl border border-white/6 bg-white/[0.02] overflow-hidden"
        >
          <div className="px-6 py-5 border-b border-white/5 flex items-center justify-between">
            <div>
              <p className="text-xs text-zinc-500 tracking-widest uppercase mb-0.5">Sales Team</p>
              <p className="text-lg font-semibold text-white">{overview.activeSalesReps} active reps</p>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
              <TrendingUp className="h-3.5 w-3.5" />
              Performance
            </div>
          </div>

          {salesRepPerformance.length === 0 ? (
            <div className="py-16 text-center">
              <Users className="h-8 w-8 text-zinc-700 mx-auto mb-2" />
              <p className="text-sm text-zinc-600">No sales reps yet</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/4">
                    {['Rep', 'Status', 'Leads', 'Converted', 'Conv. Rate', 'Deals', 'Commission', 'Monthly Goal'].map(h => (
                      <th key={h} className="px-5 py-3 text-left text-[10px] text-zinc-600 uppercase tracking-widest font-medium whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {salesRepPerformance.map((rep, i) => {
                    const goalPct = rep.monthly_goal > 0
                      ? Math.min(Math.round((rep.totalDeals / rep.monthly_goal) * 100), 100) : 0;
                    const initial = (rep.full_name || rep.email).charAt(0).toUpperCase();
                    return (
                      <motion.tr
                        key={rep.id}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.5 + i * 0.05 }}
                        className="border-b border-white/4 hover:bg-white/[0.02] transition-colors"
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-zinc-700 to-zinc-800 border border-white/8 flex items-center justify-center shrink-0">
                              <span className="text-xs font-bold text-zinc-300">{initial}</span>
                            </div>
                            <div>
                              <p className="font-medium text-white text-sm">{rep.full_name || 'Unnamed'}</p>
                              <p className="text-[10px] text-zinc-600">{rep.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${STATUS[rep.status] || STATUS.inactive}`}>
                            {rep.status}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-zinc-300">{rep.submissionsCount}</td>
                        <td className="px-5 py-4 text-zinc-300">{rep.convertedCount}</td>
                        <td className="px-5 py-4">
                          <span className={`font-bold text-sm ${rep.conversionRate >= 50 ? 'text-emerald-400' : rep.conversionRate >= 25 ? 'text-amber-400' : 'text-zinc-500'}`}>
                            {rep.conversionRate}%
                          </span>
                        </td>
                        <td className="px-5 py-4 text-amber-300 font-semibold">{fmt(rep.totalDeals)}</td>
                        <td className="px-5 py-4">
                          <p className="text-zinc-300">{fmt(rep.totalCommission)}</p>
                          <p className="text-[10px] text-zinc-600 mt-0.5">{fmt(rep.paidCommission)} paid</p>
                        </td>
                        <td className="px-5 py-4 min-w-[130px]">
                          <div className="flex items-center gap-2 mb-0.5">
                            <div className="flex-1 h-1.5 rounded-full bg-white/5 overflow-hidden">
                              <motion.div
                                className="h-full rounded-full bg-amber-400/70"
                                initial={{ width: 0 }}
                                animate={{ width: `${goalPct}%` }}
                                transition={{ delay: 0.6 + i * 0.05, duration: 0.7, ease: 'easeOut' }}
                              />
                            </div>
                            <span className="text-[10px] text-zinc-600 w-7 text-right">{goalPct}%</span>
                          </div>
                          <p className="text-[9px] text-zinc-700">of {fmt(rep.monthly_goal)}</p>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </motion.div>

        {/* ── TechOps + Industry + Activity ──────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

          {/* TechOps */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.45, duration: 0.6 }}
            className="rounded-2xl border border-white/6 bg-white/[0.02] overflow-hidden"
          >
            <div className="px-5 py-5 border-b border-white/5">
              <p className="text-xs text-zinc-500 tracking-widest uppercase mb-0.5">TechOps Team</p>
              <p className="text-lg font-semibold text-white">{overview.activeTechOps} active engineers</p>
            </div>
            <div className="divide-y divide-white/4">
              {techOpsTeam.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm text-zinc-600 mb-1">No members yet</p>
                  <p className="text-[10px] text-zinc-700">Run <code className="text-zinc-500">techops_members.sql</code> in Supabase,<br />then add members from your dashboard</p>
                </div>
              ) : techOpsTeam.map((m, i) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.55 + i * 0.06 }}
                  className="px-5 py-3.5 flex items-center gap-3 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-sky-500/20 to-blue-600/20 border border-sky-500/20 flex items-center justify-center shrink-0">
                    <span className="text-xs font-bold text-sky-300">
                      {m.full_name.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white truncate">{m.full_name}</p>
                    <p className="text-[10px] text-zinc-600 truncate">{m.role}</p>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-medium ${STATUS[m.status]}`}>
                    {m.status}
                  </span>
                </motion.div>
              ))}
            </div>
          </motion.div>

          {/* Industry breakdown */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.6 }}
            className="rounded-2xl border border-white/6 bg-white/[0.02] p-5"
          >
            <p className="text-xs text-zinc-500 tracking-widest uppercase mb-0.5">Clients by Industry</p>
            <p className="text-lg font-semibold text-white mb-6">Vertical mix</p>
            {industryBreakdown.length === 0 ? (
              <p className="text-sm text-zinc-600 text-center py-8">No clients yet</p>
            ) : (
              <div className="space-y-4">
                {industryBreakdown.map((ind, i) => {
                  const pct = overview.totalClients > 0
                    ? Math.round((ind.count / overview.totalClients) * 100) : 0;
                  const colors = ['#F59E0B', '#06B6D4', '#8B5CF6', '#10B981', '#F97316', '#EC4899'];
                  return (
                    <div key={ind.name}>
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-zinc-300 capitalize font-medium">{ind.name}</span>
                        <span className="text-zinc-600">{ind.count} · {pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/4 overflow-hidden">
                        <motion.div
                          className="h-full rounded-full"
                          style={{ background: colors[i % colors.length] + 'aa' }}
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.max(pct, 2)}%` }}
                          transition={{ delay: 0.6 + i * 0.07, duration: 0.7, ease: 'easeOut' }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>

          {/* Recent activity */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.55, duration: 0.6 }}
            className="rounded-2xl border border-white/6 bg-white/[0.02] overflow-hidden"
          >
            <div className="px-5 py-5 border-b border-white/5">
              <p className="text-xs text-zinc-500 tracking-widest uppercase mb-0.5">Activity</p>
              <p className="text-lg font-semibold text-white">Latest submissions</p>
            </div>
            <div className="divide-y divide-white/4 max-h-72 overflow-y-auto">
              {recentActivity.length === 0 ? (
                <p className="py-10 text-sm text-zinc-600 text-center">No activity yet</p>
              ) : recentActivity.map((item, i) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.65 + i * 0.04 }}
                  className="px-5 py-3.5 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white truncate">{item.businessName}</p>
                      <p className="text-[10px] text-zinc-600 mt-0.5 truncate">
                        {item.repName ? `via ${item.repName}` : 'Direct'} · {item.industry || 'Unknown'}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className={`rounded-full border px-2 py-0.5 text-[9px] font-medium ${STATUS[item.status] || STATUS.pending}`}>
                        {item.status}
                      </span>
                      <span className="text-[9px] text-zinc-700">{timeAgo(item.createdAt)}</span>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>

        {/* ── Bottom quick-stats ──────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6, duration: 0.5 }}
          className="grid grid-cols-2 md:grid-cols-4 gap-4"
        >
          {[
            { label: 'Pending Review', value: overview.pendingSubmissions, icon: Target, color: '#F59E0B' },
            { label: 'Total Submissions', value: overview.totalSubmissions, icon: Activity, color: '#06B6D4' },
            { label: 'Total Clients', value: overview.totalClients, icon: Building2, color: '#10B981' },
            { label: 'TechOps Engineers', value: overview.techOpsCount, icon: Zap, color: '#8B5CF6' },
          ].map(({ label, value, icon: Icon, color }, i) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.65 + i * 0.05 }}
              className="group rounded-2xl border border-white/6 bg-white/[0.02] px-5 py-4 flex items-center gap-4 hover:border-white/10 transition-all duration-300 cursor-default"
            >
              <div className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border"
                style={{ background: color + '14', borderColor: color + '30' }}>
                <Icon className="h-5 w-5" style={{ color }} />
              </div>
              <div>
                <p className="text-2xl font-bold text-white leading-none">{value}</p>
                <p className="text-[10px] text-zinc-600 mt-1 uppercase tracking-wider">{label}</p>
              </div>
            </motion.div>
          ))}
        </motion.div>

        {/* Footer */}
        <p className="pb-4 text-center text-[10px] text-zinc-800 tracking-widest uppercase">
          MG&CO Admin · CEO Access Only · {now.getFullYear()}
        </p>
      </main>
    </div>
  );
}
