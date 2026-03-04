import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireRealEstateClient } from "@/lib/listings/realEstate";

const BUCKET = "listing-uploads";
const N8N_WEBHOOK_URL =
  process.env.N8N_LISTING_WEBHOOK_URL ||
  "https://n8n.srv1426054.hstgr.cloud/webhook/mgco/listing-autopilot";

type FinalizeAsset = {
  path: string;
  file_type: "mls" | "photo";
};

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return "Unknown error";
}

function extractCaption(payload: unknown): string | null {
  const keys = new Set(["caption", "marketing_caption", "listing_caption", "social_caption"]);
  const queue: unknown[] = [payload];
  const visited = new Set<object>();

  while (queue.length) {
    const current = queue.shift();
    if (!current || typeof current !== "object") continue;
    if (visited.has(current as object)) continue;
    visited.add(current as object);

    if (Array.isArray(current)) {
      for (const item of current) queue.push(item);
      continue;
    }

    const record = current as Record<string, unknown>;
    for (const [key, value] of Object.entries(record)) {
      if (keys.has(key) && typeof value === "string" && value.trim()) return value.trim();
      if (value && typeof value === "object") queue.push(value);
    }
  }
  return null;
}

function basename(path: string) {
  const idx = path.lastIndexOf("/");
  return idx >= 0 ? path.slice(idx + 1) : path;
}

export async function POST(req: Request) {
  const guard = await requireRealEstateClient();
  if ("error" in guard) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = (await req.json()) as { listingId?: string; assets?: FinalizeAsset[] };
  const listingId = body?.listingId?.trim();
  const assets = Array.isArray(body?.assets) ? body.assets : [];

  if (!listingId) return NextResponse.json({ error: "Missing listingId." }, { status: 400 });
  if (!assets.length) return NextResponse.json({ error: "No assets provided." }, { status: 400 });

  const { data: listing, error: listingError } = await supabaseAdmin
    .from("listings")
    .select("id,client_id,status,created_at")
    .eq("id", listingId)
    .maybeSingle();

  if (listingError) return NextResponse.json({ error: listingError.message }, { status: 500 });
  if (!listing || listing.client_id !== guard.client.id) {
    return NextResponse.json({ error: "Listing not found." }, { status: 404 });
  }

  const { error: deleteExistingAssetsError } = await supabaseAdmin
    .from("listing_assets")
    .delete()
    .eq("listing_id", listingId);
  if (deleteExistingAssetsError) {
    return NextResponse.json({ error: deleteExistingAssetsError.message }, { status: 500 });
  }

  const { error: insertAssetsError } = await supabaseAdmin.from("listing_assets").insert(
    assets.map((asset) => ({
      listing_id: listingId,
      file_path: asset.path,
      file_type: asset.file_type,
    }))
  );

  if (insertAssetsError) {
    return NextResponse.json({ error: insertAssetsError.message }, { status: 500 });
  }

  const fileUrls = assets.map((asset) => {
    const { data } = supabaseAdmin.storage.from(BUCKET).getPublicUrl(asset.path);
    return { path: asset.path, type: asset.file_type, url: data.publicUrl };
  });
  const mlsPath = assets.find((a) => a.file_type === "mls")?.path;
  const photoPaths = assets.filter((a) => a.file_type === "photo").map((a) => a.path);

  const n8nPayload = new FormData();
  n8nPayload.append("listing_id", listingId);
  n8nPayload.append("client_id", guard.client.id);
  n8nPayload.append("mls_pdf_url", fileUrls.find((f) => f.type === "mls")?.url || "");
  n8nPayload.append("photo_urls", JSON.stringify(fileUrls.filter((f) => f.type === "photo").map((f) => f.url)));
  n8nPayload.append("files", JSON.stringify(fileUrls));

  if (mlsPath) {
    const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(mlsPath);
    if (error || !data) {
      return NextResponse.json({ error: error?.message || "Failed to download MLS file." }, { status: 500 });
    }
    n8nPayload.append("mls_pdf", data, basename(mlsPath));
  }

  for (const photoPath of photoPaths) {
    const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(photoPath);
    if (error || !data) continue;
    n8nPayload.append("photos", data, basename(photoPath));
  }

  let n8nResponse: unknown = null;
  let caption: string | null = null;

  try {
    const webhookRes = await fetch(N8N_WEBHOOK_URL, {
      method: "POST",
      body: n8nPayload,
      cache: "no-store",
    });

    const contentType = webhookRes.headers.get("content-type") || "";
    const textBody = await webhookRes.text();
    if (!textBody.trim()) {
      n8nResponse = null;
    } else if (contentType.includes("application/json")) {
      try {
        n8nResponse = JSON.parse(textBody);
      } catch {
        n8nResponse = { raw: textBody };
      }
    } else {
      n8nResponse = { raw: textBody };
    }

    if (!webhookRes.ok) {
      await supabaseAdmin
        .from("listings")
        .update({ status: "processing", n8n_response: n8nResponse })
        .eq("id", listingId);
      await supabaseAdmin.from("listing_logs").insert({
        listing_id: listingId,
        message: `n8n webhook failed with status ${webhookRes.status}`,
      });
      return NextResponse.json(
        { error: `n8n webhook failed (${webhookRes.status})`, listing_id: listingId },
        { status: 502 }
      );
    }

    caption = extractCaption(n8nResponse);
    await supabaseAdmin
      .from("listings")
      .update({
        status: "draft_ready",
        caption,
        n8n_response: n8nResponse,
      })
      .eq("id", listingId);
    await supabaseAdmin.from("listing_logs").insert({
      listing_id: listingId,
      message: "n8n webhook triggered successfully",
    });
  } catch (err: unknown) {
    const details = getErrorMessage(err);
    await supabaseAdmin.from("listings").update({ status: "processing" }).eq("id", listingId);
    await supabaseAdmin.from("listing_logs").insert({
      listing_id: listingId,
      message: `n8n webhook error: ${details}`,
    });
    return NextResponse.json(
      { error: "Assets uploaded but n8n webhook failed.", details, listing_id: listingId },
      { status: 502 }
    );
  }

  return NextResponse.json(
    {
      listing: {
        ...listing,
        status: "draft_ready",
        caption,
      },
      files: fileUrls,
      n8nResponse,
    },
    { status: 200 }
  );
}
