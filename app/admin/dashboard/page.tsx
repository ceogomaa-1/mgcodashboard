'use client';

import Image from 'next/image';
import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  RefreshCw, LogOut, Crown, TrendingUp, Users,
  Building2, Target, Zap, Activity, ShieldCheck, AlertTriangle, Sparkles,
  BarChart3,
} from 'lucide-react';

// ── Types ────────────────────────────────────────────────────────────────────
type MonthPoint = { month: string; year: string; revenue: number; profit: number };
type SalesRep = {
  id: string; full_name: string; email: string; status: string;
  created_at: string;
  commission_rate: number; monthly_goal: number; submissionsCount: number;
  convertedCount: number; conversionRate: number; totalDeals: number;
  totalCommission: number; paidCommission: number;
};
type TechOpsMember = {
  id: string; full_name: string; email: string; role: string;
  status: string; joined_at: string; source: 'directory' | 'auth' | 'env';
};
type TechOpsPerformance = TechOpsMember & {
  reportsUploaded: number;
  managedClients: number;
  agentsCreated: number;
  activeAgents: number;
  bookedCalls: number;
  performanceScore: number;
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
  stripeStatus: {
    ok: boolean;
    reason: 'ok' | 'missing' | 'invalid_key' | 'request_failed';
    message: string;
  };
  salesRepPerformance: SalesRep[];
  techOpsTeam: TechOpsMember[];
  techOpsPerformance: TechOpsPerformance[];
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
function formatShortDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
function techOpsSourceLabel(source: TechOpsMember['source']) {
  if (source === 'directory') return 'Directory';
  if (source === 'auth') return 'Auth';
  return 'Allowlist';
}
function initials(name: string, fallback: string) {
  const base = (name || fallback).trim();
  const parts = base.split(/\s+/).filter(Boolean).slice(0, 2);
  if (parts.length === 0) return '?';
  return parts.map((part) => part.charAt(0).toUpperCase()).join('');
}
function formatJoinedDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
function genSalesId(uuid: string | null): string {
  if (!uuid) return 'SALES-0000';
  const hex = uuid.replace(/-/g, '').slice(0, 8);
  const num = parseInt(hex, 16) % 10000;
  return `SALES-${String(num).padStart(4, '0')}`;
}
function genTechopsId(uuid: string | null): string {
  if (!uuid) return 'TCHOPS-0000';
  const hex = uuid.replace(/-/g, '').slice(0, 8);
  const num = parseInt(hex, 16) % 10000;
  return `TCHOPS-${String(num).padStart(4, '0')}`;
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

// ── Display helpers ──────────────────────────────────────────────────────────
function useCountUp(target: number) {
  return target;
}

// ── Smooth SVG area chart ────────────────────────────────────────────────────
function AreaChart({ data, revenueColor = '#F59E0B', profitColor = '#8B5CF6' }: {
  data: MonthPoint[]; revenueColor?: string; profitColor?: string;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; pt: MonthPoint; index: number } | null>(null);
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
          setTooltip({ x: e.clientX - rect.left, y: e.clientY - rect.top, pt: data[clampedIdx], index: clampedIdx });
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
        {tooltip && (
          <>
            <line x1={xPos(tooltip.index)} y1={pad.t} x2={xPos(tooltip.index)} y2={H - pad.b}
              stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
            <circle cx={xPos(tooltip.index)} cy={yPos(data[tooltip.index].revenue)} r="4"
              fill={revenueColor} stroke="#000" strokeWidth="2" />
            <circle cx={xPos(tooltip.index)} cy={yPos(data[tooltip.index].profit)} r="4"
              fill={profitColor} stroke="#000" strokeWidth="2" />
          </>
        )}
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
              <p className="text-zinc-400 mb-1.5 font-medium">{tooltip.pt.month} &rsquo;{tooltip.pt.year}</p>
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
  label, display, sub, color, icon: Icon, delay = 0,
}: {
  label: string; display: string; sub?: string;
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

function CrmMetricCard({
  label, value, note, tone = 'zinc',
}: {
  label: string; value: string; note: string; tone?: 'zinc' | 'amber' | 'cyan' | 'emerald' | 'violet';
}) {
  const toneClass = {
    zinc: 'text-white',
    amber: 'text-amber-200',
    cyan: 'text-cyan-200',
    emerald: 'text-emerald-200',
    violet: 'text-violet-200',
  }[tone];

  return (
    <div className="rounded-[1.35rem] border border-white/8 bg-white/[0.035] px-4 py-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
      <p className="text-[10px] uppercase tracking-[0.22em] text-zinc-500">{label}</p>
      <p className={`mt-3 text-2xl font-semibold ${toneClass}`}>{value}</p>
      <p className="mt-1 text-sm text-zinc-500">{note}</p>
    </div>
  );
}

function CrmSection({
  icon: Icon, title, eyebrow, description, action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  eyebrow: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5 rounded-[1.8rem] border border-white/10 bg-[linear-gradient(145deg,rgba(255,255,255,0.08),rgba(255,255,255,0.03))] p-6 shadow-[0_18px_50px_rgba(0,0,0,0.24)] lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-3xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-[10px] uppercase tracking-[0.24em] text-zinc-400">
          <Icon className="h-3.5 w-3.5" />
          {eyebrow}
        </div>
        <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white md:text-4xl">{title}</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-zinc-400">{description}</p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

function CrmSpotlight({
  title, subtitle, badge, tone, children,
}: {
  title: string;
  subtitle: string;
  badge: string;
  tone: 'amber' | 'cyan';
  children: React.ReactNode;
}) {
  const toneStyles = tone === 'amber'
    ? 'from-amber-400/18 via-amber-300/6 to-transparent border-amber-300/15'
    : 'from-cyan-400/16 via-emerald-300/6 to-transparent border-cyan-300/15';

  const badgeStyles = tone === 'amber'
    ? 'border-amber-300/20 bg-amber-300/10 text-amber-100'
    : 'border-cyan-300/20 bg-cyan-300/10 text-cyan-100';

  return (
    <div className={`rounded-[1.7rem] border bg-gradient-to-br ${toneStyles} p-6`}>
      <div className={`inline-flex rounded-full border px-3 py-1 text-[10px] uppercase tracking-[0.24em] ${badgeStyles}`}>
        {badge}
      </div>
      <h3 className="mt-4 text-2xl font-semibold text-white">{title}</h3>
      <p className="mt-2 text-sm text-zinc-400">{subtitle}</p>
      <div className="mt-6">{children}</div>
    </div>
  );
}

function CrmTableShell({
  title, description, children, count,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  count: number;
}) {
  return (
    <div className="overflow-hidden rounded-[1.7rem] border border-white/8 bg-[#09131c]/90 shadow-[0_22px_60px_rgba(0,0,0,0.24)]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/6 px-5 py-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.24em] text-zinc-500">Workspace View</p>
          <p className="mt-1 text-lg font-semibold text-white">{title}</p>
          <p className="mt-1 text-sm text-zinc-500">{description}</p>
        </div>
        <div className="rounded-full border border-white/8 bg-white/[0.04] px-3 py-1 text-xs text-zinc-300">
          {count} records
        </div>
      </div>
      {children}
    </div>
  );
}

// ── Main ─────────────────────────────────────────────────────────────────────
export default function AdminDashboard() {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(new Date());
  const [tab, setTab] = useState<'overview' | 'sales' | 'techops'>('overview');
  const [salesSearch, setSalesSearch] = useState('');
  const [techSearch, setTechSearch] = useState('');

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

  const { overview, stripe, stripeStatus, salesRepPerformance, techOpsPerformance, submissionsChart, recentActivity, industryBreakdown } = data;
  const topSalesRep = [...salesRepPerformance].sort((a, b) => b.totalDeals - a.totalDeals)[0] || null;
  const topTechOps = [...techOpsPerformance].sort((a, b) => b.performanceScore - a.performanceScore)[0] || null;
  const filteredSales = salesRepPerformance.filter((rep) =>
    !salesSearch ||
    (rep.full_name || '').toLowerCase().includes(salesSearch.toLowerCase()) ||
    rep.email.toLowerCase().includes(salesSearch.toLowerCase())
  );
  const filteredTechOps = techOpsPerformance.filter((member) =>
    !techSearch ||
    (member.full_name || '').toLowerCase().includes(techSearch.toLowerCase()) ||
    member.email.toLowerCase().includes(techSearch.toLowerCase())
  );
  const salesActive = filteredSales.filter((rep) => rep.status === 'active');
  const salesInactive = filteredSales.filter((rep) => rep.status !== 'active');
  const techActive = filteredTechOps.filter((member) => member.status === 'active');
  const techInactive = filteredTechOps.filter((member) => member.status !== 'active');
  const salesCommissionOutstanding = filteredSales.reduce((sum, rep) => sum + Math.max(0, rep.totalCommission - rep.paidCommission), 0);
  const techManagedClients = filteredTechOps.reduce((sum, member) => sum + member.managedClients, 0);

  const greeting = (() => {
    const h = now.getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  })();

  return (
    <div className="min-h-screen bg-[#07111a] text-white">
      {/* ── Fixed ambient bg ───────────────────────────────────────────────── */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(251,191,36,0.1),_transparent_32%),linear-gradient(135deg,_#07111a_0%,_#08131d_38%,_#0d1722_100%)]" />
        <div className="absolute -top-44 left-[12%] h-[26rem] w-[26rem] rounded-full bg-amber-400/10 blur-[140px]" />
        <div className="absolute right-[6%] top-28 h-[22rem] w-[22rem] rounded-full bg-cyan-400/10 blur-[130px]" />
        <div className="absolute bottom-[-8rem] left-1/3 h-[24rem] w-[24rem] rounded-full bg-emerald-500/8 blur-[140px]" />
        <div className="absolute inset-0 opacity-[0.18]" style={{ backgroundImage: 'linear-gradient(rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.12) 1px, transparent 1px)', backgroundSize: '72px 72px', maskImage: 'radial-gradient(circle at center, black 18%, transparent 85%)' }} />
      </div>

      {/* ── Sticky header ──────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 border-b border-white/8 bg-[#07111a]/80 backdrop-blur-2xl">
        <div className="mx-auto max-w-7xl px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative flex h-9 w-16 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-black shadow-[0_0_20px_rgba(255,255,255,0.06)]">
              <Image
                src="/mgco-logo.jpeg"
                alt="MG&CO logo"
                fill
                className="object-cover object-center"
                sizes="64px"
                priority
              />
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

        {/* ── Tab navigation ──────────────────────────────────────────────── */}
        <div className="mx-auto max-w-7xl px-6 pb-0 flex items-center gap-1">
          {(([
            { id: 'overview' as const, label: 'Overview', icon: BarChart3, count: undefined as number | undefined },
            { id: 'sales' as const, label: 'Sales CRM', icon: TrendingUp, count: data?.salesRepPerformance?.length as number | undefined },
            { id: 'techops' as const, label: 'TechOps CRM', icon: Zap, count: data?.techOpsPerformance?.length as number | undefined },
          ])).map(({ id, label, icon: Icon, count }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`relative flex items-center gap-2 px-4 py-2.5 text-xs font-medium transition-all duration-200 border-b-2 ${
                tab === id
                  ? 'text-white border-amber-400'
                  : 'text-zinc-500 border-transparent hover:text-zinc-300 hover:border-white/20'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              {count !== undefined && count > 0 && (
                <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                  tab === id ? 'bg-amber-400/20 text-amber-300' : 'bg-white/8 text-zinc-500'
                }`}>
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      {tab === 'overview' && <main className="mx-auto max-w-7xl px-6 py-10 space-y-10">

        {/* ── Hero ───────────────────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-[linear-gradient(135deg,rgba(255,255,255,0.09),rgba(255,255,255,0.03))] p-8 shadow-[0_32px_90px_rgba(0,0,0,0.28)] md:p-12"
        >
          <motion.div
            className="pointer-events-none absolute right-[-8%] top-[-18%] h-[22rem] w-[22rem] rounded-full bg-amber-400/18 blur-[100px]"
            animate={{ x: ['0%', '20%', '0%'], y: ['-20%', '10%', '-20%'] }}
            transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.div
            className="pointer-events-none absolute bottom-[-22%] left-[-4%] h-[18rem] w-[18rem] rounded-full bg-cyan-400/14 blur-[90px]"
            animate={{ x: ['0%', '18%', '0%'], y: ['0%', '-16%', '0%'] }}
            transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
          />
          <div className="relative z-10 grid gap-8 xl:grid-cols-[minmax(0,1.2fr)_360px]">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/8 px-3 py-1 text-[10px] uppercase tracking-[0.26em] text-zinc-300">
                <Sparkles className="h-3 w-3 text-amber-300" />
                CEO Command Layer
              </div>
              <p className="text-xs text-zinc-400 mb-2 tracking-widest uppercase">
                {greeting} · {now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
              </p>
              <p className="max-w-2xl text-sm text-zinc-300/80 md:text-base">
                Revenue, conversions, sales velocity, and operations health in one view.
                Stripe now reports the real server status, and TechOps syncs from your directory, auth users, or allowlist.
              </p>
              <div className="flex items-baseline gap-3 flex-wrap">
                <h1
                  className="mt-5 text-5xl md:text-7xl font-black tracking-[-0.08em] bg-gradient-to-r from-white via-amber-100 to-cyan-200 bg-clip-text text-transparent"
                >
                  {stripe ? fmt(revenueCount) : '—'}
                </h1>
                <span className="text-zinc-400 text-lg font-medium">revenue this month</span>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 rounded-2xl border border-violet-400/20 bg-violet-400/10 px-4 py-2">
                  <span className="text-zinc-300 text-sm">Your profit</span>
                  <span className="text-2xl font-bold text-violet-200">
                    {stripe ? fmt(profitCount) : '—'}
                  </span>
                  <span className="rounded-full border border-violet-300/20 bg-violet-300/10 px-2 py-0.5 text-[10px] text-violet-100 font-medium">70%</span>
                </div>
                <div className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs ${stripeStatus.ok ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200' : 'border-amber-400/20 bg-amber-400/10 text-amber-200'}`}>
                  {stripeStatus.ok ? <ShieldCheck className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                  {stripeStatus.ok ? 'Stripe connected' : 'Stripe needs attention'}
                </div>
              </div>
              <p className={`mt-3 max-w-xl text-xs ${stripeStatus.ok ? 'text-emerald-200/80' : 'text-amber-100/75'}`}>
                {stripeStatus.message}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-1">
              <div className="rounded-[1.5rem] border border-white/10 bg-[#07131d]/70 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                <p className="text-[10px] uppercase tracking-[0.24em] text-zinc-500">Revenue Stack</p>
                <div className="mt-4 space-y-3">
                  {[
                    { label: 'Total Revenue', value: stripe ? fmt(stripe.totalRevenue) : '—', tone: 'text-amber-200' },
                    { label: 'Active Clients', value: String(overview.activeClients), tone: 'text-emerald-200' },
                    { label: 'Conv. Rate', value: `${overview.conversionRate}%`, tone: 'text-cyan-200' },
                  ].map(({ label, value, tone }) => (
                    <div key={label} className="flex items-center justify-between">
                      <span className="text-xs text-zinc-400">{label}</span>
                      <span className={`text-base font-semibold ${tone}`}>{value}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-[1.5rem] border border-white/10 bg-gradient-to-br from-amber-400/12 to-transparent p-5">
                <p className="text-[10px] uppercase tracking-[0.24em] text-zinc-500">Org Pulse</p>
                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-2xl font-bold text-white">{overview.pendingSubmissions}</p>
                    <p className="text-[10px] uppercase tracking-wider text-zinc-500">Pending Review</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-white">{overview.activeTechOps}</p>
                    <p className="text-[10px] uppercase tracking-wider text-zinc-500">Active TechOps</p>
                  </div>
                </div>
              </div>

              {!stripeStatus.ok && (
                <div className="rounded-[1.5rem] border border-amber-400/20 bg-amber-400/10 p-5">
                  <p className="text-[10px] uppercase tracking-[0.24em] text-amber-100/70">Production Note</p>
                  <p className="mt-3 text-sm text-amber-50">
                    If `mgcodashboard.com` still shows Stripe missing, the deployed server environment still needs that key.
                  </p>
                </div>
              )}
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12, duration: 0.55 }}
          className="grid gap-4 lg:grid-cols-3"
        >
          {[
            { label: 'System posture', value: stripeStatus.ok ? 'Healthy' : 'Needs setup', note: stripeStatus.ok ? 'Stripe and core overview route are live.' : stripeStatus.message, icon: ShieldCheck, tone: stripeStatus.ok ? 'text-emerald-200' : 'text-amber-200' },
            { label: 'Team coverage', value: `${overview.activeSalesReps + overview.activeTechOps}`, note: `${overview.activeSalesReps} sales + ${overview.activeTechOps} TechOps active today`, icon: Users, tone: 'text-cyan-200' },
            { label: 'Submission flow', value: `${overview.convertedSubmissions}/${overview.totalSubmissions}`, note: 'Converted leads against all submitted intake forms', icon: Target, tone: 'text-amber-100' },
          ].map(({ label, value, note, icon: Icon, tone }) => (
            <div key={label} className="rounded-[1.5rem] border border-white/10 bg-white/[0.04] px-5 py-4 backdrop-blur-xl">
              <div className="flex items-center justify-between">
                <p className="text-[10px] uppercase tracking-[0.24em] text-zinc-500">{label}</p>
                <Icon className={`h-4 w-4 ${tone}`} />
              </div>
              <p className={`mt-3 text-2xl font-semibold ${tone}`}>{value}</p>
              <p className="mt-1 text-sm text-zinc-400">{note}</p>
            </div>
          ))}
        </motion.div>

        {/* ── KPI cards ──────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <GlowCard label="Revenue MTD"
            display={stripe ? fmt(stripe.revenueMtd) : '—'}
            sub="From Stripe payments" color="#F59E0B" icon={TrendingUp} delay={0} />
          <GlowCard label="My Profit MTD"
            display={stripe ? fmt(stripe.profitMtd) : '—'}
            sub="Your 70% cut" color="#8B5CF6" icon={Zap} delay={0.08} />
          <GlowCard label="Active Clients"
            display={String(overview.activeClients)}
            sub={`${overview.totalClients} total`} color="#06B6D4" icon={Building2} delay={0.16} />
          <GlowCard label="Sales Reps"
            display={String(overview.activeSalesReps)}
            sub={`${overview.totalSalesReps} total`} color="#10B981" icon={Users} delay={0.24} />
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-[1.6rem] border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.24em] text-zinc-500">Sales Team Command</p>
                <p className="mt-2 text-xl font-semibold text-white">{salesRepPerformance.length} reps with live performance tracking</p>
              </div>
              <TrendingUp className="h-5 w-5 text-amber-300" />
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
              <div>
                <p className="text-2xl font-bold text-white">{overview.activeSalesReps}</p>
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">Active reps</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-amber-200">{fmt(salesRepPerformance.reduce((sum, rep) => sum + rep.totalDeals, 0))}</p>
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">Tracked deals</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-cyan-200">{overview.convertedSubmissions}</p>
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">Converted leads</p>
              </div>
            </div>
            {topSalesRep ? (
              <p className="mt-4 text-sm text-zinc-300">
                Top seller right now: <span className="font-semibold text-white">{topSalesRep.full_name || topSalesRep.email}</span> with <span className="text-amber-200">{fmt(topSalesRep.totalDeals)}</span> in tracked deals.
              </p>
            ) : (
              <p className="mt-4 text-sm text-zinc-500">Sales performance updates as reps submit leads and commissions are recorded.</p>
            )}
          </div>

          <div className="rounded-[1.6rem] border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.24em] text-zinc-500">TechOps Team Command</p>
                <p className="mt-2 text-xl font-semibold text-white">{techOpsPerformance.length} engineers with live ops coverage metrics</p>
              </div>
              <Zap className="h-5 w-5 text-cyan-300" />
            </div>
            <div className="mt-4 grid grid-cols-4 gap-3 text-sm">
              <div>
                <p className="text-2xl font-bold text-white">{overview.activeTechOps}</p>
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">Active</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-cyan-200">{techOpsPerformance.reduce((sum, member) => sum + member.managedClients, 0)}</p>
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">Client touches</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-emerald-200">{techOpsPerformance.reduce((sum, member) => sum + member.activeAgents, 0)}</p>
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">Active agents</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-amber-200">{techOpsPerformance.reduce((sum, member) => sum + member.bookedCalls, 0)}</p>
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">Booked calls</p>
              </div>
            </div>
            {topTechOps ? (
              <p className="mt-4 text-sm text-zinc-300">
                Ops leader right now: <span className="font-semibold text-white">{topTechOps.full_name || topTechOps.email}</span> with a live performance score of <span className="text-cyan-200">{topTechOps.performanceScore}</span>.
              </p>
            ) : (
              <p className="mt-4 text-sm text-zinc-500">TechOps performance updates from client reports, AI agents, and booked calls.</p>
            )}
          </div>
        </div>

        {/* ── Revenue chart + Funnel ──────────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,0.9fr)] gap-5">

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
                  <p className="text-sm text-zinc-500">{stripeStatus.ok ? 'No revenue data yet' : stripeStatus.message}</p>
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
              <p className="text-lg font-semibold text-white">{overview.activeSalesReps} active reps with individual revenue and conversion tracking</p>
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
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,0.9fr)] gap-5">

          {/* TechOps */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.45, duration: 0.6 }}
            className="rounded-2xl border border-white/8 bg-white/[0.03] overflow-hidden"
          >
            <div className="px-6 py-5 border-b border-white/5 flex items-center justify-between">
              <div>
                <p className="text-xs text-zinc-500 tracking-widest uppercase mb-0.5">TechOps Team</p>
                <p className="text-lg font-semibold text-white">{overview.activeTechOps} active engineers with live ops performance</p>
              </div>
              <div className="rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1 text-[10px] uppercase tracking-[0.22em] text-cyan-200">
                Auto-synced roster
              </div>
            </div>
            <div className="divide-y divide-white/4">
              {techOpsPerformance.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-sm text-zinc-500 mb-1">No TechOps members found</p>
                  <p className="text-[11px] text-zinc-600">The dashboard now checks your TechOps directory, auth users, and `TECHOPS_EMAILS` allowlist.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/4">
                        {['Engineer', 'Role', 'Coverage', 'Reports', 'Agents', 'Booked Calls', 'Status', 'Score'].map((header) => (
                          <th key={header} className="px-5 py-3 text-left text-[10px] text-zinc-600 uppercase tracking-widest font-medium whitespace-nowrap">{header}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {techOpsPerformance.map((member, i) => (
                        <motion.tr
                          key={member.id}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: 0.52 + i * 0.05 }}
                          className="border-b border-white/4 hover:bg-white/[0.025] transition-colors"
                        >
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/20 bg-gradient-to-br from-cyan-400/15 to-emerald-400/10">
                                <span className="text-xs font-bold text-cyan-100">{(member.full_name || member.email).charAt(0).toUpperCase()}</span>
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-white">{member.full_name || 'Unnamed'}</p>
                                <p className="truncate text-[10px] text-zinc-500">{member.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-4 text-zinc-300">{member.role}</td>
                          <td className="px-5 py-4 text-zinc-300">
                            <div className="text-sm text-white">{member.managedClients} clients</div>
                            <div className="text-[10px] text-zinc-500">{techOpsSourceLabel(member.source)} · joined {formatShortDate(member.joined_at)}</div>
                          </td>
                          <td className="px-5 py-4">
                            <span className="text-cyan-100">{member.reportsUploaded}</span>
                          </td>
                          <td className="px-5 py-4 text-zinc-300">
                            <span className="text-emerald-200">{member.activeAgents}</span>
                            <span className="text-zinc-500"> / {member.agentsCreated}</span>
                          </td>
                          <td className="px-5 py-4 text-amber-200">{member.bookedCalls}</td>
                          <td className="px-5 py-4">
                            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${STATUS[member.status] || STATUS.inactive}`}>
                              {member.status}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            <div className="text-sm font-semibold text-white">{member.performanceScore}</div>
                            <div className="text-[10px] text-zinc-500">live score</div>
                          </td>
                        </motion.tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </motion.div>

          <div className="grid gap-5">
            {/* Industry breakdown */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5, duration: 0.6 }}
              className="rounded-2xl border border-white/8 bg-white/[0.03] p-5"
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
                            style={{ background: colors[i % colors.length] + 'cc' }}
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
              className="rounded-2xl border border-white/8 bg-white/[0.03] overflow-hidden"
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
      </main>}

      {/* ── Sales CRM Tab ─────────────────────────────────────────────────── */}
      {tab === 'sales' && (
        <main className="mx-auto max-w-7xl px-6 py-10 space-y-8">
          <div className="rounded-2xl border border-amber-300/30 bg-amber-400/12 px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-200">Sales CRM Plain Debug</p>
            <p className="mt-2 text-2xl font-semibold text-white">This is the simplified live fallback view.</p>
            <p className="mt-2 text-sm text-amber-100/80">Visible reps: {filteredSales.length} · Active reps: {salesActive.length}</p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
            <input
              value={salesSearch}
              onChange={e => setSalesSearch(e.target.value)}
              placeholder="Search reps..."
              className="w-full rounded-xl border border-white/8 bg-[#0a1520] px-4 py-3 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none"
            />
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/8 bg-[#09131c]/90">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="bg-white/[0.04]">
                <tr className="border-b border-white/8">
                  {['Name', 'Email', 'Employee ID', 'Joined', 'Status', 'Deals'].map((heading) => (
                    <th key={heading} className="px-4 py-3 text-left text-[10px] uppercase tracking-[0.22em] text-zinc-500">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredSales.map((rep) => (
                  <tr key={rep.id} className="border-b border-white/6">
                    <td className="px-4 py-3 text-white">{rep.full_name || 'Unnamed rep'}</td>
                    <td className="px-4 py-3 text-zinc-300">{rep.email}</td>
                    <td className="px-4 py-3 font-mono text-violet-200">{genSalesId(rep.id)}</td>
                    <td className="px-4 py-3 text-zinc-300">{formatJoinedDate(rep.created_at)}</td>
                    <td className="px-4 py-3"><span className={`rounded-full border px-2.5 py-1 text-xs ${STATUS[rep.status] || STATUS.inactive}`}>{rep.status}</span></td>
                    <td className="px-4 py-3 text-emerald-200">{fmt(rep.totalDeals)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {false && (
            <>
          <div className="rounded-2xl border border-amber-300/30 bg-amber-400/12 px-5 py-4 shadow-[0_0_0_1px_rgba(251,191,36,0.08)]">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-200">Sales CRM Live</p>
            <p className="mt-2 text-lg font-semibold text-white">If you can read this, the live Sales CRM content is rendering correctly.</p>
            <p className="mt-1 text-sm text-amber-100/80">{filteredSales.length} visible reps · {salesActive.length} active · {fmt(filteredSales.reduce((sum, rep) => sum + rep.totalDeals, 0))} tracked deals</p>
          </div>

          <CrmSection
            icon={TrendingUp}
            eyebrow="Sales Team CRM"
            title="Readable, organized, CEO-level sales command."
            description="This view is structured like an operating database instead of a pile of cards: fast-scan metrics at the top, a top-performer spotlight, then clean rep records grouped by active and inactive status."
            action={
              <div className="rounded-[1.25rem] border border-white/8 bg-white/[0.04] p-2">
                <input
                  value={salesSearch}
                  onChange={e => setSalesSearch(e.target.value)}
                  placeholder="Search reps, emails, records..."
                  className="w-full min-w-[280px] rounded-xl border border-white/8 bg-[#0a1520] px-4 py-3 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-amber-400/30"
                />
              </div>
            }
          />

          {salesRepPerformance.length === 0 ? (
            <div className="rounded-2xl border border-white/6 bg-white/[0.02] py-24 text-center">
              <Users className="h-10 w-10 text-zinc-700 mx-auto mb-3" />
              <p className="text-zinc-500 text-sm">No sales reps yet</p>
              <p className="text-zinc-700 text-xs mt-1">Reps appear here once they&apos;re added to the platform</p>
            </div>
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <CrmMetricCard label="Visible Reps" value={String(filteredSales.length)} note={`${salesActive.length} active right now`} tone="amber" />
                <CrmMetricCard label="Tracked Deals" value={fmt(filteredSales.reduce((sum, rep) => sum + rep.totalDeals, 0))} note="All recorded deal value across visible reps" tone="emerald" />
                <CrmMetricCard label="Conversion Rate" value={`${filteredSales.length ? Math.round(filteredSales.reduce((sum, rep) => sum + rep.conversionRate, 0) / filteredSales.length) : 0}%`} note="Average conversion across matching reps" tone="cyan" />
                <CrmMetricCard label="Commission Owed" value={fmt(salesCommissionOutstanding)} note="Outstanding commission still unpaid" tone="violet" />
              </div>

              <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(340px,0.9fr)]">
                <CrmTableShell title="Sales rep database" description="Each rep gets one concise row with the metrics that actually matter." count={filteredSales.length}>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[960px] text-sm">
                      <thead className="bg-white/[0.03]">
                        <tr className="border-b border-white/6">
                          {['Name', 'Employee ID', 'Joined', 'Role', 'Status', 'Leads', 'Converted', 'Deals', 'Commission', 'Goal Progress'].map((heading) => (
                            <th key={heading} className="px-5 py-3 text-left text-[10px] font-medium uppercase tracking-[0.24em] text-zinc-500">{heading}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {filteredSales.map((rep, index) => {
                          const owed = Math.max(0, rep.totalCommission - rep.paidCommission);
                          const goalPct = rep.monthly_goal > 0 ? Math.min(Math.round((rep.totalDeals / rep.monthly_goal) * 100), 100) : 0;
                          return (
                            <motion.tr
                              key={rep.id}
                              initial={{ opacity: 0, y: 8 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: index * 0.03, duration: 0.35 }}
                              className="border-b border-white/5 align-top transition-colors hover:bg-white/[0.03]"
                            >
                              <td className="px-5 py-4">
                                <div className="flex items-center gap-3">
                                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-300/15 bg-amber-300/10 text-xs font-semibold text-amber-100">
                                    {initials(rep.full_name, rep.email)}
                                  </div>
                                  <div>
                                    <p className="font-medium text-white">{rep.full_name || 'Unnamed rep'}</p>
                                    <p className="text-xs text-zinc-500">{rep.email}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-5 py-4 text-violet-200 font-mono">{genSalesId(rep.id)}</td>
                              <td className="px-5 py-4 text-zinc-300">{formatJoinedDate(rep.created_at)}</td>
                              <td className="px-5 py-4"><span className="rounded-full border border-violet-300/15 bg-violet-300/10 px-2.5 py-1 text-xs text-violet-100">Sales Rep</span></td>
                              <td className="px-5 py-4"><span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${STATUS[rep.status] || STATUS.inactive}`}>{rep.status}</span></td>
                              <td className="px-5 py-4 text-white">{rep.submissionsCount}</td>
                              <td className="px-5 py-4"><div><p className="font-medium text-white">{rep.convertedCount}</p><p className="text-xs text-zinc-500">{rep.conversionRate}% conv.</p></div></td>
                              <td className="px-5 py-4 text-emerald-200">{fmt(rep.totalDeals)}</td>
                              <td className="px-5 py-4"><div><p className="font-medium text-white">{fmt(rep.totalCommission)}</p><p className={`text-xs ${owed > 0 ? 'text-amber-300' : 'text-zinc-500'}`}>Owed {fmt(owed)}</p></div></td>
                              <td className="px-5 py-4">
                                <div className="w-44">
                                  <div className="mb-1 flex items-center justify-between text-xs">
                                    <span className="text-zinc-500">{fmt(rep.monthly_goal)}</span>
                                    <span className="text-zinc-300">{goalPct}%</span>
                                  </div>
                                  <div className="h-2 rounded-full bg-white/6">
                                    <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-amber-500" style={{ width: `${Math.max(goalPct, 4)}%` }} />
                                  </div>
                                </div>
                              </td>
                            </motion.tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </CrmTableShell>

                <div className="space-y-5">
                  <CrmSpotlight
                    title={topSalesRep ? (topSalesRep.full_name || topSalesRep.email) : 'No sales leader yet'}
                    subtitle={topSalesRep ? `Leading the board with ${fmt(topSalesRep.totalDeals)} in tracked deals and ${topSalesRep.conversionRate}% conversion.` : 'Performance spotlight will appear once rep activity is recorded.'}
                    badge="Top Sales Spotlight"
                    tone="amber"
                  >
                    {topSalesRep ? (
                      <div className="grid grid-cols-2 gap-3">
                        <CrmMetricCard label="Leads" value={String(topSalesRep.submissionsCount)} note="Submitted opportunities" tone="amber" />
                        <CrmMetricCard label="Converted" value={String(topSalesRep.convertedCount)} note={`${topSalesRep.conversionRate}% close rate`} tone="emerald" />
                        <CrmMetricCard label="Commission" value={fmt(topSalesRep.totalCommission)} note={`${fmt(topSalesRep.paidCommission)} already paid`} tone="violet" />
                        <CrmMetricCard label="Goal" value={fmt(topSalesRep.monthly_goal)} note={`${(topSalesRep.commission_rate * 100).toFixed(0)}% commission rate`} tone="cyan" />
                      </div>
                    ) : null}
                  </CrmSpotlight>

                  <div className="rounded-[1.7rem] border border-white/8 bg-white/[0.03] p-6">
                    <p className="text-[10px] uppercase tracking-[0.24em] text-zinc-500">Record Groups</p>
                    <div className="mt-4 space-y-3">
                      {[
                        { label: 'Active reps', value: salesActive.length, tone: 'text-emerald-200' },
                        { label: 'Inactive reps', value: salesInactive.length, tone: 'text-zinc-300' },
                        { label: 'Newest join date', value: filteredSales[0]?.created_at ? formatJoinedDate(filteredSales[0].created_at) : '—', tone: 'text-violet-200' },
                        { label: 'Visible commission paid', value: fmt(filteredSales.reduce((sum, rep) => sum + rep.paidCommission, 0)), tone: 'text-cyan-200' },
                      ].map(({ label, value, tone }) => (
                        <div key={label} className="flex items-center justify-between rounded-2xl border border-white/6 bg-[#0a1520] px-4 py-3">
                          <span className="text-sm text-zinc-400">{label}</span>
                          <span className={`text-sm font-semibold ${tone}`}>{value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {filteredSales.length > 0 && (
                <div className="grid gap-5 lg:grid-cols-2">
                  <CrmTableShell title="Active sales team" description="Reps currently in rotation." count={salesActive.length}>
                    <div className="divide-y divide-white/6">
                      {salesActive.length === 0 && <p className="px-5 py-6 text-sm text-zinc-500">No active reps match this search.</p>}
                      {salesActive.map((rep) => (
                        <div key={rep.id} className="flex items-center justify-between gap-4 px-5 py-4">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-white">{rep.full_name || rep.email}</p>
                            <p className="truncate text-xs text-zinc-500">{rep.email}</p>
                          </div>
                          <div className="grid shrink-0 grid-cols-3 gap-6 text-right text-sm">
                            <div><p className="text-zinc-500">Deals</p><p className="text-emerald-200">{fmt(rep.totalDeals)}</p></div>
                            <div><p className="text-zinc-500">Conv.</p><p className="text-cyan-200">{rep.conversionRate}%</p></div>
                            <div><p className="text-zinc-500">Owed</p><p className="text-amber-200">{fmt(Math.max(0, rep.totalCommission - rep.paidCommission))}</p></div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CrmTableShell>

                  <CrmTableShell title="Inactive or archived reps" description="Still visible for oversight, but separated from the active operating roster." count={salesInactive.length}>
                    <div className="divide-y divide-white/6">
                      {salesInactive.length === 0 && <p className="px-5 py-6 text-sm text-zinc-500">No inactive reps in the current result set.</p>}
                      {salesInactive.map((rep) => (
                        <div key={rep.id} className="flex items-center justify-between gap-4 px-5 py-4">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-white">{rep.full_name || rep.email}</p>
                            <p className="truncate text-xs text-zinc-500">{rep.email}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${STATUS[rep.status] || STATUS.inactive}`}>{rep.status}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CrmTableShell>
                </div>
              )}

              {!filteredSales.length && (
                <div className="rounded-[1.7rem] border border-white/8 bg-white/[0.03] py-16 text-center">
                  <Users className="mx-auto mb-3 h-10 w-10 text-zinc-700" />
                  <p className="text-sm text-zinc-400">No matching reps found</p>
                  <p className="mt-1 text-xs text-zinc-600">Try a different name or email in the CRM search.</p>
                </div>
              )}
            </>
          )}
            </>
          )}

          <p className="pb-4 text-center text-[10px] text-zinc-800 tracking-widest uppercase">
            MG&CO Admin · Sales CRM · CEO Access Only
          </p>
        </main>
      )}

      {/* ── TechOps CRM Tab ───────────────────────────────────────────────── */}
      {tab === 'techops' && (
        <main className="mx-auto max-w-7xl px-6 py-10 space-y-8">
          <div className="rounded-2xl border border-cyan-300/30 bg-cyan-400/12 px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-cyan-200">TechOps CRM Plain Debug</p>
            <p className="mt-2 text-2xl font-semibold text-white">This is the simplified live fallback view.</p>
            <p className="mt-2 text-sm text-cyan-100/80">Visible engineers: {filteredTechOps.length} · Active engineers: {techActive.length}</p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
            <input
              value={techSearch}
              onChange={e => setTechSearch(e.target.value)}
              placeholder="Search engineers..."
              className="w-full rounded-xl border border-white/8 bg-[#0a1520] px-4 py-3 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none"
            />
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/8 bg-[#09131c]/90">
            <table className="w-full min-w-[960px] text-sm">
              <thead className="bg-white/[0.04]">
                <tr className="border-b border-white/8">
                  {['Name', 'Email', 'Employee ID', 'Role', 'Joined', 'Status'].map((heading) => (
                    <th key={heading} className="px-4 py-3 text-left text-[10px] uppercase tracking-[0.22em] text-zinc-500">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredTechOps.map((member) => (
                  <tr key={member.id} className="border-b border-white/6">
                    <td className="px-4 py-3 text-white">{member.full_name || 'Unnamed engineer'}</td>
                    <td className="px-4 py-3 text-zinc-300">{member.email}</td>
                    <td className="px-4 py-3 font-mono text-emerald-200">{genTechopsId(member.id)}</td>
                    <td className="px-4 py-3 text-white">{member.role}</td>
                    <td className="px-4 py-3 text-zinc-300">{formatJoinedDate(member.joined_at)}</td>
                    <td className="px-4 py-3"><span className={`rounded-full border px-2.5 py-1 text-xs ${STATUS[member.status] || STATUS.inactive}`}>{member.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {false && (
            <>
          <div className="rounded-2xl border border-cyan-300/30 bg-cyan-400/12 px-5 py-4 shadow-[0_0_0_1px_rgba(34,211,238,0.08)]">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-cyan-200">TechOps CRM Live</p>
            <p className="mt-2 text-lg font-semibold text-white">If you can read this, the live TechOps CRM content is rendering correctly.</p>
            <p className="mt-1 text-sm text-cyan-100/80">{filteredTechOps.length} visible engineers · {techActive.length} active · {techManagedClients} managed client touches</p>
          </div>

          <CrmSection
            icon={Zap}
            eyebrow="TechOps Team CRM"
            title="Operational team directory that actually feels manageable."
            description="Same philosophy as your Notion list: one clean place to see people, roles, onboarding dates, source, and output without digging through cards."
            action={
              <div className="rounded-[1.25rem] border border-white/8 bg-white/[0.04] p-2">
                <input
                  value={techSearch}
                  onChange={e => setTechSearch(e.target.value)}
                  placeholder="Search engineers, roles, emails..."
                  className="w-full min-w-[280px] rounded-xl border border-white/8 bg-[#0a1520] px-4 py-3 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-cyan-400/30"
                />
              </div>
            }
          />

          {techOpsPerformance.length === 0 ? (
            <div className="rounded-2xl border border-white/6 bg-white/[0.02] py-24 text-center">
              <Zap className="h-10 w-10 text-zinc-700 mx-auto mb-3" />
              <p className="text-zinc-500 text-sm">No TechOps engineers yet</p>
              <p className="text-zinc-700 text-xs mt-1">Engineers appear here once they log in via the TechOps portal</p>
            </div>
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <CrmMetricCard label="Visible Engineers" value={String(filteredTechOps.length)} note={`${techActive.length} active right now`} tone="cyan" />
                <CrmMetricCard label="Managed Clients" value={String(techManagedClients)} note="Client relationships touched by this result set" tone="emerald" />
                <CrmMetricCard label="Live Agents" value={String(filteredTechOps.reduce((sum, member) => sum + member.activeAgents, 0))} note="Published agents under current engineers" tone="amber" />
                <CrmMetricCard label="Booked Calls" value={String(filteredTechOps.reduce((sum, member) => sum + member.bookedCalls, 0))} note="Operational outcomes linked to their agent activity" tone="violet" />
              </div>

              <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(340px,0.9fr)]">
                <CrmTableShell title="TechOps member database" description="Clean people records with source, role, start date, and live delivery metrics." count={filteredTechOps.length}>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1060px] text-sm">
                      <thead className="bg-white/[0.03]">
                        <tr className="border-b border-white/6">
                          {['Name', 'Employee ID', 'Role', 'Joined', 'Source', 'Status', 'Clients', 'Reports', 'Agents', 'Booked Calls', 'Score'].map((heading) => (
                            <th key={heading} className="px-5 py-3 text-left text-[10px] font-medium uppercase tracking-[0.24em] text-zinc-500">{heading}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {filteredTechOps.map((member, index) => (
                          <motion.tr
                            key={member.id}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.03, duration: 0.35 }}
                            className="border-b border-white/5 align-top transition-colors hover:bg-white/[0.03]"
                          >
                            <td className="px-5 py-4">
                              <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-300/15 bg-cyan-300/10 text-xs font-semibold text-cyan-100">
                                  {initials(member.full_name, member.email)}
                                </div>
                                <div>
                                  <p className="font-medium text-white">{member.full_name || 'Unnamed engineer'}</p>
                                  <p className="text-xs text-zinc-500">{member.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-5 py-4 text-emerald-200 font-mono">{genTechopsId(member.id)}</td>
                            <td className="px-5 py-4 text-white">{member.role}</td>
                            <td className="px-5 py-4 text-zinc-300">{formatJoinedDate(member.joined_at)}</td>
                            <td className="px-5 py-4"><span className="rounded-full border border-white/8 bg-white/[0.04] px-2.5 py-1 text-xs text-zinc-300">{techOpsSourceLabel(member.source)}</span></td>
                            <td className="px-5 py-4"><span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${STATUS[member.status] || STATUS.inactive}`}>{member.status}</span></td>
                            <td className="px-5 py-4 text-cyan-200">{member.managedClients}</td>
                            <td className="px-5 py-4 text-emerald-200">{member.reportsUploaded}</td>
                            <td className="px-5 py-4"><div><p className="font-medium text-white">{member.agentsCreated}</p><p className="text-xs text-zinc-500">{member.activeAgents} active</p></div></td>
                            <td className="px-5 py-4 text-amber-200">{member.bookedCalls}</td>
                            <td className="px-5 py-4">
                              <div className="flex items-center gap-3">
                                <span className="min-w-10 text-white">{member.performanceScore}</span>
                                <div className="h-2 w-28 rounded-full bg-white/6">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-emerald-400"
                                    style={{ width: `${Math.max(Math.round((member.performanceScore / Math.max(...techOpsPerformance.map((item) => item.performanceScore), 1)) * 100), 4)}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                          </motion.tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CrmTableShell>

                <div className="space-y-5">
                  <CrmSpotlight
                    title={topTechOps ? (topTechOps.full_name || topTechOps.email) : 'No operations leader yet'}
                    subtitle={topTechOps ? `Strongest current ops score with ${topTechOps.managedClients} managed clients, ${topTechOps.activeAgents} live agents, and ${topTechOps.bookedCalls} booked calls.` : 'Operational spotlight will appear once engineer performance data accumulates.'}
                    badge="Top TechOps Spotlight"
                    tone="cyan"
                  >
                    {topTechOps ? (
                      <div className="grid grid-cols-2 gap-3">
                        <CrmMetricCard label="Clients" value={String(topTechOps.managedClients)} note="Managed or touched accounts" tone="cyan" />
                        <CrmMetricCard label="Reports" value={String(topTechOps.reportsUploaded)} note="Uploaded deliverables" tone="emerald" />
                        <CrmMetricCard label="Agents" value={String(topTechOps.activeAgents)} note={`${topTechOps.agentsCreated} created total`} tone="amber" />
                        <CrmMetricCard label="Source" value={techOpsSourceLabel(topTechOps.source)} note={formatJoinedDate(topTechOps.joined_at)} tone="violet" />
                      </div>
                    ) : null}
                  </CrmSpotlight>

                  <div className="rounded-[1.7rem] border border-white/8 bg-white/[0.03] p-6">
                    <p className="text-[10px] uppercase tracking-[0.24em] text-zinc-500">Directory Groups</p>
                    <div className="mt-4 space-y-3">
                      {[
                        { label: 'Active engineers', value: techActive.length, tone: 'text-emerald-200' },
                        { label: 'Inactive engineers', value: techInactive.length, tone: 'text-zinc-300' },
                        { label: 'Total performance points', value: filteredTechOps.reduce((sum, member) => sum + member.performanceScore, 0), tone: 'text-cyan-200' },
                      ].map(({ label, value, tone }) => (
                        <div key={label} className="flex items-center justify-between rounded-2xl border border-white/6 bg-[#0a1520] px-4 py-3">
                          <span className="text-sm text-zinc-400">{label}</span>
                          <span className={`text-sm font-semibold ${tone}`}>{value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {filteredTechOps.length > 0 && (
                <div className="grid gap-5 lg:grid-cols-2">
                  <CrmTableShell title="Active TechOps roster" description="Current operating team." count={techActive.length}>
                    <div className="divide-y divide-white/6">
                      {techActive.length === 0 && <p className="px-5 py-6 text-sm text-zinc-500">No active engineers match this search.</p>}
                      {techActive.map((member) => (
                        <div key={member.id} className="flex items-center justify-between gap-4 px-5 py-4">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-white">{member.full_name || member.email}</p>
                            <p className="truncate text-xs text-zinc-500">{member.role} · {techOpsSourceLabel(member.source)}</p>
                          </div>
                          <div className="grid shrink-0 grid-cols-3 gap-6 text-right text-sm">
                            <div><p className="text-zinc-500">Clients</p><p className="text-cyan-200">{member.managedClients}</p></div>
                            <div><p className="text-zinc-500">Agents</p><p className="text-emerald-200">{member.activeAgents}</p></div>
                            <div><p className="text-zinc-500">Score</p><p className="text-white">{member.performanceScore}</p></div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CrmTableShell>

                  <CrmTableShell title="Inactive or access-only records" description="Separated from the active roster so the main directory stays clean." count={techInactive.length}>
                    <div className="divide-y divide-white/6">
                      {techInactive.length === 0 && <p className="px-5 py-6 text-sm text-zinc-500">No inactive TechOps records in the current result set.</p>}
                      {techInactive.map((member) => (
                        <div key={member.id} className="flex items-center justify-between gap-4 px-5 py-4">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-white">{member.full_name || member.email}</p>
                            <p className="truncate text-xs text-zinc-500">{member.email}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${STATUS[member.status] || STATUS.inactive}`}>{member.status}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CrmTableShell>
                </div>
              )}

              {!filteredTechOps.length && (
                <div className="rounded-[1.7rem] border border-white/8 bg-white/[0.03] py-16 text-center">
                  <Zap className="mx-auto mb-3 h-10 w-10 text-zinc-700" />
                  <p className="text-sm text-zinc-400">No matching engineers found</p>
                  <p className="mt-1 text-xs text-zinc-600">Try a different name or email in the CRM search.</p>
                </div>
              )}
            </>
          )}
          </>
          )}

          <p className="pb-4 text-center text-[10px] text-zinc-800 tracking-widest uppercase">
            MG&CO Admin · TechOps CRM · CEO Access Only
          </p>
        </main>
      )}
    </div>
  );
}
