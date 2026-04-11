'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  RefreshCw, LogOut, Crown, TrendingUp, Users,
  Building2, Target, Zap, Activity, Mail,
  Calendar, Award, BarChart2, ChevronUp, ChevronDown,
} from 'lucide-react';

// ── Types ─────────────────────────────────────────────────────────────────────
type MonthPoint = { month: string; year: string; revenue: number; profit: number };
type SalesRep = {
  id: string; full_name: string; email: string; status: string;
  commission_rate: number; monthly_goal: number; created_at: string;
  submissionsCount: number; convertedCount: number; conversionRate: number;
  totalDeals: number; totalCommission: number; paidCommission: number;
};
type TechOpsMember = {
  id: string; full_name: string; email: string; role: string;
  status: string; joined_at: string; source: string; last_sign_in_at?: string | null;
  reportsUploaded: number; managedClients: number; agentsCreated: number;
  activeAgents: number; bookedCalls: number; performanceScore: number;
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
  techOpsPerformance: TechOpsMember[];
  submissionsChart: { month: string; submitted: number; converted: number }[];
  recentActivity: ActivityItem[];
  industryBreakdown: { name: string; count: number }[];
};

// ── Helpers ────────────────────────────────────────────────────────────────────
function fmt(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}
function timeAgo(iso: string) {
  if (!iso) return 'Never';
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (d === 0) return 'Today';
  if (d === 1) return 'Yesterday';
  if (d < 30) return `${d}d ago`;
  if (d < 365) return `${Math.floor(d / 30)}mo ago`;
  return `${Math.floor(d / 365)}y ago`;
}
function fmtDate(iso: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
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

// ── Counter animation ─────────────────────────────────────────────────────────
function useCountUp(target: number, duration = 1200) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!target) { setVal(0); return; }
    const start = Date.now();
    const tick = () => {
      const t = Math.min((Date.now() - start) / duration, 1);
      setVal(Math.floor(target * (1 - Math.pow(1 - t, 4))));
      if (t < 1) requestAnimationFrame(tick); else setVal(target);
    };
    requestAnimationFrame(tick);
  }, [target, duration]);
  return val;
}

// ── SVG Area Chart ────────────────────────────────────────────────────────────
function AreaChart({ data }: { data: MonthPoint[] }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [tooltip, setTooltip] = useState<{ x: number; ptIdx: number } | null>(null);
  const W = 800; const H = 160;
  const pad = { t: 10, b: 28 };
  const maxVal = Math.max(...data.map(d => d.revenue), 1);
  const xPos = (i: number) => (i / (data.length - 1)) * W;
  const yPos = (v: number) => pad.t + (1 - v / maxVal) * (H - pad.t - pad.b);

  function curve(pts: [number, number][]) {
    if (pts.length < 2) return '';
    let d = `M ${pts[0][0]},${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const cx = (pts[i - 1][0] + pts[i][0]) / 2;
      d += ` C ${cx},${pts[i - 1][1]} ${cx},${pts[i][1]} ${pts[i][0]},${pts[i][1]}`;
    }
    return d;
  }

  const rPts: [number, number][] = data.map((d, i) => [xPos(i), yPos(d.revenue)]);
  const pPts: [number, number][] = data.map((d, i) => [xPos(i), yPos(d.profit)]);
  const rLine = curve(rPts);
  const pLine = curve(pPts);

  const hovIdx = tooltip != null
    ? Math.max(0, Math.min(data.length - 1, Math.round((tooltip.x / W) * (data.length - 1))))
    : -1;

  return (
    <div className="relative select-none">
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="w-full" preserveAspectRatio="none"
        onMouseMove={(e) => {
          const r = svgRef.current!.getBoundingClientRect();
          setTooltip({ x: ((e.clientX - r.left) / r.width) * W, ptIdx: 0 });
        }}
        onMouseLeave={() => setTooltip(null)}
      >
        <defs>
          <linearGradient id="rg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="pg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map(t => (
          <line key={t} x1={0} y1={yPos(maxVal * t)} x2={W} y2={yPos(maxVal * t)}
            stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
        ))}
        <path d={rLine + ` L ${xPos(data.length - 1)},${H - pad.b} L 0,${H - pad.b} Z`} fill="url(#rg)" />
        <path d={pLine + ` L ${xPos(data.length - 1)},${H - pad.b} L 0,${H - pad.b} Z`} fill="url(#pg)" />
        <motion.path d={rLine} fill="none" stroke="#F59E0B" strokeWidth="2"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2 }} />
        <motion.path d={pLine} fill="none" stroke="#8B5CF6" strokeWidth="2" strokeDasharray="5 3"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, delay: 0.1 }} />
        {hovIdx >= 0 && (
          <>
            <line x1={xPos(hovIdx)} y1={pad.t} x2={xPos(hovIdx)} y2={H - pad.b}
              stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
            <circle cx={xPos(hovIdx)} cy={yPos(data[hovIdx].revenue)} r="4" fill="#F59E0B" stroke="#000" strokeWidth="2" />
            <circle cx={xPos(hovIdx)} cy={yPos(data[hovIdx].profit)} r="4" fill="#8B5CF6" stroke="#000" strokeWidth="2" />
          </>
        )}
        {data.map((d, i) => (
          <text key={i} x={xPos(i)} y={H - 5} textAnchor="middle" fontSize="8" fill="#52525b" fontFamily="inherit">
            {d.month}
          </text>
        ))}
      </svg>
      <AnimatePresence>
        {hovIdx >= 0 && tooltip && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="pointer-events-none absolute top-1 z-20 rounded-xl border border-white/10 bg-zinc-900/95 px-3 py-2 text-xs shadow-xl"
            style={{ left: Math.min((tooltip.x / W) * 100, 80) + '%' }}
          >
            <p className="text-zinc-400 mb-1">{data[hovIdx].month} '{data[hovIdx].year}</p>
            <p className="text-amber-300">Rev: {fmt(data[hovIdx].revenue)}</p>
            <p className="text-violet-300">Profit: {fmt(data[hovIdx].profit)}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Glow KPI card ──────────────────────────────────────────────────────────────
function KPI({ label, display, sub, color, icon: Icon }: {
  label: string; display: string; sub?: string; color: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-white/6 bg-white/[0.025] p-5 hover:border-white/12 transition-all duration-500">
      <motion.div className="pointer-events-none absolute w-32 h-32 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"
        style={{ background: color + '30' }}
        animate={{ x: ['-40%', '140%', '140%', '-40%'], y: ['-40%', '-40%', '140%', '-40%'] }}
        transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}
      />
      <div className="relative z-10">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[10px] font-medium tracking-widest text-zinc-500 uppercase">{label}</p>
          <div className="rounded-lg p-1.5" style={{ background: color + '20' }}>
            <Icon className="h-3.5 w-3.5" style={{ color } as React.CSSProperties} />
          </div>
        </div>
        <p className="text-3xl font-bold text-white tracking-tight mb-1">{display}</p>
        {sub && <p className="text-xs text-zinc-600">{sub}</p>}
      </div>
    </div>
  );
}

// ── Performance score ring ────────────────────────────────────────────────────
function ScoreRing({ score, max = 500 }: { score: number; max?: number }) {
  const pct = Math.min(score / max, 1);
  const r = 22; const c = 2 * Math.PI * r;
  const dash = pct * c;
  const color = pct >= 0.7 ? '#10B981' : pct >= 0.4 ? '#F59E0B' : '#6B7280';
  return (
    <div className="relative flex items-center justify-center">
      <svg width="56" height="56" viewBox="0 0 56 56">
        <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="3" />
        <motion.circle cx="28" cy="28" r={r} fill="none" stroke={color} strokeWidth="3"
          strokeLinecap="round" strokeDasharray={`${c}`}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - dash }}
          transition={{ duration: 1, ease: 'easeOut', delay: 0.3 }}
          style={{ transformOrigin: '28px 28px', transform: 'rotate(-90deg)' }}
        />
      </svg>
      <div className="absolute text-center">
        <p className="text-xs font-bold" style={{ color }}>{score}</p>
      </div>
    </div>
  );
}

// ── Sales Rep Card ─────────────────────────────────────────────────────────────
function SalesRepCard({ rep, i }: { rep: SalesRep; i: number }) {
  const [expanded, setExpanded] = useState(false);
  const goalPct = rep.monthly_goal > 0 ? Math.min((rep.totalDeals / rep.monthly_goal) * 100, 100) : 0;
  const initial = (rep.full_name || rep.email || '?').charAt(0).toUpperCase();
  const perfScore = Math.round(rep.conversionRate * 0.4 + goalPct * 0.6);
  const scoreColor = perfScore >= 60 ? '#10B981' : perfScore >= 30 ? '#F59E0B' : '#6B7280';

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.06, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-2xl border border-white/6 bg-white/[0.025] overflow-hidden hover:border-white/10 transition-all duration-300"
    >
      {/* Main row */}
      <div className="p-5 flex items-center gap-4">
        {/* Avatar */}
        <div className="relative shrink-0">
          <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-zinc-700 to-zinc-800 border border-white/8 flex items-center justify-center">
            <span className="text-base font-bold text-zinc-300">{initial}</span>
          </div>
          <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#050505] ${rep.status === 'active' ? 'bg-emerald-400' : 'bg-zinc-600'}`} />
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-semibold text-white">{rep.full_name || 'Unnamed Rep'}</p>
            <span className={`rounded-full border px-2 py-0.5 text-[9px] font-medium ${STATUS[rep.status] || STATUS.inactive}`}>
              {rep.status}
            </span>
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <Mail className="h-3 w-3 text-zinc-600" />
            <p className="text-[11px] text-zinc-500 truncate">{rep.email}</p>
          </div>
        </div>

        {/* Key stats (inline) */}
        <div className="hidden md:flex items-center gap-6 shrink-0">
          <div className="text-center">
            <p className="text-base font-bold text-amber-300">{fmt(rep.totalDeals)}</p>
            <p className="text-[9px] text-zinc-600 uppercase tracking-wide">Deals</p>
          </div>
          <div className="text-center">
            <p className="text-base font-bold" style={{ color: scoreColor }}>{rep.conversionRate}%</p>
            <p className="text-[9px] text-zinc-600 uppercase tracking-wide">Conv.</p>
          </div>
          <div className="text-center">
            <p className="text-base font-bold text-zinc-300">{rep.submissionsCount}</p>
            <p className="text-[9px] text-zinc-600 uppercase tracking-wide">Leads</p>
          </div>
        </div>

        {/* Goal bar */}
        <div className="hidden lg:block w-28 shrink-0">
          <div className="flex justify-between text-[9px] mb-1 text-zinc-600">
            <span>Monthly goal</span>
            <span>{Math.round(goalPct)}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
            <motion.div className="h-full rounded-full bg-amber-400/70"
              initial={{ width: 0 }} animate={{ width: `${goalPct}%` }}
              transition={{ delay: 0.3 + i * 0.06, duration: 0.7, ease: 'easeOut' }} />
          </div>
        </div>

        <button onClick={() => setExpanded(v => !v)}
          className="shrink-0 rounded-lg border border-white/8 p-1.5 text-zinc-500 hover:text-white hover:border-white/15 transition-all">
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Expanded detail */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="border-t border-white/5 px-5 py-4 grid grid-cols-2 md:grid-cols-4 gap-4 bg-white/[0.01]">
              {[
                { label: 'Total Leads', value: rep.submissionsCount, color: 'text-zinc-200' },
                { label: 'Converted', value: rep.convertedCount, color: 'text-emerald-300' },
                { label: 'Total Commission', value: fmt(rep.totalCommission), color: 'text-amber-300' },
                { label: 'Paid Commission', value: fmt(rep.paidCommission), color: 'text-violet-300' },
              ].map(({ label, value, color }) => (
                <div key={label} className="rounded-xl border border-white/5 bg-white/[0.02] px-4 py-3">
                  <p className={`text-lg font-bold ${color}`}>{value}</p>
                  <p className="text-[10px] text-zinc-600 mt-0.5 uppercase tracking-wide">{label}</p>
                </div>
              ))}
            </div>
            <div className="px-5 pb-4 flex flex-wrap gap-3 text-[11px] text-zinc-500">
              <span className="flex items-center gap-1.5">
                <Calendar className="h-3 w-3" />
                Joined {fmtDate(rep.created_at)}
              </span>
              <span className="flex items-center gap-1.5">
                <Award className="h-3 w-3" />
                {rep.commission_rate}% commission rate
              </span>
              <span className="flex items-center gap-1.5">
                <Target className="h-3 w-3" />
                Monthly goal: {fmt(rep.monthly_goal)}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── TechOps Member Card ────────────────────────────────────────────────────────
function TechOpsCard({ member, i }: { member: TechOpsMember; i: number }) {
  const [expanded, setExpanded] = useState(false);
  const initial = (member.full_name || member.email || '?').charAt(0).toUpperCase();

  const stats = [
    { label: 'Clients', value: member.managedClients, icon: Building2, color: '#06B6D4' },
    { label: 'Agents', value: member.activeAgents, icon: Zap, color: '#8B5CF6' },
    { label: 'Reports', value: member.reportsUploaded, icon: BarChart2, color: '#F59E0B' },
    { label: 'Calls Booked', value: member.bookedCalls, icon: Activity, color: '#10B981' },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.06, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="rounded-2xl border border-white/6 bg-white/[0.025] overflow-hidden hover:border-white/10 transition-all duration-300"
    >
      <div className="p-5 flex items-center gap-4">
        {/* Avatar + score */}
        <div className="relative shrink-0">
          <ScoreRing score={member.performanceScore} />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-sky-600/30 to-blue-700/30 border border-sky-500/20 flex items-center justify-center">
              <span className="text-xs font-bold text-sky-300">{initial}</span>
            </div>
          </div>
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-semibold text-white">{member.full_name}</p>
            <span className={`rounded-full border px-2 py-0.5 text-[9px] font-medium ${STATUS[member.status] || STATUS.inactive}`}>
              {member.status}
            </span>
            {member.source === 'env' && (
              <span className="rounded-full border border-zinc-600/30 bg-zinc-600/10 px-2 py-0.5 text-[9px] text-zinc-500">env</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <Mail className="h-3 w-3 text-zinc-600" />
            <p className="text-[11px] text-zinc-500 truncate">{member.email}</p>
          </div>
          <p className="text-[10px] text-zinc-600 mt-0.5">{member.role}</p>
        </div>

        {/* Inline stats */}
        <div className="hidden md:flex items-center gap-4 shrink-0">
          {stats.map(({ label, value, color }) => (
            <div key={label} className="text-center">
              <p className="text-base font-bold" style={{ color }}>{value}</p>
              <p className="text-[9px] text-zinc-600 uppercase tracking-wide">{label}</p>
            </div>
          ))}
        </div>

        <button onClick={() => setExpanded(v => !v)}
          className="shrink-0 rounded-lg border border-white/8 p-1.5 text-zinc-500 hover:text-white hover:border-white/15 transition-all">
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="border-t border-white/5 px-5 py-4 grid grid-cols-2 md:grid-cols-4 gap-4 bg-white/[0.01]">
              {[
                { label: 'Managed Clients', value: member.managedClients, color: 'text-sky-300' },
                { label: 'Agents Created', value: member.agentsCreated, color: 'text-zinc-200' },
                { label: 'Active Agents', value: member.activeAgents, color: 'text-violet-300' },
                { label: 'Booked Calls', value: member.bookedCalls, color: 'text-emerald-300' },
              ].map(({ label, value, color }) => (
                <div key={label} className="rounded-xl border border-white/5 bg-white/[0.02] px-4 py-3">
                  <p className={`text-lg font-bold ${color}`}>{value}</p>
                  <p className="text-[10px] text-zinc-600 mt-0.5 uppercase tracking-wide">{label}</p>
                </div>
              ))}
            </div>
            <div className="px-5 pb-4 flex flex-wrap gap-3 text-[11px] text-zinc-500">
              <span className="flex items-center gap-1.5">
                <Calendar className="h-3 w-3" />
                Joined {fmtDate(member.joined_at)}
              </span>
              {member.last_sign_in_at && (
                <span className="flex items-center gap-1.5">
                  <Activity className="h-3 w-3" />
                  Last seen {timeAgo(member.last_sign_in_at)}
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <Award className="h-3 w-3" />
                Performance score: {member.performanceScore}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Tab content ────────────────────────────────────────────────────────────────
type Tab = 'overview' | 'sales' | 'techops';

// ── OVERVIEW TAB ──────────────────────────────────────────────────────────────
function OverviewTab({ data }: { data: Data }) {
  const { overview, stripe, submissionsChart, recentActivity, industryBreakdown } = data;
  const revenueCount = useCountUp(stripe?.revenueMtd ?? 0);
  const profitCount = useCountUp(stripe?.profitMtd ?? 0);

  return (
    <div className="space-y-8">
      {/* Hero */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl border border-white/6 bg-white/[0.02] p-8 md:p-12">
        <motion.div className="pointer-events-none absolute right-0 top-0 w-[500px] h-[300px] rounded-full bg-amber-500/8 blur-[100px]"
          animate={{ x: ['0%', '20%', '0%'], y: ['-20%', '10%', '-20%'] }}
          transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }} />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-8">
          <div>
            <p className="text-xs text-zinc-500 mb-2 tracking-widest uppercase">
              {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
            </p>
            <div className="flex items-baseline gap-3 flex-wrap">
              <h1 className="text-5xl md:text-7xl font-black tracking-tighter bg-gradient-to-r from-white via-amber-100 to-amber-400 bg-clip-text text-transparent">
                {stripe ? fmt(revenueCount) : '—'}
              </h1>
              <span className="text-zinc-500 text-lg font-medium">revenue this month</span>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <span className="text-zinc-500 text-sm">Your profit:</span>
              <span className="text-2xl font-bold text-violet-300">{stripe ? fmt(profitCount) : '—'}</span>
              <span className="rounded-full border border-violet-400/20 bg-violet-400/10 px-2 py-0.5 text-[10px] text-violet-300 font-medium">70%</span>
            </div>
          </div>
          <div className="flex gap-8 shrink-0">
            {[
              { label: 'All-time Revenue', value: stripe ? fmt(stripe.totalRevenue) : '—', color: 'text-amber-300' },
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

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPI label="Revenue MTD" display={stripe ? fmt(stripe.revenueMtd) : '—'} sub="From Stripe" color="#F59E0B" icon={TrendingUp} />
        <KPI label="My Profit MTD" display={stripe ? fmt(stripe.profitMtd) : '—'} sub="Your 70% cut" color="#8B5CF6" icon={Zap} />
        <KPI label="Active Clients" display={String(overview.activeClients)} sub={`${overview.totalClients} total`} color="#06B6D4" icon={Building2} />
        <KPI label="Sales Reps" display={String(overview.activeSalesReps)} sub={`${overview.totalSalesReps} total`} color="#10B981" icon={Users} />
      </div>

      {/* Chart + Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl border border-white/6 bg-white/[0.02] p-6">
          <div className="flex items-start justify-between mb-5">
            <div>
              <p className="text-xs text-zinc-500 tracking-widest uppercase mb-0.5">12-Month Overview</p>
              <p className="text-lg font-semibold text-white">Revenue vs Profit</p>
            </div>
            <div className="flex gap-4 text-[10px] text-zinc-500">
              <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-amber-400 rounded-full inline-block" />Revenue</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-violet-400 rounded-full inline-block" />Profit</span>
            </div>
          </div>
          {stripe && stripe.monthlyChart.length > 1
            ? <AreaChart data={stripe.monthlyChart} />
            : <div className="flex items-center justify-center h-36 text-sm text-zinc-600">
                {!stripe ? 'Add STRIPE_SECRET_KEY to see revenue data' : 'No charges yet'}
              </div>
          }
        </div>

        <div className="rounded-2xl border border-white/6 bg-white/[0.02] p-6">
          <p className="text-xs text-zinc-500 tracking-widest uppercase mb-0.5">Lead Funnel</p>
          <p className="text-lg font-semibold text-white mb-5">Last 6 months</p>
          <div className="space-y-4">
            {submissionsChart.map((m, i) => {
              const rate = m.submitted > 0 ? Math.round((m.converted / m.submitted) * 100) : 0;
              return (
                <div key={i}>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-zinc-400 font-medium">{m.month}</span>
                    <span className="text-zinc-600">{m.converted}/{m.submitted} <span className="text-amber-300/80">· {rate}%</span></span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/4 overflow-hidden">
                    <motion.div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-400/40"
                      initial={{ width: 0 }} animate={{ width: `${Math.max(rate, 2)}%` }}
                      transition={{ delay: 0.4 + i * 0.08, duration: 0.7, ease: 'easeOut' }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-5 pt-4 border-t border-white/5 grid grid-cols-2 gap-3">
            <div>
              <p className="text-lg font-bold text-white">{overview.totalSubmissions}</p>
              <p className="text-[10px] text-zinc-600 uppercase tracking-wide">Total leads</p>
            </div>
            <div>
              <p className="text-lg font-bold text-emerald-300">{overview.conversionRate}%</p>
              <p className="text-[10px] text-zinc-600 uppercase tracking-wide">Overall conv.</p>
            </div>
          </div>
        </div>
      </div>

      {/* Industry + Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-white/6 bg-white/[0.02] p-6">
          <p className="text-xs text-zinc-500 tracking-widest uppercase mb-0.5">Clients by Industry</p>
          <p className="text-lg font-semibold text-white mb-5">Vertical mix</p>
          {industryBreakdown.length === 0
            ? <p className="text-sm text-zinc-600 text-center py-8">No clients yet</p>
            : <div className="space-y-4">
                {industryBreakdown.map((ind, i) => {
                  const pct = overview.totalClients > 0 ? Math.round((ind.count / overview.totalClients) * 100) : 0;
                  const colors = ['#F59E0B', '#06B6D4', '#8B5CF6', '#10B981', '#F97316', '#EC4899'];
                  return (
                    <div key={ind.name}>
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-zinc-300 capitalize font-medium">{ind.name}</span>
                        <span className="text-zinc-600">{ind.count} · {pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/4 overflow-hidden">
                        <motion.div className="h-full rounded-full"
                          style={{ background: colors[i % colors.length] + 'aa' }}
                          initial={{ width: 0 }} animate={{ width: `${Math.max(pct, 2)}%` }}
                          transition={{ delay: 0.5 + i * 0.07, duration: 0.7, ease: 'easeOut' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
          }
        </div>

        <div className="rounded-2xl border border-white/6 bg-white/[0.02] overflow-hidden">
          <div className="px-5 py-5 border-b border-white/5">
            <p className="text-xs text-zinc-500 tracking-widest uppercase mb-0.5">Latest Activity</p>
            <p className="text-lg font-semibold text-white">Recent submissions</p>
          </div>
          <div className="divide-y divide-white/4 max-h-72 overflow-y-auto">
            {recentActivity.length === 0
              ? <p className="py-10 text-sm text-zinc-600 text-center">No activity yet</p>
              : recentActivity.map((item) => (
                  <div key={item.id} className="px-5 py-3.5 hover:bg-white/[0.02] transition-colors">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-white truncate">{item.businessName}</p>
                        <p className="text-[10px] text-zinc-600 mt-0.5 truncate">
                          {item.repName ? `via ${item.repName}` : 'Direct'} · {item.industry || 'Unknown'}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className={`rounded-full border px-2 py-0.5 text-[9px] font-medium ${STATUS[item.status] || STATUS.pending}`}>{item.status}</span>
                        <span className="text-[9px] text-zinc-700">{timeAgo(item.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                ))
            }
          </div>
        </div>
      </div>

      {/* Bottom stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Pending Review', value: overview.pendingSubmissions, icon: Target, color: '#F59E0B' },
          { label: 'Total Submissions', value: overview.totalSubmissions, icon: Activity, color: '#06B6D4' },
          { label: 'Total Clients', value: overview.totalClients, icon: Building2, color: '#10B981' },
          { label: 'TechOps Engineers', value: overview.techOpsCount, icon: Zap, color: '#8B5CF6' },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="group rounded-2xl border border-white/6 bg-white/[0.02] px-5 py-4 flex items-center gap-4 hover:border-white/10 transition-all duration-300">
            <div className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border"
              style={{ background: color + '14', borderColor: color + '30' }}>
              <Icon className="h-5 w-5" style={{ color } as React.CSSProperties} />
            </div>
            <div>
              <p className="text-2xl font-bold text-white leading-none">{value}</p>
              <p className="text-[10px] text-zinc-600 mt-1 uppercase tracking-wider">{label}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── SALES CRM TAB ─────────────────────────────────────────────────────────────
function SalesCrmTab({ reps }: { reps: SalesRep[] }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [sort, setSort] = useState<'deals' | 'conv' | 'leads'>('deals');

  const filtered = reps
    .filter(r => filter === 'all' || r.status === filter)
    .filter(r => !search || r.full_name?.toLowerCase().includes(search.toLowerCase()) || r.email.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sort === 'deals') return b.totalDeals - a.totalDeals;
      if (sort === 'conv') return b.conversionRate - a.conversionRate;
      return b.submissionsCount - a.submissionsCount;
    });

  const totalDeals = reps.reduce((s, r) => s + r.totalDeals, 0);
  const totalCommission = reps.reduce((s, r) => s + r.totalCommission, 0);
  const avgConv = reps.length > 0 ? Math.round(reps.reduce((s, r) => s + r.conversionRate, 0) / reps.length) : 0;

  return (
    <div className="space-y-6">
      {/* CRM header stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Reps', value: reps.length, color: 'text-white' },
          { label: 'Active', value: reps.filter(r => r.status === 'active').length, color: 'text-emerald-300' },
          { label: 'Team Deals', value: fmt(totalDeals), color: 'text-amber-300' },
          { label: 'Avg. Conv. Rate', value: `${avgConv}%`, color: 'text-sky-300' },
        ].map(({ label, value, color }) => (
          <div key={label} className="rounded-2xl border border-white/6 bg-white/[0.025] px-5 py-4">
            <p className={`text-2xl font-bold ${color}`}>{value}</p>
            <p className="text-[10px] text-zinc-600 mt-0.5 uppercase tracking-wide">{label}</p>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap gap-3 items-center">
        <input
          type="text" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search reps..."
          className="rounded-xl border border-white/8 bg-white/[0.04] px-4 py-2 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-white/16 transition-all w-56"
        />
        <div className="flex rounded-xl border border-white/8 overflow-hidden">
          {(['all', 'active', 'inactive'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-3.5 py-2 text-xs font-medium capitalize transition-all ${filter === f ? 'bg-white/8 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}>
              {f}
            </button>
          ))}
        </div>
        <div className="ml-auto flex rounded-xl border border-white/8 overflow-hidden">
          {[['deals', 'By Deals'], ['conv', 'By Conv.'], ['leads', 'By Leads']] .map(([v, l]) => (
            <button key={v} onClick={() => setSort(v as any)}
              className={`px-3.5 py-2 text-xs font-medium transition-all ${sort === v ? 'bg-white/8 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {/* Rep cards */}
      {filtered.length === 0
        ? <div className="py-20 text-center">
            <Users className="h-10 w-10 text-zinc-700 mx-auto mb-3" />
            <p className="text-zinc-500">No sales reps found</p>
          </div>
        : <div className="space-y-3">
            {filtered.map((rep, i) => <SalesRepCard key={rep.id} rep={rep} i={i} />)}
          </div>
      }
    </div>
  );
}

// ── TECHOPS CRM TAB ───────────────────────────────────────────────────────────
function TechOpsCrmTab({ members }: { members: TechOpsMember[] }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [sort, setSort] = useState<'score' | 'clients' | 'agents'>('score');

  const filtered = members
    .filter(m => filter === 'all' || m.status === filter)
    .filter(m => !search || m.full_name.toLowerCase().includes(search.toLowerCase()) || m.email.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sort === 'score') return b.performanceScore - a.performanceScore;
      if (sort === 'clients') return b.managedClients - a.managedClients;
      return b.activeAgents - a.activeAgents;
    });

  const totalClients = Math.max(...members.map(m => m.managedClients), 0);
  const totalAgents = members.reduce((s, m) => s + m.activeAgents, 0);
  const avgScore = members.length > 0 ? Math.round(members.reduce((s, m) => s + m.performanceScore, 0) / members.length) : 0;

  return (
    <div className="space-y-6">
      {/* CRM header stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Engineers', value: members.length, color: 'text-white' },
          { label: 'Active', value: members.filter(m => m.status === 'active').length, color: 'text-emerald-300' },
          { label: 'Active Agents', value: totalAgents, color: 'text-violet-300' },
          { label: 'Avg. Score', value: avgScore, color: 'text-amber-300' },
        ].map(({ label, value, color }) => (
          <div key={label} className="rounded-2xl border border-white/6 bg-white/[0.025] px-5 py-4">
            <p className={`text-2xl font-bold ${color}`}>{value}</p>
            <p className="text-[10px] text-zinc-600 mt-0.5 uppercase tracking-wide">{label}</p>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap gap-3 items-center">
        <input
          type="text" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search engineers..."
          className="rounded-xl border border-white/8 bg-white/[0.04] px-4 py-2 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-white/16 transition-all w-56"
        />
        <div className="flex rounded-xl border border-white/8 overflow-hidden">
          {(['all', 'active', 'inactive'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-3.5 py-2 text-xs font-medium capitalize transition-all ${filter === f ? 'bg-white/8 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}>
              {f}
            </button>
          ))}
        </div>
        <div className="ml-auto flex rounded-xl border border-white/8 overflow-hidden">
          {[['score', 'By Score'], ['clients', 'By Clients'], ['agents', 'By Agents']].map(([v, l]) => (
            <button key={v} onClick={() => setSort(v as any)}
              className={`px-3.5 py-2 text-xs font-medium transition-all ${sort === v ? 'bg-white/8 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0
        ? <div className="py-20 text-center">
            <Zap className="h-10 w-10 text-zinc-700 mx-auto mb-3" />
            <p className="text-zinc-500 mb-2">No TechOps engineers found</p>
            <p className="text-xs text-zinc-700">Run <code className="text-zinc-500">techops_members.sql</code> in Supabase, then add members in the Table Editor</p>
          </div>
        : <div className="space-y-3">
            {filtered.map((m, i) => <TechOpsCard key={m.id} member={m} i={i} />)}
          </div>
      }
    </div>
  );
}

// ── ROOT DASHBOARD ─────────────────────────────────────────────────────────────
export default function AdminDashboard() {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab>('overview');
  const [now, setNow] = useState(new Date());

  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id); }, []);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    try {
      const res = await fetch('/api/admin/overview');
      if (res.status === 401) { router.push('/admin/login'); return; }
      if (res.ok) setData(await res.json());
    } finally { setLoading(false); setRefreshing(false); }
  }, [router]);

  useEffect(() => { load(); }, [load]);

  if (loading) return (
    <div className="min-h-screen bg-black flex items-center justify-center">
      <div className="flex flex-col items-center gap-5">
        <div className="relative h-14 w-14">
          <div className="absolute inset-0 rounded-full border border-amber-400/20 border-t-amber-400 animate-spin" />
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

  const tabs: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }>; count?: number }[] = [
    { id: 'overview', label: 'Overview', icon: Crown },
    { id: 'sales', label: 'Sales CRM', icon: TrendingUp, count: data.salesRepPerformance.length },
    { id: 'techops', label: 'TechOps CRM', icon: Zap, count: data.techOpsPerformance.length },
  ];

  return (
    <div className="min-h-screen bg-[#050505] text-white">
      {/* Ambient */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-64 left-1/2 -translate-x-1/2 w-[900px] h-[600px] rounded-full bg-amber-500/4 blur-[160px]" />
        <div className="absolute top-1/2 -right-64 w-[500px] h-[500px] rounded-full bg-violet-500/3 blur-[120px]" />
      </div>

      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-white/5 bg-[#050505]/85 backdrop-blur-2xl">
        <div className="mx-auto max-w-7xl px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-400/25 bg-amber-400/8 shadow-[0_0_20px_rgba(251,191,36,0.15)]">
              <Crown className="h-4 w-4 text-amber-300" />
            </div>
            <div className="hidden sm:block">
              <p className="text-sm font-semibold text-white">MG&CO</p>
              <p className="text-[10px] text-zinc-600">CEO Command Center</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/8 px-2.5 py-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[10px] text-emerald-300 font-medium tracking-wide">Live</span>
            </div>
            <p className="hidden lg:block font-mono text-xs text-zinc-600">
              {now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </p>
            <button onClick={() => load(true)} disabled={refreshing}
              className="flex items-center gap-1.5 rounded-lg border border-white/8 bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-400 hover:text-white transition-all disabled:opacity-50">
              <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:block">Refresh</span>
            </button>
            <button onClick={async () => { await fetch('/api/admin/auth/logout', { method: 'POST' }); router.push('/admin/login'); }}
              className="flex items-center gap-1.5 rounded-lg border border-red-500/15 bg-red-500/5 px-3 py-1.5 text-xs text-red-400 hover:text-red-300 transition-all">
              <LogOut className="h-3 w-3" />
              <span className="hidden sm:block">Sign out</span>
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="mx-auto max-w-7xl px-6 flex gap-0 border-t border-white/4">
          {tabs.map(({ id, label, icon: Icon, count }) => (
            <button key={id} onClick={() => setTab(id)}
              className={`relative flex items-center gap-2 px-5 py-3 text-sm font-medium transition-all ${tab === id ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'}`}>
              <Icon className="h-3.5 w-3.5" />
              {label}
              {count !== undefined && count > 0 && (
                <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${tab === id ? 'bg-white/10 text-white' : 'bg-white/5 text-zinc-500'}`}>
                  {count}
                </span>
              )}
              {tab === id && (
                <motion.div layoutId="tab-indicator"
                  className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />
              )}
            </button>
          ))}
        </div>
      </header>

      {/* Content */}
      <main className="mx-auto max-w-7xl px-6 py-8">
        <AnimatePresence mode="wait">
          <motion.div key={tab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25, ease: 'easeInOut' }}
          >
            {tab === 'overview' && <OverviewTab data={data} />}
            {tab === 'sales' && <SalesCrmTab reps={data.salesRepPerformance} />}
            {tab === 'techops' && <TechOpsCrmTab members={data.techOpsPerformance} />}
          </motion.div>
        </AnimatePresence>
        <p className="mt-10 pb-4 text-center text-[10px] text-zinc-800 tracking-widest uppercase">
          MG&CO Admin · CEO Access Only · {now.getFullYear()}
        </p>
      </main>
    </div>
  );
}
