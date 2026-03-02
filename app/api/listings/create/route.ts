import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireRealEstateClient } from "@/lib/listings/realEstate";
import { randomUUID } from "crypto";

const BUCKET = "listing-uploads";
const N8N_WEBHOOK_URL =
  process.env.N8N_LISTING_WEBHOOK_URL ||
  "https://n8n.srv1426054.hstgr.cloud/webhook/mgco/listing-autopilot";

function safeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "-");
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return "Unknown error";
}

async function uploadToStorage(path: string, file: File) {
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const { error } = await supabaseAdmin.storage.from(BUCKET).upload(path, buffer, {
    contentType: file.type || undefined,
    upsert: false,
  });

  if (error) throw new Error(error.message);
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

export async function POST(req: Request) {
  const guard = await requireRealEstateClient();
  if ("error" in guard) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const formData = await req.formData();
  const mlsFile = formData.get("mlsFile");
  const photosRaw = formData.getAll("photos");

  if (!(mlsFile instanceof File)) {
    return NextResponse.json({ error: "MLS file is required." }, { status: 400 });
  }

  const mlsName = mlsFile.name.toLowerCase();
  const isPdf = mlsName.endsWith(".pdf") || mlsFile.type === "application/pdf";
  const isCsv =
    mlsName.endsWith(".csv") ||
    mlsFile.type === "text/csv" ||
    mlsFile.type === "application/vnd.ms-excel";

  if (!isPdf && !isCsv) {
    return NextResponse.json({ error: "MLS file must be PDF or CSV." }, { status: 400 });
  }

  const photoFiles = photosRaw.filter((p): p is File => p instanceof File && p.type.startsWith("image/"));

  const listingId = randomUUID();

  const { data: listing, error: lErr } = await supabaseAdmin
    .from("listings")
    .insert({ id: listingId, client_id: guard.client.id, status: "uploaded" })
    .select("id,client_id,status,created_at")
    .single();

  if (lErr || !listing) {
    return NextResponse.json({ error: lErr?.message || "Failed to create listing." }, { status: 500 });
  }

  const basePath = `${guard.client.id}/${listingId}`;
  const uploadedPaths: { path: string; type: "mls" | "photo" }[] = [];

  try {
    const mlsPath = `${basePath}/mls-${Date.now()}-${safeFileName(mlsFile.name)}`;
    await uploadToStorage(mlsPath, mlsFile);
    uploadedPaths.push({ path: mlsPath, type: "mls" });

    for (const p of photoFiles) {
      const photoPath = `${basePath}/photo-${randomUUID()}-${safeFileName(p.name)}`;
      await uploadToStorage(photoPath, p);
      uploadedPaths.push({ path: photoPath, type: "photo" });
    }
  } catch (err: unknown) {
    await supabaseAdmin.from("listings").update({ status: "error" }).eq("id", listingId);
    return NextResponse.json({ error: getErrorMessage(err) || "Upload failed." }, { status: 500 });
  }

  if (uploadedPaths.length) {
    const { error: aErr } = await supabaseAdmin.from("listing_assets").insert(
      uploadedPaths.map((u) => ({
        listing_id: listingId,
        file_path: u.path,
        file_type: u.type,
      }))
    );

    if (aErr) {
      await supabaseAdmin.from("listings").update({ status: "error" }).eq("id", listingId);
      return NextResponse.json({ error: aErr.message }, { status: 500 });
    }
  }

  await supabaseAdmin.from("listing_logs").insert({
    listing_id: listingId,
    message: "Listing created and files uploaded",
  });

  const fileUrls = uploadedPaths.map((u) => {
    const { data } = supabaseAdmin.storage.from(BUCKET).getPublicUrl(u.path);
    return { path: u.path, type: u.type, url: data.publicUrl };
  });

  const mlsPdf = fileUrls.find((f) => f.type === "mls")?.url || null;
  const photoUrls = fileUrls.filter((f) => f.type === "photo").map((f) => f.url);

  const n8nPayload = new FormData();
  n8nPayload.append("listing_id", listingId);
  n8nPayload.append("client_id", guard.client.id);
  n8nPayload.append("mls_pdf_url", mlsPdf || "");
  n8nPayload.append("photo_urls", JSON.stringify(photoUrls));
  n8nPayload.append("files", JSON.stringify(fileUrls));
  n8nPayload.append("mls_pdf", mlsFile, mlsFile.name);
  for (const photo of photoFiles) {
    n8nPayload.append("photos", photo, photo.name);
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
        .update({
          status: "error",
          n8n_response: n8nResponse,
        })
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
        status: caption ? "draft_ready" : "processing",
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
    await supabaseAdmin
      .from("listings")
      .update({
        status: "error",
      })
      .eq("id", listingId);
    await supabaseAdmin.from("listing_logs").insert({
      listing_id: listingId,
      message: `n8n webhook error: ${details}`,
    });
    return NextResponse.json(
      {
        error: "Files uploaded but n8n webhook failed.",
        details,
        listing_id: listingId,
      },
      { status: 502 }
    );
  }

  return NextResponse.json(
    {
      listing: {
        ...listing,
        status: caption ? "draft_ready" : "processing",
        caption,
      },
      files: fileUrls,
      n8nPayload,
      n8nResponse,
    },
    { status: 200 }
  );
}
