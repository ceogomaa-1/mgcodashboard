"use client";

import { useEffect, useState, useCallback } from "react";
import { CheckCircle2, Clock, GitCommit, Loader2, Rocket, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export type RueRequest = {
  id: string;
  user_message: string;
  status: "queued" | "working" | "committed" | "deployed" | "failed";
  deployment_url: string | null;
  summary: string | null;
  agent_steps?: number;
  created_at: string;
  completed_at: string | null;
  phase?:string;
  verified?:boolean;
  verifiedAt?: string | null;
  pipeline_version?:number;
};

const POLL_MS = 3000;

const STATUS_META: Record<RueRequest["status"], { label: string; className: string; icon: typeof Clock }> = {
  queued: { label: "Queued", className: "border-amber-300/30 bg-amber-400/10 text-amber-200", icon: Clock },
  working: { label: "Working", className: "border-amber-300/30 bg-amber-400/10 text-amber-200", icon: Loader2 },
  committed: { label: "Awaiting checks", className: "border-sky-300/30 bg-sky-400/10 text-sky-200", icon: GitCommit },
  deployed: { label: "Live", className: "border-emerald-300/30 bg-emerald-400/10 text-emerald-200", icon: CheckCircle2 },
  failed: { label: "Needs attention", className: "border-red-300/30 bg-red-400/10 text-red-200", icon: XCircle },
};

export function isRueActive(request: RueRequest) {
  return request.status === "queued" || request.status === "working" || request.status === "committed";
}

const MILESTONES = ["Make edits", "Check preview", "Publish", "Check live site"];
const PHASES: Record<string, [number, string]> = {
  editing: [0, "Updating your website"],
  preview_build: [1, "Building a private preview"],
  preview_check: [1, "Checking mobile and desktop previews"],
  preview_assess: [1, "Reviewing your preview"],
  publish: [2, "Publishing your update"],
  live_build: [2, "Waiting for your live site to update"],
  live_check: [3, "Checking the live site"],
  live_assess: [3, "Reviewing the live site"],
};

export function RueProgress({ request }: { request: RueRequest }) {
  if (request.verified) return <div className="space-y-1">
    <p className="flex items-center gap-2 text-xs text-emerald-200"><CheckCircle2 size={15} /> Verified on the public site at publish</p>
    {request.verifiedAt && <time dateTime={request.verifiedAt} className="block pl-[23px] text-[11px] text-slate-400">{new Date(request.verifiedAt).toLocaleString()}</time>}
  </div>;
  if (!isRueActive(request)) return <p role="status" className="text-xs text-slate-300">{request.summary || STATUS_META[request.status].label}</p>;
  const [stage, label] = request.phase === "rollback_build"
    ? [-1, "Restoring the previous website"]
    : request.status === "queued"
      ? [-1, "Request saved. Waiting to start."]
      : PHASES[request.phase || ""] || [0, "Preparing your website update"];
  return <div className="space-y-2.5" role="status">
    <div className="flex items-center gap-2 text-xs text-cyan-100">
      <Loader2 size={14} className="shrink-0 text-cyan-300 motion-safe:animate-spin" aria-hidden="true" />
      <span>{label}</span>
    </div>
    <ol className="grid grid-cols-4 gap-1.5 text-[10px] leading-tight text-slate-400" aria-label="Website update stages">
      {MILESTONES.map((name, index) => <li key={name} aria-current={stage === index ? "step" : undefined} className={cn(index <= stage && "text-cyan-100")}>
        <span aria-hidden="true" className={cn("mb-1.5 block h-1 rounded-full bg-white/10 transition-colors duration-300", index < stage && "bg-cyan-300", index === stage && "bg-cyan-300 motion-safe:animate-pulse")} />
        {name}
      </li>)}
    </ol>
    {stage === 0 && (request.agent_steps || 0) > 0 && <p className="text-[11px] text-slate-400">{request.agent_steps} editing steps saved</p>}
  </div>;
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

export function useRueRequests(open: boolean, requestId?: string) {
  const [requests, setRequests] = useState<RueRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      let delay = POLL_MS * 4;
      try {
        const res = await fetch("/api/client/jarvis/requests", { cache: "no-store", signal: controller.signal });
        if (!res.ok) throw new Error("Activity unavailable");
        const { requests: rows } = await res.json() as { requests: RueRequest[] };
        if (controller.signal.aborted) return;
        setRequests(rows);
        setError(false);
        if (rows.some(isRueActive)) delay = POLL_MS;
      } catch {
        if (!controller.signal.aborted) setError(true);
        delay = POLL_MS * 2;
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          timer = setTimeout(poll, delay);
        }
      }
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [open, requestId, revision]);
  return { requests, loading, error, refresh };
}

export function RueActivityFeed({ requests, loading, error, refresh }: ReturnType<typeof useRueRequests>) {
  const [retrying, setRetrying] = useState<string | null>(null);
  const [retryError, setRetryError] = useState("");
  async function retry(id: string) {
    setRetrying(id);
    setRetryError("");
    try {
      const response = await fetch("/api/client/jarvis/requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      if (!response.ok) throw new Error("Retry unavailable");
      refresh();
    } catch { setRetryError("Could not retry this update just yet. Please try again shortly."); }
    finally { setRetrying(null); }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-4 py-6 text-sm text-slate-300/70">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading activity...
      </div>
    );
  }

  if (error && requests.length === 0) return <div className="p-4 text-sm text-slate-300" role="status">Activity is temporarily unavailable. Rue will reconnect automatically.</div>;

  if (requests.length === 0) {
    return (
      <div className="px-4 py-6 text-sm text-slate-300/70">
        No website change requests yet. Ask Rue to update a price, swap a photo, or edit your hours and it will
        show up here.
      </div>
    );
  }

  return (
    <div className="max-h-[54vh] space-y-3 overflow-y-auto px-4 py-4">
      {retryError && <p role="alert" className="text-xs text-red-300">{retryError}</p>}
      {requests.map((request) => {
        const base = STATUS_META[request.status] || STATUS_META.queued;
        const meta = { ...base, label: request.status === "deployed" ? (request.verified ? "Verified live" : "Previously published") : base.label };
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
                <Icon className={cn("h-3 w-3", request.status === "working" && "motion-safe:animate-spin")} />
                {meta.label}
              </span>
            </div>

            {(request.verified || isRueActive(request) || request.summary) && <div className="mt-3"><RueProgress request={request} /></div>}
            <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-400/70">
              <span>{relativeTime(request.created_at)}</span>
              {request.status === "failed" && request.phase !== "budget" && <button disabled={!!retrying} onClick={() => retry(request.id)} className="rounded-md border border-white/15 px-2 py-1 text-sky-200 disabled:opacity-40">{retrying === request.id ? "Resuming…" : "Retry update"}</button>}
              {request.status==="deployed" && request.deployment_url ? (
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
