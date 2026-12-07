"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { useClientAccess } from "./client-access";
import { featureForPath, featureForView } from "@/lib/client-controls";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard, CalendarDays, AudioLines, ChartNoAxesCombined, MessageSquare, LogOut, CreditCard, Bell, RefreshCw,
  CalendarCheck, UtensilsCrossed, Hammer, Wrench, Images, Building2, HeartPulse, Receipt, MoreHorizontal, X, ChevronRight, type LucideIcon,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { clientHome, clientTools, clientViews, type ClientView } from "@/lib/client-workspace";
import { ClientReportInbox } from "./client-report-inbox";
import { RueClientPortal } from "./jarvis-client-portal";

export type WorkspaceClient = { id: string; business_name: string | null; owner_email: string | null; industry: string | null; status: string | null };

export function useClientView() {
  const [view, setView] = useState<ClientView>("overview");
  useEffect(() => {
    const sync = () => {
      const value = window.location.hash.slice(1) as ClientView;
      setView(clientViews.includes(value) ? value : "overview");
    };
    sync();
    const navigate = () => { sync(); window.scrollTo({ top: 0, behavior: "instant" }); };
    window.addEventListener("hashchange", navigate);
    window.addEventListener("popstate", navigate);
    return () => { window.removeEventListener("hashchange", navigate); window.removeEventListener("popstate", navigate); };
  }, []);
  return view;
}

// Industry tools keep their existing routes; the rail only gives each one an icon.
const toolIcons: Record<string, LucideIcon> = {
  "/client/dashboard#reservations": CalendarCheck,
  "/client/dashboard#smart-menu": UtensilsCrossed,
  "/client/contractor": Hammer,
  "/client/contractor/services": Wrench,
  "/client/contractor/portfolio": Images,
  "/client/listings": Building2,
  "/dashboard/healthcare-crm": HeartPulse,
  "/dashboard/retail-ledger": Receipt,
};

function ordinal(day: number) {
  const tail = day % 100 >= 11 && day % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[day % 10] || "th";
  return `${day}${tail}`;
}

// Rendered after mount so the server and browser never disagree about the time of day.
function useGreeting() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 60_000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, []);
  if (!now) return { greeting: "Welcome back", date: "" };
  const hour = now.getHours();
  const greeting = hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const date = `${now.toLocaleDateString("en-US", { weekday: "long" })}, ${now.toLocaleDateString("en-US", { month: "long" })} ${ordinal(now.getDate())}, ${now.getFullYear()}`;
  return { greeting, date };
}

function initials(name?: string | null) {
  const words = (name || "").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  return (words.slice(0, 2).map(w => w[0]).join("") || "MG").toUpperCase();
}

export function ClientWorkspaceChrome({ account, menuUrl }: { account?: WorkspaceClient | null; menuUrl?: string | null }) {
  const supabase = useMemo(() => createClient(), []);
  const pathname = usePathname();
  const router = useRouter();
  const view = useClientView();
  const { data, allowed, refresh } = useClientAccess();
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const accountRef = useRef<HTMLDetailsElement>(null);
  const menuRef = useRef<HTMLDialogElement>(null);
  const reduceMotion = useReducedMotion();
  const client = data?.client || account;
  const { greeting, date } = useGreeting();

  useEffect(() => {
    const close = (event: globalThis.MouseEvent | KeyboardEvent) => {
      const ref = accountRef.current;
      if (ref && ((event instanceof KeyboardEvent && event.key === "Escape") || (event instanceof globalThis.MouseEvent && !ref.contains(event.target as Node)))) ref.open = false;
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("click", close); document.removeEventListener("keydown", close); };
  }, []);

  function follow(event: MouseEvent<HTMLAnchorElement>, href: string) {
    menuRef.current?.close();
    if (accountRef.current) accountRef.current.open = false;
    if (pathname === "/client/dashboard" && (href === "/client/dashboard" || href.startsWith("/client/dashboard#")) && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      window.location.assign("#" + (href.split("#")[1] || "overview"));
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }
  async function signOut() {
    const { error: authError } = await supabase.auth.signOut({ scope: 'local' });
    if (authError) { setError("Couldn't sign out. Please try again."); return; }
    router.push("/client/login");
  }
  async function refreshWorkspace() {
    setRefreshing(true);
    try { await refresh(); } finally { setRefreshing(false); }
  }
  const baseHome = clientHome(client?.industry);
  const homeFeature = featureForPath(baseHome);
  const home = homeFeature && !allowed(homeFeature) ? "/client/dashboard#overview" : baseHome;
  const permitted = (href: string) => {
    const feature = featureForPath(href.split("#")[0]) || featureForView(href.split("#")[1] || "");
    return !feature || allowed(feature);
  };
  const currentHref = pathname + (pathname === "/client/dashboard" && view !== "overview" ? "#" + view : "");
  const nav = [
    { label: "Overview", href: home, icon: LayoutDashboard, active: pathname === home.split("#")[0] && view === "overview" },
    { label: "Calendar", href: "/client/dashboard#calendar", icon: CalendarDays, active: (pathname === "/client/dashboard" && view === "calendar") || pathname === "/client/calendar" },
    { label: "Voice AI Agent", href: "/client/dashboard#voice", icon: AudioLines, active: pathname === "/client/dashboard" && view === "voice" },
    { label: "Reports & files", href: "/client/dashboard#reports", icon: ChartNoAxesCombined, active: pathname === "/client/dashboard" && view === "reports" },
    { label: "Team support", href: "/client/dashboard#support", icon: MessageSquare, active: pathname === "/client/dashboard" && view === "support" },
    { label: "Billing", href: "/client/billing", icon: CreditCard, active: pathname === "/client/billing" },
  ].filter(item => item.label === "Overview" || permitted(item.href));
  const tools = clientTools(client?.industry).filter(tool => permitted(tool.href) && tool.href !== home)
    .map(tool => ({ ...tool, icon: toolIcons[tool.href] || Wrench, active: currentHref === tool.href || (tool.href !== "/client/contractor" && pathname.startsWith(tool.href + "/")) }));
  const destinations = [...nav, ...tools];
  const primary = destinations.slice(0, destinations.length > 5 ? 4 : 5);
  const secondary = destinations.slice(primary.length);
  const shortLabel = (label: string) => ({ "Voice AI Agent": "Voice", "Reports & files": "Reports", "Team support": "Support" }[label] || label);
  // Only the dashboard overview has no page heading of its own; elsewhere the greeting is decorative.
  const isOverview = pathname === "/client/dashboard" && view === "overview";
  const NameTag = isOverview ? "h1" : "p";
  const status = data?.settings.frozen ? "Frozen" : client?.status || "Client account";

  return <>
    <header className="client-topbar">
      <div className="client-greeting">
        <span className="client-greeting-hello">{greeting},</span>{" "}
        <NameTag className="client-greeting-name">{client?.business_name || "your workspace"}</NameTag>
      </div>
      <div className="client-topbar-actions">
        {date ? <time className="client-date" suppressHydrationWarning>{date}</time> : null}
        <button type="button" className="client-icon-button" onClick={refreshWorkspace} aria-label="Refresh workspace" title="Refresh">
          <RefreshCw size={16} className={refreshing ? "client-spin" : undefined} />
        </button>
        {client && allowed("reports") ? <ClientReportInbox key={client.id} clientId={client.id} /> : allowed("support") ? <Link href="/client/dashboard#support" onClick={e => follow(e, "/client/dashboard#support")} className="client-icon-button" aria-label="Team support" title="Team support">
          <Bell size={16} />
          {data?.settings.frozen ? <span className="client-icon-dot" /> : null}
        </Link> : null}
        <details ref={accountRef} className="client-account-menu">
          <summary aria-label="Account options"><span className="client-avatar">{initials(client?.business_name)}</span></summary>
          <div>
            <div className="client-account-card">
              <strong>{client?.business_name || "Your account"}</strong>
              <span>{client?.owner_email || "Signed in"}</span>
              <em className={data?.settings.frozen ? "is-frozen" : undefined}>{status}</em>
            </div>
            {allowed("billing") ? <Link href="/client/billing" onClick={e => follow(e, "/client/billing")}><CreditCard size={15} />Billing & membership</Link> : null}
            <button type="button" onClick={signOut}><LogOut size={15} />Sign out</button>
            {error ? <p role="alert">{error}</p> : null}
          </div>
        </details>
      </div>
    </header>
    <nav className="client-rail" aria-label="Client workspace">
      {nav.map(({ href, icon: Icon, label, active }) => <Link key={label} href={href} onClick={e => follow(e, href)} className={active ? "active" : ""} aria-current={active ? "page" : undefined} aria-label={label} data-label={label}><Icon size={18} strokeWidth={1.8} /></Link>)}
      {tools.length ? <span className="client-rail-divider" aria-hidden="true" /> : null}
      {tools.map(({ href, icon: Icon, label, active }) => <Link key={href} href={href} onClick={e => follow(e, href)} className={active ? "active" : ""} aria-current={active ? "page" : undefined} aria-label={label} data-label={label}><Icon size={18} strokeWidth={1.8} /></Link>)}
    </nav>
    <nav className="client-mobile-nav" aria-label="Client workspace mobile">
      {primary.map(({ href, icon: Icon, label, active }) => <Link key={href} href={href} onClick={e => follow(e, href)} aria-label={label} aria-current={active ? "page" : undefined}>
        {active && <motion.span className="client-nav-lens" layoutId="mobile-nav-lens" transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 390, damping: 34 }} />}
        <Icon size={21} strokeWidth={1.8} /><span>{shortLabel(label)}</span>
      </Link>)}
      {secondary.length > 0 && <button type="button" aria-label="More workspace tools" aria-haspopup="dialog" className={secondary.some(item => item.active) ? "is-active" : ""} onClick={() => menuRef.current?.showModal()}><MoreHorizontal size={22} /><span>More</span></button>}
    </nav>
    <dialog ref={menuRef} className="client-nav-sheet" aria-labelledby="workspace-tools-title" onClick={event => { if (event.target === event.currentTarget) menuRef.current?.close(); }}>
      <div className="client-nav-sheet-body">
        <header><h2 id="workspace-tools-title">Your workspace</h2><button type="button" className="client-icon-button" aria-label="Close workspace menu" onClick={() => menuRef.current?.close()}><X size={20} /></button></header>
        {secondary.map(({ href, icon: Icon, label, active }) => <Link key={href} href={href} onClick={e => follow(e, href)} aria-current={active ? "page" : undefined}><Icon size={21} /><span>{label}</span><ChevronRight size={17} /></Link>)}
      </div>
    </dialog>
    {client && allowed("rue") ? <RueClientPortal client={{ id: client.id, businessName: client.business_name, industry: client.industry, status: client.status }} integration={{ restaurantMenuUrl: data?.integration.restaurant_menu_url ?? menuUrl ?? null }} /> : null}
  </>;
}
