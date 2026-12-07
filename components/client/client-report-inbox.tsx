"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, Download, MessageSquare, X } from "lucide-react";
import Link from "next/link";
import { useClientAccess } from "./client-access";

export function ClientReportInbox({ clientId }: { clientId: string }) {
  const { reportFeed, allowed, refresh } = useClientAccess();
  const dialog = useRef<HTMLDialogElement>(null);
  const [read, setRead] = useState<string[]>([]);
  const key = `mgco_report_inbox_read_${clientId}`;
  const reports = reportFeed?.reports ?? [];

  useEffect(() => {
    const sync = () => {
      try {
        const ids = JSON.parse(localStorage.getItem(key) ?? "[]");
        setRead(Array.isArray(ids) ? ids.filter(id => typeof id === "string") : []);
      } catch { /* The inbox also works without browser storage. */ }
    };
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);

  const unread = reports.filter(report => !read.includes(report.id)).length;
  function markRead(ids: string[]) {
    const next = [...new Set([...read, ...ids])].filter(id => reports.some(report => report.id === id));
    setRead(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Keep this session's read state. */ }
  }

  return <>
    <button type="button" className="client-icon-button" title="Notification inbox"
      aria-label={unread ? `Notification inbox, ${unread} unread` : "Notification inbox"}
      aria-haspopup="dialog" onClick={() => { dialog.current?.showModal(); void refresh(); }}>
      <Bell size={16} />{unread > 0 && <span className="client-icon-dot" />}
    </button>
    <dialog ref={dialog} className="client-nav-sheet" aria-labelledby="report-inbox-title"
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <div className="client-nav-sheet-body">
        <header>
          <h2 id="report-inbox-title">Notification inbox</h2>
          <button type="button" aria-label="Close notification inbox" className="client-icon-button" onClick={() => dialog.current?.close()}><X size={18} /></button>
        </header>
        {unread > 0 && <button type="button" className="client-mini-button" onClick={() => markRead(reports.map(report => report.id))}>Mark all as read ({unread})</button>}
        {!reportFeed ? <p role="status">Loading notifications…</p> : reportFeed.error ? <p role="alert">{reportFeed.error} <button type="button" onClick={() => void refresh()}>Refresh</button></p>
          : !reports.length ? <p className="client-muted">No files shared yet.</p> : null}
        <ul>{reports.map(report => (
          <li key={report.id} className="border-b border-white/10 py-3">
            <p className="client-faint text-xs">{!read.includes(report.id) && <strong>Unread · </strong>}File shared · {new Date(report.created_at).toLocaleDateString()}</p>
            {report.download_url ? <a href={report.download_url} target="_blank" rel="noreferrer" onClick={() => markRead([report.id])}>
              <span className="min-w-0 break-words">{report.file_name}</span><Download size={16} aria-hidden="true" />
            </a> : <p className="break-words">{report.file_name} · Download unavailable</p>}
          </li>
        ))}</ul>
        {allowed("support") && <Link href="/client/dashboard#support" onClick={() => dialog.current?.close()}><MessageSquare size={16} />Team support</Link>}
      </div>
    </dialog>
  </>;
}
