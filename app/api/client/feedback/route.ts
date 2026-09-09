import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { requireClientFeature } from "@/lib/client-controls-server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const BUCKET = "client-feedback";
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;
const ALLOWED_MIME = ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"];

function safeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "-");
}

function allowedFile(file: File) {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf")) return true;
  if (ALLOWED_MIME.includes(file.type)) return true;
  return file.type.startsWith("image/");
}

async function ensureBucket() {
  const { data: buckets, error: listErr } = await supabaseAdmin.storage.listBuckets();
  if (listErr) throw new Error(listErr.message);

  const exists = (buckets || []).some((bucket) => bucket.name === BUCKET);
  if (exists) return;

  const { error: createErr } = await supabaseAdmin.storage.createBucket(BUCKET, {
    public: false,
    fileSizeLimit: `${MAX_FILE_SIZE_BYTES}`,
    allowedMimeTypes: ALLOWED_MIME,
  });

  if (
    createErr &&
    !/already exists/i.test(createErr.message) &&
    !/duplicate/i.test(createErr.message)
  ) {
    throw new Error(createErr.message);
  }
}

type Attachment = { name: string; path: string; size: number; mime: string | null };

export async function POST(req: Request) {
  const auth = await requireClientFeature("support");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const client = auth.client;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data." }, { status: 400 });
  }

  const message = (formData.get("message") || "").toString().trim();
  if (!message) {
    return NextResponse.json({ error: "Message is required." }, { status: 400 });
  }

  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);

  const attachments: Attachment[] = [];

  if (files.length) {
    try {
      await ensureBucket();
    } catch (error: unknown) {
      const m = error instanceof Error ? error.message : "Failed to initialize storage.";
      return NextResponse.json({ error: m }, { status: 500 });
    }

    for (const file of files) {
      if (!allowedFile(file)) {
        return NextResponse.json(
          { error: `Unsupported file type: ${file.name}. Allowed: PDF or images.` },
          { status: 400 }
        );
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        return NextResponse.json(
          { error: `File too large: ${file.name}. Max is 25MB.` },
          { status: 400 }
        );
      }

      const path = `${client.id}/${Date.now()}-${randomUUID()}-${safeFileName(file.name)}`;
      const buffer = Buffer.from(await file.arrayBuffer());

      const { error: uploadErr } = await supabaseAdmin.storage.from(BUCKET).upload(path, buffer, {
        contentType: file.type || undefined,
        upsert: false,
      });
      if (uploadErr) {
        return NextResponse.json({ error: uploadErr.message }, { status: 500 });
      }

      attachments.push({
        name: file.name,
        path,
        size: file.size,
        mime: file.type || null,
      });
    }
  }

  const { data, error } = await supabaseAdmin
    .from("client_feedback")
    .insert({
      client_id: client.id,
      business_name: client.business_name,
      industry: client.industry,
      owner_email: client.owner_email,
      message,
      attachments,
    })
    .select("id")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true, id: data.id }, { status: 200 });
}

export async function GET() {
  const auth = await requireClientFeature("support");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { data, error } = await supabaseAdmin
    .from("client_feedback")
    .select("id, message, status, created_at, attachments")
    .eq("client_id", auth.client.id)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    // Degrade gracefully if not migrated yet.
    return NextResponse.json({ feedback: [] }, { status: 200 });
  }

  const feedback = (data || []).map((row) => ({
    id: row.id,
    message: row.message,
    status: row.status,
    created_at: row.created_at,
    attachment_count: Array.isArray(row.attachments) ? row.attachments.length : 0,
  }));

  return NextResponse.json({ feedback }, { status: 200 });
}
