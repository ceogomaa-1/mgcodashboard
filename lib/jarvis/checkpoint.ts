import { supabaseAdmin } from "@/lib/supabase/admin";
import type { AgentCheckpoint } from "@/lib/jarvis/agent";
import { isMissingStorageObject } from "@/lib/storage-errors";
import type { PageEvidence } from "./verification";
import type { RunCodingAgentResult } from "./agent";
import { createHash } from "node:crypto";
import type { RueBudget } from "./budget";

const BUCKET = "rue-worker-state";
const knownBlobs=new Set<string>();
export type WorkerState = { agent?: AgentCheckpoint; retries: number; nextAttemptAt?: number; budget?: RueBudget; pipeline?: {
  branch: string; baseSha: string; phase: "editing"|"preview_build"|"preview_check"|"preview_assess"|"publish"|"live_build"|"live_check"|"live_assess"|"rollback_build";
  result?: RunCodingAgentResult; attempts: number; findings?: string; paths?: string[]; evidence?: PageEvidence[];
  deployment?: {id:string;url:string;state:string}; publicAlias?: {origin:string;deploymentId:string}; aliasWaitStarted?: number; rollbackSha?: string; started: number;
} };
export async function loadWorkerState(id: string): Promise<WorkerState> {
  const root = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!root || !key) throw new Error("Saved editing progress is not configured.");
  const response = await fetch(`${root}/storage/v1/object/authenticated/${BUCKET}/${encodeURIComponent(id)}.json?version=${crypto.randomUUID()}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    if (response.status === 404 || await isMissingStorageObject({ originalError: response })) return { retries: 0 };
    throw new Error("Saved editing progress is temporarily unavailable.");
  }
  const state=await response.json() as WorkerState;
  if(state.agent)for(const entry of state.agent.staged) {
    if(typeof entry[1]!=="string" || !entry[1].startsWith("@blob:"))continue;
    const key=entry[1].slice(6);
    if(!key.startsWith(`${id}/blobs/`) || key.includes('..'))throw new Error("Invalid saved media reference.");
    const {data:blob,error:blobError}=await supabaseAdmin.storage.from(BUCKET).download(key);
    if(blobError||!blob)throw new Error("Saved media is temporarily unavailable.");
    entry[1]=await blob.text();knownBlobs.add(key);
  }
  return state;
}
export async function saveWorkerState(id: string, state: WorkerState) {
  // Persist large media separately; several uploads must not overflow the JSON checkpoint.
  const staged: [string,string|null][]=[];
  for(const [path,value] of state.agent?.staged||[]) {
    if(value && value.length>500000) {
      const key=`${id}/blobs/${createHash('sha256').update(value).digest('hex')}.json`;
      if(!knownBlobs.has(key)) {
        const {error}=await supabaseAdmin.storage.from(BUCKET).upload(key,value,{contentType:'application/json',upsert:true});
        if(error)throw new Error("Could not save media progress.");
        knownBlobs.add(key);
      }
      staged.push([path,`@blob:${key}`]);
    }else staged.push([path,value]);
  }
  const saved={...state,...(state.agent?{agent:{...state.agent,staged}}:{})};
  const { error } = await supabaseAdmin.storage.from(BUCKET).upload(`${id}.json`, JSON.stringify(saved), { contentType: "application/json", cacheControl: "0", upsert: true });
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
