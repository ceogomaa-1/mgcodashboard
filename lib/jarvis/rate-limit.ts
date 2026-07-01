// lib/jarvis/rate-limit.ts
// Coarse per-minute in-memory guard (same shape as lib/ai-agent/rate-limit.ts),
// plus DB-backed checks that survive cold starts / multiple serverless instances.

import { supabaseAdmin } from "@/lib/supabase/admin";

const WINDOW_MS = 60_000;
const LIMIT_PER_WINDOW = Number(process.env.JARVIS_AUTOMATION_RATE_LIMIT_PER_MINUTE || 5);
const DAILY_LIMIT_PER_CLIENT = Number(process.env.JARVIS_AUTOMATION_DAILY_LIMIT_PER_CLIENT || 20);

const callsByClient = new Map<string, number[]>();

export function allowJarvisAutomationCall(clientId: string): boolean {
  const now = Date.now();
  const threshold = now - WINDOW_MS;
  const existing = callsByClient.get(clientId) || [];
  const active = existing.filter((value) => value >= threshold);

  if (active.length >= LIMIT_PER_WINDOW) {
    callsByClient.set(clientId, active);
    return false;
  }

  active.push(now);
  callsByClient.set(clientId, active);
  return true;
}

/** Prevents a client from queuing a second automation job while one is already in flight. */
export async function hasActiveJarvisJob(clientId: string): Promise<boolean> {
  const { count } = await supabaseAdmin
    .from("jarvis_change_requests")
    .select("id", { count: "exact", head: true })
    .eq("client_id", clientId)
    .in("status", ["queued", "working"]);
  return (count || 0) > 0;
}

export async function underDailyJarvisLimit(clientId: string): Promise<boolean> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await supabaseAdmin
    .from("jarvis_change_requests")
    .select("id", { count: "exact", head: true })
    .eq("client_id", clientId)
    .gte("created_at", since);
  return (count || 0) < DAILY_LIMIT_PER_CLIENT;
}
