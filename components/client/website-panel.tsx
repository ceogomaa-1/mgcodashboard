"use client";
import { useEffect, useState } from "react";
import { Globe, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { ClientPanel, clientButtonClass } from "@/components/client/client-theme";
import { safeWebsiteUrl } from "@/lib/website-url";

export function WebsitePanel() {
  const [url, setUrl] = useState<string | null>(null);
  const [status, setStatus] = useState("Loading your website…");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/client/website", { signal: controller.signal }).then(async res => {
      if (!res.ok) throw new Error();
      const data = await res.json();
      setUrl(safeWebsiteUrl(data.websiteUrl));
      setStatus("Your team will connect your website here shortly.");
    }).catch(() => { if (!controller.signal.aborted) setStatus("Website link is temporarily unavailable. Please refresh to retry."); });
    return () => controller.abort();
  }, []);
  return <ClientPanel className="mt-6 flex flex-wrap items-center justify-between gap-4 p-6">
    <div className="flex items-center gap-4"><Globe className="h-7 w-7 text-sky-300" /><div>
      <h2 className="text-xl font-semibold">Access your website</h2>
      <p className="mt-1 text-sm text-slate-300">{url ? "Visit your live website. Ask Rue whenever you need an update." : status}</p>
    </div></div>
    {url && <div className="flex flex-wrap gap-3"><Link href="/client/website-editor" className={clientButtonClass("primary")}>Manual editing</Link><a href={url} target="_blank" rel="noopener noreferrer" className={clientButtonClass("primary")}>Access your website <ArrowUpRight size={16} /></a></div>}
  </ClientPanel>;
}
