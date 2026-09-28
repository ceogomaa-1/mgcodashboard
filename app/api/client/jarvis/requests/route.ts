// app/api/client/jarvis/requests/route.ts
import { after } from "next/server";
import { dispatchJarvisJob, loadWorkerState, saveWorkerState } from "@/lib/jarvis/checkpoint";
import { NextResponse } from "next/server";
import { requireClientFeature } from "@/lib/client-controls-server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getDeploymentByCommitSha } from "@/lib/vercel/api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: Request) {
  const auth = await requireClientFeature("rue");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  try {
    const { id } = await req.json();
    const { data: job } = await supabaseAdmin.from("jarvis_change_requests").select("id,status,commit_sha")
      .eq("id", id).eq("client_id", auth.client.id).maybeSingle();
    if (!job || job.status !== "failed" || job.commit_sha) return NextResponse.json({ error: "This request cannot be retried." }, { status: 409 });
    const state = await loadWorkerState(job.id);
    await saveWorkerState(job.id, { ...state, retries: 0, nextAttemptAt: 0 });
    const { data: updated, error } = await supabaseAdmin.from("jarvis_change_requests")
      .update({ status: "queued", error_message: null, completed_at: null })
      .eq("id", id).eq("client_id", auth.client.id).eq("status", "failed").select("id").maybeSingle();
    if (error || !updated) return NextResponse.json({ error: "Another update is already running. Please wait for it to finish." }, { status: 409 });
    after(() => dispatchJarvisJob(id).catch(() => undefined));
    return NextResponse.json({ queued: true });
  } catch { return NextResponse.json({ error: "Could not retry this update. Please try again." }, { status: 503 }); }
}

export async function GET() {
  const auth = await requireClientFeature("rue");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { data, error } = await supabaseAdmin
    .from("jarvis_change_requests")
    .select(
      "id,user_message,status,commit_sha,commit_url,files_changed,deployment_url,summary,error_message,created_at,completed_at,started_at,website_connection"
    )
    .eq("client_id", auth.client.id)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  for (const row of data || []) {
    if (row.status === "working" && row.started_at && Date.now() - Date.parse(row.started_at) > 360_000) {
      const { data: reset } = await supabaseAdmin.from("jarvis_change_requests").update({ status: "queued" })
        .eq("id", row.id).eq("status", "working").eq("started_at", row.started_at).is("commit_sha", null).select("id").maybeSingle();
      if (reset) row.status = "queued";
    }
    if (row.status === "queued") after(() => dispatchJarvisJob(row.id).catch(() => undefined));
  }
  // Builds may outlast the worker's polling budget. Activity keeps confirming the exact commit.
  const requests = await Promise.all((data || []).map(async ({ website_connection: connection, ...row }, index) => {
    if (index < 5 && row.status === "committed" && row.commit_sha && connection?.vercel_project_id) {
      try {
        const deployment = await getDeploymentByCommitSha(connection.vercel_project_id, row.commit_sha, connection.vercel_team_id || undefined);
        if (deployment?.state === "READY") {
          const patch = { status: "deployed", deployment_url: deployment.url, deployment_id: deployment.id, error_message: null, completed_at: new Date().toISOString() };
          const { error: updateError } = await supabaseAdmin.from("jarvis_change_requests").update(patch).eq("id", row.id).eq("client_id", auth.client.id);
          if (!updateError) return { ...row, ...patch };
        }
      } catch { /* Keep the honest committed status while the provider is unavailable. */ }
    }
    return row;
  }));
  return NextResponse.json({ requests }, { status: 200 });
}
