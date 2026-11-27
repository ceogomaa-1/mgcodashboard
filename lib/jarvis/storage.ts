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
  const bucket = supabaseAdmin.storage.from(BUCKET);
  const { data: metadata } = await bucket.info(storagePath);
  if (metadata?.size && metadata.size > 1024 * 1024) {
    const { data: signed, error: signError } = await bucket.createSignedUrl(storagePath, 300);
    if (signError || !signed?.signedUrl) return null;
    const totalSize = metadata.size;
    const signedUrl = signed.signedUrl;
    const chunkSize = 512 * 1024;
    const count = Math.ceil(totalSize / chunkSize);
    const chunks = new Array<Buffer>(count);
    let next = 0;
    async function worker() {
      while (next < count) {
        const index = next++;
        const start = index * chunkSize;
        const end = Math.min(totalSize - 1, start + chunkSize - 1);
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const response = await fetch(signedUrl, {
              headers: { Range: `bytes=${start}-${end}` }, cache: "no-store", signal: AbortSignal.timeout(45000),
            });
            if (response.status !== 206 || response.headers.get("content-range") !== `bytes ${start}-${end}/${totalSize}`)
              throw new Error("An uploaded photo or video could not be downloaded completely.");
            const chunk = Buffer.from(await response.arrayBuffer());
            if (chunk.length !== end - start + 1) throw new Error("An uploaded photo or video was incomplete.");
            chunks[index] = chunk;
            break;
          } catch (error) {
            if (attempt === 2) throw error;
          }
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, count) }, worker));
    const buffer = Buffer.concat(chunks);
    if (buffer.length !== totalSize) throw new Error("An uploaded photo or video was incomplete.");
    return { contentBase64: buffer.toString("base64"), mimeType: metadata.contentType || "application/octet-stream" };
  }
  const { data, error } = await bucket.download(storagePath);
  if (error || !data) return null;

  const buffer = Buffer.from(await data.arrayBuffer());
  return { contentBase64: buffer.toString("base64"), mimeType: data.type || "application/octet-stream" };
}
