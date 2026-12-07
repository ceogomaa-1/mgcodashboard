import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { requireTechOps } from "@/lib/auth/access";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { REPORT_BUCKET, REPORT_SIZE_LIMIT, reportMimeType } from "@/lib/client-report-files";
import { ensureReportBucket } from "@/lib/client-report-storage";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTechOps();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id: clientId } = await params;
  if (!clientId) return NextResponse.json({ error: "Missing client id." }, { status: 400 });

  const { data, error } = await supabaseAdmin
    .from("client_reports")
    .select("id,client_id,file_name,mime_type,size_bytes,created_at")
    .eq("client_id", clientId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ reports: data || [] }, { status: 200 });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTechOps();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id: clientId } = await params;
  if (!clientId) return NextResponse.json({ error: "Missing client id." }, { status: 400 });

  const formData = await req.formData();
  const files = formData.getAll("files");
  const validFiles = files.filter((file): file is File => file instanceof File);

  if (!validFiles.length) {
    return NextResponse.json({ error: "At least one file is required." }, { status: 400 });
  }

  const uploads = validFiles.map(file => ({ file, mime: reportMimeType(file.name, file.type) }));
  for (const { file, mime } of uploads) {
    if (!mime || file.size < 1 || file.size > REPORT_SIZE_LIMIT) {
      return NextResponse.json({ error: `Choose a nonempty CSV, PDF or supported image up to 25 MB: ${file.name}` }, { status: 400 });
    }
  }
  const bucketError = await ensureReportBucket();
  if (bucketError) return NextResponse.json({ error: "File storage is temporarily unavailable." }, { status: 503 });
  const bucket = supabaseAdmin.storage.from(REPORT_BUCKET);
  const inserts = [];
  for (const { file, mime } of uploads) {
    const name = file.name.replace(/[^a-zA-Z0-9._-]+/g, "-");
    const path = `${clientId}/${randomUUID()}-${name}`;
    const upload = await bucket.upload(path, await file.arrayBuffer(), { contentType: mime!, upsert: false });
    if (upload.error) {
      if (inserts.length) await bucket.remove(inserts.map(row => row.file_path));
      return NextResponse.json({ error: upload.error.message }, { status: 500 });
    }
    inserts.push({ client_id: clientId, file_path: path, file_name: file.name,
      mime_type: mime, size_bytes: file.size, uploaded_by_user_id: auth.auth.userId });
  }

  const { data, error } = await supabaseAdmin
    .from("client_reports")
    .insert(inserts)
    .select("id,client_id,file_name,mime_type,size_bytes,created_at");

  if (error) {
    // Only discard objects if Postgres explicitly rejected the insert. An
    // interrupted response can arrive after a successful commit.
    if (/^[0-9A-Z]{5}$/.test(error.code)) await bucket.remove(inserts.map(row => row.file_path));
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, reports: data || [] }, { status: 200 });
}
