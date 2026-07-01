"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Clock, GitCommit, Loader2, Rocket, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

type JarvisRequest = {
  id: string;
  user_message: string;
  status: "queued" | "working" | "committed" | "deployed" | "failed";
  commit_sha: string | null;
  commit_url: string | null;
  files_changed: string[] | null;
  deployment_url: string | null;
  summary: string | null;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
};

const POLL_MS = 6000;

const STATUS_META: Record<JarvisRequest["status"], { label: string; className: string; icon: typeof Clock }> = {
  queued: { label: "Queued", className: "border-amber-300/30 bg-amber-400/10 text-amber-200", icon: Clock },
  working: { label: "Working", className: "border-amber-300/30 bg-amber-400/10 text-amber-200", icon: Loader2 },
  committed: { label: "Committed", className: "border-sky-300/30 bg-sky-400/10 text-sky-200", icon: GitCommit },
  deployed: { label: "Live", className: "border-emerald-300/30 bg-emerald-400/10 text-emerald-200", icon: CheckCircle2 },
  failed: { label: "Failed", className: "border-red-300/30 bg-red-400/10 text-red-200", icon: XCircle },
};

function isNonTerminal(request: JarvisRequest) {
  if (request.status === "queued" || request.status === "working") return true;
  if (request.status === "committed" && !request.completed_at) return true;
  return false;
}

function relativeTime(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export function JarvisActivityFeed() {
  const [requests, setRequests] = useState<JarvisRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function poll(): Promise<JarvisRequest[]> {
      try {
        const res = await fetch("/api/client/jarvis/requests");
        const json = await res.json().catch(() => ({}));
        if (cancelled || !res.ok) return [];
        const list: JarvisRequest[] = json.requests || [];
        setRequests(list);
        return list;
      } catch {
        return [];
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    async function loop() {
      const list = await poll();
      if (cancelled) return;
      const hasActive = list.some(isNonTerminal);
      timer = setTimeout(loop, hasActive ? POLL_MS : POLL_MS * 3);
    }

    loop();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-4 py-6 text-sm text-slate-300/70">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading activity...
      </div>
    );
  }

  if (requests.length === 0) {
    return (
      <div className="px-4 py-6 text-sm text-slate-300/70">
        No website change requests yet. Ask Jarvis to update a price, swap a photo, or edit your hours and it will
        show up here.
      </div>
    );
  }

  return (
    <div className="max-h-[54vh] space-y-3 overflow-y-auto px-4 py-4">
      {requests.map((request) => {
        const meta = STATUS_META[request.status] || STATUS_META.queued;
        const Icon = meta.icon;
        return (
          <div key={request.id} className="rounded-[1.1rem] border border-white/10 bg-white/[0.05] p-3.5 text-sm">
            <div className="flex items-start justify-between gap-3">
              <p className="line-clamp-2 flex-1 text-slate-100">{request.user_message}</p>
              <span
                className={cn(
                  "flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                  meta.className
                )}
              >
                <Icon className={cn("h-3 w-3", request.status === "working" && "animate-spin")} />
                {meta.label}
              </span>
            </div>

            {request.summary ? <p className="mt-2 text-xs text-slate-300/80">{request.summary}</p> : null}
            {request.error_message ? (
              <p className="mt-2 text-xs text-red-300/90">{request.error_message}</p>
            ) : null}

            <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-400/70">
              <span>{relativeTime(request.created_at)}</span>
              {request.commit_url ? (
                <a
                  href={request.commit_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-cyan-200/80 hover:text-cyan-100"
                >
                  <GitCommit className="h-3 w-3" />
                  Commit
                </a>
              ) : null}
              {request.deployment_url ? (
                <a
                  href={request.deployment_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-200/80 hover:text-emerald-100"
                >
                  <Rocket className="h-3 w-3" />
                  Live site
                </a>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
