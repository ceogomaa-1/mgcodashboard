import { NextResponse } from "next/server";
import { requireClientFeature } from "@/lib/client-controls-server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { REPORT_BUCKET } from "@/lib/client-report-files";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireClientFeature("reports");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { id } = await params;
  const { data, error } = await supabaseAdmin.from("client_reports")
    .select("file_path,file_name").eq("client_id", auth.client.id).eq("id", id).maybeSingle();
  if (error) return NextResponse.json({ error: "Could not load this file." }, { status: 500 });
  if (!data) return NextResponse.json({ error: "File not found." }, { status: 404 });
  const signed = await supabaseAdmin.storage.from(REPORT_BUCKET)
    .createSignedUrl(data.file_path, 60);
  if (signed.error) return NextResponse.json({ error: "Download temporarily unavailable." }, { status: 503 });
  const url = new URL(signed.data.signedUrl);
  url.searchParams.set("download", data.file_name);
  return NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } });
}
