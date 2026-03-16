"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  ClientHero,
  ClientPanel,
  ClientReveal,
  ClientShell,
  clientButtonClass,
  clientPillClass,
} from "@/components/client/client-theme";
import { ArrowLeft, ArrowRight, CalendarDays, FolderOpen, LogOut, RefreshCw } from "lucide-react";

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
};
type CalendarEvent = {
  id: string;
  summary?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  location?: string;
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

function formatEventTime(e: CalendarEvent) {
  const start = e.start?.dateTime || e.start?.date;
  const end = e.end?.dateTime || e.end?.date;
  if (!start) return "—";
  const s = new Date(start);
  if (!end) return s.toLocaleString();
  const en = new Date(end);
  return `${s.toLocaleDateString()} ${s.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} - ${en.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

export default function ClientDashboardPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [meEmail, setMeEmail] = useState("");
  const [client, setClient] = useState<ClientRow | null>(null);
  const [integration, setIntegration] = useState<IntegrationRow | null>(null);
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [weeklyReport, setWeeklyReport] = useState<WeeklyReport | null>(null);
  const [weeklyLoading, setWeeklyLoading] = useState(false);
  const [weeklyError, setWeeklyError] = useState<string | null>(null);
  const [clientReports, setClientReports] = useState<ClientReport[]>([]);
  const [clientReportsError, setClientReportsError] = useState<string | null>(null);

  const clientId = client?.id || "";
  const monthLabel = useMemo(() => formatMonthLabel(month), [month]);
  const isRealEstateClient = (client?.industry || "").trim().toLowerCase() === "real estate";

  const days = useMemo(() => {
    const start = startOfMonth(month);
    const end = endOfMonth(month);
    const gridStart = new Date(start);
    gridStart.setDate(start.getDate() - start.getDay());
    const gridEnd = new Date(end);
    gridEnd.setDate(end.getDate() + (6 - end.getDay()));
    const out: Date[] = [];
    const cur = new Date(gridStart);
    while (cur <= gridEnd) {
      out.push(new Date(cur));
      cur.setDate(cur.getDate() + 1);
    }
    return out;
  }, [month]);

  const eventsByDay = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const e of events) {
      const raw = e.start?.dateTime || e.start?.date;
      if (!raw) continue;
      const key = new Date(raw).toISOString().slice(0, 10);
      map[key] = map[key] || [];
      map[key].push(e);
    }
    return map;
  }, [events]);

  async function refreshCalendar(cid: string, m: Date) {
    if (!cid) return;
    try {
      const res = await fetch(
        `/api/calendar/events?clientId=${encodeURIComponent(cid)}&timeMin=${encodeURIComponent(startOfMonth(m).toISOString())}&timeMax=${encodeURIComponent(endOfMonth(m).toISOString())}`,
        { cache: "no-store" }
      );
      const json = res.ok ? await res.json() : null;
      setEvents(Array.isArray(json?.events) ? json.events : []);
      if (!selectedDay) setSelectedDay(startOfMonth(m));
    } catch {
      setEvents([]);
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

  async function loadMeAndClient() {
    setLoading(true);
    const { data: authData } = await supabase.auth.getUser();
    const email = authData?.user?.email || "";
    setMeEmail(email);
    if (!email) return void setLoading(false);
    const { data: clientRow } = await supabase.from("clients").select("id,business_name,owner_email,industry,phone_number,status").eq("owner_email", email).limit(1).maybeSingle();
    if (!clientRow) return void setLoading(false);
    setClient(clientRow as ClientRow);
    const { data: intRow } = await supabase.from("integrations").select("retell_connected,google_calendar_connected,google_calendar_embed_url").eq("client_id", clientRow.id).limit(1).maybeSingle();
    setIntegration((intRow as IntegrationRow) || null);
    setLoading(false);
    await Promise.all([refreshWeeklyAnalysis(clientRow.id), refreshClientReports(clientRow.id)]);
    if (!intRow?.google_calendar_embed_url) await refreshCalendar(clientRow.id, month);
  }

  useEffect(() => {
    loadMeAndClient();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!clientId || integration?.google_calendar_embed_url || !integration?.google_calendar_connected) return;
    refreshCalendar(clientId, month);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, integration?.google_calendar_connected, integration?.google_calendar_embed_url, month]);

  const selectedEvents = selectedDay ? eventsByDay[selectedDay.toISOString().slice(0, 10)] || [] : [];
  const calendarStatus = integration?.google_calendar_embed_url ? "Embedded" : integration?.google_calendar_connected ? "Connected" : "Not connected";

  return (
    <ClientShell>
      <ClientReveal>
        <ClientHero
          eyebrow="Client Dashboard"
          title={client?.business_name || "Client Dashboard"}
          subtitle={loading ? "Loading your client workspace..." : client ? "A more expressive glass and neumorphic command center for your calendar, reports, and files." : meEmail ? `No client profile found for ${meEmail}.` : "You are not signed in."}
          aside={
            <div className="space-y-3">
              <div className={clientPillClass(calendarStatus === "Not connected" ? "warning" : "success")}>{calendarStatus}</div>
              <div className="client-ambient-border rounded-[1.3rem] px-4 py-3 text-sm text-white/85">{meEmail || "No active session"}</div>
              <div className="client-ambient-border rounded-[1.3rem] px-4 py-3 text-sm text-white/85">{client?.status || "Pending status"}</div>
            </div>
          }
        />
      </ClientReveal>

      <ClientReveal delay={0.1} className="mt-6 flex flex-wrap gap-3">
        <Button className={clientButtonClass("primary")} onClick={loadMeAndClient}><RefreshCw className="h-4 w-4" />Refresh</Button>
        {isRealEstateClient ? <Button className={clientButtonClass()} onClick={() => router.push("/client/listings")}><FolderOpen className="h-4 w-4" />Listings</Button> : null}
        <Button className={clientButtonClass("ghost")} onClick={() => supabase.auth.signOut().then(() => router.push("/client/login"))}><LogOut className="h-4 w-4" />Sign out</Button>
      </ClientReveal>

      {client ? (
        <>
          <ClientReveal delay={0.16} className="mt-6 grid gap-6 xl:grid-cols-[1.35fr_0.95fr]">
            <ClientPanel className="p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-300/50">Calendar Surface</div>
                  <div className="mt-2 text-2xl font-semibold text-white">{monthLabel}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => setMonth(addMonths(month, -1))} className={`${clientButtonClass()} inline-flex h-11 w-11 items-center justify-center`}><ArrowLeft className="h-4 w-4" /></button>
                  <button onClick={() => setMonth(addMonths(month, 1))} className={`${clientButtonClass()} inline-flex h-11 w-11 items-center justify-center`}><ArrowRight className="h-4 w-4" /></button>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-7 gap-2 text-[11px] uppercase tracking-[0.18em] text-slate-300/45">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((d) => <div key={d}>{d}</div>)}</div>
              <div className="mt-3 grid grid-cols-7 gap-2">
                {days.map((day) => {
                  const key = day.toISOString().slice(0, 10);
                  const dayEvents = eventsByDay[key] || [];
                  const inMonth = day.getMonth() === month.getMonth();
                  const isToday = key === new Date().toISOString().slice(0, 10);
                  return (
                    <button key={key} onClick={() => setSelectedDay(day)} className={`min-h-[104px] rounded-[1.4rem] border p-3 text-left transition ${inMonth ? "border-white/10 bg-white/[0.055] hover:-translate-y-1 hover:bg-white/[0.09]" : "border-white/5 bg-white/[0.02] opacity-45"}`}>
                      <div className="flex items-center justify-between">
                        <div className="text-sm font-semibold text-white">{day.getDate()}</div>
                        {isToday ? <span className={clientPillClass("warning")}><CalendarDays className="h-3 w-3" />Today</span> : null}
                      </div>
                      <div className="mt-4 space-y-2">
                        {dayEvents.slice(0, 2).map((e) => <div key={e.id} className="rounded-full bg-white/[0.08] px-2.5 py-1 text-[11px] text-slate-100/86">{e.summary || "Event"}</div>)}
                        {dayEvents.length > 2 ? <div className="text-[11px] text-slate-300/54">+{dayEvents.length - 2} more</div> : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </ClientPanel>

            <ClientPanel className="p-5 sm:p-6">
              <div className="text-xs uppercase tracking-[0.2em] text-slate-300/50">Agenda</div>
              <div className="mt-2 text-xl font-semibold text-white">{selectedDay ? selectedDay.toDateString() : "Select a day"}</div>
              <div className="mt-5 space-y-3">
                {selectedEvents.length ? selectedEvents.map((e) => (
                  <div key={e.id} className="rounded-[1.35rem] border border-white/10 bg-white/[0.055] p-4">
                    <div className="font-semibold text-white">{e.summary || "Event"}</div>
                    <div className="mt-2 text-sm text-slate-200/66">{formatEventTime(e)}</div>
                    {e.location ? <div className="mt-1 text-xs text-slate-300/55">{e.location}</div> : null}
                  </div>
                )) : <div className="rounded-[1.35rem] border border-white/10 bg-white/[0.05] p-4 text-sm text-slate-200/65">No events for this day.</div>}
              </div>
            </ClientPanel>
          </ClientReveal>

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
        </>
      ) : null}
    </ClientShell>
  );
}
