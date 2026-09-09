import { NextResponse } from "next/server";
import { getClientByAuthEmail } from "@/lib/auth/access";
import { readDashboardSettings } from "@/lib/client-controls-server";
import { featureAllowed } from "@/lib/client-controls";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export async function GET() {
  const access = await getClientByAuthEmail();
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const settings = await readDashboardSettings(access.client.id);
    const { data, error } = await supabaseAdmin.from("integrations").select("retell_connected,google_calendar_connected,google_calendar_embed_url,google_calendar_id,restaurant_menu_url").eq("client_id", access.client.id).maybeSingle();
    if (error) throw error;
    const allowed = (feature: "calendar" | "voice" | "smart_menu") => featureAllowed(settings, feature, access.client.industry);
    const integration = {
      retell_connected: allowed("voice") && Boolean(data?.retell_connected),
      google_calendar_connected: allowed("calendar") && Boolean(data?.google_calendar_connected),
      google_calendar_embed_url: allowed("calendar") ? data?.google_calendar_embed_url || null : null,
      google_calendar_id: allowed("calendar") ? data?.google_calendar_id || null : null,
      restaurant_menu_url: allowed("smart_menu") ? data?.restaurant_menu_url || null : null,
    };
    return NextResponse.json({ client: access.client, settings, integration }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Your workspace is temporarily unavailable. Please try again." }, { status: 503 });
  }
}
