// app/api/internal/jarvis/process/route.ts
// Manual retry/trigger for a Jarvis change request. Not on the primary path —
// the chat route's after() callback is the primary trigger. This exists to
// recover a job stuck in "working" (e.g. killed mid-run) or retry a "failed" one.
import { after } from "next/server";
import { loadWorkerState, dispatchJarvisJob } from "@/lib/jarvis/checkpoint";
import { NextResponse } from "next/server";
import { requireTechOps } from "@/lib/auth/access";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { processJarvisJob } from "@/lib/jarvis/process-job";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

const RETRYABLE_STATUSES = new Set(["failed", "working"]);

async function isAuthorized(req: Request) {
  const secret = process.env.JARVIS_INTERNAL_SECRET;
  const header = req.headers.get("authorization") || "";
  if (secret && header === `Bearer ${secret}`) return true;

  const techOps = await requireTechOps();
  return techOps.ok;
}

export async function POST(req: Request) {
  if (!(await isAuthorized(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const jobId = String(body.jobId || "").trim();
  if (!jobId) return NextResponse.json({ error: "Missing jobId" }, { status: 400 });

  const { data: job, error: fetchErr } = await supabaseAdmin
    .from("jarvis_change_requests")
    .select("id,status,started_at,commit_sha")
    .eq("id", jobId)
    .maybeSingle();

  if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 });
  if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });

  if (body.resume) {
    if (job.status === "queued") after(async () => {
      const state = await loadWorkerState(jobId);
      const delay = Math.max(0, (state.nextAttemptAt || 0) - Date.now());
      if (delay) {
        await new Promise(resolve => setTimeout(resolve, Math.min(delay, 120_000)));
        await dispatchJarvisJob(jobId);
        return;
      }
      await processJarvisJob(jobId);
    });
    return NextResponse.json({ accepted: true }, { status: 202 });
  }
  if (job.commit_sha || (job.status === "working" && Date.now() - Date.parse(job.started_at) < 360_000)) {
    return NextResponse.json({ error: "This update is already publishing or still running." }, { status: 409 });
  }
  if (job.status !== "queued") {
    if (!RETRYABLE_STATUSES.has(job.status)) {
      return NextResponse.json({ error: `Job is already '${job.status}' and is not retryable.` }, { status: 409 });
    }
    const { error: resetErr } = await supabaseAdmin
      .from("jarvis_change_requests")
      .update({
        status: "queued",
        error_message: null,
        commit_sha: null,
        commit_url: null,
        files_changed: [],
        deployment_id: null,
        deployment_url: null,
        summary: null,
        started_at: null,
        completed_at: null,
      })
      .eq("id", jobId).eq("status", job.status);
    if (resetErr) return NextResponse.json({ error: resetErr.message }, { status: 500 });
  }

  await processJarvisJob(jobId);

  const { data: finalJob } = await supabaseAdmin
    .from("jarvis_change_requests")
    .select("*")
    .eq("id", jobId)
    .maybeSingle();

  return NextResponse.json({ ok: true, job: finalJob }, { status: 200 });
}
