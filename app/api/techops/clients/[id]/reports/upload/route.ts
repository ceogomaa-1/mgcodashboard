import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requireTechOps } from "@/lib/auth/access";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { REPORT_BUCKET, REPORT_SIZE_LIMIT, reportMimeType } from "@/lib/client-report-files";
import { ensureReportBucket } from "@/lib/client-report-storage";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireTechOps();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { id: clientId } = await params;
  const body = await req.json().catch(() => null);
  if (!body || typeof body.name !== "string" || !body.name.trim() || body.name.length > 255 ||
      !Number.isSafeInteger(body.size) || body.size < 1 || body.size > REPORT_SIZE_LIMIT) {
    return NextResponse.json({ error: "Choose a nonempty file up to 25 MB." }, { status: 400 });
  }
  const mime = reportMimeType(body.name, typeof body.type === "string" ? body.type : "");
  if (!mime) return NextResponse.json({ error: "Unsupported report format." }, { status: 400 });

  const preparing = body.action === "prepare";
  const id = preparing ? randomUUID() : body.id;
  if ((!preparing && body.action !== "complete") || typeof id !== "string" ||
      !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "Invalid upload request." }, { status: 400 });
  }

  const path = `${clientId}/${auth.auth.userId}/${id}-${body.name.replace(/[^a-zA-Z0-9._-]+/g, "-")}`;
  const bucket = supabaseAdmin.storage.from(REPORT_BUCKET);
  if (preparing) {
    const client = await supabaseAdmin.from("clients").select("id").eq("id", clientId).maybeSingle();
    if (client.error) return NextResponse.json({ error: "Could not verify client." }, { status: 503 });
    if (!client.data) return NextResponse.json({ error: "Client not found." }, { status: 404 });
    const bucketError = await ensureReportBucket();
    if (bucketError) return NextResponse.json({ error: "File storage is temporarily unavailable." }, { status: 503 });
    const signed = await bucket.createSignedUploadUrl(path);
    if (signed.error) return NextResponse.json({ error: signed.error.message }, { status: 500 });
    return NextResponse.json({ id, path, token: signed.data.token });
  }

  // Publish only after Storage confirms the object in this client and operator's namespace.
  const object = await bucket.info(path);
  if (object.error) return NextResponse.json({ error: "Could not verify the uploaded file. Retry to finish sharing." }, { status: 409 });
  const size = object.data.size ?? object.data.metadata?.size;
  const type = object.data.contentType ?? object.data.metadata?.mimetype;
  if (size !== body.size || typeof type !== "string" || type.split(";")[0].trim().toLowerCase() !== mime) {
    return NextResponse.json({ error: "The stored file does not match the selected file." }, { status: 400 });
  }
  const report = await supabaseAdmin.from("client_reports").upsert({
    id, client_id: clientId, file_path: path, file_name: body.name, size_bytes: size,
    mime_type: mime, uploaded_by_user_id: auth.auth.userId,
  }, { onConflict: "id", ignoreDuplicates: true });
  if (report.error) return NextResponse.json({ error: "Could not publish the file. Retry to finish sharing." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
