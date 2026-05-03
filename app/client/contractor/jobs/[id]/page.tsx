"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  ClientHero,
  ClientPanel,
  ClientReveal,
  ClientShell,
  clientButtonClass,
  clientPillClass,
} from "@/components/client/client-theme";
import {
  ChevronRight,
  Send,
  Upload,
  Trash2,
  DollarSign,
  User,
  Phone,
  Mail,
  Calendar,
  FileText,
  CheckCircle2,
  Plus,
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
  client_id: string;
};

const STATUS_LABELS: Record<Job["status"], string> = {
  lead: "Lead",
  quoted: "Quoted",
  in_progress: "In Progress",
  job_done: "Job Done",
};
const STATUS_ORDER: Job["status"][] = ["lead", "quoted", "in_progress", "job_done"];

function pillForStatus(status: Job["status"]) {
  if (status === "job_done") return clientPillClass("success");
  if (status === "in_progress") return clientPillClass("warning");
  if (status === "quoted") return clientPillClass("info");
  return clientPillClass("default");
}

function formatCurrency(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
}

export default function JobDetail() {
  const router = useRouter();
  const params = useParams();
  const jobId = params.id as string;
  const supabase = useMemo(() => createClient(), []);

  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [clientId, setClientId] = useState("");
  const [businessName, setBusinessName] = useState("");

  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [sendingProposal, setSendingProposal] = useState(false);
  const [proposalSent, setProposalSent] = useState(false);

  const [uploadingBefore, setUploadingBefore] = useState(false);
  const [uploadingAfter, setUploadingAfter] = useState(false);
  const [beforeFiles, setBeforeFiles] = useState<FileList | null>(null);
  const [afterFiles, setAfterFiles] = useState<FileList | null>(null);

  const [showAfterPrompt, setShowAfterPrompt] = useState(false);

  async function loadJob() {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/client/login"); return; }

      const { data: clientRow } = await supabase
        .from("clients")
        .select("id, business_name")
        .eq("owner_email", user.email)
        .maybeSingle();

      if (clientRow) {
        setClientId(clientRow.id);
        setBusinessName(clientRow.business_name || "");
      }

      const res = await fetch(`/api/contractor/jobs/${jobId}`, { cache: "no-store" });
      if (!res.ok) { setError("Job not found."); return; }
      const { job: j } = await res.json();
      setJob(j);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadJob(); }, [jobId]);

  async function changeStatus(newStatus: Job["status"]) {
    if (!job) return;
    setUpdatingStatus(true);
    try {
      const res = await fetch(`/api/contractor/jobs/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        const { job: updated } = await res.json();
        setJob(updated);
        if (newStatus === "job_done") setShowAfterPrompt(true);
      }
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function uploadPhotos(type: "before" | "after", files: FileList) {
    if (!job) return;
    const setter = type === "before" ? setUploadingBefore : setUploadingAfter;
    setter(true);
    try {
      const urls: string[] = [];
      for (const file of Array.from(files)) {
        const path = `${clientId}/${type}/${job.id}/${Date.now()}-${file.name}`;
        const { data, error: uploadErr } = await supabase.storage
          .from("contractor-photos")
          .upload(path, file, { upsert: true });
        if (!uploadErr && data) {
          const { data: urlData } = supabase.storage.from("contractor-photos").getPublicUrl(data.path);
          urls.push(urlData.publicUrl);
        }
      }
      const existing = type === "before" ? job.before_photos : job.after_photos;
      const merged = [...existing, ...urls];
      const res = await fetch(`/api/contractor/jobs/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [type === "before" ? "before_photos" : "after_photos"]: merged }),
      });
      if (res.ok) {
        const { job: updated } = await res.json();
        setJob(updated);
      }

      // If after photos uploaded, also update portfolio entry
      if (type === "after") {
        const pRes = await fetch("/api/contractor/portfolio", { cache: "no-store" });
        if (pRes.ok) {
          const { entries } = await pRes.json();
          const entry = entries?.find((e: { job_id: string }) => e.job_id === job.id);
          if (entry) {
            await fetch(`/api/contractor/portfolio/${entry.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ after_photos: merged }),
            });
          }
        }
      }
    } finally {
      setter(false);
      if (type === "before") setBeforeFiles(null);
      else setAfterFiles(null);
    }
  }

  async function sendProposal() {
    if (!job || !job.customer_email) return;
    setSendingProposal(true);
    try {
      const res = await fetch("/api/contractor/send-proposal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job_id: job.id,
          customer_name: job.customer_name,
          customer_email: job.customer_email,
          services_json: job.services_json,
          quote_total: job.quote_total,
          notes: job.notes,
        }),
      });
      if (res.ok) {
        setProposalSent(true);
        // Refresh to see updated status (quoted)
        loadJob();
      } else {
        const j = await res.json();
        setError(j.error || "Failed to send proposal.");
      }
    } finally {
      setSendingProposal(false);
    }
  }

  async function deleteJob() {
    if (!job || !confirm(`Delete job for ${job.customer_name}? This cannot be undone.`)) return;
    await fetch(`/api/contractor/jobs/${job.id}`, { method: "DELETE" });
    router.push("/client/contractor");
  }

  if (loading) {
    return (
      <ClientShell>
        <ClientReveal className="mt-10">
          <ClientPanel className="p-10 text-center text-slate-400">Loading job…</ClientPanel>
        </ClientReveal>
      </ClientShell>
    );
  }

  if (!job) {
    return (
      <ClientShell>
        <ClientReveal className="mt-10">
          <ClientPanel className="p-10 text-center text-red-400">{error || "Job not found."}</ClientPanel>
        </ClientReveal>
      </ClientShell>
    );
  }

  const currentStatusIdx = STATUS_ORDER.indexOf(job.status);
  const nextStatus = STATUS_ORDER[currentStatusIdx + 1] as Job["status"] | undefined;

  return (
    <ClientShell>
      <ClientReveal>
        <ClientHero
          eyebrow="Job Detail"
          title={job.customer_name}
          subtitle={`${businessName} · Created ${new Date(job.created_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}`}
          aside={
            <div className="space-y-3">
              <span className={pillForStatus(job.status)}>{STATUS_LABELS[job.status]}</span>
              <div className="client-ambient-border rounded-[1.3rem] px-4 py-3 text-sm font-semibold text-amber-300">
                {formatCurrency(job.quote_total)}
              </div>
            </div>
          }
        />
      </ClientReveal>

      <ClientReveal delay={0.08} className="mt-6 flex flex-wrap gap-3">
        <Button className={clientButtonClass("ghost")} onClick={() => router.push("/client/contractor")}>
          <ChevronRight className="h-4 w-4 rotate-180" /> Pipeline
        </Button>
        {nextStatus && (
          <Button
            className={clientButtonClass("primary")}
            disabled={updatingStatus}
            onClick={() => changeStatus(nextStatus)}
          >
            <CheckCircle2 className="h-4 w-4" />
            {updatingStatus ? "Updating…" : `Move to ${STATUS_LABELS[nextStatus]}`}
          </Button>
        )}
        {job.customer_email && !proposalSent && (
          <Button className={clientButtonClass()} disabled={sendingProposal} onClick={sendProposal}>
            <Send className="h-4 w-4" />
            {sendingProposal ? "Sending…" : "Send Proposal"}
          </Button>
        )}
        {proposalSent && <span className={clientPillClass("success")}>Proposal Sent</span>}
        <Button
          className={clientButtonClass("ghost") + " text-red-400 hover:text-red-300"}
          onClick={deleteJob}
        >
          <Trash2 className="h-4 w-4" /> Delete Job
        </Button>
      </ClientReveal>

      {error && (
        <ClientReveal delay={0.1} className="mt-4">
          <ClientPanel className="p-4 text-sm text-red-400">{error}</ClientPanel>
        </ClientReveal>
      )}

      <ClientReveal delay={0.12} className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        {/* Main info */}
        <div className="space-y-5">
          {/* Contact */}
          <ClientPanel className="p-5">
            <div className="mb-4 text-xs font-semibold uppercase tracking-widest text-slate-400/60">
              Client Contact
            </div>
            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-3">
                <User className="h-4 w-4 shrink-0 text-slate-500" />
                <span className="text-white">{job.customer_name}</span>
              </div>
              {job.customer_email && (
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 shrink-0 text-slate-500" />
                  <a href={`mailto:${job.customer_email}`} className="text-sky-400 hover:underline">
                    {job.customer_email}
                  </a>
                </div>
              )}
              {job.customer_phone && (
                <div className="flex items-center gap-3">
                  <Phone className="h-4 w-4 shrink-0 text-slate-500" />
                  <a href={`tel:${job.customer_phone}`} className="text-slate-300">
                    {job.customer_phone}
                  </a>
                </div>
              )}
              <div className="flex items-center gap-3 text-slate-500/70">
                <Calendar className="h-4 w-4 shrink-0" />
                <span>
                  {new Date(job.created_at).toLocaleDateString("en-US", {
                    weekday: "long",
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })}
                </span>
              </div>
            </div>
          </ClientPanel>

          {/* Services */}
          <ClientPanel className="p-5">
            <div className="mb-4 text-xs font-semibold uppercase tracking-widest text-slate-400/60">
              Services
            </div>
            {job.services_json.length === 0 ? (
              <div className="text-sm text-slate-500">No services recorded.</div>
            ) : (
              <div className="space-y-2">
                {job.services_json.map((s, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-xl bg-white/[0.04] px-4 py-2.5 text-sm"
                  >
                    <span className="text-slate-300">{s.name}</span>
                    <span className="font-semibold text-amber-300">
                      {s.price_type === "starting_from" ? "from " : ""}
                      {formatCurrency(s.price)}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-2 text-sm border-t border-white/10">
                  <span className="flex items-center gap-1.5 text-slate-400">
                    <DollarSign className="h-3.5 w-3.5" /> Total
                  </span>
                  <span className="text-lg font-bold text-white">{formatCurrency(job.quote_total)}</span>
                </div>
              </div>
            )}
          </ClientPanel>

          {/* Notes */}
          {job.notes && (
            <ClientPanel className="p-5">
              <div className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-400/60 flex items-center gap-2">
                <FileText className="h-3.5 w-3.5" /> Notes
              </div>
              <p className="text-sm text-slate-300/80 leading-relaxed">{job.notes}</p>
            </ClientPanel>
          )}
        </div>

        {/* Sidebar: photos + status pipeline */}
        <div className="space-y-5">
          {/* Status pipeline */}
          <ClientPanel className="p-5">
            <div className="mb-4 text-xs font-semibold uppercase tracking-widest text-slate-400/60">
              Pipeline Status
            </div>
            <div className="space-y-2">
              {STATUS_ORDER.map((s, idx) => {
                const done = STATUS_ORDER.indexOf(job.status) >= idx;
                const current = job.status === s;
                return (
                  <button
                    key={s}
                    disabled={updatingStatus || s === job.status}
                    onClick={() => changeStatus(s)}
                    className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                      current
                        ? "bg-amber-500/15 border border-amber-500/30 text-amber-300"
                        : done
                        ? "bg-white/[0.04] text-slate-400 hover:bg-white/[0.07]"
                        : "bg-white/[0.02] text-slate-500/60 hover:bg-white/[0.04]"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        current ? "bg-amber-400" : done ? "bg-slate-500" : "bg-slate-700"
                      }`}
                    />
                    {STATUS_LABELS[s]}
                    {current && <span className="ml-auto text-xs opacity-60">current</span>}
                  </button>
                );
              })}
            </div>
          </ClientPanel>

          {/* Before photos */}
          <ClientPanel className="p-5">
            <div className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-400/60">
              Before Photos
            </div>
            {job.before_photos.length > 0 ? (
              <div className="grid grid-cols-3 gap-2 mb-3">
                {job.before_photos.map((url, i) => (
                  <a key={i} href={url} target="_blank" rel="noopener noreferrer">
                    <img src={url} alt="before" className="aspect-square w-full rounded-lg object-cover border border-white/10" />
                  </a>
                ))}
              </div>
            ) : (
              <div className="mb-3 text-sm text-slate-500">No before photos yet.</div>
            )}
            <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-400 hover:text-white transition">
              <Upload className="h-4 w-4" />
              <span>{uploadingBefore ? "Uploading…" : "Add before photos"}</span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                disabled={uploadingBefore}
                onChange={(e) => {
                  if (e.target.files?.length) {
                    setBeforeFiles(e.target.files);
                    uploadPhotos("before", e.target.files);
                  }
                }}
              />
            </label>
          </ClientPanel>

          {/* After photos */}
          <ClientPanel className="p-5">
            <div className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-400/60">
              After Photos
            </div>
            {job.after_photos.length > 0 ? (
              <div className="grid grid-cols-3 gap-2 mb-3">
                {job.after_photos.map((url, i) => (
                  <a key={i} href={url} target="_blank" rel="noopener noreferrer">
                    <img src={url} alt="after" className="aspect-square w-full rounded-lg object-cover border border-white/10" />
                  </a>
                ))}
              </div>
            ) : (
              <div className="mb-3 text-sm text-slate-500">
                {job.status === "job_done"
                  ? "Upload after photos to complete your portfolio entry."
                  : "After photos available once job is complete."}
              </div>
            )}
            <label className={`flex cursor-pointer items-center gap-2 text-sm transition ${
              job.status === "job_done" ? "text-emerald-400 hover:text-emerald-300" : "text-slate-400 hover:text-white"
            }`}>
              <Plus className="h-4 w-4" />
              <span>{uploadingAfter ? "Uploading…" : "Add after photos"}</span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                disabled={uploadingAfter}
                onChange={(e) => {
                  if (e.target.files?.length) {
                    setAfterFiles(e.target.files);
                    uploadPhotos("after", e.target.files);
                  }
                }}
              />
            </label>
          </ClientPanel>
        </div>
      </ClientReveal>

      {/* After-photo prompt modal */}
      {showAfterPrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setShowAfterPrompt(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-emerald-500/30 bg-[#0f1117] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-1 text-xs uppercase tracking-widest text-emerald-400/70">Job Complete</div>
            <h2 className="mb-2 text-lg font-semibold text-white">Upload After Photos</h2>
            <p className="mb-5 text-sm text-slate-400">
              Nice work! Upload after photos to complete your portfolio entry and showcase the transformation.
            </p>
            <label className="flex cursor-pointer flex-col items-center gap-3 rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-5 transition hover:border-white/20">
              <Upload className="h-7 w-7 text-slate-500" />
              <div className="text-sm text-slate-400">
                {afterFiles && afterFiles.length > 0
                  ? `${afterFiles.length} photo${afterFiles.length > 1 ? "s" : ""} selected`
                  : "Click to select after photos"}
              </div>
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => setAfterFiles(e.target.files)}
              />
            </label>
            <div className="mt-5 flex gap-3">
              <Button
                className={clientButtonClass("primary")}
                disabled={uploadingAfter || !afterFiles?.length}
                onClick={() => {
                  if (afterFiles) {
                    uploadPhotos("after", afterFiles);
                    setShowAfterPrompt(false);
                  }
                }}
              >
                {uploadingAfter ? "Uploading…" : "Upload & Add to Portfolio"}
              </Button>
              <Button className={clientButtonClass("ghost")} onClick={() => setShowAfterPrompt(false)}>
                Skip for now
              </Button>
            </div>
          </div>
        </div>
      )}
    </ClientShell>
  );
}
