import { NextResponse } from "next/server";
import { getClientByAuthEmail } from "@/lib/auth/access";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { safeWebsiteUrl } from "@/lib/website-url";

export const dynamic = "force-dynamic";

// The dashboard previews the site in an iframe; sites that refuse framing get a styled fallback instead of a broken frame.
async function allowsFraming(url: string, host: string | null) {
  try {
    const res = await fetch(url, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(4000), next: { revalidate: 3600 } });
    void res.body?.cancel();
    const xfo = (res.headers.get("x-frame-options") || "").toLowerCase();
    if (xfo.includes("deny") || xfo.includes("sameorigin")) return false;
    const ancestors = /frame-ancestors([^;]*)/i.exec(res.headers.get("content-security-policy") || "")?.[1]?.trim().toLowerCase();
    if (ancestors && !ancestors.split(/\s+/).some(source => source === "*" || (host && source.replace(/^https?:\/\//, "") === host.toLowerCase()))) return false;
    return true;
  } catch {
    // Unknown is not refusal: let the browser try.
    return true;
  }
}

export async function GET(request: Request) {
  const auth = await getClientByAuthEmail();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { data, error } = await supabaseAdmin.from("client_website_connections")
    .select("website_url").eq("client_id", auth.client.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Website connection is unavailable." }, { status: 503 });
  const websiteUrl = safeWebsiteUrl(data?.website_url);
  return NextResponse.json({ websiteUrl, embeddable: websiteUrl ? await allowsFraming(websiteUrl, request.headers.get("host")) : false });
}
