'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  ArrowLeft,
  FileText,
  Plus,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  ChevronDown,
  Building2,
  Phone,
  Mail,
  Globe,
  MapPin,
  Loader2,
  X,
  PenLine,
  ExternalLink,
} from 'lucide-react';

type Submission = {
  id: string;
  business_name: string;
  owner_name: string;
  owner_email: string;
  phone: string;
  industry: string;
  website: string;
  address: string;
  city: string;
  state: string;
  zip_code: string;
  business_hours: string;
  monthly_call_volume: string;
  current_setup: string;
  pain_points: string;
  services_interested: string[];
  monthly_budget: string;
  contract_length: string;
  referral_source: string;
  notes: string;
  status: string;
  techops_notes: string;
  signature_data_url: string | null;
  proposal_signed_at: string | null;
  created_at: string;
};

const STATUS_CONFIG: Record<string, { label: string; color: string; dot: string }> = {
  pending:   { label: 'Pending Review', color: 'text-amber-300 bg-amber-500/10 border-amber-500/20',     dot: 'bg-amber-400' },
  reviewing: { label: 'In Review',      color: 'text-sky-300   bg-sky-500/10   border-sky-500/20',       dot: 'bg-sky-400' },
  approved:  { label: 'Approved',       color: 'text-violet-300 bg-violet-500/10 border-violet-500/20',  dot: 'bg-violet-400' },
  converted: { label: 'Converted ✓',    color: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/20', dot: 'bg-emerald-400' },
  rejected:  { label: 'Rejected',       color: 'text-red-300   bg-red-500/10   border-red-500/20',       dot: 'bg-red-400' },
};

export default function SubmissionsPage() {
  const router = useRouter();
  const supabase = createClient();

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selected, setSelected] = useState<Submission | null>(null);

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push('/salesrep/login'); return; }

      const res = await fetch('/api/salesrep/submissions');
      if (res.ok) {
        const j = await res.json();
        setSubmissions(Array.isArray(j) ? j : j.submissions || []);
      }
      setLoading(false);
    }
    init();
  }, []);

  const filtered = submissions.filter((s) => {
    const matchSearch =
      s.business_name.toLowerCase().includes(search.toLowerCase()) ||
      s.owner_name.toLowerCase().includes(search.toLowerCase()) ||
      s.industry.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'all' || s.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const fmt = (d: string) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <div className="min-h-screen bg-[#030303] text-white">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_25%_25%,rgba(139,92,246,0.07),transparent_50%)]" />

      {/* Nav */}
      <nav className="sticky top-0 z-30 border-b border-white/5 bg-zinc-950/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <Link href="/salesrep/dashboard" className="flex items-center gap-2 text-sm text-neutral-500 transition-colors hover:text-white">
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:block">Dashboard</span>
            </Link>
            <span className="text-neutral-700">/</span>
            <span className="text-sm font-semibold text-white">My Submissions</span>
          </div>
          <Link
            href="/salesrep/onboarding/new"
            className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition-all hover:bg-violet-500 hover:shadow-[0_0_20px_rgba(139,92,246,0.3)]"
          >
            <Plus className="h-4 w-4" /> New Submission
          </Link>
        </div>
      </nav>

      <main className="mx-auto max-w-7xl px-6 py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-extrabold text-white">Submissions</h1>
          <p className="mt-1 text-sm text-neutral-500">All client intake forms you've submitted to TechOps.</p>
        </div>

        {/* Filters */}
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-600" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by business, owner, industry…"
              className="w-full rounded-xl border border-white/8 bg-zinc-900/60 py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-neutral-600 outline-none focus:border-violet-500/40"
            />
          </div>
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="appearance-none rounded-xl border border-white/8 bg-zinc-900/60 py-2.5 pl-4 pr-9 text-sm text-neutral-300 outline-none focus:border-violet-500/40 [&>option]:bg-zinc-800"
            >
              <option value="all">All Statuses</option>
              {Object.entries(STATUS_CONFIG).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-white/8 bg-zinc-900/40 px-6 py-16 text-center">
            <FileText className="mx-auto mb-3 h-10 w-10 text-neutral-700" />
            <p className="text-neutral-500">
              {submissions.length === 0 ? "No submissions yet." : "No results match your filters."}
            </p>
            {submissions.length === 0 && (
              <Link
                href="/salesrep/onboarding/new"
                className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-violet-400 hover:text-violet-300"
              >
                <Plus className="h-4 w-4" /> Submit your first client
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((sub) => {
              const cfg = STATUS_CONFIG[sub.status] || STATUS_CONFIG.pending;
              return (
                <button
                  key={sub.id}
                  onClick={() => setSelected(sub)}
                  className="group w-full rounded-2xl border border-white/8 bg-zinc-900/50 p-5 text-left transition-all hover:border-violet-500/20 hover:bg-zinc-900/80"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <div className={`h-2 w-2 rounded-full ${cfg.dot}`} />
                        <span className="font-semibold text-white">{sub.business_name}</span>
                        <span className="text-xs text-neutral-600 hidden sm:block">·</span>
                        <span className="text-xs text-neutral-500 hidden sm:block">{sub.industry}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-3 text-xs text-neutral-500">
                        <span>{sub.owner_name}</span>
                        <span>·</span>
                        <span>{sub.owner_email}</span>
                        <span className="hidden sm:block">·</span>
                        <span className="hidden sm:block">{fmt(sub.created_at)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${cfg.color}`}>
                        {cfg.label}
                      </span>
                      <span className="text-xs text-neutral-600 block sm:hidden">{fmt(sub.created_at)}</span>
                    </div>
                  </div>
                  {sub.techops_notes && (
                    <div className="mt-3 rounded-lg border border-sky-500/15 bg-sky-500/8 px-3 py-2 text-xs text-sky-300">
                      <span className="font-semibold">TechOps note:</span> {sub.techops_notes}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </main>

      {/* Detail drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setSelected(null)} />
          <div className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-white/10 bg-zinc-900 shadow-2xl">
            <div className="h-0.5 bg-gradient-to-r from-transparent via-violet-500/60 to-transparent" />
            <div className="sticky top-0 flex items-center justify-between border-b border-white/5 bg-zinc-900/95 px-6 py-4 backdrop-blur-sm">
              <h3 className="font-bold text-white">{selected.business_name}</h3>
              <button onClick={() => setSelected(null)} className="rounded-lg p-1.5 text-neutral-500 transition-colors hover:bg-white/8 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-6">
              {/* Status */}
              <div>
                {(() => {
                  const cfg = STATUS_CONFIG[selected.status] || STATUS_CONFIG.pending;
                  return (
                    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium ${cfg.color}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
                      {cfg.label}
                    </span>
                  );
                })()}
                {selected.techops_notes && (
                  <div className="mt-3 rounded-xl border border-sky-500/15 bg-sky-500/8 px-4 py-3 text-sm text-sky-300">
                    <p className="font-semibold mb-1">TechOps Notes</p>
                    <p>{selected.techops_notes}</p>
                  </div>
                )}
              </div>
              <Section title="Business Information" icon={Building2}>
                <Row label="Industry" value={selected.industry} />
                <Row label="Owner" value={selected.owner_name} />
                <Row label="Email" value={selected.owner_email} icon={Mail} />
                <Row label="Phone" value={selected.phone} icon={Phone} />
                {selected.website && <Row label="Website" value={selected.website} icon={Globe} />}
                {selected.city && <Row label="Location" value={[selected.address, selected.city, selected.state, selected.zip_code].filter(Boolean).join(', ')} icon={MapPin} />}
              </Section>
              <Section title="Operations" icon={Clock}>
                <Row label="Business Hours" value={selected.business_hours} />
                <Row label="Monthly Calls" value={selected.monthly_call_volume} />
                <Row label="Current Setup" value={selected.current_setup} />
                {selected.pain_points && <Row label="Pain Points" value={selected.pain_points} />}
              </Section>
              <Section title="Services & Deal" icon={CheckCircle2}>
                {selected.services_interested?.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs text-neutral-500">Services</p>
                    <div className="flex flex-wrap gap-2">
                      {selected.services_interested.map((s) => (
                        <span key={s} className="rounded-full border border-violet-500/20 bg-violet-500/10 px-3 py-1 text-xs text-violet-200">{s}</span>
                      ))}
                    </div>
                  </div>
                )}
                <Row label="Monthly Budget" value={selected.monthly_budget} />
                {selected.contract_length && <Row label="Contract Length" value={selected.contract_length} />}
                <Row label="Referral Source" value={selected.referral_source} />
                {selected.notes && <Row label="Notes" value={selected.notes} />}
              </Section>

              {/* Proposal & Signature */}
              <Section title="Proposal & Signature" icon={PenLine}>
                <div className="space-y-4">
                  {/* Proposal PDF link */}
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-neutral-500">MG&CO Proposal Document</span>
                    <a
                      href="/mgco-proposal.pdf"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-neutral-400 transition-colors hover:text-white"
                    >
                      View PDF <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  {selected.proposal_signed_at ? (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/8 px-3 py-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      <div>
                        <p className="text-xs font-semibold text-emerald-300">Proposal signed</p>
                        <p className="text-[11px] text-emerald-600">
                          {new Date(selected.proposal_signed_at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-xl border border-amber-500/20 bg-amber-500/8 px-3 py-2">
                      <Clock className="h-4 w-4 shrink-0 text-amber-400" />
                      <p className="text-xs text-amber-300">Signature not yet collected</p>
                    </div>
                  )}

                  {selected.signature_data_url && (
                    <div>
                      <p className="mb-2 text-xs text-neutral-500">Client Signature</p>
                      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#1c2230] p-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={selected.signature_data_url}
                          alt="Client signature"
                          className="max-h-24 w-auto"
                          style={{ filter: 'invert(0)', mixBlendMode: 'normal' }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </Section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <Icon className="h-4 w-4 text-violet-400" />
        <h4 className="text-sm font-semibold text-neutral-300">{title}</h4>
      </div>
      <div className="space-y-2 rounded-xl border border-white/5 bg-zinc-800/30 p-4">
        {children}
      </div>
    </div>
  );
}

function Row({ label, value, icon: Icon }: { label: string; value: string; icon?: React.ComponentType<{ className?: string }> }) {
  if (!value) return null;
  return (
    <div className="flex gap-3 text-sm">
      <span className="w-32 shrink-0 text-neutral-500">{label}</span>
      <span className="text-neutral-200">{value}</span>
    </div>
  );
}
