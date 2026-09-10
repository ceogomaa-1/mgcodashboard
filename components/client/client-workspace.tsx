"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { useClientAccess } from "./client-access";
import { featureForPath, featureForView } from "@/lib/client-controls";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, CalendarDays, AudioLines, ChartNoAxesCombined, MessageSquare, ChevronDown, LogOut, Wrench, CreditCard } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { clientHome, clientTools, clientViews, type ClientView } from "@/lib/client-workspace";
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
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => { window.removeEventListener("hashchange", sync); window.removeEventListener("popstate", sync); };
  }, []);
  return view;
}

export function ClientWorkspaceChrome({ account, menuUrl }: { account?: WorkspaceClient | null; menuUrl?: string | null }) {
  const supabase = useMemo(() => createClient(), []);
  const pathname = usePathname();
  const router = useRouter();
  const view = useClientView();
  const { data, allowed } = useClientAccess();
  const [error, setError] = useState("");
  const toolsRef = useRef<HTMLDetailsElement>(null);
  const accountRef = useRef<HTMLDetailsElement>(null);
  const client = data?.client || account;

  useEffect(() => {
    const close = (event: globalThis.MouseEvent | KeyboardEvent) => {
      for (const ref of [toolsRef, accountRef]) {
        if (ref.current && ((event instanceof KeyboardEvent && event.key === "Escape") || (event instanceof globalThis.MouseEvent && !ref.current.contains(event.target as Node)))) ref.current.open = false;
      }
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("click", close); document.removeEventListener("keydown", close); };
  }, []);

  function follow(event: MouseEvent<HTMLAnchorElement>, href: string) {
    if (toolsRef.current) toolsRef.current.open = false;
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
  const baseHome = clientHome(client?.industry);
  const homeFeature = featureForPath(baseHome);
  const home = homeFeature && !allowed(homeFeature) ? "/client/dashboard#overview" : baseHome;
  const tools = clientTools(client?.industry).filter(tool => {
    const feature = featureForPath(tool.href.split("#")[0]) || featureForView(tool.href.split("#")[1] || "");
    return !feature || allowed(feature);
  });
  const nav = [
    { label: "Overview", href: home, icon: LayoutDashboard, active: pathname === home.split("#")[0] && view === "overview" },
    { label: "Calendar", href: "/client/dashboard#calendar", icon: CalendarDays, active: (pathname === "/client/dashboard" && view === "calendar") || pathname === "/client/calendar" },
    { label: "Voice AI Agent", href: "/client/dashboard#voice", icon: AudioLines, active: pathname === "/client/dashboard" && view === "voice" },
    { label: "Reports & files", href: "/client/dashboard#reports", icon: ChartNoAxesCombined, active: pathname === "/client/dashboard" && view === "reports" },
    { label: "Team support", href: "/client/dashboard#support", icon: MessageSquare, active: pathname === "/client/dashboard" && view === "support" },
    { label: "Billing", href: "/client/billing", icon: CreditCard, active: pathname === "/client/billing" },
  ].filter(item => {
    if (item.label === "Overview") return true;
    const feature = featureForPath(item.href.split("#")[0]) || featureForView(item.href.split("#")[1] || "");
    return !feature || allowed(feature);
  });
  return <>
    <header className="client-topbar">
      <Link href={home} onClick={e => follow(e, home)} className="client-brand" aria-label="MG&CO client dashboard"><Image src="/mgco-client-logo.jpg" alt="MG&CO" width={92} height={33} priority /><span>CLIENT DASHBOARD</span></Link>
      <div className="client-account"><span className="client-account-status">{data?.settings.frozen ? "Frozen" : client?.status || "Client account"}</span><details ref={accountRef} className="client-account-menu"><summary aria-label="Account options"><span>{client?.owner_email || "Account"}</span><ChevronDown size={14} /></summary><div><button type="button" onClick={signOut}><LogOut size={15} />Sign out</button>{error ? <p role="alert">{error}</p> : null}</div></details></div>
    </header>
    <nav className="client-navigation" aria-label="Client workspace">
      {nav.map(({ href, icon: Icon, label, active }) => <Link key={label} href={href} onClick={e => follow(e, href)} className={active ? "active" : ""} aria-current={active ? "page" : undefined}><Icon size={16} /><span>{label}</span></Link>)}
      {tools.length ? <details className="client-tools-menu" ref={toolsRef}><summary><Wrench size={16} /><span>{client?.industry?.toLowerCase() === "restaurant" ? "Restaurant tools" : "Industry tools"}</span><ChevronDown size={12} /></summary><div>{tools.map(tool => <Link key={tool.href} href={tool.href} onClick={e => follow(e, tool.href)} aria-current={pathname + (view === "overview" ? "" : "#" + view) === tool.href ? "page" : undefined}>{tool.label}</Link>)}</div></details> : null}
    </nav>
    {client && allowed("rue") ? <RueClientPortal client={{ id: client.id, businessName: client.business_name, industry: client.industry, status: client.status }} integration={{ restaurantMenuUrl: data?.integration.restaurant_menu_url ?? menuUrl ?? null }} /> : null}
  </>;
}
