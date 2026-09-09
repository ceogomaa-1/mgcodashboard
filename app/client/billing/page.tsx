"use client";
import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { ClientShell, ClientHero, ClientPanel } from "@/components/client/client-theme";
import { useClientAccess } from "@/components/client/client-access";
import { BillingView } from "@/components/billing/billing-view";
import type { BillingSnapshot } from "@/lib/billing/model";
export default function ClientBillingPage() {
  const { allowed } = useClientAccess(); const enabled = allowed("billing");
  const [data,setData] = useState<BillingSnapshot | null>(null); const [error,setError] = useState(""); const [busy,setBusy] = useState(false);
  const refresh = useCallback(async () => {
    if (!enabled) return; setBusy(true); setError("");
    try { const res=await fetch("/api/client/billing",{cache:"no-store"}); const body=await res.json(); if(!res.ok)throw new Error(body.error || "Couldn't load billing.");setData(body); }
    catch(e){setData(null);setError(e instanceof Error ? e.message : "Couldn't load billing.");}finally{setBusy(false);}
  },[enabled]);
  useEffect(()=>{void refresh();const focus=()=>void refresh();window.addEventListener("focus",focus);return ()=>window.removeEventListener("focus",focus);},[refresh]);
  return <ClientShell><ClientHero title="Billing & membership" subtitle="Your membership, invoices, and payment options." aside={<button className="client-soft-button" onClick={()=>void refresh()} disabled={busy}><RefreshCw size={15} />{busy?"Refreshing…":"Refresh"}</button>} /><ClientPanel className="p-5 sm:p-7 mt-5">{error&&<p role="alert" className="text-red-200">{error}</p>}{busy&&!data&&<p role="status">Loading billing…</p>}{data&&<BillingView data={data}/>}</ClientPanel></ClientShell>;
}
