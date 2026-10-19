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
  ClientCard,
  ClientHero,
  ClientPanel,
  ClientReveal,
  ClientShell,
  ClientToggle,
  clientButtonClass,
  clientPillClass,
} from "@/components/client/client-theme";
import { CalendarDays, ArrowUpRight, FolderOpen, RefreshCw, ExternalLink, UtensilsCrossed, Plus, X, Users, Clock, CheckCircle2, XCircle, AlertCircle, Pencil, Trash2, Search, Mic, MessageSquare, Send, Paperclip, Smartphone, Monitor, Tablet, Globe, ShieldAlert, FileText, BadgeCheck, SkipBack, SkipForward, Download } from "lucide-react";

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
        <label className="client-label">Guest Name *</label>
        <input
          required
          value={form.customer_name}
          onChange={e => set('customer_name', e.target.value)}
          placeholder="John Smith"
          className="client-field w-full px-4 py-2.5 text-sm outline-none"
        />
      </div>
      <div className="space-y-1.5">
        <label className="client-label">Party Size *</label>
        <select
          required
          value={form.party_size}
          onChange={e => set('party_size', e.target.value)}
          className="client-field w-full px-4 py-2.5 text-sm outline-none"
        >
          {Array.from({ length: 20 }, (_, i) => i + 1).map(n => (
            <option key={n} value={n} >{n} {n === 1 ? 'guest' : 'guests'}</option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <label className="client-label">Date *</label>
        <input
          required
          type="date"
          min={minDate}
          value={form.reservation_date}
          onChange={e => set('reservation_date', e.target.value)}
          className="client-field w-full px-4 py-2.5 text-sm outline-none"
        />
      </div>
      <div className="space-y-1.5">
        <label className="client-label">Time *</label>
        <select
          required
          value={form.reservation_time}
          onChange={e => set('reservation_time', e.target.value)}
          className="client-field w-full px-4 py-2.5 text-sm outline-none"
        >
          {TIME_SLOTS.map(t => (
            <option key={t} value={t + ':00'} >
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
        <label className="client-label">Phone</label>
        <input
          type="tel"
          value={form.phone}
          onChange={e => set('phone', e.target.value)}
          placeholder="+1 (555) 000-0000"
          className="client-field w-full px-4 py-2.5 text-sm outline-none"
        />
      </div>
      <div className="space-y-1.5">
        <label className="client-label">Special Requests</label>
        <input
          value={form.special_requests}
          onChange={e => set('special_requests', e.target.value)}
          placeholder="Allergies, anniversary, etc."
          className="client-field w-full px-4 py-2.5 text-sm outline-none"
        />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <label className="client-label">Client Desired Dish</label>
        <input
          value={form.desired_dish}
          onChange={e => set('desired_dish', e.target.value)}
          placeholder="e.g. Grilled salmon, vegetarian pasta…"
          className="client-field w-full px-4 py-2.5 text-sm outline-none"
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
        <div className="client-notice bad flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />{err}
        </div>
      )}
      <ReservationFields form={form} set={set} minDate={todayISO()} />
      <div className="flex gap-3 pt-2">
        <button type="button" onClick={onCancel} className={`${clientButtonClass()} flex-1`}>
          Cancel
        </button>
        <button type="submit" disabled={saving} className={`${clientButtonClass("primary")} flex-1`}>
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
        <div className="client-notice bad flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />{err}
        </div>
      )}
      <ReservationFields form={form} set={set} />
      <div className="flex gap-3 pt-2">
        <button type="button" onClick={onCancel} className={`${clientButtonClass()} flex-1`}>
          Cancel
        </button>
        <button type="submit" disabled={saving} className={`${clientButtonClass("primary")} flex-1`}>
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      </div>
    </form>
  );
}

// ─── Status badge ────────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: Reservation['status'] }) {
  if (status === 'confirmed') return <span className="client-status ok"><CheckCircle2 className="h-3 w-3" />Confirmed</span>;
  if (status === 'cancelled') return <span className="client-status bad"><XCircle className="h-3 w-3" />Cancelled</span>;
  return <span className="client-status warn"><AlertCircle className="h-3 w-3" />No Show</span>;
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

// ─── Small charts ─────────────────────────────────────────────────────────────
function LineChart({ values, labels, height = 96 }: { values: number[]; labels: string[]; height?: number }) {
  const width = 300;
  const max = Math.max(...values, 1);
  const pad = 8;
  const pts = values.map((v, i) => [pad + (i * (width - pad * 2)) / Math.max(values.length - 1, 1), height - pad - (v / max) * (height - pad * 2.6)] as const);
  const path = pts.reduce((d, [x, y], i) => {
    if (i === 0) return `M${x},${y}`;
    const [px, py] = pts[i - 1];
    const cx = (px + x) / 2;
    return `${d} C${cx},${py} ${cx},${y} ${x},${y}`;
  }, "");
  const peak = values.indexOf(Math.max(...values));
  const [dx, dy] = pts[peak] || [0, 0];
  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="client-line" role="img" aria-label={labels.map((l, i) => `${l}: ${values[i]}`).join(", ")}>
        <defs>
          <linearGradient id="clientLineFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#c98a5c" stopOpacity=".38" /><stop offset="100%" stopColor="#c98a5c" stopOpacity="0" /></linearGradient>
          <linearGradient id="clientLineStroke" x1="0" x2="1" y1="0" y2="0"><stop offset="0%" stopColor="#8a5a3c" /><stop offset="100%" stopColor="#e2ab7e" /></linearGradient>
        </defs>
        <path d={`${path} L${width - pad},${height} L${pad},${height} Z`} fill="url(#clientLineFill)" />
        <path d={path} fill="none" stroke="url(#clientLineStroke)" strokeWidth="2.4" strokeLinecap="round" />
        {values.some(v => v > 0) ? <circle cx={dx} cy={dy} r="4.5" fill="#fff" stroke="#c98a5c" strokeWidth="2" /> : null}
      </svg>
      <div className="client-axis">{labels.map((l, i) => <span key={`${l}-${i}`}>{l}</span>)}</div>
    </div>
  );
}

function Bars({ data }: { data: { label: string; date: string; count: number }[] }) {
  const max = Math.max(...data.map(d => d.count), 1);
  return (
    <div className="client-bars">
      {data.map(d => <div key={d.date}><b>{d.count}</b><i className={d.count ? undefined : "is-zero"} style={{ height: `${Math.max(d.count ? 6 : 2, Math.round((d.count / max) * 100))}%` }} /><span>{d.label}</span></div>)}
    </div>
  );
}

function shortDate(iso?: string) {
  if (!iso) return "";
  return new Date(iso.length === 10 ? iso + "T00:00:00" : iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
function eventWhen(e: CalendarEvent) {
  if (!e.start) return { day: "—", time: "" };
  const s = new Date(e.start);
  const today = new Date();
  const tomorrow = new Date(); tomorrow.setDate(today.getDate() + 1);
  const day = s.toDateString() === today.toDateString() ? "Today" : s.toDateString() === tomorrow.toDateString() ? "Tomorrow" : s.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const allDay = e.start.length === 10;
  return { day, time: allDay ? "All day" : s.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) };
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
  const [kpiIndex, setKpiIndex] = useState(0);
  const [websiteConnected, setWebsiteConnected] = useState(false);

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


  // ─── Overview derivations ────────────────────────────────────────────────────
  const visibleEvents = events.filter(e => !dismissedEventIds.has(e.id));
  const nextEvent = visibleEvents[0];
  const todayIso = new Date().toLocaleDateString("en-CA");
  const todaysReservations = reservations.filter(r => r.reservation_date === todayIso && r.status === "confirmed").sort((a, b) => a.reservation_time.localeCompare(b.reservation_time));
  const guestsToday = todaysReservations.reduce((n, r) => n + r.party_size, 0);
  const kpis = weeklyReport?.analysis_json?.kpis || [];
  const kpi = kpis.length ? kpis[((kpiIndex % kpis.length) + kpis.length) % kpis.length] : null;
  const voiceWeekTotal = voiceLast7.reduce((n, d) => n + d.count, 0);
  const visitsWeekTotal = siteVisitsLast7.reduce((n, d) => n + d.count, 0);
  const latestFile = clientReports[0];
  const frozen = Boolean(workspace?.settings.frozen);
  const statusLabel = frozen ? "Frozen" : (client?.status || "Active").toLowerCase().replace(/_/g, " ");
  const alerts: { id: string; text: string; href: string; icon: typeof AlertCircle }[] = [];
  if (frozen) alerts.push({ id: "frozen", text: "Your account is frozen. Billing and support stay available.", href: "#support", icon: ShieldAlert });
  if (allowed("calendar") && calendarError) alerts.push({ id: "calendar", text: calendarError, href: "#calendar", icon: CalendarDays });
  if (allowed("voice") && voiceAgent && !voiceAgent.connected) alerts.push({ id: "voice", text: "Your AI voice agent is being set up by your team.", href: "#voice", icon: Mic });
  if (allowed("voice") && voiceAgent?.error) alerts.push({ id: "voice-live", text: "Live voice data is temporarily unavailable.", href: "#voice", icon: Mic });
  if (allowed("reports") && weeklyReport) alerts.push({ id: "report", text: `New weekly report: ${weeklyReport.analysis_json?.summary?.title || `${shortDate(weeklyReport.week_start)} – ${shortDate(weeklyReport.week_end)}`}`, href: "#reports", icon: FileText });
  const viewTitle = ({ calendar: "Calendar", voice: "Voice AI Agent", reports: "Reports & files", support: "Team support", "smart-menu": "Smart Menu", reservations: "Reservations" } as Record<string, string>)[view];
  const viewSubtitle = ({ calendar: "Your live Google Calendar and what's coming up next.", voice: "How your AI receptionist is performing, in real time.", reports: "Weekly intelligence and files shared by your MG&CO team.", support: "Questions, requests, or feedback. Your team sees it instantly.", "smart-menu": "Your digital menu and the people visiting it.", reservations: "Bookings, walk-ins, and table reservations." } as Record<string, string>)[view];
  const refreshView = () => {
    if (view === "calendar") return refreshCalendar(clientId);
    if (view === "voice") return refreshVoiceAgent();
    if (view === "reports") return Promise.all([refreshWeeklyAnalysis(clientId), refreshClientReports(clientId)]);
    if (view === "support") return refreshFeedbackHistory();
    if (view === "smart-menu") return Promise.all([refreshSiteStats(), refreshMenuClickStats()]);
    if (view === "reservations") return refreshReservations(resFilterDate || undefined);
    return loadMeAndClient();
  };

  return (
    <ClientShell account={client} menuUrl={integration?.restaurant_menu_url}>
      {view !== "overview" ? (
        <ClientHero
          eyebrow={client?.business_name || undefined}
          title={viewTitle}
          subtitle={viewSubtitle}
          aside={<Button className={clientButtonClass()} onClick={() => void refreshView()} disabled={loading || weeklyLoading || voiceLoading || resLoading}><RefreshCw className="h-4 w-4" />Refresh</Button>}
        />
      ) : null}

      {!client ? (
        <ClientPanel className="p-6"><p className="client-muted">{loading ? "Loading your client workspace…" : meEmail ? `No client profile found for ${meEmail}.` : "You are not signed in."}</p></ClientPanel>
      ) : (
        <>
          {/* ── Overview ───────────────────────────────────────────────── */}
          {view === "overview" && (
            <div className="client-bento">
              <ClientReveal className="span-2 row-2 flex"><WebsitePanel className="flex-1" onConnection={setWebsiteConnected} /></ClientReveal>

              {allowed("calendar") && (
                <ClientReveal delay={0.04} className="flex">
                  <ClientCard className="flex-1" title="Next up" action="#calendar" actionLabel="Open calendar">
                    {nextEvent ? <>
                      <div className="flex items-center gap-3"><CalendarDays className="h-6 w-6 text-[#f0c29c]" /><span className="client-mid">{eventWhen(nextEvent).time || eventWhen(nextEvent).day}</span></div>
                      <p className="mt-2 truncate text-[13px]">{nextEvent.summary || "Event"}</p>
                      <p className="client-faint text-[12px]">{eventWhen(nextEvent).day}{nextEvent.location ? ` · ${nextEvent.location}` : ""}</p>
                    </> : <>
                      <div className="flex items-center gap-3"><CalendarDays className="h-6 w-6 text-[#f0c29c]" /><span className="client-mid">All clear</span></div>
                      <p className="client-faint mt-2 text-[12px]">{calendarError || (integration?.google_calendar_connected ? "No upcoming events in the next 60 days." : "Google Calendar is not connected yet.")}</p>
                    </>}
                  </ClientCard>
                </ClientReveal>
              )}

              {isRestaurantClient && allowed("smart_menu") ? (
                <ClientReveal delay={0.06} className="flex">
                  <ClientCard className="flex-1" title="Smart Menu" action="#smart-menu" actionLabel="Smart Menu analytics" extra={integration?.restaurant_menu_url ? <span className="client-site-badge live" style={{ position: "static" }}>Live</span> : null}>
                    <p className="client-faint text-[12px]">{siteStats?.total30d ?? 0} visits · {siteStats?.uniqueVisitors30d ?? 0} unique (30 days)</p>
                    {integration?.restaurant_menu_url
                      ? <button onClick={() => handleMenuClick(integration.restaurant_menu_url!)} className="client-pill client-pill-copper mt-3 self-start"><UtensilsCrossed size={13} />Open Smart Menu</button>
                      : <span className="client-pill mt-3 self-start">Menu link not set up yet</span>}
                  </ClientCard>
                </ClientReveal>
              ) : (
                <ClientReveal delay={0.06} className="flex">
                  <ClientCard className="flex-1" title={client.business_name || "Your account"} action={allowed("billing") ? "/client/billing" : undefined} actionLabel="Billing & membership">
                    <p className="client-faint truncate text-[12px]"><span className="capitalize">{(client.industry || "Client").replace(/_/g, " ")}</span> · {client.owner_email}</p>
                    <span className={`client-pill ${frozen ? "client-pill-warning" : "client-pill-copper"} mt-3 self-start capitalize`}>{frozen ? <ShieldAlert size={13} /> : <BadgeCheck size={13} />}{statusLabel}</span>
                  </ClientCard>
                </ClientReveal>
              )}

              {allowed("voice") && (
                <ClientReveal delay={0.08} className="row-2 flex">
                  <ClientCard className="flex-1" title="Voice AI Agent" action="#voice" actionLabel="Voice agent analytics" extra={voiceLoading ? <RefreshCw className="client-spin h-3.5 w-3.5 client-faint" /> : null}>
                    {voiceAgent?.connected && voiceAgent.totals ? <>
                      <p className="client-faint truncate text-[12px]">{voiceAgent.agent?.name || "Your AI receptionist"}</p>
                      <div className="mt-auto pt-4">
                        <div className="client-kv"><span>Conversations</span><strong>: {voiceAgent.totals.totalConversations}</strong></div>
                        <div className="client-kv"><span>Minutes handled</span><strong>: {voiceAgent.totals.totalMinutes}</strong></div>
                        <div className="client-kv"><span>Avg duration</span><strong>: {voiceAgent.totals.avgDurationSec}s</strong></div>
                        <div className="client-kv"><span>Inbound / outbound</span><strong>: {voiceAgent.totals.inbound} / {voiceAgent.totals.outbound}</strong></div>
                      </div>
                      <div className="client-white-card mt-4">
                        <strong>{voiceAgent.error ? "Live data paused" : "Answering calls"}</strong>
                        <div className="client-progress"><span style={{ width: `${Math.min(100, Math.max(0, voiceAgent.totals.successRatePct))}%` }} /></div>
                        <p>{voiceAgent.totals.successRatePct}% successful · last 30 days</p>
                      </div>
                    </> : <div className="client-empty">{voiceLoading ? "Loading your agent…" : "Your AI voice agent isn't set up yet. Your MG&CO team will connect it shortly."}</div>}
                  </ClientCard>
                </ClientReveal>
              )}

              {allowed("reports") && (
                <ClientReveal delay={0.1} className="row-2 flex">
                  <ClientCard className="flex-1" title="Weekly Report" action="#reports" actionLabel="Reports & files">
                    <div className="client-media">
                      {kpi ? <>
                        <small>{kpi.label}</small>
                        <strong>{kpi.value}{kpi.unit ? <span className="ml-1 text-[14px] client-muted">{kpi.unit}</span> : null}</strong>
                        <em>{kpi.changePercent === null ? "No change data" : `${kpi.changePercent > 0 ? "+" : ""}${kpi.changePercent}% vs previous period`}</em>
                      </> : <><small>Weekly intelligence</small><strong>{weeklyLoading ? "…" : "Soon"}</strong><em>Your first report will appear here.</em></>}
                    </div>
                    <p className="mt-3 truncate text-[13px]">{weeklyReport?.analysis_json?.summary?.title || "Reports and analytics"}</p>
                    <p className="client-faint truncate text-[11.5px]">{weeklyReport ? weeklyReport.analysis_json?.summary?.periodLabel || `${shortDate(weeklyReport.week_start)} – ${shortDate(weeklyReport.week_end)}` : `${clientReports.length} shared file${clientReports.length === 1 ? "" : "s"}`}</p>
                    {kpis.length > 1 ? <>
                      <div className="client-progress on-dark"><span style={{ width: `${((((kpiIndex % kpis.length) + kpis.length) % kpis.length + 1) / kpis.length) * 100}%` }} /></div>
                      <div className="client-axis"><span>{shortDate(weeklyReport?.week_start)}</span><span>{shortDate(weeklyReport?.week_end)}</span></div>
                    </> : null}
                    <div className="client-transport">
                      <button type="button" aria-label="Previous metric" disabled={kpis.length < 2} onClick={() => setKpiIndex(i => i - 1)}><SkipBack size={14} /></button>
                      {latestFile?.download_url
                        ? <a className="client-transport-main" href={latestFile.download_url} target="_blank" rel="noreferrer" aria-label={`Download ${latestFile.file_name}`} title={latestFile.file_name}><Download size={15} /></a>
                        : <a className="client-transport-main" href="#reports" aria-label="Open reports"><FolderOpen size={15} /></a>}
                      <button type="button" aria-label="Next metric" disabled={kpis.length < 2} onClick={() => setKpiIndex(i => i + 1)}><SkipForward size={14} /></button>
                    </div>
                  </ClientCard>
                </ClientReveal>
              )}

              <ClientReveal delay={0.12} className="flex">
                <ClientCard className="flex-1" title="Connections">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-3 text-[12.5px]"><span className="client-muted">Website</span><ClientToggle on={websiteConnected} label="Website connection" /></div>
                    {allowed("calendar") && <div className="flex items-center justify-between gap-3 text-[12.5px]"><span className="client-muted">Google Calendar</span><ClientToggle on={Boolean(integration?.google_calendar_connected)} label="Google Calendar connection" /></div>}
                    {allowed("voice") && <div className="flex items-center justify-between gap-3 text-[12.5px]"><span className="client-muted">Voice agent</span><ClientToggle on={Boolean(voiceAgent?.connected || integration?.retell_connected)} label="Voice agent connection" /></div>}
                    {isRestaurantClient && allowed("smart_menu") && <div className="flex items-center justify-between gap-3 text-[12.5px]"><span className="client-muted">Smart Menu</span><ClientToggle on={Boolean(integration?.restaurant_menu_url)} label="Smart Menu link" /></div>}
                  </div>
                </ClientCard>
              </ClientReveal>

              {(allowed("voice") || (isRestaurantClient && allowed("smart_menu"))) && (() => {
                const useVoice = allowed("voice") && !(isRestaurantClient && allowed("smart_menu") && !voiceAgent?.connected);
                const series = useVoice ? voiceLast7 : siteVisitsLast7;
                return (
                  <ClientReveal delay={0.14} className="flex">
                    <ClientCard className="flex-1" title={useVoice ? "Calls this week" : "Menu visits"} action={useVoice ? "#voice" : "#smart-menu"} actionLabel="See details">
                      <div className="flex items-end justify-between gap-3">
                        <div><div className="client-mid">{useVoice ? voiceWeekTotal : visitsWeekTotal}</div><p className="client-faint text-[11px]">Last 7 days</p></div>
                        <div className="text-right"><div className="text-[15px] font-medium">{useVoice ? `${voiceAgent?.totals?.successRatePct ?? 0}%` : siteStats?.uniqueVisitors30d ?? 0}</div><p className="client-faint text-[11px]">{useVoice ? "Success" : "Unique · 30d"}</p></div>
                      </div>
                      <div className="mt-auto pt-2"><LineChart values={series.map(d => d.count)} labels={series.map(d => d.label)} height={84} /></div>
                    </ClientCard>
                  </ClientReveal>
                );
              })()}

              {isRestaurantClient && allowed("reservations") ? (
                <ClientReveal delay={0.16} className="flex">
                  <ClientCard className="flex-1" title="Today's reservations" action="#reservations" actionLabel="All reservations">
                    <div className="space-y-2">
                      {todaysReservations.slice(0, 3).map(r => <div key={r.id} className="client-chip-row"><span className="client-chip-bullet" /><span>{r.customer_name} · {r.party_size} {r.party_size === 1 ? "guest" : "guests"}</span><small>{fmtTime(r.reservation_time)}</small></div>)}
                      {!todaysReservations.length && <div className="client-empty">{resLoading ? "Loading…" : "No reservations today yet."}</div>}
                    </div>
                  </ClientCard>
                </ClientReveal>
              ) : allowed("calendar") ? (
                <ClientReveal delay={0.16} className="flex">
                  <ClientCard className="flex-1" title="Upcoming" action="#calendar" actionLabel="Open calendar">
                    <div className="space-y-2">
                      {visibleEvents.slice(1, 4).map(e => <div key={e.id} className="client-chip-row"><span className="client-chip-bullet" /><span>{e.summary || "Event"}</span><small>{eventWhen(e).day === "Today" ? eventWhen(e).time : eventWhen(e).day}</small></div>)}
                      {visibleEvents.length < 2 && <div className="client-empty">Nothing else on the calendar.</div>}
                    </div>
                  </ClientCard>
                </ClientReveal>
              ) : null}

              {isRestaurantClient && allowed("reservations") ? (
                <ClientReveal delay={0.18} className="flex">
                  <ClientCard className="flex-1" title="Guests today" action="#reservations" actionLabel="New reservation">
                    <div className="mt-auto"><span className="client-big">{guestsToday}</span><p className="client-faint mt-1 text-[12px]">{todaysReservations.length} confirmed booking{todaysReservations.length === 1 ? "" : "s"}</p></div>
                  </ClientCard>
                </ClientReveal>
              ) : allowed("voice") && voiceAgent?.connected ? (
                <ClientReveal delay={0.18} className="flex">
                  <ClientCard className="flex-1" title="Talk time handled">
                    <div className="mt-auto"><span className="client-big">{voiceAgent.totals?.totalMinutes ?? 0}<span className="ml-1.5 text-[18px] client-muted">min</span></span><p className="client-faint mt-1 text-[12px]">Answered by your AI · last 30 days</p></div>
                  </ClientCard>
                </ClientReveal>
              ) : allowed("reports") ? (
                <ClientReveal delay={0.18} className="flex">
                  <ClientCard className="flex-1" title="Shared files" action="#reports" actionLabel="Reports & files">
                    <div className="mt-auto"><span className="client-big">{clientReports.length}</span><p className="client-faint mt-1 truncate text-[12px]">{latestFile ? `Latest: ${latestFile.file_name}` : "Your team will share files here."}</p></div>
                  </ClientCard>
                </ClientReveal>
              ) : null}

              <ClientReveal delay={0.2} className="span-2 flex">
                <ClientCard className="flex-1" title="Notification Center" action={allowed("support") ? "#support" : undefined} actionLabel="Team support">
                  <div className="space-y-2">
                    {alerts.slice(0, 3).map(a => <a key={a.id} href={a.href} className="client-chip-row"><span className="client-chip-icon"><a.icon size={13} /></span><span>{a.text}</span></a>)}
                    {allowed("support") && feedbackHistory.slice(0, Math.max(0, 3 - alerts.length)).map(f => <a key={f.id} href="#support" className="client-chip-row"><span className="client-chip-icon"><MessageSquare size={13} /></span><span>{f.message}</span><small className="capitalize">{f.status}</small></a>)}
                    {!alerts.length && !feedbackHistory.length && <div className="client-chip-row"><span className="client-chip-icon"><BadgeCheck size={13} /></span><span>You&apos;re all caught up.</span></div>}
                  </div>
                  {allowed("support") && (
                    <form onSubmit={submitFeedback} className="mt-auto flex items-center gap-2 pt-4">
                      <input value={feedbackMessage} onChange={e => setFeedbackMessage(e.target.value)} placeholder="Message your MG&CO team…" aria-label="Message your MG&CO team" className="client-field min-w-0 flex-1 rounded-full px-4 py-2.5 text-[13px] outline-none" />
                      <button type="submit" disabled={feedbackSending} className={clientButtonClass("primary")} aria-label="Send message"><Send className="h-4 w-4" /><span className="hidden sm:inline">{feedbackSending ? "Sending…" : "Send"}</span></button>
                    </form>
                  )}
                  {feedbackMsg && view === "overview" ? <p role="status" className={`mt-2 text-[12px] ${feedbackMsg.kind === "ok" ? "text-[#9fd8b4]" : "text-[#f2a49b]"}`}>{feedbackMsg.text}</p> : null}
                </ClientCard>
              </ClientReveal>
            </div>
          )}

          {/* ── Smart Menu ─────────────────────────────────────────────── */}
          {isRestaurantClient && allowed("smart_menu") && (
            <section hidden={view !== "smart-menu"}>
              <ClientReveal className="grid items-start gap-4 xl:grid-cols-[1fr_1.4fr]">
                <ClientCard title="Digital menu access">
                  {integration?.restaurant_menu_url ? <>
                    <p className="client-muted text-[13px]">Your smart menu is live and ready for customers to explore.</p>
                    <button onClick={() => handleMenuClick(integration.restaurant_menu_url!)} className={`${clientButtonClass("primary")} mt-5 w-full py-3.5 text-[14px]`}><UtensilsCrossed className="h-5 w-5" />Open Smart Menu<ExternalLink className="h-4 w-4 opacity-75" /></button>
                    <p className="client-faint mt-3 text-center text-[11.5px]">Opens in a new tab{menuClickStats?.total ? ` · opened ${menuClickStats.total}× from dashboard (30d)` : ""}</p>
                  </> : <div className="client-empty">No menu link set yet. Ask your TechOps team to add one.</div>}
                </ClientCard>

                <ClientCard title="Menu analytics" extra={<button onClick={refreshSiteStats} className="client-icon-button h-7 w-7" title="Refresh" aria-label="Refresh menu analytics"><RefreshCw className="h-3.5 w-3.5" /></button>}>
                  <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
                    <div><span className="client-big">{siteStats?.total30d ?? 0}</span><p className="client-faint text-[12px]">website visits · 30 days</p></div>
                    <div><span className="client-mid">{siteStats?.uniqueVisitors30d ?? 0}</span><p className="client-faint text-[12px]">unique visitors</p></div>
                  </div>
                  {(siteStats?.total30d ?? 0) === 0 ? (
                    <div className="client-empty mt-5">No visits tracked yet. Make sure the Smart Menu site has the tracking beacon installed (TechOps).</div>
                  ) : <>
                    <div className="mt-6"><Bars data={siteVisitsLast7} /></div>
                    <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                      {([["Mobile", Smartphone, siteStats?.deviceSplit.mobile], ["Desktop", Monitor, siteStats?.deviceSplit.desktop], ["Tablet", Tablet, siteStats?.deviceSplit.tablet]] as const).map(([label, Icon, n]) => (
                        <div key={label} className="client-kpi"><small><Icon className="mr-1 inline h-3 w-3 align-[-2px]" />{label}</small><strong className="text-[20px]">{n ?? 0}</strong></div>
                      ))}
                    </div>
                    {siteStats?.topReferrers?.length ? (
                      <div className="mt-5">
                        <div className="client-subtle-head mb-2">Top sources</div>
                        <div className="space-y-2">
                          {siteStats.topReferrers.map(r => <div key={r.source} className="flex items-center justify-between gap-3 text-[13px]"><span className="client-muted flex items-center gap-1.5 truncate"><Globe className="h-3 w-3 shrink-0 opacity-60" />{r.source}</span><span className="client-faint">{r.count}</span></div>)}
                        </div>
                      </div>
                    ) : null}
                  </>}
                  <p className="client-faint mt-4 text-[11px]">Last 30 days · real visitor data from the Smart Menu site</p>
                </ClientCard>
              </ClientReveal>
            </section>
          )}

          {/* ── Reservations ───────────────────────────────────────────── */}
          {isRestaurantClient && allowed("reservations") && (
            <section hidden={view !== "reservations"}>
              <ClientReveal>
                <ClientPanel className="p-5 sm:p-6">
                  <div className="client-reservation-heading"><div><h2>All reservations <span className="client-faint ml-1 text-sm font-normal">{reservations.length}</span></h2><p>Search, filter, and manage every booking.</p></div><button onClick={() => { setShowResForm(v => !v); setEditingReservation(null); }} className={clientButtonClass("primary")}><Plus size={16} />New reservation</button></div>
                  <div className="client-reservation-filters"><div className="relative"><Search className="client-faint absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" /><input type="text" value={resSearch} onChange={e => setResSearch(e.target.value)} placeholder="Search name or phone" aria-label="Search reservations by name or phone" className="client-field w-64 rounded-full py-2.5 pl-10 pr-3 text-sm outline-none" /></div><input type="date" value={resFilterDate} onChange={e => setResFilterDate(e.target.value)} aria-label="Filter reservations by date" className="client-field rounded-full px-4 py-2.5 text-sm outline-none" />{resSearch || resFilterDate ? <button className={clientButtonClass("ghost")} onClick={() => { setResSearch(''); setResFilterDate(''); }}>Clear filters</button> : null}</div>

                  {showResForm && !editingReservation && (
                    <div className="client-form-card mt-6">
                      <div className="mb-4 text-base font-semibold">New reservation</div>
                      <ReservationForm onSuccess={() => { setShowResForm(false); refreshReservations(resFilterDate || undefined); }} onCancel={() => setShowResForm(false)} />
                    </div>
                  )}

                  {editingReservation && (
                    <div className="client-form-card mt-6">
                      <div className="mb-4 text-base font-semibold">Edit reservation · {editingReservation.customer_name}</div>
                      <EditReservationForm reservation={editingReservation} onSuccess={(updated) => { setReservations(prev => prev.map(r => r.id === updated.id ? updated : r)); setEditingReservation(null); }} onCancel={() => setEditingReservation(null)} />
                    </div>
                  )}

                  <div className="mt-6">
                    {resLoading ? (
                      <div className="client-faint py-4 text-center text-sm">Loading reservations…</div>
                    ) : filteredReservations.length === 0 ? (
                      <div className="client-empty-reservations">
                        <UtensilsCrossed className="mx-auto mb-3 h-8 w-8 opacity-40" />
                        <p className="text-sm">{resSearch ? "No matching reservations" : resFilterDate ? `No reservations on ${fmtDate(resFilterDate)}` : 'No reservations yet'}</p>
                      </div>
                    ) : (
                      <div className="client-list">
                        {filteredReservations.map(r => (
                          <div key={r.id} className={`client-row ${r.status === 'cancelled' ? 'opacity-50' : ''}`}>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{r.customer_name}</span><StatusBadge status={r.status} /></div>
                              <div className="client-faint mt-1 flex flex-wrap items-center gap-3 text-xs">
                                <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{fmtDate(r.reservation_date)} · {fmtTime(r.reservation_time)}</span>
                                <span className="flex items-center gap-1"><Users className="h-3 w-3" />{r.party_size} {r.party_size === 1 ? 'guest' : 'guests'}</span>
                                {r.phone && <span>{r.phone}</span>}
                              </div>
                              {(r.special_requests || r.desired_dish) && (
                                <div className="client-faint mt-1 flex flex-wrap gap-x-3 text-xs italic">
                                  {r.special_requests && <span>{r.special_requests}</span>}
                                  {r.desired_dish && <span className="text-[#f0c29c]">🍽 {r.desired_dish}</span>}
                                </div>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button onClick={() => { setEditingReservation(r); setShowResForm(false); }} className="client-mini-button"><Pencil className="h-3 w-3" />Edit</button>
                              <button onClick={() => handleDeleteReservation(r.id)} className="client-mini-button bad"><Trash2 className="h-3 w-3" />Remove</button>
                              {r.status === 'confirmed' && <>
                                <button onClick={() => handleStatusChange(r.id, 'no_show')} className="client-mini-button warn">No Show</button>
                                <button onClick={() => handleStatusChange(r.id, 'cancelled')} className="client-mini-button bad">Cancel</button>
                              </>}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </ClientPanel>
              </ClientReveal>
            </section>
          )}

          {/* ── Calendar ───────────────────────────────────────────────── */}
          {allowed("calendar") && (
            <section hidden={view !== "calendar"}>
              <ClientReveal className="grid gap-4 xl:grid-cols-[1.45fr_0.85fr]">
                <ClientCard title="Live Google Calendar" extra={<><span className={clientPillClass(integration?.google_calendar_connected ? "info" : "default")}>{calendarStatus}</span>{calendarEmbedUrl ? <a href={calendarEmbedUrl} target="_blank" rel="noreferrer" className="client-mini-button">Open in new tab <ArrowUpRight className="h-3 w-3" /></a> : null}</>}>
                  {calendarEmbedUrl && view === "calendar" ? (
                    <div className="overflow-hidden rounded-[18px] border border-white/10 bg-[#f6f2ed]">
                      <iframe title="Google Calendar" src={calendarEmbedUrl} className="h-[720px] w-full" style={{ border: 0 }} scrolling="no" />
                    </div>
                  ) : (
                    <div className="client-empty">Google Calendar is not connected for embed view yet.</div>
                  )}
                </ClientCard>

                <ClientCard title="Upcoming events">
                  <div className="space-y-2">
                    {visibleEvents.length ? visibleEvents.slice(0, 8).map(e => (
                      <div key={e.id} className="client-white-card relative pr-10">
                        <button onClick={() => dismissEvent(e.id)} title="Remove from view" aria-label={`Hide ${e.summary || "event"}`} className="absolute right-2.5 top-2.5 grid h-6 w-6 place-items-center rounded-full text-[#7d7066] hover:bg-black/5"><X className="h-3.5 w-3.5" /></button>
                        <strong>{e.summary || "Event"}</strong>
                        <p>{formatEventTime(e)}</p>
                        {e.location ? <p>{e.location}</p> : null}
                      </div>
                    )) : calendarError ? (
                      <div className="client-notice warn">{calendarError}</div>
                    ) : !integration?.google_calendar_connected ? (
                      <div className="client-empty">Connect Google Calendar (TechOps) to see upcoming events.</div>
                    ) : (
                      <div className="client-empty">No upcoming events in the next 60 days.</div>
                    )}
                  </div>
                </ClientCard>
              </ClientReveal>
            </section>
          )}

          {/* ── Voice AI Agent ─────────────────────────────────────────── */}
          {allowed("voice") && (
            <section hidden={view !== "voice"}>
              <ClientReveal className="space-y-4">
                <ClientCard title={voiceAgent?.connected && voiceAgent.agent ? <><Mic className="h-4 w-4 text-[#f0c29c]" />{voiceAgent.agent.name}</> : <><Mic className="h-4 w-4 text-[#f0c29c]" />Your Voice AI Agent</>} extra={voiceAgent?.connected && voiceAgent.agent ? <span className="client-faint font-mono text-[11px]">ID: {voiceAgent.agent.id}</span> : null}>
                  {!voiceAgent || !voiceAgent.connected ? (
                    <div className="client-empty">{voiceLoading ? "Loading your agent…" : <>Your AI voice agent isn&apos;t set up yet. Your MG&amp;CO team will connect it shortly.</>}</div>
                  ) : <>
                    {voiceAgent.error ? <div className="client-notice warn mb-4">Live data temporarily unavailable.</div> : null}
                    {voiceAgent.totals ? <div className="client-kpis">
                      {[
                        { label: "Conversations", value: voiceAgent.totals.totalConversations },
                        { label: "Success Rate", value: `${voiceAgent.totals.successRatePct}%` },
                        { label: "Total Minutes", value: voiceAgent.totals.totalMinutes },
                        { label: "Avg Duration", value: `${voiceAgent.totals.avgDurationSec}s` },
                        { label: "Avg Rating", value: voiceAgent.totals.avgRating ?? "—" },
                        { label: "In / Out", value: `${voiceAgent.totals.inbound} / ${voiceAgent.totals.outbound}` },
                      ].map(k => <div key={k.label} className="client-kpi"><small>{k.label}</small><strong>{k.value}</strong></div>)}
                    </div> : null}
                  </>}
                </ClientCard>
                {voiceAgent?.connected && voiceAgent.totals ? (
                  <div className="grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
                    <ClientCard title="Conversations · last 7 days">
                      <LineChart values={voiceLast7.map(d => d.count)} labels={voiceLast7.map(d => d.label)} height={110} />
                      <p className="client-faint mt-4 text-[11px]">Last 30 days · live data from ElevenLabs</p>
                    </ClientCard>
                    <ClientCard title="Call outcomes">
                      {([["Successful", voiceAgent.totals.successful], ["Unsuccessful", voiceAgent.totals.unsuccessful], ["Unknown", voiceAgent.totals.unknown]] as const).map(([label, n]) => (
                        <div key={label} className="mb-3">
                          <div className="client-kv"><span>{label}</span><strong>{n}</strong></div>
                          <div className="client-hbar"><span style={{ width: `${Math.round((n / Math.max(voiceAgent.totals!.totalConversations, 1)) * 100)}%` }} /></div>
                        </div>
                      ))}
                    </ClientCard>
                  </div>
                ) : null}
              </ClientReveal>
            </section>
          )}

          {/* ── Reports ────────────────────────────────────────────────── */}
          {allowed("reports") && (
            <section hidden={view !== "reports"}>
              <ClientReveal className="space-y-4">
                <ClientCard title={weeklyReport?.analysis_json?.summary?.title || "Weekly intelligence"} extra={weeklyReport ? <span className={clientPillClass("info")}>{weeklyReport.analysis_json?.summary?.periodLabel || `${shortDate(weeklyReport.week_start)} – ${shortDate(weeklyReport.week_end)}`}</span> : null}>
                  <p className="client-muted text-[13px]">{weeklyReport?.analysis_json?.summary?.subtitle || "TechOps uploads appear here with KPI summaries and shared files."}</p>
                  {weeklyError ? <div className="client-notice bad mt-4">{weeklyError}</div> : null}
                  {kpis.length ? <div className="client-kpis mt-5">{kpis.map(k => <div key={k.id} className="client-kpi"><small>{k.label}</small><strong>{k.value}{k.unit ? <span className="client-muted ml-1 text-[14px]">{k.unit}</span> : null}</strong><em>{k.changePercent === null ? "No change data" : `${k.changePercent}% vs previous period`}</em></div>)}</div> : null}
                  {weeklyReport?.analysis_json?.highlights?.length ? <div className="mt-5 space-y-2">{weeklyReport.analysis_json.highlights.map((h, i) => <div key={i} className="client-chip-row"><span className="client-chip-bullet" /><span className="!whitespace-normal">{h}</span></div>)}</div> : null}
                </ClientCard>
                {weeklyReport?.analysis_json?.charts?.length ? <div className="grid gap-4 lg:grid-cols-2">{weeklyReport.analysis_json.charts.map(chart => {
                  const max = Math.max(...chart.points.map(x => x.value), 1);
                  return <ClientCard key={chart.id} title={chart.title}><div className="space-y-3">{chart.points.map(point => <div key={`${chart.id}-${point.label}`}><div className="client-kv !py-1"><span>{point.label}</span><strong>{point.value}</strong></div><div className="client-hbar"><span style={{ width: `${Math.max(4, Math.round((point.value / max) * 100))}%` }} /></div></div>)}</div></ClientCard>;
                })}</div> : null}
                <ClientCard title="Shared files" extra={<span className="client-faint text-[12px]">{clientReports.length} file{clientReports.length === 1 ? "" : "s"}</span>}>
                  {clientReportsError ? <div className="client-notice bad">{clientReportsError}</div> : null}
                  {clientReports.length ? <div className="client-list">{clientReports.map(report => <div key={report.id} className="client-row"><div className="flex min-w-0 items-center gap-3"><span className="client-chip-icon !text-[#f0c29c]"><FileText size={13} /></span><div className="min-w-0"><div className="truncate text-[13px]">{report.file_name}</div><div className="client-faint text-[11.5px]">{new Date(report.created_at).toLocaleDateString()}</div></div></div>{report.download_url ? <a href={report.download_url} target="_blank" rel="noreferrer" className="client-mini-button"><Download className="h-3 w-3" />Download</a> : <span className="client-faint text-xs">Unavailable</span>}</div>)}</div> : !clientReportsError ? <div className="client-empty">No files shared yet.</div> : null}
                </ClientCard>
              </ClientReveal>
            </section>
          )}

          {/* ── Support ────────────────────────────────────────────────── */}
          {allowed("support") && (
            <section hidden={view !== "support"}>
              <ClientReveal className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
                <ClientCard title={<><MessageSquare className="h-4 w-4 text-[#f0c29c]" />Any feedback for the team?</>}>
                  <form onSubmit={submitFeedback} className="space-y-4">
                    <textarea value={feedbackMessage} onChange={e => setFeedbackMessage(e.target.value)} rows={5} placeholder="Tell us what's on your mind…" aria-label="Your message" className="client-field w-full resize-none px-4 py-3 text-sm outline-none" />
                    <div className="flex flex-wrap items-center gap-3">
                      <label className={`${clientButtonClass()} cursor-pointer`}>
                        <Paperclip className="h-4 w-4" />Attach files
                        <input type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={e => setFeedbackFiles(prev => [...prev, ...Array.from(e.target.files || [])])} />
                      </label>
                      <button type="submit" disabled={feedbackSending} className={clientButtonClass("primary")}><Send className="h-4 w-4" />{feedbackSending ? "Sending…" : "Send"}</button>
                    </div>
                    {feedbackFiles.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {feedbackFiles.map((f, i) => <span key={`${f.name}-${i}`} className="client-pill">{f.name}<button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFeedbackFiles(prev => prev.filter((_, idx) => idx !== i))} className="client-faint hover:text-white"><X className="h-3 w-3" /></button></span>)}
                      </div>
                    )}
                    {feedbackMsg && <div className={`client-notice ${feedbackMsg.kind === "ok" ? "ok" : "bad"}`}>{feedbackMsg.text}</div>}
                  </form>
                </ClientCard>
                <ClientCard title="Your submissions">
                  {feedbackHistory.length ? <div className="space-y-2">{feedbackHistory.map(f => (
                    <div key={f.id} className="client-chip-row">
                      <span className="client-chip-icon"><MessageSquare size={13} /></span>
                      <span>{f.message}</span>
                      <small>{new Date(f.created_at).toLocaleDateString()}{f.attachment_count > 0 ? ` · ${f.attachment_count} file${f.attachment_count === 1 ? "" : "s"}` : ""}</small>
                      <span className={`client-status ${f.status === "resolved" ? "ok" : f.status === "reviewing" ? "info" : "warn"} !shrink-0`}>{f.status}</span>
                    </div>
                  ))}</div> : <div className="client-empty">Nothing sent yet. Your messages and their status will show here.</div>}
                </ClientCard>
              </ClientReveal>
            </section>
          )}
        </>
      )}
    </ClientShell>
  );
}
