'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { motion, AnimatePresence } from 'framer-motion';
import {
  TrendingUp,
  Plus,
  FileText,
  DollarSign,
  Clock,
  CheckCircle2,
  XCircle,
  LogOut,
  ChevronRight,
  Sparkles,
  Target,
  Users,
  UserCircle,
  Shield,
  CalendarDays,
  BarChart3,
  X,
  Activity,
  Award,
  ArrowUpRight,
} from 'lucide-react';

type Submission = {
  id: string;
  business_name: string;
  owner_name: string;
  industry: string;
  status: string;
  created_at: string;
};

type Commission = {
  id: string;
  client_name: string;
  commission_amount: number;
  status: string;
  created_at: string;
};

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: React.ComponentType<{ className?: string }> }> = {
  pending:   { label: 'Pending',   color: 'text-amber-300 bg-amber-500/10 border-amber-500/25',    icon: Clock },
  reviewing: { label: 'Reviewing', color: 'text-sky-300   bg-sky-500/10   border-sky-500/25',      icon: FileText },
  approved:  { label: 'Approved',  color: 'text-violet-300 bg-violet-500/10 border-violet-500/25', icon: CheckCircle2 },
  converted: { label: 'Converted', color: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25', icon: CheckCircle2 },
  rejected:  { label: 'Rejected',  color: 'text-red-300   bg-red-500/10   border-red-500/25',      icon: XCircle },
};

const BIZ_COLORS = [
  'from-violet-500 to-purple-700',
  'from-blue-500 to-cyan-700',
  'from-emerald-500 to-teal-700',
  'from-amber-500 to-orange-700',
  'from-rose-500 to-pink-700',
  'from-indigo-500 to-blue-700',
];

function colorForName(name: string): string {
  let n = 0;
  for (const c of name) n += c.charCodeAt(0);
  return BIZ_COLORS[n % BIZ_COLORS.length];
}

function genSalesId(uuid: string | null): string {
  if (!uuid) return 'SALES-0000';
  const hex = uuid.replace(/-/g, '').slice(0, 8);
  const num = parseInt(hex, 16) % 10000;
  return `SALES-${String(num).padStart(4, '0')}`;
}

function timeGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function Counter({ to, prefix = '', loading }: { to: number; prefix?: string; loading: boolean }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (loading) return;
    let raf: number;
    const t0 = Date.now();
    const dur = 1100;
    const tick = () => {
      const p = Math.min((Date.now() - t0) / dur, 1);
      const e = 1 - Math.pow(1 - p, 3);
      setCount(Math.round(e * to));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, loading]);
  if (loading) return <>—</>;
  return <>{prefix}{count.toLocaleString()}</>;
}

const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.07 } } };
const fadeUp = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { type: 'spring' as const, stiffness: 380, damping: 28 } },
};

export default function SalesRepDashboard() {
  const router = useRouter();
  const supabase = createClient();

  const [userEmail, setUserEmail]   = useState('');
  const [repName, setRepName]       = useState('');
  const [repId, setRepId]           = useState<string | null>(null);
  const [repJoinedAt, setRepJoinedAt] = useState<string | null>(null);
  const [monthlyGoal, setMonthlyGoal] = useState(5000);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [loading, setLoading]       = useState(true);
  const [showProfile, setShowProfile] = useState(false);

  const now = new Date();

  const thisMonthSubs = submissions.filter(s => {
    const d = new Date(s.created_at);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  const pendingCount   = submissions.filter(s => s.status === 'pending' || s.status === 'reviewing').length;
  const convertedCount = submissions.filter(s => s.status === 'converted').length;
  const totalCommission = commissions.reduce((sum, c) => sum + (c.commission_amount || 0), 0);
  const paidCommission  = commissions.filter(c => c.status === 'paid').reduce((sum, c) => sum + c.commission_amount, 0);
  const goalPct = monthlyGoal > 0 ? Math.min((totalCommission / monthlyGoal) * 100, 100) : 0;

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push('/salesrep/login'); return; }
      setUserEmail(user.email || '');

      const [subsRes, commsRes, repRes] = await Promise.all([
        fetch('/api/salesrep/submissions'),
        fetch('/api/salesrep/commissions'),
        fetch('/api/salesrep/me'),
      ]);

      if (subsRes.ok) {
        const j = await subsRes.json();
        setSubmissions(Array.isArray(j) ? j : j.submissions || []);
      }
      if (commsRes.ok) {
        const j = await commsRes.json();
        setCommissions(Array.isArray(j) ? j : j.commissions || []);
      }
      if (repRes.ok) {
        const rep = await repRes.json();
        setRepName(rep.full_name || '');
        setRepId(rep.id || null);
        setRepJoinedAt(rep.created_at || null);
        if (rep.monthly_goal) setMonthlyGoal(rep.monthly_goal);
      }

      setLoading(false);
    }
    init();
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut({ scope: 'local' });
    router.push('/');
  };

  const displayName  = repName || userEmail.split('@')[0] || 'Sales Rep';
  const firstName    = displayName.split(' ')[0];
  const initials     = displayName.split(' ').map((w: string) => w[0]).join('').toUpperCase().slice(0, 2);
  const avatarGrad   = colorForName(displayName);
  const greeting     = timeGreeting();
  const dateStr      = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#07070f] text-white">

      {/* ── Background ── */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <div className="absolute -left-60 -top-60 h-[700px] w-[700px] rounded-full bg-violet-700/10 blur-[130px]" />
        <div className="absolute -right-40 top-0 h-[500px] w-[500px] rounded-full bg-blue-600/8 blur-[110px]" />
        <div className="absolute bottom-0 left-1/3 h-[450px] w-[450px] rounded-full bg-emerald-600/7 blur-[110px]" />
        <div
          className="absolute inset-0 opacity-[0.13]"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.4) 1px, transparent 1px)',
            backgroundSize: '30px 30px',
          }}
        />
      </div>

      {/* ── Nav ── */}
      <nav className="sticky top-0 z-30 border-b border-white/[0.055] bg-[#07070f]/75 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-violet-800 shadow-lg shadow-violet-500/25">
              <TrendingUp className="h-4 w-4 text-white" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-sm font-bold tracking-tight text-white">MG&CO</span>
              <span className="rounded-full border border-violet-500/25 bg-violet-500/12 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-violet-300">
                Sales
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/salesrep/onboarding/new"
              className="hidden sm:inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-violet-500/20 transition-all hover:scale-[1.02] hover:shadow-violet-500/35 active:scale-[0.98]"
            >
              <Plus className="h-3.5 w-3.5" />
              New Submission
            </Link>
            <button
              onClick={() => setShowProfile(true)}
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-neutral-400 transition-all hover:bg-white/[0.08] hover:text-white"
            >
              <UserCircle className="h-4 w-4" />
              <span className="hidden sm:block">My Profile</span>
            </button>
            <button
              onClick={() => setShowProfile(true)}
              className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${avatarGrad} text-xs font-bold text-white shadow-md transition-all hover:scale-105`}
            >
              {initials || 'SR'}
            </button>
          </div>
        </div>
      </nav>

      <main className="relative z-10 mx-auto max-w-7xl px-6 py-10">

        {/* ── Greeting ── */}
        <motion.div
          className="mb-10"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="mb-2.5 flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-medium text-neutral-400">
                  <Sparkles className="h-3 w-3 text-violet-400" />
                  {greeting}
                </span>
                <span className="text-xs text-neutral-700">{dateStr}</span>
              </div>
              <h1 className="text-[2.75rem] font-extrabold leading-none tracking-tight md:text-5xl">
                Hey, {firstName} 👋
              </h1>
              <p className="mt-2.5 text-base text-neutral-500">
                {loading
                  ? 'Loading your dashboard…'
                  : submissions.length === 0
                    ? "Ready to close your first deal? Let's go."
                    : pendingCount > 0
                      ? `You have ${pendingCount} submission${pendingCount !== 1 ? 's' : ''} awaiting TechOps review.`
                      : "All clear — no submissions pending review right now."}
              </p>
            </div>

            {!loading && convertedCount > 0 && (
              <motion.div
                className="flex shrink-0 items-center gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] px-4 py-3"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.3 }}
              >
                <Award className="h-5 w-5 text-emerald-400 shrink-0" />
                <div>
                  <div className="text-sm font-bold text-emerald-300">{convertedCount} converted</div>
                  <div className="text-[11px] text-emerald-600">of {submissions.length} total</div>
                </div>
              </motion.div>
            )}
          </div>
        </motion.div>

        {/* ── Stats Grid ── */}
        <motion.div
          className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4"
          variants={stagger}
          initial="hidden"
          animate="show"
        >
          {/* Total Submissions */}
          <motion.div variants={fadeUp} className="group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5 transition-all hover:border-violet-500/30 hover:bg-white/[0.045]">
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-violet-500/6 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
            <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-violet-500/20 bg-violet-500/10">
              <FileText className="h-4 w-4 text-violet-400" />
            </div>
            <div className="text-[2.6rem] font-extrabold leading-none tracking-tight text-white">
              <Counter to={submissions.length} loading={loading} />
            </div>
            <div className="mt-2 text-sm font-medium text-neutral-400">Total Submissions</div>
            <div className="mt-0.5 text-xs text-neutral-700">all time</div>
          </motion.div>

          {/* This Month */}
          <motion.div variants={fadeUp} className="group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5 transition-all hover:border-sky-500/30 hover:bg-white/[0.045]">
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-sky-500/6 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
            <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-sky-500/20 bg-sky-500/10">
              <Users className="h-4 w-4 text-sky-400" />
            </div>
            <div className="text-[2.6rem] font-extrabold leading-none tracking-tight text-white">
              <Counter to={thisMonthSubs.length} loading={loading} />
            </div>
            <div className="mt-2 text-sm font-medium text-neutral-400">This Month</div>
            <div className="mt-0.5 text-xs text-neutral-700">new leads submitted</div>
          </motion.div>

          {/* Awaiting Review */}
          <motion.div variants={fadeUp} className="group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5 transition-all hover:border-amber-500/30 hover:bg-white/[0.045]">
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-amber-500/6 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
            <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/20 bg-amber-500/10">
              <Clock className="h-4 w-4 text-amber-400" />
            </div>
            <div className="text-[2.6rem] font-extrabold leading-none tracking-tight text-white">
              <Counter to={pendingCount} loading={loading} />
            </div>
            <div className="mt-2 text-sm font-medium text-neutral-400">Awaiting Review</div>
            <div className="mt-0.5 text-xs text-neutral-700">by TechOps</div>
          </motion.div>

          {/* Commission */}
          <motion.div variants={fadeUp} className="group relative overflow-hidden rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.04] p-5 transition-all hover:border-emerald-500/40 hover:bg-emerald-500/[0.07]">
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-emerald-500/8 to-transparent" />
            <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/12">
              <DollarSign className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="text-[2.6rem] font-extrabold leading-none tracking-tight text-emerald-300">
              {loading ? '—' : `$${totalCommission.toLocaleString()}`}
            </div>
            <div className="mt-2 text-sm font-medium text-emerald-400/70">Commission Earned</div>
            <div className="mt-0.5 text-xs text-emerald-700">${paidCommission.toLocaleString()} paid out</div>
          </motion.div>
        </motion.div>

        {/* ── Pipeline Strip ── */}
        {!loading && submissions.length > 0 && (
          <motion.div
            className="mb-8 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.32, duration: 0.4 }}
          >
            <div className="mb-3.5 flex items-center gap-2">
              <Activity className="h-3.5 w-3.5 text-neutral-600" />
              <span className="text-[11px] font-bold uppercase tracking-widest text-neutral-600">Pipeline</span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {[
                { label: 'Submitted', count: submissions.length,                                          color: 'text-neutral-300 bg-white/[0.06]  border-white/[0.1]' },
                { label: 'In Review', count: submissions.filter(s => s.status === 'reviewing').length,    color: 'text-sky-300    bg-sky-500/10      border-sky-500/25' },
                { label: 'Approved',  count: submissions.filter(s => s.status === 'approved').length,     color: 'text-violet-300 bg-violet-500/10   border-violet-500/25' },
                { label: 'Converted', count: convertedCount,                                              color: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25' },
                { label: 'Rejected',  count: submissions.filter(s => s.status === 'rejected').length,     color: 'text-red-300    bg-red-500/10      border-red-500/25' },
              ].map((stage, i) => (
                <div key={stage.label} className="flex items-center gap-1.5 shrink-0">
                  {i > 0 && <ChevronRight className="h-3 w-3 shrink-0 text-neutral-800" />}
                  <div className={`flex items-center gap-2 rounded-full border px-3 py-1.5 ${stage.color}`}>
                    <span className="text-base font-extrabold">{stage.count}</span>
                    <span className="text-[11px] font-semibold opacity-70">{stage.label}</span>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* ── Main Content Grid ── */}
        <div className="grid gap-6 lg:grid-cols-3">

          {/* Recent Submissions */}
          <motion.div
            className="lg:col-span-2"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.28, duration: 0.42 }}
          >
            <div className="h-full rounded-2xl border border-white/[0.07] bg-white/[0.02] overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
                <h2 className="font-semibold text-white">Recent Submissions</h2>
                <Link
                  href="/salesrep/submissions"
                  className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-neutral-500 transition-all hover:bg-white/[0.09] hover:text-white"
                >
                  View all <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>

              {loading ? (
                <div className="space-y-px p-2">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="flex animate-pulse items-center gap-4 rounded-xl px-3 py-3.5">
                      <div className="h-9 w-9 shrink-0 rounded-xl bg-white/[0.05]" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3 w-36 rounded-full bg-white/[0.05]" />
                        <div className="h-2.5 w-24 rounded-full bg-white/[0.05]" />
                      </div>
                      <div className="h-5 w-20 rounded-full bg-white/[0.05]" />
                    </div>
                  ))}
                </div>
              ) : submissions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/[0.07] bg-white/[0.03]">
                    <FileText className="h-6 w-6 text-neutral-700" />
                  </div>
                  <p className="text-sm font-semibold text-neutral-400">No submissions yet</p>
                  <p className="mt-1 text-xs text-neutral-700">Your pipeline is empty — time to fill it up.</p>
                  <Link
                    href="/salesrep/onboarding/new"
                    className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-500/20 transition-all hover:scale-[1.02]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Submit your first client
                  </Link>
                </div>
              ) : (
                <div className="space-y-px p-2">
                  {submissions.slice(0, 8).map((sub, i) => {
                    const cfg  = STATUS_CONFIG[sub.status] || STATUS_CONFIG.pending;
                    const Icon = cfg.icon;
                    const biz  = sub.business_name || '?';
                    const bizInitials = biz.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();
                    const bizColor    = colorForName(biz);
                    return (
                      <motion.div
                        key={sub.id}
                        className="group flex items-center gap-3.5 rounded-xl px-3 py-3 transition-all hover:bg-white/[0.035]"
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.3 + i * 0.045, duration: 0.3 }}
                      >
                        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${bizColor} text-[11px] font-bold text-white shadow-sm`}>
                          {bizInitials}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-white transition-colors group-hover:text-violet-100">
                            {sub.business_name}
                          </p>
                          <p className="text-xs text-neutral-600">
                            {sub.owner_name}
                            {sub.industry && <> &middot; {sub.industry}</>}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${cfg.color}`}>
                            <Icon className="h-2.5 w-2.5" />
                            {cfg.label}
                          </span>
                          <span className="text-[10px] text-neutral-800">
                            {new Date(sub.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                          </span>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>

          {/* ── Right Sidebar ── */}
          <div className="space-y-4">

            {/* Onboard CTA */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.32, duration: 0.4 }}
            >
              <Link
                href="/salesrep/onboarding/new"
                className="group block rounded-2xl border border-violet-500/20 bg-gradient-to-br from-violet-600/15 via-violet-800/8 to-transparent p-5 transition-all hover:border-violet-500/40 hover:shadow-[0_0_45px_rgba(139,92,246,0.13)]"
              >
                <div className="mb-3.5 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-violet-700 shadow-lg shadow-violet-500/25">
                  <Plus className="h-5 w-5 text-white" />
                </div>
                <h3 className="font-bold text-white">Onboard New Client</h3>
                <p className="mt-1 text-sm text-neutral-500">Submit a new client intake form to TechOps.</p>
                <div className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-violet-300 transition-colors group-hover:text-violet-200">
                  Start form
                  <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            </motion.div>

            {/* Monthly Goal */}
            <motion.div
              className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.37, duration: 0.4 }}
            >
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Target className="h-4 w-4 text-amber-400" />
                  <h3 className="text-sm font-semibold text-white">Monthly Goal</h3>
                </div>
                <span className="text-xs font-bold text-amber-400">{Math.round(goalPct)}%</span>
              </div>
              <div className="mb-3 h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.35)]"
                  initial={{ width: 0 }}
                  animate={{ width: `${goalPct}%` }}
                  transition={{ delay: 0.55, duration: 1.2, ease: [0.25, 0.46, 0.45, 0.94] }}
                />
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-neutral-500">${totalCommission.toLocaleString()} earned</span>
                <span className="text-neutral-700">goal: ${monthlyGoal.toLocaleString()}</span>
              </div>
            </motion.div>

            {/* Commission Snapshot */}
            <motion.div
              className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.42, duration: 0.4 }}
            >
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <DollarSign className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-sm font-semibold text-white">Commissions</h3>
                </div>
                <Link
                  href="/salesrep/commissions"
                  className="text-[11px] text-neutral-700 transition-colors hover:text-neutral-400"
                >
                  View all →
                </Link>
              </div>

              {loading ? (
                <div className="space-y-2.5">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="flex animate-pulse justify-between">
                      <div className="h-3 w-28 rounded-full bg-white/[0.05]" />
                      <div className="h-3 w-14 rounded-full bg-white/[0.05]" />
                    </div>
                  ))}
                </div>
              ) : commissions.length === 0 ? (
                <div className="py-3 text-center">
                  <p className="text-xs text-neutral-600">No commissions yet.</p>
                  <p className="text-xs text-neutral-800">Close a deal to start earning!</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {commissions.slice(0, 4).map(c => (
                    <div key={c.id} className="flex items-center justify-between gap-2">
                      <p className="min-w-0 flex-1 truncate text-xs font-medium text-neutral-400">{c.client_name}</p>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className={`text-xs font-bold ${c.status === 'paid' ? 'text-emerald-400' : 'text-amber-400'}`}>
                          ${c.commission_amount.toLocaleString()}
                        </span>
                        <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${c.status === 'paid' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'}`}>
                          {c.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>

            {/* Quick Nav */}
            <motion.div
              className="overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.02]"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.47, duration: 0.4 }}
            >
              {[
                { href: '/salesrep/submissions', label: 'All Submissions', icon: FileText,   color: 'text-violet-400' },
                { href: '/salesrep/commissions', label: 'My Commissions',  icon: DollarSign, color: 'text-emerald-400' },
              ].map((item, i) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center justify-between px-5 py-3.5 transition-all hover:bg-white/[0.04] ${i > 0 ? 'border-t border-white/[0.05]' : ''}`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className={`h-4 w-4 ${item.color}`} />
                      <span className="text-sm font-medium text-neutral-300">{item.label}</span>
                    </div>
                    <ChevronRight className="h-4 w-4 text-neutral-700" />
                  </Link>
                );
              })}
            </motion.div>
          </div>
        </div>
      </main>

      {/* ── Profile Modal ── */}
      <AnimatePresence>
        {showProfile && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="absolute inset-0 bg-black/75 backdrop-blur-md"
              onClick={() => setShowProfile(false)}
            />
            <motion.div
              className="relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-white/10 bg-[#0d0d16] shadow-2xl"
              initial={{ opacity: 0, scale: 0.9, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 24 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            >
              {/* Gradient header banner */}
              <div className={`relative h-24 bg-gradient-to-br ${avatarGrad} overflow-hidden`}>
                <div className="absolute inset-0 bg-black/25" />
                <div
                  className="absolute inset-0 opacity-[0.18]"
                  style={{
                    backgroundImage: 'radial-gradient(rgba(255,255,255,0.55) 1px, transparent 1px)',
                    backgroundSize: '14px 14px',
                  }}
                />
                <button
                  onClick={() => setShowProfile(false)}
                  className="absolute right-3 top-3 rounded-lg p-1.5 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="px-6 pb-6">
                {/* Avatar overlapping header */}
                <div className="-mt-8 mb-4 flex items-end justify-between">
                  <div className={`flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br ${avatarGrad} border-[3px] border-[#0d0d16] text-xl font-extrabold text-white shadow-xl`}>
                    {initials || 'SR'}
                  </div>
                  <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-violet-500/25 bg-violet-500/10 px-2.5 py-1 text-[11px] font-semibold text-violet-300">
                    <Shield className="h-3 w-3" />
                    Sales Representative
                  </div>
                </div>

                <div className="mb-0.5 text-xl font-bold text-white">{displayName}</div>
                <div className="mb-5 text-sm text-neutral-500">{userEmail}</div>

                {/* Employee ID */}
                <div className="mb-5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-widest text-neutral-700">Employee ID</div>
                  <div className="font-mono text-lg font-bold text-violet-300">{genSalesId(repId)}</div>
                </div>

                {/* Info rows */}
                <div className="mb-5 space-y-3">
                  <div className="flex items-center gap-3 text-sm">
                    <CalendarDays className="h-4 w-4 shrink-0 text-neutral-700" />
                    <span className="text-neutral-500">Date Joined</span>
                    <span className="ml-auto font-medium text-white">
                      {repJoinedAt
                        ? new Date(repJoinedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
                        : '—'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-sm">
                    <div className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_7px_rgba(52,211,153,0.7)]" />
                    <span className="text-neutral-500">Status</span>
                    <span className="ml-auto font-medium text-emerald-300">Active</span>
                  </div>
                </div>

                {/* Performance */}
                <div className="mb-5">
                  <div className="mb-3 flex items-center gap-2">
                    <BarChart3 className="h-3.5 w-3.5 text-neutral-700" />
                    <span className="text-[11px] font-bold uppercase tracking-widest text-neutral-700">My Performance</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-3 text-center">
                      <div className="text-2xl font-extrabold text-white">{loading ? '—' : submissions.length}</div>
                      <div className="mt-0.5 text-[10px] text-neutral-600">Submitted</div>
                    </div>
                    <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-3 text-center">
                      <div className="text-2xl font-extrabold text-white">{loading ? '—' : thisMonthSubs.length}</div>
                      <div className="mt-0.5 text-[10px] text-neutral-600">This Month</div>
                    </div>
                    <div className="rounded-xl border border-emerald-500/15 bg-emerald-500/[0.05] p-3 text-center">
                      <div className="text-2xl font-extrabold text-emerald-300">{loading ? '—' : convertedCount}</div>
                      <div className="mt-0.5 text-[10px] text-emerald-700">Converted</div>
                    </div>
                  </div>
                </div>

                {/* Sign out */}
                <button
                  onClick={handleSignOut}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-red-500/15 bg-red-500/[0.05] px-4 py-3 text-sm font-medium text-red-400 transition-all hover:bg-red-500/10 hover:text-red-300"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
