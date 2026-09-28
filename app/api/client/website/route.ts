import { NextResponse } from "next/server";
import { getClientByAuthEmail } from "@/lib/auth/access";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { safeWebsiteUrl } from "@/lib/website-url";

export const dynamic = "force-dynamic";
export async function GET() {
  const auth = await getClientByAuthEmail();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { data, error } = await supabaseAdmin.from("client_website_connections")
    .select("website_url").eq("client_id", auth.client.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Website connection is unavailable." }, { status: 503 });
  return NextResponse.json({ websiteUrl: safeWebsiteUrl(data?.website_url) });
}
