"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { OpenFieldButton } from "@/components/field/OpenFieldButton";
import {
  ClientHero,
  ClientPanel,
  ClientReveal,
  ClientShell,
  clientButtonClass,
  clientPillClass,
} from "@/components/client/client-theme";
import {
  HardHat,
  LogOut,
  Plus,
  RefreshCw,
  Briefcase,
  Images,
  ChevronRight,
  DollarSign,
  Calendar,
  User,
  Wrench,
  ArrowRight,
} from "lucide-react";

type Job = {
  id: string;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string | null;
  services_json: Array<{ name: string; price: number; price_type?: string }>;
  quote_total: number;
  notes: string | null;
  status: "lead" | "quoted" | "in_progress" | "job_done";
  before_photos: string[];
  after_photos: string[];
  created_at: string;
  updated_at: string;
};

const COLUMNS: { key: Job["status"]; label: string; color: string }[] = [
  { key: "lead", label: "Lead", color: "text-slate-300" },
  { key: "quoted", label: "Quoted", color: "text-sky-300" },
  { key: "in_progress", label: "In Progress", color: "text-amber-300" },
  { key: "job_done", label: "Job Done", color: "text-emerald-300" },
];

const STATUS_NEXT: Record<Job["status"], Job["status"] | null> = {
  lead: "quoted",
  quoted: "in_progress",
  in_progress: "job_done",
  job_done: null,
};

const STATUS_PREV: Record<Job["status"], Job["status"] | null> = {
  lead: null,
  quoted: "lead",
  in_progress: "quoted",
  job_done: "in_progress",
};

function pillForStatus(status: Job["status"]) {
  if (status === "job_done") return clientPillClass("success");
  if (status === "in_progress") return clientPillClass("warning");
  if (status === "quoted") return clientPillClass("info");
  return clientPillClass("default");
}

function labelForStatus(status: Job["status"]) {
  return COLUMNS.find((c) => c.key === status)?.label ?? status;
}

function formatCurrency(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

export default function ContractorDashboard() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [loading, setLoading] = useState(true);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [showAfterPrompt, setShowAfterPrompt] = useState<Job | null>(null);
  const [afterFiles, setAfterFiles] = useState<FileList | null>(null);
  const [uploadingAfter, setUploadingAfter] = useState(false);
  const [businessName, setBusinessName] = useState("");
  const [clientId, setClientId] = useState("");

  async function loadData() {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/client/login"); return; }

      const { data: clientRow } = await supabase
        .from("clients")
        .select("id, business_name, industry")
        .eq("owner_email", user.email)
        .maybeSingle();

      if (!clientRow || clientRow.industry?.toLowerCase() !== "trades_contractors") {
        router.push("/client/dashboard");
        return;
      }

      setBusinessName(clientRow.business_name || "");
      setClientId(clientRow.id);

      const res = await fetch("/api/contractor/jobs", { cache: "no-store" });
      const json = res.ok ? await res.json() : null;
      setJobs(Array.isArray(json?.jobs) ? json.jobs : []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, []);

  async function changeStatus(job: Job, newStatus: Job["status"]) {
    setUpdatingId(job.id);
    try {
      const res = await fetch(`/api/contractor/jobs/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        const updated = await res.json();
        setJobs((prev) => prev.map((j) => (j.id === job.id ? updated.job : j)));
        if (selectedJob?.id === job.id) setSelectedJob(updated.job);
        if (newStatus === "job_done") {
          setShowAfterPrompt(updated.job);
          setSelectedJob(null);
        }
      }
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleAfterPhotoUpload() {
    if (!afterFiles || afterFiles.length === 0 || !showAfterPrompt) return;
    setUploadingAfter(true);
    try {
      const urls: string[] = [];
      for (const file of Array.from(afterFiles)) {
        const path = `${clientId}/after/${showAfterPrompt.id}/${Date.now()}-${file.name}`;
        const { data, error } = await supabase.storage
          .from("contractor-photos")
          .upload(path, file, { upsert: true });
        if (!error && data) {
          const { data: urlData } = supabase.storage.from("contractor-photos").getPublicUrl(data.path);
          urls.push(urlData.publicUrl);
        }
      }

      const merged = [...(showAfterPrompt.after_photos || []), ...urls];
      const res = await fetch(`/api/contractor/jobs/${showAfterPrompt.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ after_photos: merged }),
      });
      if (res.ok) {
        const updated = await res.json();
        setJobs((prev) => prev.map((j) => (j.id === showAfterPrompt.id ? updated.job : j)));
      }

      // Also update portfolio entry
      await fetch("/api/contractor/portfolio", {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      }).then(async (r) => {
        if (!r.ok) return;
        const { entries } = await r.json();
        const entry = entries?.find((e: { job_id: string }) => e.job_id === showAfterPrompt.id);
        if (entry) {
          await fetch(`/api/contractor/portfolio/${entry.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ after_photos: merged }),
          });
        }
      });

      setShowAfterPrompt(null);
      setAfterFiles(null);
    } finally {
      setUploadingAfter(false);
    }
  }

  const jobsByStatus = useMemo(() => {
    const map: Record<Job["status"], Job[]> = { lead: [], quoted: [], in_progress: [], job_done: [] };
    jobs.forEach((j) => { if (map[j.status]) map[j.status].push(j); });
    return map;
  }, [jobs]);

  const totalPipeline = useMemo(
    () => jobs.filter((j) => j.status !== "job_done").reduce((s, j) => s + j.quote_total, 0),
    [jobs],
  );
  const completedRevenue = useMemo(
    () => jobs.filter((j) => j.status === "job_done").reduce((s, j) => s + j.quote_total, 0),
    [jobs],
  );

  return (
    <ClientShell>
      <ClientReveal>
        <ClientHero
          eyebrow="Contractor Portal"
          title={businessName || "Contractor Dashboard"}
          subtitle="Manage your jobs, quotes, and portfolio from one place."
          aside={
            <div className="space-y-3">
              <div className={clientPillClass("success")}>Trades/Contractors</div>
              <div className="client-ambient-border rounded-[1.3rem] px-4 py-3 text-sm text-white/85">
                {jobs.length} total job{jobs.length !== 1 ? "s" : ""}
              </div>
              <div className="client-ambient-border rounded-[1.3rem] px-4 py-3 text-sm text-white/85">
                {formatCurrency(completedRevenue)} completed
              </div>
            </div>
          }
        />
      </ClientReveal>

      {/* Nav bar */}
      <ClientReveal delay={0.08} className="mt-6 flex flex-wrap gap-3">
        <Button className={clientButtonClass("primary")} onClick={() => router.push("/client/contractor/jobs/new")}>
          <Plus className="h-4 w-4" /> New Job
        </Button>
        <Button className={clientButtonClass()} onClick={() => router.push("/client/contractor/services")}>
          <Wrench className="h-4 w-4" /> My Services
        </Button>
        <Button className={clientButtonClass()} onClick={() => router.push("/client/contractor/portfolio")}>
          <Images className="h-4 w-4" /> Portfolio
        </Button>
        <OpenFieldButton />
        <Button className={clientButtonClass()} onClick={loadData}>
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
        <Button
          className={clientButtonClass("ghost")}
          onClick={() => router.push("/client/dashboard")}
        >
          <ChevronRight className="h-4 w-4 rotate-180" /> Back
        </Button>
        <Button
          className={clientButtonClass("ghost")}
          onClick={() => supabase.auth.signOut().then(() => router.push("/client/login"))}
        >
          <LogOut className="h-4 w-4" /> Sign out
        </Button>
      </ClientReveal>

      {/* KPI strip */}
      <ClientReveal delay={0.12} className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {COLUMNS.map((col) => (
          <ClientPanel key={col.key} className="p-4">
            <div className="text-xs uppercase tracking-[0.18em] text-slate-400/60">{col.label}</div>
            <div className={`mt-1 text-2xl font-bold ${col.color}`}>{jobsByStatus[col.key].length}</div>
            <div className="mt-0.5 text-xs text-slate-400/50">
              {formatCurrency(jobsByStatus[col.key].reduce((s, j) => s + j.quote_total, 0))}
            </div>
          </ClientPanel>
        ))}
      </ClientReveal>

      {/* Pipeline */}
      {loading ? (
        <ClientReveal delay={0.15} className="mt-8">
          <ClientPanel className="p-8 text-center text-slate-400">Loading jobs…</ClientPanel>
        </ClientReveal>
      ) : (
        <ClientReveal delay={0.15} className="mt-6 grid gap-5 lg:grid-cols-4">
          {COLUMNS.map((col) => (
            <div key={col.key}>
              <div className={`mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.16em] ${col.color}`}>
                {col.label}
                <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-xs text-white/60">
                  {jobsByStatus[col.key].length}
                </span>
              </div>

              <div className="space-y-3">
                {jobsByStatus[col.key].length === 0 && (
                  <ClientPanel className="p-4 text-center text-sm text-slate-500/60">No jobs here</ClientPanel>
                )}
                {jobsByStatus[col.key].map((job) => (
                  <div
                    key={job.id}
                    className="client-panel cursor-pointer p-4 transition hover:ring-1 hover:ring-white/20"
                    onClick={() => setSelectedJob(job)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-white">{job.customer_name}</div>
                        <div className="mt-0.5 truncate text-xs text-slate-400/70">
                          {job.services_json.slice(0, 2).map((s) => s.name).join(", ")}
                          {job.services_json.length > 2 ? ` +${job.services_json.length - 2}` : ""}
                        </div>
                      </div>
                      <span className={`shrink-0 text-xs font-semibold ${col.color}`}>
                        {formatCurrency(job.quote_total)}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500/60">
                        {new Date(job.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </span>
                      <div className="flex gap-1.5">
                        {STATUS_PREV[job.status] && (
                          <button
                            onClick={(e) => { e.stopPropagation(); changeStatus(job, STATUS_PREV[job.status]!); }}
                            disabled={updatingId === job.id}
                            className="rounded-md bg-white/5 px-2 py-0.5 text-[11px] text-slate-400 hover:bg-white/10 disabled:opacity-40"
                          >
                            ←
                          </button>
                        )}
                        {STATUS_NEXT[job.status] && (
                          <button
                            onClick={(e) => { e.stopPropagation(); changeStatus(job, STATUS_NEXT[job.status]!); }}
                            disabled={updatingId === job.id}
                            className="rounded-md bg-white/5 px-2 py-0.5 text-[11px] text-white/70 hover:bg-white/10 disabled:opacity-40"
                          >
                            → {labelForStatus(STATUS_NEXT[job.status]!)}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </ClientReveal>
      )}

      {/* Pipeline value */}
      {!loading && jobs.length > 0 && (
        <ClientReveal delay={0.2} className="mt-4">
          <ClientPanel className="p-4 text-sm text-slate-400/70">
            <span className="text-white font-medium">{formatCurrency(totalPipeline)}</span> active pipeline value ·{" "}
            <span className="text-emerald-300 font-medium">{formatCurrency(completedRevenue)}</span> completed
          </ClientPanel>
        </ClientReveal>
      )}

      {/* Job detail drawer */}
      {selectedJob && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setSelectedJob(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#0f1117] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">{selectedJob.customer_name}</h2>
              <span className={pillForStatus(selectedJob.status)}>{labelForStatus(selectedJob.status)}</span>
            </div>

            <div className="space-y-3 text-sm">
              {selectedJob.customer_email && (
                <div className="flex items-center gap-2 text-slate-300/80">
                  <User className="h-4 w-4 shrink-0 text-slate-500" />
                  {selectedJob.customer_email}
                </div>
              )}
              {selectedJob.customer_phone && (
                <div className="flex items-center gap-2 text-slate-300/80">
                  <Briefcase className="h-4 w-4 shrink-0 text-slate-500" />
                  {selectedJob.customer_phone}
                </div>
              )}
              <div className="flex items-start gap-2 text-slate-300/80">
                <Wrench className="h-4 w-4 shrink-0 mt-0.5 text-slate-500" />
                <div>
                  {selectedJob.services_json.map((s, i) => (
                    <div key={i}>
                      {s.name}{" "}
                      <span className="text-white/60">
                        — {s.price_type === "starting_from" ? "from " : ""}
                        {formatCurrency(s.price)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2 text-slate-300/80">
                <DollarSign className="h-4 w-4 shrink-0 text-slate-500" />
                <span className="text-white font-semibold">{formatCurrency(selectedJob.quote_total)}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-400/60">
                <Calendar className="h-4 w-4 shrink-0" />
                {new Date(selectedJob.created_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}
              </div>
              {selectedJob.notes && (
                <div className="rounded-xl bg-white/[0.04] p-3 text-slate-300/80">{selectedJob.notes}</div>
              )}
            </div>

            {selectedJob.before_photos.length > 0 && (
              <div className="mt-4">
                <div className="mb-2 text-xs uppercase tracking-widest text-slate-500">Before Photos</div>
                <div className="flex gap-2 flex-wrap">
                  {selectedJob.before_photos.map((url, i) => (
                    <a key={i} href={url} target="_blank" rel="noopener noreferrer">
                      <img src={url} alt="before" className="h-20 w-20 rounded-lg object-cover border border-white/10" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {selectedJob.after_photos.length > 0 && (
              <div className="mt-4">
                <div className="mb-2 text-xs uppercase tracking-widest text-slate-500">After Photos</div>
                <div className="flex gap-2 flex-wrap">
                  {selectedJob.after_photos.map((url, i) => (
                    <a key={i} href={url} target="_blank" rel="noopener noreferrer">
                      <img src={url} alt="after" className="h-20 w-20 rounded-lg object-cover border border-white/10" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 flex gap-3 flex-wrap">
              <Button
                className={clientButtonClass("primary")}
                onClick={() => { setSelectedJob(null); router.push(`/client/contractor/jobs/${selectedJob.id}`); }}
              >
                <ArrowRight className="h-4 w-4" /> Full Details
              </Button>
              {STATUS_NEXT[selectedJob.status] && (
                <Button
                  className={clientButtonClass()}
                  disabled={updatingId === selectedJob.id}
                  onClick={() => changeStatus(selectedJob, STATUS_NEXT[selectedJob.status]!)}
                >
                  Move → {labelForStatus(STATUS_NEXT[selectedJob.status]!)}
                </Button>
              )}
              <Button className={clientButtonClass("ghost")} onClick={() => setSelectedJob(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* After-photo upload prompt when job marked done */}
      {showAfterPrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setShowAfterPrompt(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-emerald-500/30 bg-[#0f1117] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-1 text-xs uppercase tracking-widest text-emerald-400/70">Job Complete</div>
            <h2 className="mb-2 text-lg font-semibold text-white">Upload After Photos</h2>
            <p className="mb-5 text-sm text-slate-400">
              Nice work on <strong className="text-white">{showAfterPrompt.customer_name}</strong>! Add after photos to
              auto-create a portfolio entry and showcase your work.
            </p>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => setAfterFiles(e.target.files)}
              className="w-full rounded-xl border border-white/10 bg-white/[0.04] p-3 text-sm text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-amber-500/20 file:px-3 file:py-1 file:text-xs file:font-medium file:text-amber-300"
            />
            <div className="mt-5 flex gap-3">
              <Button
                className={clientButtonClass("primary")}
                disabled={uploadingAfter || !afterFiles?.length}
                onClick={handleAfterPhotoUpload}
              >
                {uploadingAfter ? "Uploading…" : "Upload & Add to Portfolio"}
              </Button>
              <Button className={clientButtonClass("ghost")} onClick={() => setShowAfterPrompt(null)}>
                Skip for now
              </Button>
            </div>
          </div>
        </div>
      )}
    </ClientShell>
  );
}
