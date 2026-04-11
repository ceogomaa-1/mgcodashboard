'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  ArrowLeft,
  DollarSign,
  CheckCircle2,
  Clock,
  Banknote,
  TrendingUp,
  ChevronRight,
  Loader2,
  Target,
} from 'lucide-react';

type Commission = {
  id: string;
  client_name: string;
  deal_value: number;
  commission_rate: number;
  commission_amount: number;
  status: string;
  paid_at: string | null;
  notes: string | null;
  created_at: string;
};

const STATUS: Record<string, { label: string; color: string; icon: React.ComponentType<{ className?: string }> }> = {
  pending:  { label: 'Pending Approval', color: 'text-amber-300 bg-amber-500/10 border-amber-500/20',    icon: Clock },
  approved: { label: 'Approved',         color: 'text-violet-300 bg-violet-500/10 border-violet-500/20', icon: CheckCircle2 },
  paid:     { label: 'Paid Out',          color: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/20', icon: Banknote },
};

export default function CommissionsPage() {
  const router = useRouter();
  const supabase = createClient();

  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [loading, setLoading] = useState(true);
  const [monthlyGoal, setMonthlyGoal] = useState(5000);

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push('/salesrep/login'); return; }

      const [commsRes, repRes] = await Promise.all([
        fetch('/api/salesrep/commissions'),
        fetch('/api/salesrep/me'),
      ]);

      if (commsRes.ok) {
        const j = await commsRes.json();
        setCommissions(Array.isArray(j) ? j : j.commissions || []);
      }
      if (repRes.ok) {
        const rep = await repRes.json();
        if (rep.monthly_goal) setMonthlyGoal(Number(rep.monthly_goal));
      }
      setLoading(false);
    }
    init();
  }, []);

  // Stats
  const totalEarned = commissions.reduce((s, c) => s + c.commission_amount, 0);
  const paidOut = commissions.filter(c => c.status === 'paid').reduce((s, c) => s + c.commission_amount, 0);
  const pending = commissions.filter(c => c.status === 'pending').reduce((s, c) => s + c.commission_amount, 0);
  const approved = commissions.filter(c => c.status === 'approved').reduce((s, c) => s + c.commission_amount, 0);

  const now = new Date();
  const thisMonthComms = commissions.filter(c => {
    const d = new Date(c.created_at);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  const thisMonthTotal = thisMonthComms.reduce((s, c) => s + c.commission_amount, 0);
  const goalProgress = Math.min((thisMonthTotal / monthlyGoal) * 100, 100);

  const fmt = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <div className="min-h-screen bg-[#030303] text-white">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_20%_30%,rgba(245,158,11,0.07),transparent_50%),radial-gradient(circle_at_75%_70%,rgba(139,92,246,0.06),transparent_50%)]" />

      {/* Nav */}
      <nav className="sticky top-0 z-30 border-b border-white/5 bg-zinc-950/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-6 py-4">
          <Link href="/salesrep/dashboard" className="flex items-center gap-2 text-sm text-neutral-500 transition-colors hover:text-white">
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:block">Dashboard</span>
          </Link>
          <span className="text-neutral-700">/</span>
          <span className="text-sm font-semibold text-white">My Commissions</span>
        </div>
      </nav>

      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-extrabold text-white">Commission Tracker</h1>
          <p className="mt-1 text-sm text-neutral-500">Track every dollar you've earned.</p>
        </div>

        {/* Stats row */}
        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-emerald-500/15 bg-gradient-to-br from-emerald-900/20 to-zinc-900/50 p-5">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-emerald-500/70">Total Earned</div>
            <div className="text-2xl font-extrabold text-emerald-300">{loading ? '—' : fmt(totalEarned)}</div>
            <div className="mt-1 text-xs text-neutral-600">all time</div>
          </div>
          <div className="rounded-2xl border border-white/8 bg-zinc-900/50 p-5">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-600">Paid Out</div>
            <div className="text-2xl font-extrabold text-white">{loading ? '—' : fmt(paidOut)}</div>
            <div className="mt-1 text-xs text-neutral-600">deposited</div>
          </div>
          <div className="rounded-2xl border border-amber-500/15 bg-zinc-900/50 p-5">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-amber-500/70">Pending</div>
            <div className="text-2xl font-extrabold text-amber-300">{loading ? '—' : fmt(pending + approved)}</div>
            <div className="mt-1 text-xs text-neutral-600">awaiting payment</div>
          </div>
          <div className="rounded-2xl border border-violet-500/15 bg-zinc-900/50 p-5">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-violet-500/70">This Month</div>
            <div className="text-2xl font-extrabold text-violet-300">{loading ? '—' : fmt(thisMonthTotal)}</div>
            <div className="mt-1 text-xs text-neutral-600">{thisMonthComms.length} deal{thisMonthComms.length !== 1 ? 's' : ''}</div>
          </div>
        </div>

        {/* Monthly goal progress */}
        <div className="mb-8 rounded-2xl border border-white/8 bg-zinc-900/50 p-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-amber-400" />
              <span className="font-semibold text-white">Monthly Goal</span>
            </div>
            <span className="text-sm text-neutral-400">
              {fmt(thisMonthTotal)} <span className="text-neutral-600">of</span> {fmt(monthlyGoal)}
            </span>
          </div>
          <div className="relative h-2.5 overflow-hidden rounded-full bg-zinc-800">
            <div
              className="absolute left-0 top-0 h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all duration-700"
              style={{ width: `${goalProgress}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-neutral-600">
            <span>{goalProgress.toFixed(0)}% complete</span>
            <span>{fmt(Math.max(monthlyGoal - thisMonthTotal, 0))} to go</span>
          </div>
        </div>

        {/* Commissions list */}
        <div className="rounded-2xl border border-white/8 bg-zinc-900/50 overflow-hidden">
          <div className="border-b border-white/5 px-5 py-4">
            <h2 className="font-semibold text-white">All Commissions</h2>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-5 w-5 animate-spin text-violet-400" />
            </div>
          ) : commissions.length === 0 ? (
            <div className="py-16 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-white/8 bg-white/5">
                <DollarSign className="h-5 w-5 text-neutral-600" />
              </div>
              <p className="text-sm text-neutral-500">No commissions recorded yet.</p>
              <p className="mt-1 text-xs text-neutral-600">Commissions are added by TechOps when a deal is converted.</p>
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {/* Header */}
              <div className="hidden sm:grid grid-cols-[1fr_120px_100px_120px_100px] gap-4 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-neutral-600">
                <span>Client</span>
                <span>Deal Value</span>
                <span>Rate</span>
                <span>Commission</span>
                <span>Status</span>
              </div>
              {commissions.map((c) => {
                const cfg = STATUS[c.status] || STATUS.pending;
                const Icon = cfg.icon;
                return (
                  <div key={c.id} className="grid grid-cols-1 sm:grid-cols-[1fr_120px_100px_120px_100px] gap-2 sm:gap-4 px-5 py-4 transition-colors hover:bg-white/3">
                    <div>
                      <p className="font-medium text-white">{c.client_name}</p>
                      <p className="text-xs text-neutral-600">{fmtDate(c.created_at)}</p>
                      {c.notes && <p className="mt-1 text-xs text-neutral-500 italic">{c.notes}</p>}
                    </div>
                    <div className="flex items-center">
                      <span className="text-sm text-neutral-400">{fmt(c.deal_value)}<span className="text-neutral-600">/mo</span></span>
                    </div>
                    <div className="flex items-center">
                      <span className="text-sm text-neutral-400">{c.commission_rate}%</span>
                    </div>
                    <div className="flex items-center">
                      <span className="text-sm font-semibold text-emerald-300">{fmt(c.commission_amount)}</span>
                    </div>
                    <div className="flex items-center">
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${cfg.color}`}>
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

        <p className="mt-4 text-center text-xs text-neutral-700">
          Commission amounts are finalized and added by the MG&CO TechOps team.
        </p>
      </main>
    </div>
  );
}
