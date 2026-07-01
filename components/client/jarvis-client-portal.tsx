"use client";

import { FormEvent, useMemo, useRef, useState } from "react";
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
import { cn } from "@/lib/utils";
import { JarvisActivityFeed } from "@/components/client/jarvis-activity-feed";

type JarvisMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  files?: string[];
  automationStatus?: string;
};

type JarvisClientPortalProps = {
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

export function JarvisClientPortal({ client, integration }: JarvisClientPortalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [messages, setMessages] = useState<JarvisMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Hi, I am Jarvis. Tell me what you want changed on your website, like menu prices, photos, wording, hours, promos, or a full update brief. Attach PDFs, CSVs, text files, or images when useful.",
    },
  ]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"chat" | "activity">("chat");

  const isRestaurant = useMemo(
    () => (client.industry || "").trim().toLowerCase() === "restaurant",
    [client.industry]
  );

  function addFiles(nextFiles: FileList | null) {
    if (!nextFiles?.length) return;
    setFiles((prev) => {
      const merged = [...prev, ...Array.from(nextFiles)];
      return merged.slice(0, 8);
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const message = input.trim();
    if (!message || sending) return;

    const localFiles = files;
    const userMessage: JarvisMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: message,
      files: localFiles.map((file) => file.name),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setFiles([]);
    setError(null);
    setSending(true);

    try {
      const body = new FormData();
      body.append("message", message);
      body.append(
        "history",
        JSON.stringify(
          messages
            .filter((item) => item.id !== "welcome")
            .slice(-8)
            .map((item) => ({ role: item.role, content: item.content }))
        )
      );
      for (const file of localFiles) body.append("files", file);

      const res = await fetch("/api/client/jarvis", {
        method: "POST",
        body,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Jarvis could not process that request.");

      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: String(json?.reply || "Done."),
          automationStatus: json?.automation?.status,
        },
      ]);
    } catch (err) {
      const messageText = err instanceof Error ? err.message : "Jarvis is temporarily unavailable.";
      setError(messageText);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: `I could not finish that one yet: ${messageText}`,
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full border border-white/20 bg-slate-950/85 text-white shadow-2xl shadow-sky-950/35 backdrop-blur-xl transition hover:scale-105 hover:border-cyan-200/45 hover:bg-slate-900",
          open && "hidden"
        )}
        aria-label="Open Jarvis client portal"
      >
        <NextImage src="/jarvis-logo.png" alt="Jarvis" width={28} height={28} className="h-7 w-7" />
      </button>

      {open ? (
        <div className="fixed inset-x-3 bottom-3 z-50 sm:inset-auto sm:bottom-5 sm:right-5 sm:w-[440px]">
          <div className="overflow-hidden rounded-[1.4rem] border border-white/15 bg-slate-950/92 shadow-2xl shadow-slate-950/60 backdrop-blur-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cyan-400/12 text-cyan-200">
                  <NextImage src="/jarvis-logo.png" alt="Jarvis" width={22} height={22} className="h-[22px] w-[22px]" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-white">Jarvis Client Portal</div>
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
                aria-label="Close Jarvis"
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
              <JarvisActivityFeed />
            ) : (
              <>
                <div className="max-h-[54vh] space-y-3 overflow-y-auto px-4 py-4">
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
                    <div className="flex max-w-[88%] items-center gap-2 rounded-[1.1rem] bg-white/[0.06] px-3.5 py-3 text-sm text-slate-200">
                      <Loader2 className="h-4 w-4 animate-spin text-cyan-200" />
                      Jarvis is reading the request...
                    </div>
                  ) : null}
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
                          onClick={() => setFiles((prev) => prev.filter((_, i) => i !== index))}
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
                  accept="image/*,.pdf,.csv,.txt,.md,.json,application/pdf,text/csv,text/plain,application/json"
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
                      : "Tell Jarvis what to change on your website..."
                  }
                  className="min-h-11 flex-1 resize-none bg-transparent py-2 text-sm text-white outline-none placeholder:text-slate-400/55"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="rounded-xl bg-cyan-400 px-3 py-2 text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-45"
                  aria-label="Send message"
                >
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </button>
              </div>
              <div className="mt-2 px-1 text-[11px] text-slate-400/70">
                {integration?.restaurantMenuUrl ? "Smart menu context is included." : "Jarvis will use your dashboard profile and attachments as context."}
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
