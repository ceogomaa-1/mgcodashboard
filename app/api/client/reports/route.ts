import { NextResponse } from "next/server";
import { requireClientFeature } from "@/lib/client-controls-server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function GET() {
  const auth = await requireClientFeature("reports");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { data, error } = await supabaseAdmin.from("client_reports")
    .select("id,file_name,mime_type,size_bytes,created_at")
    .eq("client_id", auth.client.id)
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const reports = (data ?? []).map(report => ({
    ...report, download_url: `/api/client/reports/${report.id}`,
  }));
  return NextResponse.json({ reports }, { headers: { "Cache-Control": "private, no-store" } });
}
