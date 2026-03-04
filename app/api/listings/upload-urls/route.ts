import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireRealEstateClient } from "@/lib/listings/realEstate";

const BUCKET = "listing-uploads";

type UploadFileInput = {
  id: string;
  role: "mls" | "photo";
  name: string;
  mimeType?: string;
};

function safeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "-");
}

export async function POST(req: Request) {
  const guard = await requireRealEstateClient();
  if ("error" in guard) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = (await req.json()) as { listingId?: string; files?: UploadFileInput[] };
  const listingId = body?.listingId?.trim();
  const files = Array.isArray(body?.files) ? body.files : [];

  if (!listingId) return NextResponse.json({ error: "Missing listingId." }, { status: 400 });
  if (!files.length) return NextResponse.json({ error: "No files provided." }, { status: 400 });
  if (files.filter((f) => f.role === "photo").length > 60) {
    return NextResponse.json({ error: "Too many photos. Maximum is 60 per listing." }, { status: 400 });
  }

  const { data: listing, error: listingError } = await supabaseAdmin
    .from("listings")
    .select("id,client_id")
    .eq("id", listingId)
    .maybeSingle();

  if (listingError) return NextResponse.json({ error: listingError.message }, { status: 500 });
  if (!listing || listing.client_id !== guard.client.id) {
    return NextResponse.json({ error: "Listing not found." }, { status: 404 });
  }

  const uploads: { id: string; role: "mls" | "photo"; path: string; token: string }[] = [];
  for (const file of files) {
    const extName = safeFileName(file.name || "file");
    const path = `${guard.client.id}/${listingId}/${file.role}-${file.id}-${extName}`;
    const { data, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUploadUrl(path);
    if (error || !data?.token) {
      return NextResponse.json({ error: error?.message || "Failed to create upload URL." }, { status: 500 });
    }
    uploads.push({ id: file.id, role: file.role, path, token: data.token });
  }

  return NextResponse.json({ uploads }, { status: 200 });
}
