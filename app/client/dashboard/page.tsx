"use client";

import { WebsitePanel } from "@/components/client/website-panel";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { useClientView } from "@/components/client/client-workspace";
import { useClientAccess } from "@/components/client/client-access";
import { featureForPath } from "@/lib/client-controls";
import { clientHome } from "@/lib/client-workspace";
import {
  ClientHero,
  ClientPanel,
  ClientReveal,
  ClientShell,
  clientButtonClass,
} from "@/components/client/client-theme";
import { CalendarDays, ArrowUpRight, FolderOpen, RefreshCw, ExternalLink, UtensilsCrossed, Plus, X, ChevronLeft, ChevronRight, Users, Clock, CheckCircle2, XCircle, AlertCircle, Pencil, Trash2, Search, Mic, MessageSquare, Send, Paperclip, Smartphone, Monitor, Globe } from "lucide-react";

function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
function endOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}
function addMonths(d: Date, delta: number) {
  return new Date(d.getFullYear(), d.getMonth() + delta, 1);
}
function formatMonthLabel(d: Date) {
  return d.toLocaleString("en-US", { month: "long", year: "numeric" });
}

type ClientRow = {
  id: string;
  business_name: string | null;
  owner_email: string | null;
  industry: string | null;
  phone_number: string | null;
  status: string | null;
};
type IntegrationRow = {
  retell_connected: boolean;
  google_calendar_connected: boolean;
  google_calendar_embed_url: string | null;
  google_calendar_id?: string | null;
  restaurant_menu_url?: string | null;
};
type CalendarEvent = {
  id: string;
  summary?: string;
  start?: string;
  end?: string;
  location?: string;
};
type SiteStats = {
  total30d: number;
  uniqueVisitors30d: number;
  byDay: Record<string, number>;
  topReferrers: { source: string; count: number }[];
  deviceSplit: { mobile: number; desktop: number; tablet: number };
};
type VoiceAgentAnalytics = {
  connected: boolean;
  agent?: { id: string; name: string };
  range?: { startUnix: number; endUnix: number };
  totals?: {
    totalConversations: number;
    successful: number;
    unsuccessful: number;
    unknown: number;
    successRatePct: number;
    totalMinutes: number;
    avgDurationSec: number;
    avgRating: number | null;
    inbound: number;
    outbound: number;
  };
  byDay?: Record<string, number>;
  error?: string;
};
type FeedbackItem = {
  id: string;
  message: string;
  status: "pending" | "reviewing" | "resolved";
  created_at: string;
  attachment_count: number;
};
type WeeklyReport = {
  id: string;
  week_start: string;
  week_end: string;
  created_at: string;
  analysis_json: {
    summary?: { title?: string; subtitle?: string; periodLabel?: string };
    kpis?: Array<{ id: string; label: string; value: number | string; unit: string | null; changePercent: number | null }>;
    charts?: Array<{ id: string; title: string; points: Array<{ label: string; value: number }> }>;
    highlights?: string[];
  } | null;
};
type ClientReport = { id: string; file_name: string; created_at: string; download_url: string | null };

type Reservation = {
  id: string;
  customer_name: string;
  party_size: number;
  reservation_date: string;
  reservation_time: string;
  phone: string | null;
  special_requests: string | null;
  desired_dish: string | null;
  status: 'confirmed' | 'cancelled' | 'no_show';
  created_at: string;
};

function formatEventTime(e: CalendarEvent) {
  const start = e.start;
  const end = e.end;
  if (!start) return "—";
  const s = new Date(start);
  if (!end) return s.toLocaleString();
  const en = new Date(end);
  return `${s.toLocaleDateString()} ${s.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} - ${en.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

const TIME_SLOTS = [
  "11:00", "11:30", "12:00", "12:30", "13:00", "13:30",
  "14:00", "14:30", "17:00", "17:30", "18:00", "18:30",
  "19:00", "19:30", "20:00", "20:30", "21:00", "21:30",
];

// ─── Shared form fields ──────────────────────────────────────────────────────
function ReservationFields({
  form,
  set,
  minDate,
}: {
  form: Record<string, string>;
  set: (k: string, v: string) => void;
  minDate?: string;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <label className="text-xs uppercase tracking-[0.15em] text-slate-300/60">Guest Name *</label>
        <input
          required
          value={form.customer_name}
          onChange={e => set('customer_name', e.target.value)}
          placeholder="John Smith"
          className="w-full rounded-[0.9rem] border border-white/10 bg-white/[0.06] px-4 py-2.5 text-sm text-white placeholder:text-slate-400/50 outline-none focus:border-white/25 focus:bg-white/[0.09] transition"
        />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs uppercase tracking-[0.15em] text-slate-300/60">Party Size *</label>
        <select
          required
          value={form.party_size}
          onChange={e => set('party_size', e.target.value)}
          className="w-full rounded-[0.9rem] border border-white/10 bg-white/[0.06] px-4 py-2.5 text-sm text-white outline-none focus:border-white/25 focus:bg-white/[0.09] transition"
        >
          {Array.from({ length: 20 }, (_, i) => i + 1).map(n => (
            <option key={n} value={n} className="bg-slate-800">{n} {n === 1 ? 'guest' : 'guests'}</option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <label className="text-xs uppercase tracking-[0.15em] text-slate-300/60">Date *</label>
        <input
          required
          type="date"
          min={minDate}
          value={form.reservation_date}
          onChange={e => set('reservation_date', e.target.value)}
          className="w-full rounded-[0.9rem] border border-white/10 bg-white/[0.06] px-4 py-2.5 text-sm text-white outline-none focus:border-white/25 focus:bg-white/[0.09] transition"
        />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs uppercase tracking-[0.15em] text-slate-300/60">Time *</label>
        <select
          required
          value={form.reservation_time}
          onChange={e => set('reservation_time', e.target.value)}
          className="w-full rounded-[0.9rem] border border-white/10 bg-white/[0.06] px-4 py-2.5 text-sm text-white outline-none focus:border-white/25 focus:bg-white/[0.09] transition"
        >
          {TIME_SLOTS.map(t => (
            <option key={t} value={t + ':00'} className="bg-slate-800">
              {(() => {
                const [h, m] = t.split(':').map(Number);
                const ampm = h >= 12 ? 'PM' : 'AM';
                const hour = h > 12 ? h - 12 : h;
                return `${hour}:${String(m).padStart(2, '0')} ${ampm}`;
              })()}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <label className="text-xs uppercase tracking-[0.15em] text-slate-300/60">Phone</label>
        <input
          type="tel"
          value={form.phone}
          onChange={e => set('phone', e.target.value)}
          placeholder="+1 (555) 000-0000"
          className="w-full rounded-[0.9rem] border border-white/10 bg-white/[0.06] px-4 py-2.5 text-sm text-white placeholder:text-slate-400/50 outline-none focus:border-white/25 focus:bg-white/[0.09] transition"
        />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs uppercase tracking-[0.15em] text-slate-300/60">Special Requests</label>
        <input
          value={form.special_requests}
          onChange={e => set('special_requests', e.target.value)}
          placeholder="Allergies, anniversary, etc."
          className="w-full rounded-[0.9rem] border border-white/10 bg-white/[0.06] px-4 py-2.5 text-sm text-white placeholder:text-slate-400/50 outline-none focus:border-white/25 focus:bg-white/[0.09] transition"
        />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <label className="text-xs uppercase tracking-[0.15em] text-slate-300/60">Client Desired Dish</label>
        <input
          value={form.desired_dish}
          onChange={e => set('desired_dish', e.target.value)}
          placeholder="e.g. Grilled salmon, vegetarian pasta…"
          className="w-full rounded-[0.9rem] border border-white/10 bg-white/[0.06] px-4 py-2.5 text-sm text-white placeholder:text-slate-400/50 outline-none focus:border-white/25 focus:bg-white/[0.09] transition"
        />
      </div>
    </div>
  );
}

// ─── New Reservation Form ────────────────────────────────────────────────────
function ReservationForm({ onSuccess, onCancel }: { onSuccess: () => void; onCancel: () => void }) {
  const [form, setForm] = useState({
    customer_name: '',
    party_size: '2',
    reservation_date: todayISO(),
    reservation_time: '19:00',
    phone: '',
    special_requests: '',
    desired_dish: '',
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const set = (k: string, v: string) => setForm(prev => ({ ...prev, [k]: v }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      const res = await fetch('/api/restaurant/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, party_size: Number(form.party_size) }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || 'Failed to create reservation');
      }
      onSuccess();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Could not save reservation.");
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {err && (
        <div className="flex items-center gap-2 rounded-[1rem] border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-100">
          <AlertCircle className="h-4 w-4 shrink-0" />{err}
        </div>
      )}
      <ReservationFields form={form} set={set} minDate={todayISO()} />
      <div className="flex gap-3 pt-2">
        <button type="button" onClick={onCancel} className="flex-1 rounded-[1rem] border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-300 hover:bg-white/[0.08] transition">
          Cancel
        </button>
        <button type="submit" disabled={saving} className="flex-1 rounded-[1rem] bg-gradient-to-r from-orange-500 to-rose-500 px-4 py-2.5 text-sm font-medium text-white hover:from-orange-400 hover:to-rose-400 disabled:opacity-60 transition">
          {saving ? 'Saving…' : 'Confirm Reservation'}
        </button>
      </div>
    </form>
  );
}

// ─── Edit Reservation Form ───────────────────────────────────────────────────
function EditReservationForm({ reservation, onSuccess, onCancel }: { reservation: Reservation; onSuccess: (updated: Reservation) => void; onCancel: () => void }) {
  const [form, setForm] = useState({
    customer_name: reservation.customer_name,
    party_size: String(reservation.party_size),
    reservation_date: reservation.reservation_date,
    reservation_time: reservation.reservation_time,
    phone: reservation.phone || '',
    special_requests: reservation.special_requests || '',
    desired_dish: reservation.desired_dish || '',
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const set = (k: string, v: string) => setForm(prev => ({ ...prev, [k]: v }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      const res = await fetch('/api/restaurant/reservations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: reservation.id, ...form, party_size: Number(form.party_size) }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || 'Failed to update reservation');
      }
      const j = await res.json();
      onSuccess(j.reservation as Reservation);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Could not save reservation.");
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {err && (
        <div className="flex items-center gap-2 rounded-[1rem] border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-100">
          <AlertCircle className="h-4 w-4 shrink-0" />{err}
        </div>
      )}
      <ReservationFields form={form} set={set} />
      <div className="flex gap-3 pt-2">
        <button type="button" onClick={onCancel} className="flex-1 rounded-[1rem] border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-300 hover:bg-white/[0.08] transition">
          Cancel
        </button>
        <button type="submit" disabled={saving} className="flex-1 rounded-[1rem] bg-gradient-to-r from-orange-500 to-rose-500 px-4 py-2.5 text-sm font-medium text-white hover:from-orange-400 hover:to-rose-400 disabled:opacity-60 transition">
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      </div>
    </form>
  );
}

// ─── Status badge ────────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: Reservation['status'] }) {
  if (status === 'confirmed') return <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs text-emerald-300"><CheckCircle2 className="h-3 w-3" />Confirmed</span>;
  if (status === 'cancelled') return <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs text-red-300"><XCircle className="h-3 w-3" />Cancelled</span>;
  return <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs text-amber-300"><AlertCircle className="h-3 w-3" />No Show</span>;
}

function fmtTime(t: string) {
  const [h, m] = t.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour = h > 12 ? h - 12 : h === 0 ? 12 : h;
  return `${hour}:${String(m).padStart(2, '0')} ${ampm}`;
}
function fmtDate(d: string) {
  return new Date(d + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export default function ClientDashboardPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [meEmail, setMeEmail] = useState("");
  const [client, setClient] = useState<ClientRow | null>(null);
  const [integration, setIntegration] = useState<IntegrationRow | null>(null);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [dismissedEventIds, setDismissedEventIds] = useState<Set<string>>(new Set());
  const [weeklyReport, setWeeklyReport] = useState<WeeklyReport | null>(null);
  const [weeklyLoading, setWeeklyLoading] = useState(false);
  const [weeklyError, setWeeklyError] = useState<string | null>(null);
  const [clientReports, setClientReports] = useState<ClientReport[]>([]);
  const [clientReportsError, setClientReportsError] = useState<string | null>(null);

  // Restaurant state
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [resLoading, setResLoading] = useState(false);
  const [showResForm, setShowResForm] = useState(false);
  const [resFilterDate, setResFilterDate] = useState('');
  const [resSearch, setResSearch] = useState('');
  const [editingReservation, setEditingReservation] = useState<Reservation | null>(null);
  const [menuClickStats, setMenuClickStats] = useState<{ total: number; byDay: Record<string, number> } | null>(null);
  const [siteStats, setSiteStats] = useState<SiteStats | null>(null);

  // Calendar
  const [calendarError, setCalendarError] = useState<string | null>(null);

  // Voice AI agent
  const [voiceAgent, setVoiceAgent] = useState<VoiceAgentAnalytics | null>(null);
  const [voiceLoading, setVoiceLoading] = useState(false);

  // Feedback
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [feedbackFiles, setFeedbackFiles] = useState<File[]>([]);
  const [feedbackSending, setFeedbackSending] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [feedbackHistory, setFeedbackHistory] = useState<FeedbackItem[]>([]);

  const clientId = client?.id || "";
  const isRestaurantClient = (client?.industry || "").trim().toLowerCase() === "restaurant";
  const view = useClientView();
  const { data: workspace, allowed, refresh: refreshAccess } = useClientAccess();
  useEffect(() => {
    const home = clientHome(client?.industry);
    if (client && workspace && !workspace.settings.frozen && (!featureForPath(home) || allowed(featureForPath(home)!)) && home !== "/client/dashboard" && !window.location.hash) router.replace(home);
  }, [client, router, workspace]);

  async function refreshCalendar(cid: string) {
    if (!cid) return;
    setCalendarError(null);
    try {
      const start = new Date().toISOString();
      const end = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString();
      const res = await fetch(
        `/api/calendar/events?clientId=${encodeURIComponent(cid)}&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`,
        { cache: "no-store" }
      );
      if (res.status === 401) {
        const j = await res.json().catch(() => null);
        if (j?.code === "RECONNECT_REQUIRED") {
          setEvents([]);
          setCalendarError("Calendar needs reconnection (ask TechOps).");
          return;
        }
      }
      const json = res.ok ? await res.json() : null;
      const raw: CalendarEvent[] = Array.isArray(json?.events) ? json.events : [];
      const now = Date.now();
      const upcoming = raw
        .filter((e) => {
          const endTime = e.end ? new Date(e.end).getTime() : e.start ? new Date(e.start).getTime() : 0;
          return endTime >= now;
        })
        .sort((a, b) => {
          const as = a.start ? new Date(a.start).getTime() : 0;
          const bs = b.start ? new Date(b.start).getTime() : 0;
          return as - bs;
        });
      setEvents(upcoming);
      // Surface a soft warning (e.g. private calendar) instead of a blank panel.
      if (!upcoming.length && json?.warning) setCalendarError(json.warning);
    } catch {
      setEvents([]);
    }
  }

  async function refreshSiteStats() {
    try {
      const res = await fetch("/api/restaurant/site-visits", { cache: "no-store" });
      if (res.ok) setSiteStats(await res.json());
    } catch {
      // ignore
    }
  }

  async function refreshVoiceAgent() {
    setVoiceLoading(true);
    try {
      const res = await fetch("/api/client/voice-agent/analytics", { cache: "no-store" });
      if (res.ok) setVoiceAgent(await res.json());
      else setVoiceAgent({ connected: false });
    } catch {
      setVoiceAgent({ connected: false });
    } finally {
      setVoiceLoading(false);
    }
  }

  async function refreshFeedbackHistory() {
    try {
      const res = await fetch("/api/client/feedback", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setFeedbackHistory(Array.isArray(json?.feedback) ? json.feedback : []);
      }
    } catch {
      // ignore
    }
  }

  async function submitFeedback(e: React.FormEvent) {
    e.preventDefault();
    if (!feedbackMessage.trim()) {
      setFeedbackMsg({ kind: "err", text: "Please enter a message." });
      return;
    }
    setFeedbackSending(true);
    setFeedbackMsg(null);
    try {
      const body = new FormData();
      body.append("message", feedbackMessage.trim());
      for (const f of feedbackFiles) body.append("files", f);
      const res = await fetch("/api/client/feedback", { method: "POST", body });
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        throw new Error(j?.error || `Failed (${res.status})`);
      }
      setFeedbackMessage("");
      setFeedbackFiles([]);
      setFeedbackMsg({ kind: "ok", text: "Sent — we'll get back to you." });
      await refreshFeedbackHistory();
    } catch (err: unknown) {
      setFeedbackMsg({ kind: "err", text: err instanceof Error ? err.message : "Failed to send feedback." });
    } finally {
      setFeedbackSending(false);
    }
  }

  async function refreshWeeklyAnalysis(cid: string) {
    if (!cid) return;
    setWeeklyLoading(true);
    setWeeklyError(null);
    try {
      const res = await fetch("/api/client/weekly-analysis", { cache: "no-store" });
      const json = res.ok ? await res.json() : null;
      if (!res.ok) throw new Error((await res.text()) || `Failed (${res.status})`);
      setWeeklyReport((json?.report as WeeklyReport) || null);
    } catch (e: unknown) {
      setWeeklyReport(null);
      setWeeklyError(e instanceof Error ? e.message : "Failed to load weekly analysis.");
    } finally {
      setWeeklyLoading(false);
    }
  }

  async function refreshClientReports(cid: string) {
    if (!cid) return;
    setClientReportsError(null);
    try {
      const res = await fetch("/api/client/reports", { cache: "no-store" });
      const json = res.ok ? await res.json() : null;
      if (!res.ok) throw new Error((await res.text()) || `Failed (${res.status})`);
      setClientReports(Array.isArray(json?.reports) ? json.reports : []);
    } catch (e: unknown) {
      setClientReports([]);
      setClientReportsError(e instanceof Error ? e.message : "Failed to load client reports.");
    }
  }

  async function refreshReservations(date?: string) {
    setResLoading(true);
    try {
      const url = date ? `/api/restaurant/reservations?date=${date}` : '/api/restaurant/reservations';
      const res = await fetch(url, { cache: 'no-store' });
      const json = res.ok ? await res.json() : null;
      setReservations(Array.isArray(json?.reservations) ? json.reservations : []);
    } catch {
      setReservations([]);
    } finally {
      setResLoading(false);
    }
  }

  async function refreshMenuClickStats() {
    try {
      const res = await fetch('/api/restaurant/menu-click', { cache: 'no-store' });
      if (res.ok) setMenuClickStats(await res.json());
    } catch {
      // ignore
    }
  }

  async function handleMenuClick(menuUrl: string) {
    // Track click then open
    fetch('/api/restaurant/menu-click', { method: 'POST' }).catch(() => {});
    window.open(menuUrl, '_blank', 'noopener,noreferrer');
    // Refresh stats after a moment
    setTimeout(refreshMenuClickStats, 500);
  }

  async function handleStatusChange(id: string, status: Reservation['status']) {
    try {
      await fetch('/api/restaurant/reservations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      setReservations(prev => prev.map(r => r.id === id ? { ...r, status } : r));
    } catch { /* ignore */ }
  }

  async function handleDeleteReservation(id: string) {
    if (!window.confirm('Remove this reservation permanently? This cannot be undone.')) return;
    try {
      const res = await fetch('/api/restaurant/reservations', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed to remove');
      setReservations(prev => prev.filter(r => r.id !== id));
      if (editingReservation?.id === id) setEditingReservation(null);
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : 'Could not remove reservation');
    }
  }

  async function loadMeAndClient() { await refreshAccess(); }

  useEffect(() => {
    if (!workspace) { setClient(null); setIntegration(null); return; }
    setMeEmail(workspace.client.owner_email || "");
    setClient(workspace.client as ClientRow);
    setIntegration(workspace.integration);
    setLoading(false);
    const cid = workspace.client.id;
    if (allowed("reports")) { void refreshWeeklyAnalysis(cid); void refreshClientReports(cid); }
    else { setClientReports([]); setWeeklyReport(null); }
    if (allowed("voice")) void refreshVoiceAgent();
    if (allowed("support")) void refreshFeedbackHistory();
    if (allowed("calendar") && workspace.integration.google_calendar_connected) void refreshCalendar(cid);
    else setEvents([]);
    if (allowed("reservations")) void refreshReservations();
    else setReservations([]);
    if (allowed("smart_menu")) { void refreshMenuClickStats(); void refreshSiteStats(); }
    // Each server refresh re-applies current permissions and refreshes allowed data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace]);

  useEffect(() => {
    if (!clientId) return;
    try {
      const raw = localStorage.getItem(`mgco_dismissed_events_${clientId}`);
      if (raw) setDismissedEventIds(new Set(JSON.parse(raw)));
    } catch { /* ignore */ }
  }, [clientId]);

  function dismissEvent(id: string) {
    setDismissedEventIds(prev => {
      const next = new Set(prev);
      next.add(id);
      try { localStorage.setItem(`mgco_dismissed_events_${clientId}`, JSON.stringify([...next])); } catch {}
      return next;
    });
  }

  const calendarStatus = integration?.google_calendar_embed_url ? "Embedded" : integration?.google_calendar_connected ? "Connected" : "Not connected";
  const calendarEmbedUrl = useMemo(() => {
    if (integration?.google_calendar_embed_url) return integration.google_calendar_embed_url;
    if (integration?.google_calendar_id) {
      const params = new URLSearchParams({
        src: integration.google_calendar_id,
        ctz: "America/Toronto",
        mode: "MONTH",
        showTitle: "0",
        showNav: "1",
        showPrint: "0",
        showCalendars: "0",
        showTabs: "0",
      });
      return `https://calendar.google.com/calendar/embed?${params.toString()}`;
    }
    return null;
  }, [integration?.google_calendar_embed_url, integration?.google_calendar_id]);

  // Reservation filter + search
  const filteredReservations = reservations.filter(r => {
    if (resFilterDate && r.reservation_date !== resFilterDate) return false;
    if (resSearch) {
      const q = resSearch.toLowerCase();
      return r.customer_name.toLowerCase().includes(q) || (r.phone || '').includes(q);
    }
    return true;
  });

  // Website visits chart — last 7 days (real visitor data)
  const siteVisitsLast7 = useMemo(() => {
    const days: { label: string; date: string; count: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      days.push({ label: d.toLocaleDateString('en-US', { weekday: 'short' }), date: iso, count: siteStats?.byDay[iso] ?? 0 });
    }
    return days;
  }, [siteStats]);

  const maxVisits = Math.max(...siteVisitsLast7.map(d => d.count), 1);

  // Voice agent conversations chart — last 7 days
  const voiceLast7 = useMemo(() => {
    const days: { label: string; date: string; count: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      days.push({ label: d.toLocaleDateString('en-US', { weekday: 'short' }), date: iso, count: voiceAgent?.byDay?.[iso] ?? 0 });
    }
    return days;
  }, [voiceAgent]);

  const maxVoice = Math.max(...voiceLast7.map(d => d.count), 1);

  return (
    <ClientShell account={client} menuUrl={integration?.restaurant_menu_url}>
      <ClientHero
        eyebrow={view === "overview" ? "Client Dashboard" : undefined}
        title={view === "overview" ? client?.business_name || "Client Dashboard" : ({ calendar: "Calendar", voice: "Voice AI Agent", reports: "Reports & files", support: "Team support", "smart-menu": "Smart Menu", reservations: "Reservations" }[view])}
        subtitle={loading ? "Loading your client workspace…" : !client ? meEmail ? `No client profile found for ${meEmail}.` : "You are not signed in." : view === "overview" ? "Your calendar, reports, and files. All in one place." : undefined}
        aside={<Button className={clientButtonClass()} onClick={loadMeAndClient} disabled={loading}><RefreshCw className="h-4 w-4" />Refresh</Button>}
      />

      {client ? (
        <>
          {view === "overview" && <WebsitePanel />}
          {view === "overview" && isRestaurantClient && allowed("smart_menu") ? <ClientPanel className="client-menu-ribbon">
            <div className="client-menu-identity"><span className="client-menu-icon"><UtensilsCrossed size={22} /></span><div><h2>Smart Menu {integration?.restaurant_menu_url ? <span className="client-live-dot" title="Live" /> : null}</h2><p>{integration?.restaurant_menu_url ? "Ready for your guests" : "Menu link not set up yet"}</p></div></div>
            <a className="client-menu-number" href="#smart-menu" aria-label="View Smart Menu analytics"><strong>{siteStats?.total30d ?? 0}</strong><span>visits · 30 days</span><small>{siteStats?.uniqueVisitors30d ?? 0} unique visitors <ChevronRight size={12} /></small></a>
            {integration?.restaurant_menu_url ? <button className={clientButtonClass()} onClick={() => handleMenuClick(integration.restaurant_menu_url!)}>Open Smart Menu <ArrowUpRight size={16} /></button> : <a href="#smart-menu" className={clientButtonClass()}>Menu details <ArrowUpRight size={16} /></a>}
          </ClientPanel> : null}
          {/* ── Restaurant Section ─────────────────────────────────────── */}
          {isRestaurantClient && (
            <>
          {allowed("smart_menu") && (<section hidden={!(view === "smart-menu")}>
              {/* Smart Menu + Analytics row */}
              <ClientReveal delay={0.13} className="mt-6 grid gap-6 xl:grid-cols-[1fr_1fr]">
                {/* Smart Menu Card */}
                <ClientPanel className="p-5 sm:p-6">
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-300/50">Smart Menu</div>
                  <div className="mt-2 text-xl font-semibold text-white">Digital Menu Access</div>
                  {integration?.restaurant_menu_url ? (
                    <div className="mt-5">
                      <p className="text-sm text-slate-200/65 mb-4">Your smart menu is live and ready for customers to explore.</p>
                      <button
                        onClick={() => handleMenuClick(integration.restaurant_menu_url!)}
                        className="flex w-full items-center justify-center gap-2 rounded-[1.35rem] bg-gradient-to-r from-orange-500/90 to-rose-500/90 px-5 py-4 text-base font-semibold text-white hover:from-orange-400 hover:to-rose-400 transition shadow-lg shadow-orange-900/20"
                      >
                        <UtensilsCrossed className="h-5 w-5" />
                        Open Smart Menu
                        <ExternalLink className="h-4 w-4 opacity-75" />
                      </button>
                      <p className="mt-3 text-center text-xs text-slate-400/60">Opens in a new tab{menuClickStats?.total ? ` · opened ${menuClickStats.total}× from dashboard (30d)` : ""}</p>
                    </div>
                  ) : (
                    <div className="mt-5 rounded-[1.35rem] border border-white/10 bg-white/[0.05] p-4 text-sm text-slate-200/65">
                      No menu link set yet. Ask your TechOps team to add one.
                    </div>
                  )}
                </ClientPanel>

                {/* Menu Analytics — real website visits */}
                <ClientPanel className="p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs uppercase tracking-[0.2em] text-slate-300/50">Menu Analytics</div>
                      <div className="mt-2 text-xl font-semibold text-white">
                        {siteStats?.total30d ?? 0}
                        <span className="ml-2 text-base font-normal text-slate-300/60">website visits (30d)</span>
                      </div>
                      <div className="mt-1 text-sm text-slate-300/55">{siteStats?.uniqueVisitors30d ?? 0} unique visitors</div>
                    </div>
                    <button onClick={refreshSiteStats} className="rounded-[0.8rem] border border-white/10 bg-white/[0.05] p-2 text-slate-300 hover:bg-white/[0.10] transition" title="Refresh">
                      <RefreshCw className="h-4 w-4" />
                    </button>
                  </div>

                  {(siteStats?.total30d ?? 0) === 0 ? (
                    <div className="mt-5 rounded-[1.35rem] border border-white/10 bg-white/[0.05] p-4 text-sm text-slate-200/65">
                      No visits tracked yet. Make sure the Smart Menu site has the tracking beacon installed (TechOps).
                    </div>
                  ) : (
                    <>
                      <div className="mt-5 space-y-2">
                        {siteVisitsLast7.map(d => (
                          <div key={d.date}>
                            <div className="flex items-center justify-between text-xs text-slate-300/55 mb-1">
                              <span>{d.label}</span>
                              <span>{d.count}</span>
                            </div>
                            <div className="h-2 rounded-full bg-white/[0.06]">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-orange-400 to-rose-400 transition-all"
                                style={{ width: `${Math.max(d.count > 0 ? 4 : 0, Math.round((d.count / maxVisits) * 100))}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Device split */}
                      <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-[1rem] border border-white/10 bg-white/[0.05] px-2 py-2.5">
                          <div className="flex items-center justify-center gap-1 text-xs text-slate-300/55"><Smartphone className="h-3 w-3" />Mobile</div>
                          <div className="mt-1 text-lg font-semibold text-white">{siteStats?.deviceSplit.mobile ?? 0}</div>
                        </div>
                        <div className="rounded-[1rem] border border-white/10 bg-white/[0.05] px-2 py-2.5">
                          <div className="flex items-center justify-center gap-1 text-xs text-slate-300/55"><Monitor className="h-3 w-3" />Desktop</div>
                          <div className="mt-1 text-lg font-semibold text-white">{siteStats?.deviceSplit.desktop ?? 0}</div>
                        </div>
                        <div className="rounded-[1rem] border border-white/10 bg-white/[0.05] px-2 py-2.5">
                          <div className="flex items-center justify-center gap-1 text-xs text-slate-300/55"><Monitor className="h-3 w-3" />Tablet</div>
                          <div className="mt-1 text-lg font-semibold text-white">{siteStats?.deviceSplit.tablet ?? 0}</div>
                        </div>
                      </div>

                      {/* Top sources */}
                      {siteStats?.topReferrers?.length ? (
                        <div className="mt-5">
                          <div className="text-xs uppercase tracking-[0.16em] text-slate-300/50 mb-2">Top sources</div>
                          <div className="space-y-1.5">
                            {siteStats.topReferrers.map((r) => (
                              <div key={r.source} className="flex items-center justify-between text-sm text-slate-200/70">
                                <span className="flex items-center gap-1.5 truncate"><Globe className="h-3 w-3 shrink-0 opacity-60" />{r.source}</span>
                                <span className="text-slate-300/55">{r.count}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </>
                  )}
                  <p className="mt-4 text-xs text-slate-400/50">Last 30 days · real visitor data from the Smart Menu site</p>
                </ClientPanel>
              </ClientReveal>

          </section>)}

              {allowed("reservations") && (<section hidden={view !== "overview" && view !== "reservations"}>
              {/* Reservation System */}
              <ClientReveal delay={0.17} className="mt-6">
                <ClientPanel className="p-5 sm:p-6">
                  <div className="client-reservation-heading"><div><h2>Reservations <span className="ml-2 text-sm text-slate-400">{reservations.length}</span></h2><p>Bookings, walk-ins, and table reservations</p></div><button onClick={() => { setShowResForm(v => !v); setEditingReservation(null); }} className={clientButtonClass("primary")}><Plus size={16} />New reservation</button></div>
                  <div className="client-reservation-filters"><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input type="text" value={resSearch} onChange={e => setResSearch(e.target.value)} placeholder="Search name or phone" aria-label="Search reservations by name or phone" className="client-field w-64 py-2.5 pl-9 pr-3 text-sm" /></div><input type="date" value={resFilterDate} onChange={e => setResFilterDate(e.target.value)} aria-label="Filter reservations by date" className="client-field px-3 py-2.5 text-sm" />{resSearch || resFilterDate ? <button className={clientButtonClass("ghost")} onClick={() => { setResSearch(''); setResFilterDate(''); }}>Clear filters</button> : null}</div>

                  {/* New Reservation Form */}
                  {showResForm && !editingReservation && (
                    <div className="mt-6 rounded-[1.45rem] border border-orange-400/15 bg-orange-500/[0.04] p-5">
                      <div className="mb-4 text-base font-semibold text-white">New Reservation</div>
                      <ReservationForm
                        onSuccess={() => {
                          setShowResForm(false);
                          refreshReservations(resFilterDate || undefined);
                        }}
                        onCancel={() => setShowResForm(false)}
                      />
                    </div>
                  )}

                  {/* Edit Reservation Form */}
                  {editingReservation && (
                    <div className="mt-6 rounded-[1.45rem] border border-blue-400/15 bg-blue-500/[0.04] p-5">
                      <div className="mb-4 text-base font-semibold text-white">Edit Reservation — {editingReservation.customer_name}</div>
                      <EditReservationForm
                        reservation={editingReservation}
                        onSuccess={(updated) => {
                          setReservations(prev => prev.map(r => r.id === updated.id ? updated : r));
                          setEditingReservation(null);
                        }}
                        onCancel={() => setEditingReservation(null)}
                      />
                    </div>
                  )}

                  {/* Reservations List */}
                  <div className="mt-6">
                    {resLoading ? (
                      <div className="text-sm text-slate-300/50 py-4 text-center">Loading reservations…</div>
                    ) : filteredReservations.length === 0 ? (
                      <div className="client-empty-reservations">
                        <UtensilsCrossed className="mx-auto h-8 w-8 text-slate-400/30 mb-3" />
                        <p className="text-sm text-slate-300/50">
                          {resSearch ? "No matching reservations" : resFilterDate ? `No reservations on ${fmtDate(resFilterDate)}` : 'No reservations yet'}
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-hidden rounded-[1.45rem] border border-white/10">
                        {filteredReservations.map((r, i) => (
                          <div
                            key={r.id}
                            className={`flex flex-wrap items-center justify-between gap-3 px-5 py-4 ${i > 0 ? 'border-t border-white/[0.06]' : ''} ${r.status === 'cancelled' ? 'opacity-50' : ''}`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-white">{r.customer_name}</span>
                                <StatusBadge status={r.status} />
                              </div>
                              <div className="mt-1 flex items-center gap-3 text-xs text-slate-300/55 flex-wrap">
                                <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{fmtDate(r.reservation_date)} · {fmtTime(r.reservation_time)}</span>
                                <span className="flex items-center gap-1"><Users className="h-3 w-3" />{r.party_size} {r.party_size === 1 ? 'guest' : 'guests'}</span>
                                {r.phone && <span>{r.phone}</span>}
                              </div>
                              {(r.special_requests || r.desired_dish) && (
                                <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-400/50 italic">
                                  {r.special_requests && <span>{r.special_requests}</span>}
                                  {r.desired_dish && <span className="text-orange-300/60">🍽 {r.desired_dish}</span>}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {/* Edit button — always visible */}
                              <button
                                onClick={() => { setEditingReservation(r); setShowResForm(false); }}
                                className="rounded-[0.7rem] border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs text-slate-300 hover:bg-white/[0.10] transition flex items-center gap-1"
                              >
                                <Pencil className="h-3 w-3" />Edit
                              </button>
                              <button
                                onClick={() => handleDeleteReservation(r.id)}
                                className="rounded-[0.7rem] border border-red-400/20 bg-red-500/10 px-3 py-1.5 text-xs text-red-300 hover:bg-red-500/20 transition flex items-center gap-1"
                              >
                                <Trash2 className="h-3 w-3" />Remove
                              </button>
                              {r.status === 'confirmed' && (
                                <>
                                  <button
                                    onClick={() => handleStatusChange(r.id, 'no_show')}
                                    className="rounded-[0.7rem] border border-amber-400/20 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-300 hover:bg-amber-500/20 transition"
                                  >
                                    No Show
                                  </button>
                                  <button
                                    onClick={() => handleStatusChange(r.id, 'cancelled')}
                                    className="rounded-[0.7rem] border border-red-400/20 bg-red-500/10 px-3 py-1.5 text-xs text-red-300 hover:bg-red-500/20 transition"
                                  >
                                    Cancel
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </ClientPanel>
              </ClientReveal>
              </section>)}
            </>
          )}

          {view === "overview" && allowed("calendar") ? isRestaurantClient ? (
            <a href="#calendar" className="client-calendar-peek"><CalendarDays /><span><strong>Google Calendar</strong><small>{calendarStatus}</small></span><ArrowUpRight /></a>
          ) : (
            <div className="mt-6"><ClientPanel className="p-6"><div className="flex items-center justify-between gap-4"><h2 className="client-display text-xl">Google Calendar</h2><a href="#calendar" className={clientButtonClass("ghost")}>View calendar <ArrowUpRight size={16} /></a></div><div className="mt-5 space-y-3">{events.filter(e => !dismissedEventIds.has(e.id)).slice(0, 3).map(e => <div key={e.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><h3 className="font-semibold">{e.summary || "Event"}</h3><p className="mt-1 text-xs text-slate-300">{formatEventTime(e)}</p>{e.location ? <p className="mt-1 text-xs text-slate-400">{e.location}</p> : null}</div>)}{!events.filter(e => !dismissedEventIds.has(e.id)).length ? <p className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-slate-300">{calendarError || (integration?.google_calendar_connected ? "No upcoming events in the next 60 days." : "Google Calendar is not connected yet.")}</p> : null}</div></ClientPanel><div className="client-service-links">{allowed("voice") && <a href="#voice" className={clientButtonClass()}><Mic size={16} />Your Voice AI Agent</a>}{allowed("reports") && <a href="#reports" className={clientButtonClass()}><FolderOpen size={16} />Reports & analytics</a>}{allowed("support") && <a href="#support" className={clientButtonClass()}><MessageSquare size={16} />Contact your team</a>}</div></div>
          ) : null}
          {allowed("calendar") && (<section hidden={!(view === "calendar")}>
          {/* ── Calendar & Events ──────────────────────────────────────── */}
          <ClientReveal delay={0.16} className="mt-6 grid gap-6 xl:grid-cols-[1.35fr_0.95fr]">
            <ClientPanel className="p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-300/50">Calendar Surface</div>
                  <h2 className="mt-2 text-2xl font-semibold text-white">Live Google Calendar</h2>
                </div>
                <div className="flex flex-wrap gap-2"><Button className={clientButtonClass()} onClick={() => router.push("/client/calendar")}>Weekly view & connection</Button>
                {calendarEmbedUrl ? (
                  <a
                    href={calendarEmbedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={`${clientButtonClass()} inline-flex items-center px-4 py-2 text-sm`}
                  >
                    Open in new tab
                  </a>
                ) : null}</div>
              </div>
              {calendarEmbedUrl && view === "calendar" ? (
                <div className="mt-5 overflow-hidden rounded-[1.6rem] border border-white/10 bg-black/20">
                  <iframe
                    title="Google Calendar"
                    src={calendarEmbedUrl}
                    className="h-[760px] w-full"
                    style={{ border: 0 }}
                    scrolling="no"
                  />
                </div>
              ) : (
                <div className="mt-5 rounded-[1.35rem] border border-white/10 bg-white/[0.05] p-4 text-sm text-slate-200/65">
                  Google Calendar is not connected for embed view yet.
                </div>
              )}
            </ClientPanel>

            <ClientPanel className="p-5 sm:p-6">
              <div className="text-xs uppercase tracking-[0.2em] text-slate-300/50">Upcoming Events</div>
              <div className="mt-2 text-xl font-semibold text-white">Live feed snapshot</div>
              <div className="mt-5 space-y-3">
                {events.filter(e => !dismissedEventIds.has(e.id)).length ? events.filter(e => !dismissedEventIds.has(e.id)).slice(0, 8).map((e) => (
                  <div key={e.id} className="relative rounded-[1.35rem] border border-white/10 bg-white/[0.055] p-4 pr-10">
                    <button
                      onClick={() => dismissEvent(e.id)}
                      title="Remove from view"
                      className="absolute right-3 top-3 rounded-full p-1 text-slate-400 hover:text-white hover:bg-white/10 transition"
                    >
                      <X className="h-4 w-4" />
                    </button>
                    <div className="font-semibold text-white">{e.summary || "Event"}</div>
                    <div className="mt-2 text-sm text-slate-200/66">{formatEventTime(e)}</div>
                    {e.location ? <div className="mt-1 text-xs text-slate-300/55">{e.location}</div> : null}
                  </div>
                )) : calendarError ? (
                  <div className="rounded-[1.35rem] border border-amber-400/20 bg-amber-500/10 p-4 text-sm text-amber-100">{calendarError}</div>
                ) : !integration?.google_calendar_connected ? (
                  <div className="rounded-[1.35rem] border border-white/10 bg-white/[0.05] p-4 text-sm text-slate-200/65">Connect Google Calendar (TechOps) to see upcoming events.</div>
                ) : (
                  <div className="rounded-[1.35rem] border border-white/10 bg-white/[0.05] p-4 text-sm text-slate-200/65">No upcoming events in the next 60 days.</div>
                )}
              </div>
            </ClientPanel>
          </ClientReveal>

          </section>)}

          {allowed("voice") && (<section hidden={!(view === "voice")}>
          {/* ── Your Voice AI Agent (ElevenLabs) ───────────────────────── */}
          <ClientReveal delay={0.19} className="mt-6">
            <ClientPanel className="p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-300/50">Voice Intelligence</div>
                  <div className="mt-2 flex items-center gap-2 text-2xl font-semibold text-white">
                    <Mic className="h-6 w-6 text-emerald-300" />Your Voice AI Agent
                  </div>
                  {voiceAgent?.connected && voiceAgent.agent ? (
                    <div className="mt-2">
                      <div className="text-lg font-semibold text-white">{voiceAgent.agent.name}</div>
                      <div className="mt-0.5 text-xs font-mono text-slate-300/55">ID: {voiceAgent.agent.id}</div>
                    </div>
                  ) : (
                    <div className="mt-2 text-sm text-slate-200/64">Real-time performance of your AI voice agent.</div>
                  )}
                </div>
                <Button className={clientButtonClass()} onClick={refreshVoiceAgent} disabled={voiceLoading}>{voiceLoading ? "Loading..." : "Refresh"}</Button>
              </div>

              {!voiceAgent || !voiceAgent.connected ? (
                <div className="mt-6 rounded-[1.35rem] border border-white/10 bg-white/[0.05] p-4 text-sm text-slate-200/65">
                  Your AI voice agent isn&apos;t set up yet. Your MG&amp;CO team will connect it shortly.
                </div>
              ) : (
                <>
                  {voiceAgent.error ? (
                    <div className="mt-6 rounded-[1.35rem] border border-amber-400/20 bg-amber-500/10 p-3 text-xs text-amber-100">Live data temporarily unavailable.</div>
                  ) : null}
                  {voiceAgent.totals ? (
                    <>
                      <div className="mt-6 grid gap-4 grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
                        {[
                          { label: "Conversations", value: voiceAgent.totals.totalConversations },
                          { label: "Success Rate", value: `${voiceAgent.totals.successRatePct}%` },
                          { label: "Total Minutes", value: voiceAgent.totals.totalMinutes },
                          { label: "Avg Duration", value: `${voiceAgent.totals.avgDurationSec}s` },
                          { label: "Avg Rating", value: voiceAgent.totals.avgRating ?? "—" },
                          { label: "In / Out", value: `${voiceAgent.totals.inbound} / ${voiceAgent.totals.outbound}` },
                        ].map((kpi) => (
                          <div key={kpi.label} className="rounded-[1.45rem] border border-white/10 bg-white/[0.06] p-4">
                            <div className="text-xs uppercase tracking-[0.16em] text-slate-300/50">{kpi.label}</div>
                            <div className="mt-2 text-2xl font-semibold text-white">{kpi.value}</div>
                          </div>
                        ))}
                      </div>

                      <div className="mt-6 rounded-[1.45rem] border border-white/10 bg-black/20 p-5">
                        <div className="text-sm font-semibold text-white">Conversations · last 7 days</div>
                        <div className="mt-4 space-y-2">
                          {voiceLast7.map((d) => (
                            <div key={d.date}>
                              <div className="flex items-center justify-between text-xs text-slate-300/55 mb-1">
                                <span>{d.label}</span>
                                <span>{d.count}</span>
                              </div>
                              <div className="h-2 rounded-full bg-white/[0.06]">
                                <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-400 transition-all" style={{ width: `${Math.max(d.count > 0 ? 4 : 0, Math.round((d.count / maxVoice) * 100))}%` }} />
                              </div>
                            </div>
                          ))}
                        </div>
                        <p className="mt-4 text-xs text-slate-400/50">Last 30 days · live data from ElevenLabs</p>
                      </div>
                    </>
                  ) : null}
                </>
              )}
            </ClientPanel>
          </ClientReveal>

          </section>)}

          {allowed("reports") && (<section hidden={!(view === "reports")}>
          {/* ── Weekly Intelligence ────────────────────────────────────── */}
          <ClientReveal delay={0.22} className="mt-6">
            <ClientPanel className="p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-300/50">Weekly Intelligence</div>
                  <div className="mt-2 text-2xl font-semibold text-white">{weeklyReport?.analysis_json?.summary?.title || "Reports and analytics"}</div>
                  <div className="mt-2 text-sm text-slate-200/64">{weeklyReport?.analysis_json?.summary?.subtitle || "TechOps uploads appear here with KPI summaries and shared files."}</div>
                </div>
                <Button className={clientButtonClass()} onClick={() => Promise.all([refreshWeeklyAnalysis(clientId), refreshClientReports(clientId)])} disabled={weeklyLoading}>{weeklyLoading ? "Loading..." : "Refresh"}</Button>
              </div>
              {weeklyError ? <div className="mt-6 rounded-[1.35rem] border border-red-400/20 bg-red-500/10 p-4 text-sm text-red-100">{weeklyError}</div> : null}
              {weeklyReport?.analysis_json?.kpis?.length ? <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">{weeklyReport.analysis_json.kpis.map((kpi) => <div key={kpi.id} className="rounded-[1.45rem] border border-white/10 bg-white/[0.06] p-5"><div className="text-xs uppercase tracking-[0.16em] text-slate-300/50">{kpi.label}</div><div className="mt-3 text-3xl font-semibold text-white">{kpi.value}{kpi.unit ? <span className="ml-1 text-base text-slate-200/75">{kpi.unit}</span> : null}</div><div className="mt-2 text-sm text-slate-200/60">{kpi.changePercent === null ? "No change data" : `${kpi.changePercent}% vs previous period`}</div></div>)}</div> : null}
              {weeklyReport?.analysis_json?.charts?.length ? <div className="mt-6 grid gap-4 lg:grid-cols-2">{weeklyReport.analysis_json.charts.map((chart) => <div key={chart.id} className="rounded-[1.45rem] border border-white/10 bg-black/20 p-5"><div className="text-lg font-semibold text-white">{chart.title}</div><div className="mt-4 space-y-3">{chart.points.map((point) => <div key={`${chart.id}-${point.label}`}><div className="flex items-center justify-between text-sm text-slate-200/72"><span>{point.label}</span><span>{point.value}</span></div><div className="mt-2 h-3 rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-[#ffb56e] via-[#ff7b7e] to-[#7ea1ff]" style={{ width: `${Math.max(4, Math.round((point.value / Math.max(...chart.points.map((x) => x.value), 1)) * 100))}%` }} /></div></div>)}</div></div>)}</div> : null}
              {clientReportsError ? <div className="mt-6 text-sm text-red-100">{clientReportsError}</div> : null}
              {clientReports.length ? <div className="mt-6 overflow-hidden rounded-[1.45rem] border border-white/10 bg-black/20">{clientReports.map((report) => <div key={report.id} className="flex items-center justify-between gap-3 border-t border-white/5 px-4 py-4 first:border-t-0"><div><div className="text-sm text-white/88">{report.file_name}</div><div className="text-xs text-slate-300/52">{new Date(report.created_at).toLocaleDateString()}</div></div>{report.download_url ? <a href={report.download_url} target="_blank" rel="noreferrer" className={`${clientButtonClass()} inline-flex items-center px-4 py-2 text-xs`}>Download</a> : <span className="text-xs text-slate-300/45">Unavailable</span>}</div>)}</div> : null}
            </ClientPanel>
          </ClientReveal>

          </section>)}

          {allowed("support") && (<section hidden={view !== "support"}>
          {/* ── Any feedback for the Team? ─────────────────────────────── */}
          <ClientReveal delay={0.26} className="mt-6">
            <ClientPanel className="p-5 sm:p-6">
              <div className="text-xs uppercase tracking-[0.2em] text-slate-300/50">Support</div>
              <div className="mt-2 flex items-center gap-2 text-2xl font-semibold text-white">
                <MessageSquare className="h-6 w-6 text-sky-300" />Any feedback for the Team?
              </div>
              <div className="mt-2 text-sm text-slate-200/64">Questions, requests, or anything about your experience — your MG&amp;CO team gets it instantly.</div>

              <form onSubmit={submitFeedback} className="mt-5 space-y-4">
                <textarea
                  value={feedbackMessage}
                  onChange={(e) => setFeedbackMessage(e.target.value)}
                  rows={4}
                  placeholder="Tell us what's on your mind…"
                  className="w-full rounded-[1rem] border border-white/10 bg-white/[0.06] px-4 py-3 text-sm text-white placeholder:text-slate-400/50 outline-none focus:border-white/25 focus:bg-white/[0.09] transition resize-none"
                />

                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-2 rounded-[1rem] border border-white/10 bg-white/[0.05] px-4 py-2.5 text-sm text-slate-300 hover:bg-white/[0.09] transition">
                    <Paperclip className="h-4 w-4" />
                    Attach files
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      multiple
                      className="hidden"
                      onChange={(e) => setFeedbackFiles((prev) => [...prev, ...Array.from(e.target.files || [])])}
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={feedbackSending}
                    className={clientButtonClass("primary")}
                  >
                    <Send className="h-4 w-4" />
                    {feedbackSending ? "Sending…" : "Send"}
                  </button>
                </div>

                {feedbackFiles.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {feedbackFiles.map((f, i) => (
                      <span key={`${f.name}-${i}`} className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-xs text-slate-200/75">
                        {f.name}
                        <button type="button" onClick={() => setFeedbackFiles((prev) => prev.filter((_, idx) => idx !== i))} className="text-slate-400 hover:text-white transition">
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {feedbackMsg && (
                  <div className={`rounded-[1rem] border px-4 py-2.5 text-sm ${feedbackMsg.kind === "ok" ? "border-emerald-400/20 bg-emerald-500/10 text-emerald-100" : "border-red-400/20 bg-red-500/10 text-red-100"}`}>
                    {feedbackMsg.text}
                  </div>
                )}
              </form>

              {feedbackHistory.length > 0 && (
                <div className="mt-6">
                  <div className="text-xs uppercase tracking-[0.16em] text-slate-300/50 mb-2">Your submissions</div>
                  <div className="overflow-hidden rounded-[1.35rem] border border-white/10 bg-black/20">
                    {feedbackHistory.map((f) => (
                      <div key={f.id} className="flex items-start justify-between gap-3 border-t border-white/5 px-4 py-3 first:border-t-0">
                        <div className="min-w-0">
                          <div className="truncate text-sm text-white/85">{f.message}</div>
                          <div className="mt-0.5 text-xs text-slate-300/52">
                            {new Date(f.created_at).toLocaleDateString()}
                            {f.attachment_count > 0 ? ` · ${f.attachment_count} attachment${f.attachment_count === 1 ? "" : "s"}` : ""}
                          </div>
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs ${
                          f.status === "resolved" ? "bg-emerald-500/15 text-emerald-300"
                          : f.status === "reviewing" ? "bg-sky-500/15 text-sky-300"
                          : "bg-amber-500/15 text-amber-300"
                        }`}>
                          {f.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </ClientPanel>
          </ClientReveal>
          </section>)}
        </>
      ) : null}
    </ClientShell>
  );
}
