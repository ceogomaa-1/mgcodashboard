"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import NextImage from "next/image";
import {
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { isRueActive, RueActivityFeed, RueProgress, useRueRequests } from "@/components/client/jarvis-activity-feed";

type RueMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  files?: string[];
  automationStatus?: string;
  requestId?: string;
};

type RueClientPortalProps = {
  client: {
    id: string;
    businessName: string | null;
    industry: string | null;
    status: string | null;
  };
  integration?: {
    restaurantMenuUrl?: string | null;
  } | null;
};

function fileIcon(file: File) {
  if (file.type.startsWith("image/")) return <ImageIcon className="h-3.5 w-3.5" />;
  return <FileText className="h-3.5 w-3.5" />;
}

function prettySize(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function RueClientPortal({ client, integration }: RueClientPortalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [messages, setMessages] = useState<RueMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Hi, I am Rue. Tell me what you want changed on your website, including text, colors, sections, pages, photos, videos, menu prices, or hours. Attach images, MP4/WebM/MOV videos, or reference documents (up to 25 MB each).",
    },
  ]);
  const [sendStage, setSendStage] = useState<"uploading" | "responding" | null>(null);
  const sending = sendStage !== null;
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"chat" | "activity">("chat");
  const [trackingId, setTrackingId] = useState<string>();
  const activity = useRueRequests(open, trackingId);
  const trackedUpdate = activity.requests.find(request => request.id === trackingId) || activity.requests.find(isRueActive);
  const chatEnd = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (view === "chat" && (sending || trackingId)) chatEnd.current?.scrollIntoView({ block: "nearest" });
  }, [view, sending, trackingId, messages.length]);
  const pending=useRef<{id:string;message:string;uploads:{name:string;path:string}[]}|null>(null);
  const [historyBefore,setHistoryBefore]=useState<string|null>(null);
  const [historyLoading,setHistoryLoading]=useState(false);
  const historyLoaded=useRef(false);
  const loadHistory=useCallback(async(older=false)=> {
    setHistoryLoading(true);
    try {
      const res=await fetch(`/api/client/jarvis${older&&historyBefore?`?before=${encodeURIComponent(historyBefore)}`:""}`,{cache:"no-store"});
      if(!res.ok)throw new Error("History unavailable");
      const data=await res.json();
      setMessages(prev=>{const rows:RueMessage[]=data.messages||[];const ids=new Set(rows.map(m=>m.id));return older?[...rows,...prev.filter(m=>!ids.has(m.id))]:[...prev.filter(m=>m.id==="welcome"),...rows];});
      setHistoryBefore(data.before); historyLoaded.current=true;
    }catch{setError("Your saved conversation couldn't load yet. You can retry by reopening Rue.");}
    finally{setHistoryLoading(false);}
  },[historyBefore]);
  useEffect(()=>{
    try { const saved=sessionStorage.getItem(`rue-pending-${client.id}`); if(saved){pending.current=JSON.parse(saved);setInput(pending.current?.message||"");} }catch{}
  },[client.id]);
  useEffect(()=>{if(open&&!historyLoaded.current)void loadHistory();},[open,loadHistory]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const panel = dialogRef.current;
    panel?.querySelector<HTMLElement>('button, textarea')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); return; }
      if (event.key !== "Tab" || !panel) return;
      const controls = Array.from(panel.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], textarea, input:not([type="hidden"])')).filter(el => el.getClientRects().length > 0);
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); previous?.focus(); };
  }, [open]);

  const isRestaurant = useMemo(
    () => (client.industry || "").trim().toLowerCase() === "restaurant",
    [client.industry]
  );

  function addFiles(nextFiles: FileList | null) {
    if (!nextFiles?.length) return;
    pending.current=null;
    setFiles((prev) => {
      const merged = [...prev, ...Array.from(nextFiles)];
      return merged.slice(0, 16);
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const message = input.trim();
    if (!message || sending) return;

    const localFiles = files;
    const userMessage: RueMessage = {
      id: pending.current?.message===message?pending.current.id:crypto.randomUUID(),
      role: "user",
      content: message,
      files: localFiles.map((file) => file.name),
    };

    if(pending.current?.id!==userMessage.id)pending.current={id:userMessage.id,message,uploads:[]};
    setMessages((prev) => [...prev.filter(m=>m.id!==userMessage.id), userMessage]);
    setInput("");
    setFiles([]);
    setError(null);
    setSendStage(localFiles.length ? "uploading" : "responding");

    try {
      const body = new FormData();
      body.append("message", message);
      body.append("requestId",userMessage.id);
      const uploads = pending.current!.uploads;
      const supabase = createClient();
      for (const file of localFiles) {
        if(uploads.some(u=>u.name===file.name))continue;
        if (file.size > 25 * 1024 * 1024) throw new Error(`${file.name} exceeds 25 MB. Use a hosted video link for larger videos.`);
        const prepared = await fetch("/api/client/jarvis/uploads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: file.name, size: file.size }) });
        const upload = await prepared.json();
        if (!prepared.ok) throw new Error(upload.error || "Could not prepare upload.");
        const { error } = await supabase.storage.from("jarvis-attachments").uploadToSignedUrl(upload.path, upload.token, file, { contentType: file.type });
        if (error) throw new Error(error.message);
        uploads.push({ name: file.name, path: upload.path });
      }
      try{sessionStorage.setItem(`rue-pending-${client.id}`,JSON.stringify(pending.current));}catch{}
      body.append("uploads", JSON.stringify(uploads));

      setSendStage("responding");
      const res = await fetch("/api/client/jarvis", {
        method: "POST",
        body,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message = [400, 409, 429].includes(res.status) && typeof json.error === "string"
          ? json.error
          : "I couldn't finish responding just yet. Your message is ready to retry.";
        throw new Error(message);
      }

      setMessages((prev) => [
        ...prev.filter(m=>m.id!==userMessage.id+"-reply"),
        {
          id: userMessage.id+"-reply",
          role: "assistant",
          content: String(json?.reply || "Your message is saved. Check Activity for the update's progress."),
          automationStatus: json?.automation?.status,
          requestId: json?.automation?.requestId,
        },
      ]);
      if (json?.automation?.requestId) {
        setTrackingId(json.automation.requestId);
        activity.refresh();
      }
      pending.current=null;try{sessionStorage.removeItem(`rue-pending-${client.id}`);}catch{}
    } catch (error) {
      setError(error instanceof Error ? error.message : "Your message is ready to retry.");
      setInput(message);
      setFiles(localFiles);
    } finally {
      setSendStage(null);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "client-rue-launcher fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full border border-white/20 bg-slate-950/85 text-white shadow-2xl shadow-sky-950/35 backdrop-blur-xl transition hover:scale-105 hover:border-cyan-200/45 hover:bg-slate-900",
          open && "hidden"
        )}
        aria-label="Open Rue client portal"
      >
        <span className="client-rue-orb"><NextImage src="/rue-logo.png" alt="" width={64} height={64} /></span><span>Rue</span>
      </button>

      {open ? (
        <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Rue client portal" className="fixed inset-x-3 bottom-3 z-50 sm:inset-auto sm:bottom-5 sm:right-5 sm:w-[440px]">
          <div className="client-rue-dialog overflow-hidden">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cyan-400/12 text-cyan-200">
                  <span className="client-rue-orb"><NextImage src="/rue-logo.png" alt="Rue" width={64} height={64} /></span>
                </div>
                <div>
                  <div className="text-sm font-semibold text-white">Rue Client Portal</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-300/65">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                    {isRestaurant ? "Restaurant website updates" : "Website updates"}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full p-2 text-slate-300/65 transition hover:bg-white/10 hover:text-white"
                aria-label="Close Rue"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex gap-1 border-b border-white/10 px-4 py-2">
              <button
                type="button"
                onClick={() => setView("chat")}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium transition",
                  view === "chat" ? "bg-cyan-400/15 text-cyan-100" : "text-slate-400 hover:text-slate-200"
                )}
              >
                Chat
              </button>
              <button
                type="button"
                onClick={() => setView("activity")}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium transition",
                  view === "activity" ? "bg-cyan-400/15 text-cyan-100" : "text-slate-400 hover:text-slate-200"
                )}
              >
                Activity
              </button>
            </div>

            {view === "activity" ? (
              <RueActivityFeed {...activity} />
            ) : (
              <>
                <div className="max-h-[54vh] space-y-3 overflow-y-auto px-4 py-4">
                  {historyBefore && <button type="button" disabled={historyLoading} onClick={()=>loadHistory(true)} className="text-xs text-cyan-200">{historyLoading?"Loading…":"Load earlier messages"}</button>}
                  {messages.map((message) => (
                    <div
                      key={message.id}
                      className={cn(
                        "max-w-[88%] rounded-[1.1rem] px-3.5 py-3 text-sm leading-6",
                        message.role === "user"
                          ? "ml-auto bg-cyan-400/14 text-cyan-50"
                          : "bg-white/[0.06] text-slate-100"
                      )}
                    >
                      <div className="whitespace-pre-wrap">{message.content}</div>
                      {message.files?.length ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {message.files.map((file) => (
                            <span
                              key={file}
                              className="rounded-full border border-white/10 bg-black/20 px-2 py-0.5 text-[11px] text-slate-300/75"
                            >
                              {file}
                            </span>
                          ))}
                        </div>
                      ) : null}
                      {message.automationStatus === "queued" ? (
                        <button
                          type="button"
                          onClick={() => setView("activity")}
                          className="mt-2 inline-flex items-center gap-1 rounded-full border border-cyan-300/25 bg-cyan-400/10 px-2.5 py-1 text-[11px] text-cyan-100 transition hover:bg-cyan-400/20"
                        >
                          View progress in Activity
                        </button>
                      ) : null}
                    </div>
                  ))}
                  {sending ? (
                    <div role="status" className="flex max-w-[88%] items-center gap-2 rounded-[1.1rem] bg-white/[0.06] px-3.5 py-3 text-sm text-slate-200">
                      <Loader2 className="h-4 w-4 motion-safe:animate-spin text-cyan-200" aria-hidden="true" />
                      {sendStage === "uploading" ? "Uploading your attachments…" : "Rue is reading your request…"}
                    </div>
                  ) : null}
                  {(trackedUpdate || (trackingId && !activity.error)) && <div className="rounded-[1.1rem] border border-cyan-200/15 bg-cyan-300/[.06] px-3.5 py-3">
                    {trackedUpdate ? <RueProgress request={trackedUpdate} /> : <p role="status" className="text-xs text-cyan-100">Request saved. Loading progress…</p>}
                  </div>}
                  <div ref={chatEnd} />
                </div>

                {error ? (
                  <div className="mx-4 mb-3 rounded-[1rem] border border-red-400/20 bg-red-500/10 px-3 py-2 text-xs text-red-100">
                    {error}
                  </div>
                ) : null}

                {files.length ? (
                  <div className="mx-4 mb-3 flex max-h-24 flex-wrap gap-2 overflow-y-auto">
                    {files.map((file, index) => (
                      <span
                        key={`${file.name}-${index}`}
                        className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-xs text-slate-200/80"
                      >
                        {fileIcon(file)}
                        <span className="max-w-[180px] truncate">{file.name}</span>
                        <span className="text-slate-400/70">{prettySize(file.size)}</span>
                        <button
                          type="button"
                          onClick={() => {pending.current=null;setFiles((prev) => prev.filter((_, i) => i !== index));}}
                          className="text-slate-400 transition hover:text-white"
                          aria-label={`Remove ${file.name}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : null}

                <form onSubmit={submit} className="border-t border-white/10 p-3">
              <div className="flex items-end gap-2 rounded-[1.15rem] border border-white/10 bg-white/[0.055] p-2 focus-within:border-cyan-200/35">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
                  aria-label="Attach files"
                >
                  <Paperclip className="h-4 w-4" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,video/mp4,video/webm,video/quicktime,.pdf,.csv,.txt,.md,.json,application/pdf,text/csv,text/plain,application/json"
                  className="hidden"
                  onChange={(event) => addFiles(event.target.files)}
                />
                <textarea
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  rows={2}
                  placeholder={
                    isRestaurant
                      ? "Example: update burger to $14.99 and replace the patio photo..."
                      : "Tell Rue what to change on your website..."
                  }
                  className="min-h-11 flex-1 resize-none bg-transparent py-2 text-sm text-white outline-none placeholder:text-slate-400/55"
                />
                <button
                  type="submit"
                  disabled={sending || historyLoading || !input.trim()}
                  className="rounded-xl bg-cyan-400 px-3 py-2 text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-45"
                  aria-label="Send message"
                >
                  {sending ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" /> : <Send className="h-4 w-4" />}
                </button>
              </div>
              <div className="mt-2 px-1 text-[11px] text-slate-400/70">
                {integration?.restaurantMenuUrl ? "Smart menu context is included." : "Rue will use your dashboard profile and attachments as context."}
              </div>
                </form>
              </>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
