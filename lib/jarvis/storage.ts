// lib/jarvis/storage.ts
// Supabase Storage helpers for Jarvis chat attachments, following the same
// on-demand-bucket pattern as app/api/techops/clients/[id]/weekly-analysis/route.ts.

import { randomUUID } from "crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const BUCKET = "jarvis-attachments";
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;

export function safeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "-");
}

export async function ensureJarvisAttachmentsBucket() {
  const { data: buckets, error: listErr } = await supabaseAdmin.storage.listBuckets();
  if (listErr) throw new Error(listErr.message);

  const exists = (buckets || []).some((bucket) => bucket.name === BUCKET);
  if (exists) {
    const { error } = await supabaseAdmin.storage.updateBucket(BUCKET, {
      public: false, fileSizeLimit: MAX_FILE_SIZE_BYTES,
      allowedMimeTypes: ["image/*", "video/mp4", "video/webm", "video/quicktime", "application/pdf", "application/json", "text/plain", "text/csv", "text/markdown"],
    });
    if (error) throw new Error(error.message);
    return;
  }

  const { error: createErr } = await supabaseAdmin.storage.createBucket(BUCKET, {
    public: false,
    fileSizeLimit: `${MAX_FILE_SIZE_BYTES}`,
    allowedMimeTypes: ["image/*", "video/mp4", "video/webm", "video/quicktime", "application/pdf", "application/json", "text/plain", "text/csv", "text/markdown"],
  });

  if (createErr && !/already exists/i.test(createErr.message) && !/duplicate/i.test(createErr.message)) {
    throw new Error(createErr.message);
  }
}

export async function uploadJarvisAttachment(
  clientId: string,
  requestId: string,
  file: File
): Promise<{ storagePath: string }> {
  await ensureJarvisAttachmentsBucket();

  const storagePath = `${clientId}/${requestId}/${randomUUID()}-${safeFileName(file.name || "attachment")}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(storagePath, buffer, { contentType: file.type || "application/octet-stream", upsert: false });

  if (error) throw new Error(error.message);
  return { storagePath };
}

export async function downloadJarvisAttachmentBase64(
  storagePath: string
): Promise<{ contentBase64: string; mimeType: string } | null> {
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(storagePath);
  if (error || !data) return null;

  const buffer = Buffer.from(await data.arrayBuffer());
  return { contentBase64: buffer.toString("base64"), mimeType: data.type || "application/octet-stream" };
}
