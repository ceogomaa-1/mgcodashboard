import { supabaseAdmin } from "@/lib/supabase/admin";
import { REPORT_BUCKET, REPORT_SIZE_LIMIT, reportMimeTypes } from "@/lib/client-report-files";

export async function ensureReportBucket() {
  const storage = supabaseAdmin.storage;
  const { data, error } = await storage.listBuckets();
  if (error) return error;
  const bucket = data.find(item => item.name === REPORT_BUCKET);
  if (!bucket) {
    const result = await storage.createBucket(REPORT_BUCKET, {
      public: false, fileSizeLimit: REPORT_SIZE_LIMIT, allowedMimeTypes: reportMimeTypes,
    });
    return result.error && !/already exists|duplicate/i.test(result.error.message) ? result.error : null;
  }
  // Older client-reports buckets allow PDFs and images only.
  if (bucket.allowed_mime_types && !bucket.allowed_mime_types.includes("text/csv")) {
    const result = await storage.updateBucket(REPORT_BUCKET, {
      public: false, fileSizeLimit: bucket.file_size_limit ?? REPORT_SIZE_LIMIT,
      allowedMimeTypes: [...bucket.allowed_mime_types, "text/csv"],
    });
    return result.error;
  }
  return null;
}
