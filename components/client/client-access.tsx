"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { featureAllowed, featureForPath, featureForView, type ClientFeature, type DashboardSettings } from "@/lib/client-controls";
import type { SharedReport } from "@/lib/client-report-files";
import type { WorkspaceClient } from "./client-workspace";

export type WorkspaceData = {
  client: WorkspaceClient;
  settings: DashboardSettings;
  integration: { retell_connected: boolean; google_calendar_connected: boolean; google_calendar_embed_url: string | null; google_calendar_id: string | null; restaurant_menu_url: string | null };
};
type ReportFeed = { clientId: string; reports: SharedReport[]; error: string };
type AccessContext = { reportFeed: ReportFeed | null; data: WorkspaceData | null; error: string; loading: boolean; refresh: () => Promise<void>; allowed: (feature: ClientFeature) => boolean };
const Context = createContext<AccessContext | null>(null);
export function useClientAccess() {
  const value = useContext(Context);
  if (!value) throw new Error("Client access provider is missing");
  return value;
}
export function ClientAccessProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const enabled = pathname === "/client/dashboard" || Boolean(featureForPath(pathname));
  const [data, setData] = useState<WorkspaceData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const res = await fetch("/api/client/workspace", { cache: "no-store" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Couldn't load workspace access.");
      setData(body); setError("");
    } catch (e) {
      // Fail closed after a refresh failure too: stale privileges never enable actions.
      setData(null); setError(e instanceof Error ? e.message : "Couldn't load workspace access.");
    } finally { setLoading(false); }
  }, [enabled]);
  useEffect(() => {
    void refresh();
    const onFocus = () => { if (document.visibilityState === "visible") void refresh(); };
    const timer = setInterval(onFocus, 30000);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => { clearInterval(timer); window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onFocus); };
  }, [refresh]);
  const allowed = (feature: ClientFeature) => Boolean(data && featureAllowed(data.settings, feature, data.client.industry));
  const [feed, setFeed] = useState<ReportFeed | null>(null);
  useEffect(() => {
    if (!data || !featureAllowed(data.settings, "reports", data.client.industry)) {
      setFeed(null);
      return;
    }
    const clientId = data.client.id;
    const controller = new AbortController();
    async function fetchReports() {
      try {
        const res = await fetch("/api/client/reports", { cache: "no-store", signal: controller.signal });
        if (!res.ok) throw new Error();
        const { reports } = await res.json();
        if (!Array.isArray(reports)) throw new Error();
        if (!controller.signal.aborted) setFeed({ clientId, reports, error: "" });
      } catch {
        if (!controller.signal.aborted) setFeed({ clientId, reports: [], error: "Shared files could not be loaded. Refresh to try again." });
      }
    }
    void fetchReports();
    return () => controller.abort();
  }, [data]);
  const reportFeed = allowed("reports") && feed?.clientId === data?.client.id ? feed : null;
  return <Context.Provider value={{ data, error, loading, refresh, allowed, reportFeed }}>{children}</Context.Provider>;
}
export function ClientAccessGate({ children }: { children: ReactNode }) {
  const { data, error, loading, refresh, allowed } = useClientAccess();
  const pathname = usePathname();
  const [hash, setHash] = useState("");
  useEffect(() => {
    const sync = () => setHash(window.location.hash.slice(1));
    sync(); window.addEventListener("hashchange", sync); window.addEventListener("popstate", sync);
    return () => { window.removeEventListener("hashchange", sync); window.removeEventListener("popstate", sync); };
  }, []);
  if (loading) return <div className="client-panel p-8" role="status">Loading your workspace…</div>;
  if (error || !data) return <div className="client-panel p-8"><p role="alert">{error || "Your workspace is unavailable."}</p><button className="client-soft-button mt-4" onClick={() => void refresh()}>Try again</button><a className="client-soft-button ml-3" href="/client/login">Sign in</a></div>;
  const feature = pathname === "/client/dashboard" ? featureForView(hash) : featureForPath(pathname);
  if (feature && !allowed(feature)) return <div className="client-panel p-8"><h1 className="text-2xl font-bold">This section is unavailable</h1><p className="mt-2 text-slate-300">TechOps has not enabled this section for your account.</p><a className="client-soft-button mt-5" href="/client/dashboard#overview">Back to overview</a></div>;
  if (data.settings.frozen && feature !== "billing" && feature !== "support") return <div className="client-panel p-8"><div className="client-eyebrow">Account access</div><h1 className="text-3xl font-bold mt-2">Your account is frozen</h1><p className="mt-3 text-slate-300">Your operational tools are paused. Contact your MG&CO team for help restoring access.</p><div className="flex flex-wrap gap-3 mt-6">{allowed("billing") && <a className="client-soft-button client-soft-button-primary" href="/client/billing">View billing</a>}{allowed("support") && <a className="client-soft-button" href="/client/dashboard#support">Contact the team</a>}</div></div>;
  return <>{data.settings.frozen && <p className="client-panel p-4 mb-4 text-amber-200">Your account is frozen. Billing and support remain available where enabled.</p>}{children}</>;
}
