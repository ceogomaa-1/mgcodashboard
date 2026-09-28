import { supabaseAdmin } from "@/lib/supabase/admin";
import type { AgentCheckpoint } from "@/lib/jarvis/agent";
import { isMissingStorageObject } from "@/lib/storage-errors";

const BUCKET = "rue-worker-state";
export type WorkerState = { agent?: AgentCheckpoint; retries: number; nextAttemptAt?: number };
export async function loadWorkerState(id: string): Promise<WorkerState> {
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(`${id}.json`);
  if (error) {
    // Storage uses 400 for missing objects; do not silently discard a checkpoint on outages.
    if (await isMissingStorageObject(error)) return { retries: 0 };
    throw new Error("Saved editing progress is temporarily unavailable.");
  }
  return JSON.parse(await data.text());
}
export async function saveWorkerState(id: string, state: WorkerState) {
  const { error } = await supabaseAdmin.storage.from(BUCKET).upload(`${id}.json`, JSON.stringify(state), { contentType: "application/json", upsert: true });
  if (error) throw new Error("Could not save editing progress. Nothing further will be published.");
}

export async function dispatchJarvisJob(jobId: string) {
  const secret = process.env.JARVIS_INTERNAL_SECRET;
  if (!secret) throw new Error("Rue's background worker is not configured.");
  const origin = process.env.RUE_WORKER_ORIGIN || "https://www.mgcodashboard.com";
  const response = await fetch(`${origin}/api/internal/jarvis/process`, {
    method: "POST", signal: AbortSignal.timeout(15_000),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
    body: JSON.stringify({ jobId, resume: true }),
  });
  if (!response.ok) throw new Error("Could not start Rue's background worker. Activity will retry.");
}
