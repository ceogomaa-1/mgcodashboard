// Public Smart Menu visit beacon ingest.
// This is the ONLY unauthenticated endpoint — it is called cross-origin from the
// external Smart Menu sites. It authorizes via the per-client `site_visit_token`,
// never a raw client_id, stores no raw IPs, and never leaks errors to the public.
import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

// Always reply 204 to the public, regardless of what happened internally.
function noContent() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

function detectDevice(ua: string): "mobile" | "tablet" | "desktop" {
  const u = ua.toLowerCase();
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(u)) return "tablet";
  if (/mobi|iphone|ipod|android.*mobile|windows phone|blackberry|bb10|opera mini/i.test(u)) return "mobile";
  return "desktop";
}

export async function POST(req: Request) {
  try {
    let body: { token?: string; path?: string; referrer?: string; session_id?: string } = {};
    try {
      body = await req.json();
    } catch {
      return noContent();
    }

    const token = (body.token || "").toString().trim();
    if (!token) return noContent();

    const userAgent = (req.headers.get("user-agent") || "").toString().slice(0, 500);

    // Light anti-abuse: ignore obvious bots/crawlers/previews.
    if (/bot|crawler|spider|preview|monitor/i.test(userAgent)) return noContent();

    // Resolve token -> client_id. Never leak which tokens are valid.
    const { data: integ } = await supabaseAdmin
      .from("integrations")
      .select("client_id")
      .eq("site_visit_token", token)
      .maybeSingle();

    if (!integ?.client_id) return noContent();

    const clientId = integ.client_id as string;
    const path = (body.path || "").toString().slice(0, 500) || null;
    const referrer = (body.referrer || "").toString().slice(0, 1000) || null;
    const sessionId = (body.session_id || "").toString().slice(0, 120) || null;
    const country = (req.headers.get("x-vercel-ip-country") || "").toString().slice(0, 8) || null;
    const device = detectDevice(userAgent);

    // visitor_hash: sha256(ip + ua + YYYY-MM-DD). Never store the raw IP.
    const forwarded = (req.headers.get("x-forwarded-for") || "").toString();
    const ip = forwarded.split(",")[0].trim() || "unknown";
    const day = new Date().toISOString().slice(0, 10);
    const visitorHash = createHash("sha256").update(`${ip}|${userAgent}|${day}`).digest("hex");

    // Dedupe: skip if the same visitor_hash + path was inserted in the last ~10 seconds.
    const tenSecAgo = new Date(Date.now() - 10_000).toISOString();
    const dedupeQuery = supabaseAdmin
      .from("restaurant_site_visits")
      .select("id")
      .eq("client_id", clientId)
      .eq("visitor_hash", visitorHash)
      .gte("visited_at", tenSecAgo)
      .limit(1);
    const { data: recent } = path
      ? await dedupeQuery.eq("path", path)
      : await dedupeQuery.is("path", null);

    if (recent && recent.length > 0) return noContent();

    await supabaseAdmin.from("restaurant_site_visits").insert({
      client_id: clientId,
      path,
      referrer,
      user_agent: userAgent || null,
      device,
      country,
      session_id: sessionId,
      visitor_hash: visitorHash,
    });

    return noContent();
  } catch (err) {
    // Log server-side only; never expose to the public.
    console.error("[track/visit] error:", err);
    return noContent();
  }
}
