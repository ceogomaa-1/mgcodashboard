"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import {
  Inbox,
  Building2,
  User,
  Phone,
  Mail,
  Clock,
  ChevronDown,
  ChevronUp,
  X,
  CheckCircle2,
  XCircle,
  Eye,
  Globe,
  MapPin,
  LogOut,
  UserCircle,
  Shield,
  CalendarDays,
  BarChart3,
  PenLine,
  ExternalLink,
  MessageSquare,
  Paperclip,
  Trash2,
} from "lucide-react";

type IntegrationRow = {
  client_id: string;
  retell_connected: boolean | null;
  google_calendar_connected: boolean | null;
  google_calendar_embed_url: string | null;
  retell_agent_id: string | null;
  google_calendar_id: string | null;
  google_calendar_email: string | null;
};

type ClientRow = {
  id: string;
  business_name: string | null;
  owner_email: string | null;
  industry: string | null;
  phone_number: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  status: string | null;
  created_at?: string;
  updated_at?: string;
  integrations?: IntegrationRow | null;
  frozen?: boolean;
};

type OnboardingSubmission = {
  id: string;
  sales_rep_email: string | null;
  sales_rep_name: string | null;
  business_name: string;
  owner_name: string;
  owner_email: string;
  phone: string;
  industry: string;
  website: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  business_hours: string | null;
  monthly_call_volume: string | null;
  current_setup: string | null;
  pain_points: string | null;
  services_interested: string[] | null;
  monthly_budget: string | null;
  contract_length: string | null;
  referral_source: string | null;
  notes: string | null;
  status: string;
  techops_notes: string | null;
  signature_data_url: string | null;
  proposal_signed_at: string | null;
  created_at: string;
};

type FeedbackAttachment = { name: string; url: string | null; mime: string | null };
type ClientFeedback = {
  id: string;
  client_id: string;
  business_name: string | null;
  industry: string | null;
  owner_email: string | null;
  message: string;
  attachments: FeedbackAttachment[];
  status: "pending" | "reviewing" | "resolved";
  techops_notes: string | null;
  created_at: string;
  updated_at: string;
};

const FEEDBACK_STATUS: Record<string, { label: string; color: string }> = {
  pending:   { label: 'Pending',   color: 'text-amber-300 bg-amber-500/10 border-amber-500/20' },
  reviewing: { label: 'Reviewing', color: 'text-sky-300 bg-sky-500/10 border-sky-500/20' },
  resolved:  { label: 'Resolved',  color: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/20' },
};

function pillClass(kind: "base" | "green" | "blue") {
  if (kind === "green") return "border-emerald-400/25 bg-emerald-500/10 text-emerald-100";
  if (kind === "blue") return "border-sky-400/25 bg-sky-500/10 text-sky-100";
  return "border-white/10 bg-white/5 text-white";
}

const SUB_STATUS: Record<string, { label: string; color: string }> = {
  pending:   { label: 'Pending Review', color: 'text-amber-300 bg-amber-500/10 border-amber-500/20' },
  reviewing: { label: 'In Review',      color: 'text-sky-300 bg-sky-500/10 border-sky-500/20' },
  approved:  { label: 'Approved',       color: 'text-violet-300 bg-violet-500/10 border-violet-500/20' },
  converted: { label: 'Converted',      color: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/20' },
  rejected:  { label: 'Rejected',       color: 'text-red-300 bg-red-500/10 border-red-500/20' },
};

type TechOpsProfile = {
  id: string | null;
  email: string;
  full_name: string;
  role: string;
  status: string;
  joined_at: string;
  total_clients: number;
  total_submissions: number;
  converted_count: number;
};

function genTechopsId(uuid: string | null): string {
  if (!uuid) return "TCHOPS-0000";
  const hex = uuid.replace(/-/g, "").slice(0, 8);
  const num = parseInt(hex, 16) % 10000;
  return `TCHOPS-${String(num).padStart(4, "0")}`;
}

export default function TechOpsDashboardPage() {
  const router = useRouter();
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [error, setError] = useState<string>("");

  const [showProfile, setShowProfile] = useState(false);
  const [profile, setProfile] = useState<TechOpsProfile | null>(null);

  // Onboard box state
  const [submissions, setSubmissions] = useState<OnboardingSubmission[]>([]);
  const [subsLoading, setSubsLoading] = useState(true);
  const [subsError, setSubsError] = useState("");
  const [selectedSub, setSelectedSub] = useState<OnboardingSubmission | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [deletingSubmissionId, setDeletingSubmissionId] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState("");

  // Client Feedback box state
  const [feedback, setFeedback] = useState<ClientFeedback[]>([]);
  const [feedbackLoading, setFeedbackLoading] = useState(true);
  const [feedbackError, setFeedbackError] = useState("");
  const [feedbackFilter, setFeedbackFilter] = useState("all");
  const [updatingFeedbackId, setUpdatingFeedbackId] = useState<string | null>(null);
  const [deletingFeedbackId, setDeletingFeedbackId] = useState<string | null>(null);
  const [feedbackNotes, setFeedbackNotes] = useState<Record<string, string>>({});

  function redirectIfSignedOut(res: Response) {
    if (res.status !== 401 && res.status !== 403) return false;
    setError("");
    setSubsError("");
    setFeedbackError("");
    router.replace("/techops/login");
    return true;
  }

  const stats = useMemo(() => {
    const total = clients.length;
    const cal = clients.filter((c) => !!c.integrations?.google_calendar_connected).length;
    const ret = clients.filter((c) => !!c.integrations?.retell_connected).length;
    return { total, cal, ret };
  }, [clients]);

  const pendingSubsCount = submissions.filter(s => s.status === 'pending' || s.status === 'reviewing').length;
  const unresolvedFeedbackCount = feedback.filter(f => f.status !== 'resolved').length;

  async function loadProfile() {
    const res = await fetch("/api/techops/me");
    if (redirectIfSignedOut(res)) return;
    if (res.ok) setProfile(await res.json());
  }

  async function handleSignOut() {
    await supabase.auth.signOut({ scope: 'local' });
    router.push("/techops/login");
  }

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/techops/clients/list", { cache: "no-store" });
      if (redirectIfSignedOut(res)) return;
      if (!res.ok) { setError("Unable to load clients right now."); setClients([]); setLoading(false); return; }
      const json = await res.json();
      const list = Array.isArray(json) ? json : Array.isArray(json?.clients) ? json.clients : [];
      setClients(list);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load clients");
      setClients([]);
    } finally {
      setLoading(false);
    }
  }

  async function loadSubmissions() {
    setSubsLoading(true);
    setSubsError("");
    try {
      const res = await fetch("/api/techops/onboarding-submissions", { cache: "no-store" });
      if (redirectIfSignedOut(res)) return;
      if (!res.ok) { setSubsError("Failed to load submissions"); setSubsLoading(false); return; }
      const json = await res.json();
      setSubmissions(Array.isArray(json) ? json : []);
    } catch {
      setSubsError("Failed to load submissions");
    } finally {
      setSubsLoading(false);
    }
  }

  async function loadFeedback() {
    setFeedbackLoading(true);
    setFeedbackError("");
    try {
      const res = await fetch("/api/techops/feedback", { cache: "no-store" });
      if (redirectIfSignedOut(res)) return;
      if (!res.ok) { setFeedbackError("Failed to load feedback"); setFeedbackLoading(false); return; }
      const json = await res.json();
      const list: ClientFeedback[] = Array.isArray(json?.feedback) ? json.feedback : [];
      setFeedback(list);
      setFeedbackNotes((prev) => {
        const next = { ...prev };
        for (const f of list) if (typeof next[f.id] === "undefined") next[f.id] = f.techops_notes || "";
        return next;
      });
    } catch {
      setFeedbackError("Failed to load feedback");
    } finally {
      setFeedbackLoading(false);
    }
  }

  async function updateFeedback(id: string, patch: { status?: string; techops_notes?: string }) {
    setUpdatingFeedbackId(id);
    try {
      const res = await fetch("/api/techops/feedback", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...patch }),
      });
      if (!res.ok) { alert("Update failed"); return; }
      await loadFeedback();
    } finally {
      setUpdatingFeedbackId(null);
    }
  }

  async function updateStatus(id: string, status: string, techops_notes?: string) {
    setUpdatingId(id);
    try {
      const res = await fetch("/api/techops/onboarding-submissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status, techops_notes }),
      });
      if (!res.ok) { alert("Update failed"); return; }
      await loadSubmissions();
      if (selectedSub?.id === id) {
        setSelectedSub(prev => prev ? { ...prev, status, techops_notes: techops_notes ?? prev.techops_notes } : null);
      }
    } finally {
      setUpdatingId(null);
    }
  }

  async function deleteSubmission(id: string, businessName: string) {
    if (!confirm(`Permanently delete the onboarding request for "${businessName}"?\n\nIt will be removed from TechOps, Sales, and reporting views.`)) return;
    setDeletingSubmissionId(id);
    try {
      const res = await fetch("/api/techops/onboarding-submissions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (redirectIfSignedOut(res)) return;
      if (!res.ok) { alert("Could not delete this onboarding request."); return; }
      setSubmissions((current) => current.filter((submission) => submission.id !== id));
      if (selectedSub?.id === id) setSelectedSub(null);
    } finally {
      setDeletingSubmissionId(null);
    }
  }

  async function deleteFeedback(id: string, businessName: string | null) {
    const label = businessName || "this client";
    if (!confirm(`Permanently delete the feedback request from ${label}?\n\nThe request and its attached files will be removed from the client and TechOps views.`)) return;
    setDeletingFeedbackId(id);
    try {
      const res = await fetch("/api/techops/feedback", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (redirectIfSignedOut(res)) return;
      if (!res.ok) { alert("Could not delete this feedback request."); return; }
      setFeedback((current) => current.filter((request) => request.id !== id));
      setFeedbackNotes((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
    } finally {
      setDeletingFeedbackId(null);
    }
  }

  async function deleteClient(clientId: string, label: string) {
    const ok = confirm(`Delete client "${label}"?\n\nThis will delete the client row + integrations row.`);
    if (!ok) return;
    try {
      const res = await fetch("/api/techops/clients/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId }),
      });
      if (!res.ok) { alert(await res.text() || "Delete failed"); return; }
      await load();
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : "Delete failed");
    }
  }

  useEffect(() => {
    load();
    loadSubmissions();
    loadProfile();
    loadFeedback();
  }, []);

  const filteredSubs = submissions.filter(s =>
    statusFilter === "all" || s.status === statusFilter
  );

  const filteredFeedback = feedback.filter(f =>
    feedbackFilter === "all" || f.status === feedbackFilter
  );

  const fmt = (d: string) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <div className="min-h-screen bg-gradient-to-b from-black via-black to-emerald-950/30">
      <div className="mx-auto max-w-6xl px-4 py-6 text-white sm:px-6 sm:py-10">
        {/* Header */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
            {/* My Profile button */}
            <button
              onClick={() => setShowProfile(true)}
              className="flex flex-col items-center gap-1 group"
              title="My Profile"
            >
              <div className="h-12 w-12 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 flex items-center justify-center transition-colors group-hover:bg-emerald-500/20 group-hover:border-emerald-500/50">
                <UserCircle className="h-6 w-6 text-emerald-400" />
              </div>
              <span className="text-[10px] text-emerald-400/70 font-medium tracking-wide group-hover:text-emerald-400 transition-colors">My Profile</span>
            </button>
            <div className="h-12 w-12 rounded-2xl border border-white/10 bg-emerald-500/10 flex items-center justify-center">
              <div className="h-5 w-5 rounded-md bg-emerald-400/80" />
            </div>
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">TechOps Dashboard</h1>
              <div className="mt-1 text-sm opacity-70">Manage clients + integrations status</div>
              <div className="mt-3 flex items-center gap-2 flex-wrap text-xs">
                <span className={`rounded-full border px-3 py-1 ${pillClass("base")}`}>
                  Total: <span className="font-medium">{stats.total}</span>
                </span>
                <span className={`rounded-full border px-3 py-1 ${pillClass("green")}`}>
                  Calendar connected: <span className="font-medium">{stats.cal}</span>
                </span>
                <span className={`rounded-full border px-3 py-1 ${pillClass("blue")}`}>
                  Retell connected: <span className="font-medium">{stats.ret}</span>
                </span>
              </div>
            </div>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
            <Button variant="secondary" onClick={load} className="w-full sm:w-auto">Refresh</Button>
            <Button variant="secondary" onClick={() => router.push("/techops/ai-agent-playground")} className="w-full whitespace-nowrap text-xs sm:w-auto sm:text-sm">
              AI Agent Playground
            </Button>
            <Button onClick={() => router.push("/techops/clients/new")} className="col-span-2 w-full sm:w-auto">+ Add Client</Button>
          </div>
        </div>

        {error && (
          <div className="mt-6 rounded-2xl border border-red-400/20 bg-red-500/10 p-4 text-sm text-red-200">{error}</div>
        )}

        {/* ── NEW CLIENTS ONBOARD BOX ── */}
        <div className="mt-8 rounded-2xl border border-violet-500/20 bg-violet-500/5">
          <div className="flex flex-col items-start gap-4 border-b border-violet-500/15 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-500/20 bg-violet-500/10">
                <Inbox className="h-4 w-4 text-violet-400" />
              </div>
              <div>
                <div className="font-semibold text-white flex items-center gap-2">
                  New Clients Onboard Box
                  {pendingSubsCount > 0 && (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-violet-600 px-1.5 text-[10px] font-bold text-white">
                      {pendingSubsCount}
                    </span>
                  )}
                </div>
                <div className="text-xs text-neutral-500">
                  Client intake forms submitted by the Sales team — read only
                </div>
              </div>
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-zinc-900/60 px-3 py-1.5 text-xs text-neutral-300 outline-none focus:border-violet-500/40 sm:flex-none [&>option]:bg-zinc-800"
              >
                <option value="all">All Statuses</option>
                {Object.entries(SUB_STATUS).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
              <Button variant="secondary" onClick={loadSubmissions} className="text-xs">Refresh</Button>
            </div>
          </div>

          {subsLoading ? (
            <div className="px-6 py-8 text-sm text-neutral-600">Loading submissions…</div>
          ) : subsError ? (
            <div className="px-6 py-4 text-sm text-red-300">{subsError}</div>
          ) : filteredSubs.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <Inbox className="mx-auto mb-2 h-8 w-8 text-neutral-700" />
              <p className="text-sm text-neutral-600">
                {submissions.length === 0 ? "No onboarding submissions yet." : "No results match the current filter."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {filteredSubs.map((sub) => {
                const cfg = SUB_STATUS[sub.status] || SUB_STATUS.pending;
                return (
                  <div key={sub.id} className="px-6 py-4">
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="font-semibold text-white">{sub.business_name}</span>
                          <span className="text-xs text-neutral-600">{sub.industry}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-3 text-xs text-neutral-500 flex-wrap">
                          <span className="flex items-center gap-1"><User className="h-3 w-3" />{sub.owner_name}</span>
                          <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{sub.owner_email}</span>
                          <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{sub.phone}</span>
                          {sub.sales_rep_name && <span className="text-violet-400">via {sub.sales_rep_name}</span>}
                        </div>
                        {sub.techops_notes && (
                          <div className="mt-2 text-xs text-sky-300 italic">{sub.techops_notes}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${cfg.color}`}>
                          {cfg.label}
                        </span>
                        <span className="text-xs text-neutral-600">{fmt(sub.created_at)}</span>
                        <button
                          onClick={() => { setSelectedSub(sub); setNoteInput(sub.techops_notes || ''); }}
                          className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-neutral-400 transition-colors hover:bg-white/10 hover:text-white"
                        >
                          <Eye className="h-3 w-3" /> View
                        </button>
                        <button
                          onClick={() => deleteSubmission(sub.id, sub.business_name)}
                          disabled={deletingSubmissionId === sub.id}
                          aria-label={`Delete onboarding request for ${sub.business_name}`}
                          className="flex items-center gap-1.5 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
                        >
                          <Trash2 className="h-3 w-3" /> Delete
                        </button>
                      </div>
                    </div>

                    {/* Quick status actions */}
                    {sub.status === 'pending' && (
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          onClick={() => updateStatus(sub.id, 'reviewing')}
                          disabled={updatingId === sub.id}
                          className="rounded-lg border border-sky-500/20 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-300 transition-colors hover:bg-sky-500/20 disabled:opacity-50"
                        >
                          Mark In Review
                        </button>
                        <button
                          onClick={() => updateStatus(sub.id, 'rejected')}
                          disabled={updatingId === sub.id}
                          className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                    {sub.status === 'reviewing' && (
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          onClick={() => updateStatus(sub.id, 'approved')}
                          disabled={updatingId === sub.id}
                          className="rounded-lg border border-violet-500/20 bg-violet-500/10 px-3 py-1.5 text-xs font-medium text-violet-300 transition-colors hover:bg-violet-500/20 disabled:opacity-50"
                        >
                          <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Approve</span>
                        </button>
                        <button
                          onClick={() => updateStatus(sub.id, 'rejected')}
                          disabled={updatingId === sub.id}
                          className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
                        >
                          <span className="flex items-center gap-1"><XCircle className="h-3 w-3" /> Reject</span>
                        </button>
                        <button
                          onClick={() => updateStatus(sub.id, 'converted')}
                          disabled={updatingId === sub.id}
                          className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:opacity-50"
                        >
                          Mark Converted
                        </button>
                      </div>
                    )}
                    {sub.status === 'approved' && (
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          onClick={() => updateStatus(sub.id, 'converted')}
                          disabled={updatingId === sub.id}
                          className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:opacity-50"
                        >
                          Mark as Converted → Create Account
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── CLIENT FEEDBACK BOX ── */}
        <div className="mt-8 rounded-2xl border border-cyan-500/20 bg-cyan-500/5">
          <div className="flex flex-col items-start gap-4 border-b border-cyan-500/15 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-500/20 bg-cyan-500/10">
                <MessageSquare className="h-4 w-4 text-cyan-400" />
              </div>
              <div>
                <div className="font-semibold text-white flex items-center gap-2">
                  Client Feedback Box
                  {unresolvedFeedbackCount > 0 && (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-cyan-600 px-1.5 text-[10px] font-bold text-white">
                      {unresolvedFeedbackCount}
                    </span>
                  )}
                </div>
                <div className="text-xs text-neutral-500">
                  Feedback and requests submitted by clients from their dashboards
                </div>
              </div>
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <select
                value={feedbackFilter}
                onChange={e => setFeedbackFilter(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-zinc-900/60 px-3 py-1.5 text-xs text-neutral-300 outline-none focus:border-cyan-500/40 sm:flex-none [&>option]:bg-zinc-800"
              >
                <option value="all">All Statuses</option>
                {Object.entries(FEEDBACK_STATUS).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
              <Button variant="secondary" onClick={loadFeedback} className="text-xs">Refresh</Button>
            </div>
          </div>

          {feedbackLoading ? (
            <div className="px-6 py-8 text-sm text-neutral-600">Loading feedback…</div>
          ) : feedbackError ? (
            <div className="px-6 py-4 text-sm text-red-300">{feedbackError}</div>
          ) : filteredFeedback.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <MessageSquare className="mx-auto mb-2 h-8 w-8 text-neutral-700" />
              <p className="text-sm text-neutral-600">
                {feedback.length === 0 ? "No client feedback yet." : "No results match the current filter."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {filteredFeedback.map((f) => {
                const cfg = FEEDBACK_STATUS[f.status] || FEEDBACK_STATUS.pending;
                return (
                  <div key={f.id} className="px-6 py-4">
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="font-semibold text-white">{f.business_name || "(No business name)"}</span>
                          <span className="text-xs text-neutral-600">{f.industry || "—"}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-3 text-xs text-neutral-500 flex-wrap">
                          <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{f.owner_email || "—"}</span>
                          <span className="font-mono text-cyan-400/80">{genTechopsId(f.client_id)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${cfg.color}`}>
                          {cfg.label}
                        </span>
                        <span className="text-xs text-neutral-600">{fmt(f.created_at)}</span>
                      </div>
                    </div>

                    <div className="mt-3 whitespace-pre-wrap rounded-xl border border-white/5 bg-zinc-800/30 px-4 py-3 text-sm text-neutral-200">
                      {f.message}
                    </div>

                    {f.attachments.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {f.attachments.map((att, i) => (
                          att.url ? (
                            <a
                              key={`${f.id}-${i}`}
                              href={att.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1.5 rounded-lg border border-cyan-500/20 bg-cyan-500/10 px-2.5 py-1 text-xs text-cyan-200 transition-colors hover:bg-cyan-500/20"
                            >
                              <Paperclip className="h-3 w-3" />{att.name}<ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span key={`${f.id}-${i}`} className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-neutral-500">
                              <Paperclip className="h-3 w-3" />{att.name} (unavailable)
                            </span>
                          )
                        ))}
                      </div>
                    )}

                    {/* Notes + status actions */}
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        value={feedbackNotes[f.id] ?? ""}
                        onChange={(e) => setFeedbackNotes((prev) => ({ ...prev, [f.id]: e.target.value }))}
                        placeholder="Internal notes…"
                        className="flex-1 rounded-lg border border-white/10 bg-zinc-800/60 px-3 py-1.5 text-xs text-white placeholder:text-neutral-600 outline-none focus:border-cyan-500/40"
                      />
                      <button
                        onClick={() => updateFeedback(f.id, { techops_notes: feedbackNotes[f.id] ?? "" })}
                        disabled={updatingFeedbackId === f.id}
                        className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-neutral-300 transition-colors hover:bg-white/10 disabled:opacity-50"
                      >
                        Save Note
                      </button>
                    </div>
                    <div className="mt-2 flex items-center gap-2 flex-wrap">
                      {f.status === 'pending' && (
                        <button
                          onClick={() => updateFeedback(f.id, { status: 'reviewing' })}
                          disabled={updatingFeedbackId === f.id}
                          className="rounded-lg border border-sky-500/20 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-300 transition-colors hover:bg-sky-500/20 disabled:opacity-50"
                        >
                          Mark Reviewing
                        </button>
                      )}
                      {(f.status === 'pending' || f.status === 'reviewing') && (
                        <button
                          onClick={() => updateFeedback(f.id, { status: 'resolved' })}
                          disabled={updatingFeedbackId === f.id}
                          className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:opacity-50"
                        >
                          <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Mark Resolved</span>
                        </button>
                      )}
                      {f.status === 'resolved' && (
                        <button
                          onClick={() => updateFeedback(f.id, { status: 'reviewing' })}
                          disabled={updatingFeedbackId === f.id}
                          className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-neutral-300 transition-colors hover:bg-white/10 disabled:opacity-50"
                        >
                          Reopen
                        </button>
                      )}
                      <button
                        onClick={() => deleteFeedback(f.id, f.business_name)}
                        disabled={deletingFeedbackId === f.id}
                        aria-label={`Delete feedback from ${f.business_name || "client"}`}
                        className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
                      >
                        <span className="flex items-center gap-1"><Trash2 className="h-3 w-3" /> Delete</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Clients */}
        <div className="mt-8 rounded-2xl border border-white/10 bg-white/5 p-6">
          <div className="flex items-center justify-between">
            <div className="text-xl font-semibold">Clients</div>
            <div className="text-sm opacity-70">{clients.length} client(s)</div>
          </div>

          {loading ? (
            <div className="mt-6 text-sm opacity-70">Loading clients…</div>
          ) : clients.length === 0 ? (
            <div className="mt-6 rounded-xl border border-white/10 bg-black/20 p-4 text-sm opacity-70">No clients found.</div>
          ) : (
            <div className="mt-6 space-y-3">
              {clients.map((c) => {
                const calConnected = !!c.integrations?.google_calendar_connected;
                const retConnected = !!c.integrations?.retell_connected;
                const label = c.business_name || c.owner_email || c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => router.push(`/techops/clients/${c.id}`)}
                    className="w-full rounded-2xl border border-white/10 bg-black/20 hover:bg-black/30 transition p-4 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-4 flex-wrap">
                      <div>
                        <div className="text-base font-semibold">{c.business_name || "(No business name)"}</div>
                        <div className="mt-1 text-sm opacity-70">{c.owner_email || "(No owner email)"}</div>
                        <div className="mt-1 text-xs opacity-60">
                          {c.industry || "—"}{" • "}{c.phone_number || "—"}
                        </div>
                        <div className="mt-3 flex items-center gap-2 flex-wrap text-xs">
                          {c.frozen && <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1 text-amber-200">Profile frozen</span>}
                          <span className={`rounded-full border px-3 py-1 ${pillClass("base")}`}>
                            Status: <span className="font-medium">{c.status || "—"}</span>
                          </span>
                          <span className={`rounded-full border px-3 py-1 ${pillClass("green")}`}>
                            Calendar: <span className="font-medium">{calConnected ? "Connected" : "Not connected"}</span>
                          </span>
                          <span className={`rounded-full border px-3 py-1 ${pillClass("blue")}`}>
                            Retell: <span className="font-medium">{retConnected ? "Connected" : "Not connected"}</span>
                          </span>
                          {!!c.integrations?.google_calendar_embed_url && (
                            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-white">
                              Embed: <span className="font-medium">Yes</span>
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button variant="secondary" onClick={e => { e.stopPropagation(); router.push(`/techops/clients/${c.id}`); }}>Open</Button>
                        <Button
                          variant="secondary"
                          onClick={e => { e.stopPropagation(); deleteClient(c.id, label); }}
                          className="border border-red-400/30 bg-red-500/10 hover:bg-red-500/20 text-red-200"
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* My Profile modal */}
      {showProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setShowProfile(false)} />
          <div className="relative z-10 w-full max-w-md rounded-3xl border border-emerald-500/20 bg-zinc-900 shadow-2xl overflow-hidden">
            <div className="h-0.5 bg-gradient-to-r from-transparent via-emerald-500/60 to-transparent" />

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
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-xl font-bold text-emerald-300">
                  {profile
                    ? profile.full_name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2)
                    : "—"}
                </div>
                <div>
                  <div className="text-lg font-bold text-white">{profile?.full_name || "—"}</div>
                  <div className="text-sm text-neutral-400">{profile?.email || "—"}</div>
                  <div className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <Shield className="h-3 w-3" />
                    {profile?.role || "TechOps Engineer"}
                  </div>
                </div>
              </div>

              {/* Employee ID */}
              <div className="rounded-2xl border border-white/8 bg-zinc-800/50 px-5 py-4">
                <div className="text-[10px] font-semibold uppercase tracking-widest text-neutral-500 mb-1">Employee ID</div>
                <div className="text-lg font-mono font-bold text-emerald-300">{genTechopsId(profile?.id ?? null)}</div>
              </div>

              {/* Info rows */}
              <div className="space-y-3">
                <div className="flex items-center gap-3 text-sm">
                  <CalendarDays className="h-4 w-4 text-neutral-500 shrink-0" />
                  <span className="text-neutral-400">Date Joined</span>
                  <span className="ml-auto font-medium text-white">
                    {profile?.joined_at
                      ? new Date(profile.joined_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
                      : "—"}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <div className="h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
                  <span className="text-neutral-400">Status</span>
                  <span className="ml-auto font-medium text-emerald-300 capitalize">{profile?.status || "—"}</span>
                </div>
              </div>

              {/* Performance */}
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <BarChart3 className="h-4 w-4 text-emerald-400" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Performance</span>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-white/8 bg-zinc-800/40 p-3 text-center">
                    <div className="text-2xl font-extrabold text-white">{profile?.total_clients ?? "—"}</div>
                    <div className="mt-0.5 text-[10px] text-neutral-500">Total Clients</div>
                  </div>
                  <div className="rounded-xl border border-white/8 bg-zinc-800/40 p-3 text-center">
                    <div className="text-2xl font-extrabold text-white">{profile?.total_submissions ?? "—"}</div>
                    <div className="mt-0.5 text-[10px] text-neutral-500">Submissions</div>
                  </div>
                  <div className="rounded-xl border border-emerald-500/15 bg-emerald-500/5 p-3 text-center">
                    <div className="text-2xl font-extrabold text-emerald-300">{profile?.converted_count ?? "—"}</div>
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

      {/* Submission detail modal */}
      {selectedSub && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setSelectedSub(null)} />
          <div className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-white/10 bg-zinc-900 shadow-2xl">
            <div className="h-0.5 bg-gradient-to-r from-transparent via-violet-500/60 to-transparent" />
            <div className="sticky top-0 flex items-center justify-between border-b border-white/5 bg-zinc-900/95 px-6 py-4 backdrop-blur-sm">
              <h3 className="font-bold text-white">{selectedSub.business_name}</h3>
              <button onClick={() => setSelectedSub(null)} className="rounded-lg p-1.5 text-neutral-500 transition-colors hover:bg-white/8 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-sm">
              {/* Status badge */}
              {(() => {
                const cfg = SUB_STATUS[selectedSub.status] || SUB_STATUS.pending;
                return (
                  <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${cfg.color}`}>
                    {cfg.label}
                  </span>
                );
              })()}

              {/* TechOps notes editor */}
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-neutral-500">TechOps Notes (internal)</label>
                <textarea
                  value={noteInput}
                  onChange={e => setNoteInput(e.target.value)}
                  placeholder="Add notes for the team…"
                  rows={2}
                  className="w-full rounded-xl border border-white/10 bg-zinc-800/60 px-4 py-2.5 text-sm text-white placeholder:text-neutral-600 outline-none focus:border-violet-500/40 resize-none"
                />
                <button
                  onClick={() => updateStatus(selectedSub.id, selectedSub.status, noteInput)}
                  disabled={updatingId === selectedSub.id}
                  className="mt-2 rounded-xl border border-violet-500/20 bg-violet-500/10 px-4 py-2 text-xs font-medium text-violet-300 transition-colors hover:bg-violet-500/20 disabled:opacity-50"
                >
                  Save Note
                </button>
                <button
                  onClick={() => deleteSubmission(selectedSub.id, selectedSub.business_name)}
                  disabled={deletingSubmissionId === selectedSub.id}
                  className="ml-2 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
                >
                  <span className="flex items-center gap-1.5"><Trash2 className="h-3 w-3" /> Delete request</span>
                </button>
              </div>

              {/* Read-only fields */}
              <InfoSection title="Business Information" icon={Building2}>
                <Row label="Industry" value={selectedSub.industry} />
                <Row label="Owner" value={selectedSub.owner_name} />
                <Row label="Email" value={selectedSub.owner_email} />
                <Row label="Phone" value={selectedSub.phone} />
                {selectedSub.website && <Row label="Website" value={selectedSub.website} />}
                {selectedSub.city && <Row label="Location" value={[selectedSub.address, selectedSub.city, selectedSub.state, selectedSub.zip_code].filter(Boolean).join(', ')} />}
              </InfoSection>

              <InfoSection title="Operations" icon={Clock}>
                <Row label="Business Hours" value={selectedSub.business_hours || ''} />
                <Row label="Monthly Calls" value={selectedSub.monthly_call_volume || ''} />
                <Row label="Current Setup" value={selectedSub.current_setup || ''} />
                {selectedSub.pain_points && <Row label="Pain Points" value={selectedSub.pain_points} />}
              </InfoSection>

              <InfoSection title="Services & Deal" icon={CheckCircle2}>
                {selectedSub.services_interested && selectedSub.services_interested.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedSub.services_interested.map(s => (
                      <span key={s} className="rounded-full border border-violet-500/20 bg-violet-500/10 px-2.5 py-0.5 text-xs text-violet-200">{s}</span>
                    ))}
                  </div>
                )}
                <Row label="Budget" value={selectedSub.monthly_budget || ''} />
                {selectedSub.contract_length && <Row label="Contract" value={selectedSub.contract_length} />}
                <Row label="Referred by" value={selectedSub.referral_source || ''} />
                {selectedSub.notes && <Row label="Notes" value={selectedSub.notes} />}
              </InfoSection>

              {/* Proposal & Signature */}
              <InfoSection title="Proposal & Signature" icon={PenLine}>
                <div className="space-y-4">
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

                  {selectedSub.proposal_signed_at ? (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/8 px-3 py-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      <div>
                        <p className="text-xs font-semibold text-emerald-300">Proposal signed by client</p>
                        <p className="text-[11px] text-emerald-600">
                          {new Date(selectedSub.proposal_signed_at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-xl border border-amber-500/20 bg-amber-500/8 px-3 py-2">
                      <Clock className="h-4 w-4 shrink-0 text-amber-400" />
                      <p className="text-xs text-amber-300">Signature not yet collected</p>
                    </div>
                  )}

                  {selectedSub.signature_data_url && (
                    <div>
                      <p className="mb-2 text-xs text-neutral-500">Client Signature</p>
                      <div className="overflow-hidden rounded-xl border border-white/10 bg-zinc-800/60 p-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={selectedSub.signature_data_url}
                          alt="Client signature"
                          className="max-h-24 w-auto"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </InfoSection>

              {selectedSub.sales_rep_name && (
                <p className="text-xs text-neutral-600">
                  Submitted by <span className="text-violet-400">{selectedSub.sales_rep_name}</span> ({selectedSub.sales_rep_email}) on {new Date(selectedSub.created_at).toLocaleDateString()}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InfoSection({ title, icon: Icon, children }: { title: string; icon: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <Icon className="h-3.5 w-3.5 text-violet-400" />
        <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{title}</span>
      </div>
      <div className="space-y-1.5 rounded-xl border border-white/5 bg-zinc-800/30 p-4">
        {children}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <div className="flex gap-3 text-sm">
      <span className="w-28 shrink-0 text-neutral-500">{label}</span>
      <span className="text-neutral-200">{value}</span>
    </div>
  );
}
