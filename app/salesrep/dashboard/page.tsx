'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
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
  pending:   { label: 'Pending Review', color: 'text-amber-300 bg-amber-500/10 border-amber-500/20', icon: Clock },
  reviewing: { label: 'Reviewing',      color: 'text-sky-300   bg-sky-500/10   border-sky-500/20',   icon: FileText },
  approved:  { label: 'Approved',       color: 'text-violet-300 bg-violet-500/10 border-violet-500/20', icon: CheckCircle2 },
  converted: { label: 'Converted',      color: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/20', icon: CheckCircle2 },
  rejected:  { label: 'Rejected',       color: 'text-red-300   bg-red-500/10   border-red-500/20',   icon: XCircle },
};

function genSalesId(uuid: string | null): string {
  if (!uuid) return 'SALES-0000';
  const hex = uuid.replace(/-/g, '').slice(0, 8);
  const num = parseInt(hex, 16) % 10000;
  return `SALES-${String(num).padStart(4, '0')}`;
}

export default function SalesRepDashboard() {
  const router = useRouter();
  const supabase = createClient();

  const [userEmail, setUserEmail] = useState('');
  const [repName, setRepName] = useState('');
  const [repId, setRepId] = useState<string | null>(null);
  const [repJoinedAt, setRepJoinedAt] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [loading, setLoading] = useState(true);
  const [showProfile, setShowProfile] = useState(false);

  // Derived stats
  const thisMonthSubs = submissions.filter((s) => {
    const d = new Date(s.created_at);
    const now = new Date();
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  const pendingCount = submissions.filter((s) => s.status === 'pending' || s.status === 'reviewing').length;
  const totalCommission = commissions.reduce((sum, c) => sum + (c.commission_amount || 0), 0);
  const paidCommission = commissions
    .filter((c) => c.status === 'paid')
    .reduce((sum, c) => sum + c.commission_amount, 0);

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push('/salesrep/login'); return; }
      setUserEmail(user.email || '');

      const [subsRes, commsRes] = await Promise.all([
        fetch('/api/salesrep/submissions'),
        fetch('/api/salesrep/commissions'),
      ]);

      if (subsRes.ok) {
        const j = await subsRes.json();
        setSubmissions(Array.isArray(j) ? j : j.submissions || []);
      }
      if (commsRes.ok) {
        const j = await commsRes.json();
        setCommissions(Array.isArray(j) ? j : j.commissions || []);
      }

      const repRes = await fetch('/api/salesrep/me');
      if (repRes.ok) {
        const rep = await repRes.json();
        setRepName(rep.full_name || '');
        setRepId(rep.id || null);
        setRepJoinedAt(rep.created_at || null);
      }

      setLoading(false);
    }
    init();
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  const displayName = repName || userEmail.split('@')[0] || 'Sales Rep';
  const initials = displayName.split(' ').map((w: string) => w[0]).join('').toUpperCase().slice(0, 2);

  return (
    <div className="min-h-screen bg-[#030303] text-white">
      {/* Background glows */}
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(139,92,246,0.08),transparent_45%),radial-gradient(circle_at_80%_80%,rgba(245,158,11,0.06),transparent_45%)]" />

      {/* Top nav */}
      <nav className="sticky top-0 z-30 border-b border-white/5 bg-zinc-950/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-500/20 bg-violet-500/10">
              <TrendingUp className="h-4.5 w-4.5 text-violet-400" />
            </div>
            <div>
              <span className="text-sm font-bold text-white">MG&CO</span>
              <span className="ml-1.5 rounded-full border border-violet-500/20 bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-violet-300">Sales</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/salesrep/onboarding/new"
              className="hidden sm:inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition-all hover:bg-violet-500 hover:shadow-[0_0_20px_rgba(139,92,246,0.3)]"
            >
              <Plus className="h-4 w-4" /> New Submission
            </Link>
            <button
              onClick={() => setShowProfile(true)}
              className="flex items-center gap-2 rounded-xl border border-violet-500/20 bg-violet-500/10 px-3 py-2 text-sm text-violet-300 transition-colors hover:bg-violet-500/20 hover:text-violet-200"
            >
              <UserCircle className="h-4 w-4" />
              <span className="hidden sm:block">My Profile</span>
            </button>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-500/20 bg-violet-500/10 text-xs font-bold text-violet-300">
              {initials || 'SR'}
            </div>
          </div>
        </div>
      </nav>

      <main className="mx-auto max-w-7xl px-6 py-8">
        {/* Greeting */}
        <div className="mb-8">
          <div className="flex items-center gap-2 text-sm text-neutral-500">
            <Sparkles className="h-3.5 w-3.5 text-violet-400" />
            <span>Welcome back</span>
          </div>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight md:text-4xl">
            Hey, {displayName.split(' ')[0]} 👋
          </h1>
          <p className="mt-1 text-neutral-500">Here's your sales activity at a glance.</p>
        </div>

        {/* Stats grid */}
        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            icon={FileText}
            iconColor="text-violet-400"
            iconBg="bg-violet-500/10 border-violet-500/20"
            label="Total Submissions"
            value={loading ? '—' : String(submissions.length)}
            sub="all time"
          />
          <StatCard
            icon={Users}
            iconColor="text-sky-400"
            iconBg="bg-sky-500/10 border-sky-500/20"
            label="This Month"
            value={loading ? '—' : String(thisMonthSubs.length)}
            sub="new leads"
          />
          <StatCard
            icon={Clock}
            iconColor="text-amber-400"
            iconBg="bg-amber-500/10 border-amber-500/20"
            label="Awaiting Review"
            value={loading ? '—' : String(pendingCount)}
            sub="by TechOps"
          />
          <StatCard
            icon={DollarSign}
            iconColor="text-emerald-400"
            iconBg="bg-emerald-500/10 border-emerald-500/20"
            label="Commission Earned"
            value={loading ? '—' : `$${totalCommission.toLocaleString()}`}
            sub={`$${paidCommission.toLocaleString()} paid out`}
            highlight
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Recent Submissions */}
          <div className="lg:col-span-2">
            <div className="rounded-2xl border border-white/8 bg-zinc-900/50">
              <div className="flex items-center justify-between border-b border-white/5 px-5 py-4">
                <h2 className="font-semibold text-white">Recent Submissions</h2>
                <Link
                  href="/salesrep/submissions"
                  className="flex items-center gap-1 text-xs text-violet-400 transition-colors hover:text-violet-300"
                >
                  View all <ChevronRight className="h-3 w-3" />
                </Link>
              </div>

              {loading ? (
                <div className="px-5 py-8 text-center text-sm text-neutral-600">Loading…</div>
              ) : submissions.length === 0 ? (
                <div className="px-5 py-10 text-center">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-white/8 bg-white/5">
                    <FileText className="h-5 w-5 text-neutral-600" />
                  </div>
                  <p className="text-sm text-neutral-500">No submissions yet.</p>
                  <Link
                    href="/salesrep/onboarding/new"
                    className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-violet-400 hover:text-violet-300"
                  >
                    <Plus className="h-4 w-4" /> Submit your first client
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-white/5">
                  {submissions.slice(0, 6).map((sub) => {
                    const cfg = STATUS_CONFIG[sub.status] || STATUS_CONFIG.pending;
                    const Icon = cfg.icon;
                    return (
                      <div key={sub.id} className="flex items-center justify-between px-5 py-3.5 transition-colors hover:bg-white/3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-white">{sub.business_name}</p>
                          <p className="text-xs text-neutral-500">
                            {sub.owner_name} &nbsp;·&nbsp; {sub.industry}
                          </p>
                        </div>
                        <div className="ml-4 shrink-0">
                          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${cfg.color}`}>
                            <Icon className="h-3 w-3" />
                            {cfg.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right column */}
          <div className="space-y-4">
            {/* Quick Action */}
            <Link
              href="/salesrep/onboarding/new"
              className="group block rounded-2xl border border-violet-500/20 bg-gradient-to-br from-violet-600/15 to-violet-900/10 p-5 transition-all duration-300 hover:border-violet-500/40 hover:shadow-[0_0_30px_rgba(139,92,246,0.15)]"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-violet-500/20 bg-violet-500/15">
                <Plus className="h-5 w-5 text-violet-300" />
              </div>
              <h3 className="font-bold text-white">Onboard New Client</h3>
              <p className="mt-1 text-sm text-neutral-500">Submit a new client intake form to TechOps.</p>
              <div className="mt-4 flex items-center gap-1.5 text-sm font-medium text-violet-300 transition-colors group-hover:text-violet-200">
                Start form <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>

            {/* Commission snapshot */}
            <div className="rounded-2xl border border-white/8 bg-zinc-900/50 p-5">
              <div className="mb-4 flex items-center gap-2">
                <Target className="h-4 w-4 text-amber-400" />
                <h3 className="font-semibold text-white">Commission Snapshot</h3>
              </div>

              {loading ? (
                <p className="text-sm text-neutral-600">Loading…</p>
              ) : commissions.length === 0 ? (
                <p className="text-sm text-neutral-600">No commissions yet. Close a deal!</p>
              ) : (
                <div className="space-y-2.5">
                  {commissions.slice(0, 4).map((c) => (
                    <div key={c.id} className="flex items-center justify-between">
                      <span className="truncate text-sm text-neutral-400">{c.client_name}</span>
                      <span className={`text-sm font-semibold ${c.status === 'paid' ? 'text-emerald-400' : 'text-amber-400'}`}>
                        ${c.commission_amount.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <Link
                href="/salesrep/commissions"
                className="mt-4 flex items-center gap-1 text-xs text-neutral-500 transition-colors hover:text-neutral-300"
              >
                View full breakdown <ChevronRight className="h-3 w-3" />
              </Link>
            </div>

            {/* Nav links */}
            <div className="rounded-2xl border border-white/8 bg-zinc-900/50 overflow-hidden">
              {[
                { href: '/salesrep/submissions', label: 'All Submissions', icon: FileText },
                { href: '/salesrep/commissions', label: 'My Commissions', icon: DollarSign },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex items-center justify-between px-5 py-3.5 transition-colors hover:bg-white/5 border-b border-white/5 last:border-0"
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="h-4 w-4 text-neutral-500" />
                      <span className="text-sm text-neutral-300">{item.label}</span>
                    </div>
                    <ChevronRight className="h-4 w-4 text-neutral-600" />
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </main>

      {/* My Profile modal */}
      {showProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setShowProfile(false)} />
          <div className="relative z-10 w-full max-w-md rounded-3xl border border-violet-500/20 bg-zinc-900 shadow-2xl overflow-hidden">
            <div className="h-0.5 bg-gradient-to-r from-transparent via-violet-500/60 to-transparent" />

            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/5 px-6 py-4">
              <h3 className="font-bold text-white">My Profile</h3>
              <button onClick={() => setShowProfile(false)} className="rounded-lg p-1.5 text-neutral-500 transition-colors hover:bg-white/8 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Avatar + name */}
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-violet-500/30 bg-violet-500/10 text-xl font-bold text-violet-300">
                  {initials || 'SR'}
                </div>
                <div>
                  <div className="text-lg font-bold text-white">{displayName}</div>
                  <div className="text-sm text-neutral-400">{userEmail}</div>
                  <div className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-violet-500/20 bg-violet-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-violet-300">
                    <Shield className="h-3 w-3" />
                    Sales Representative
                  </div>
                </div>
              </div>

              {/* Employee ID */}
              <div className="rounded-2xl border border-white/8 bg-zinc-800/50 px-5 py-4">
                <div className="text-[10px] font-semibold uppercase tracking-widest text-neutral-500 mb-1">Employee ID</div>
                <div className="text-lg font-mono font-bold text-violet-300">{genSalesId(repId)}</div>
              </div>

              {/* Info rows */}
              <div className="space-y-3">
                <div className="flex items-center gap-3 text-sm">
                  <CalendarDays className="h-4 w-4 text-neutral-500 shrink-0" />
                  <span className="text-neutral-400">Date Joined</span>
                  <span className="ml-auto font-medium text-white">
                    {repJoinedAt
                      ? new Date(repJoinedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
                      : '—'}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <div className="h-2 w-2 rounded-full bg-violet-400 shrink-0" />
                  <span className="text-neutral-400">Status</span>
                  <span className="ml-auto font-medium text-violet-300">Active</span>
                </div>
              </div>

              {/* Performance */}
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <BarChart3 className="h-4 w-4 text-violet-400" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">My Performance</span>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-white/8 bg-zinc-800/40 p-3 text-center">
                    <div className="text-2xl font-extrabold text-white">{loading ? '—' : submissions.length}</div>
                    <div className="mt-0.5 text-[10px] text-neutral-500">Submissions</div>
                  </div>
                  <div className="rounded-xl border border-white/8 bg-zinc-800/40 p-3 text-center">
                    <div className="text-2xl font-extrabold text-white">{loading ? '—' : thisMonthSubs.length}</div>
                    <div className="mt-0.5 text-[10px] text-neutral-500">This Month</div>
                  </div>
                  <div className="rounded-xl border border-emerald-500/15 bg-emerald-500/5 p-3 text-center">
                    <div className="text-2xl font-extrabold text-emerald-300">
                      {loading ? '—' : submissions.filter(s => s.status === 'converted').length}
                    </div>
                    <div className="mt-0.5 text-[10px] text-emerald-500/70">Converted</div>
                  </div>
                </div>
              </div>

              {/* Sign out */}
              <button
                onClick={handleSignOut}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-sm font-medium text-red-300 transition-colors hover:bg-red-500/15 hover:text-red-200"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  icon: Icon,
  iconColor,
  iconBg,
  label,
  value,
  sub,
  highlight,
}: {
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  iconBg: string;
  label: string;
  value: string;
  sub?: string;
  highlight?: boolean;
}) {
  return (
    <div className={`rounded-2xl border p-5 ${highlight ? 'border-emerald-500/20 bg-gradient-to-br from-emerald-900/20 to-zinc-900/50' : 'border-white/8 bg-zinc-900/50'}`}>
      <div className={`mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl border ${iconBg}`}>
        <Icon className={`h-4 w-4 ${iconColor}`} />
      </div>
      <div className={`text-2xl font-extrabold ${highlight ? 'text-emerald-300' : 'text-white'}`}>{value}</div>
      <div className="mt-0.5 text-xs font-medium text-neutral-400">{label}</div>
      {sub && <div className="mt-1 text-[11px] text-neutral-600">{sub}</div>}
    </div>
  );
}
