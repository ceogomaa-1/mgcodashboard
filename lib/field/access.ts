// lib/field/access.ts
// Bridge to the MG&CO Field app (a separate Supabase project + Vercel app).
// TechOps grants/revokes a contractor's access to Field here; the Field app
// gates sign-in against its own access_grants table via its `admin` edge fn.
//
// Env required in mgcodashboard:
//   FIELD_ADMIN_KEY            — shared secret, also set on the Field Supabase project
//   NEXT_PUBLIC_FIELD_APP_URL  — optional, defaults to the production Field URL

// The Field project's public identifiers (anon key is safe to embed — it ships
// in the Field app's own browser bundle).
const FIELD_SUPABASE_URL = "https://lnznihlemvltzxcivypt.supabase.co";
const FIELD_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxuem5paGxlbXZsdHp4Y2l2eXB0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMxODY3MjMsImV4cCI6MjA5ODc2MjcyM30.nvXdFUi9Xv-KhhxpGNxSU9mnUS4vVE1TTeE3FTXeURw";
const ADMIN_URL = `${FIELD_SUPABASE_URL}/functions/v1/admin`;

export const FIELD_APP_URL =
  process.env.NEXT_PUBLIC_FIELD_APP_URL || "https://mgco-field.vercel.app";

/** Deep link that lands the owner on the Field sign-in with their email prefilled. */
export function fieldOpenUrl(email: string) {
  return `${FIELD_APP_URL}/?email=${encodeURIComponent(email)}`;
}

type AdminResult = {
  ok: boolean;
  granted?: boolean;
  email?: string;
  error?: string;
  grants?: unknown;
};

async function callAdmin(action: string, email?: string): Promise<AdminResult> {
  const key = process.env.FIELD_ADMIN_KEY;
  if (!key) {
    return { ok: false, error: "FIELD_ADMIN_KEY is not set in the mgcodashboard environment." };
  }
  try {
    const res = await fetch(ADMIN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: FIELD_ANON_KEY,
        Authorization: `Bearer ${FIELD_ANON_KEY}`,
        "x-admin-key": key,
      },
      body: JSON.stringify({ action, email, granted_by: "techops" }),
      cache: "no-store",
    });
    const json = (await res.json()) as AdminResult;
    if (!res.ok && json.ok === undefined) json.ok = false;
    return json;
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export const fieldStatus = (email: string) => callAdmin("status", email);
export const grantField = (email: string) => callAdmin("grant", email);
export const revokeField = (email: string) => callAdmin("revoke", email);
