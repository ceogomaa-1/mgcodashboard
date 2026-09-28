import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { requireClientFeature } from "@/lib/client-controls-server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { BUCKET, ensureJarvisAttachmentsBucket, safeFileName } from "@/lib/jarvis/storage";

export async function POST(req: Request) {
  const auth = await requireClientFeature("rue");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  try {
    const body = await req.json();
    if (typeof body.name !== "string" || !body.name || !Number.isFinite(body.size) || body.size <= 0 || body.size > 25 * 1024 * 1024) {
      return NextResponse.json({ error: "Each attachment must be between 1 byte and 25 MB." }, { status: 400 });
    }
    await ensureJarvisAttachmentsBucket();
    const path = `${auth.client.id}/uploads/${randomUUID()}-${safeFileName(body.name)}`;
    const { data, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUploadUrl(path);
    if (error) throw error;
    return NextResponse.json({ path, token: data.token });
  } catch { return NextResponse.json({ error: "Could not prepare the upload. Please retry." }, { status: 500 }); }
}
