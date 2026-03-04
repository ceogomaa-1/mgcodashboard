import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireRealEstateClient } from "@/lib/listings/realEstate";

export async function POST() {
  const guard = await requireRealEstateClient();
  if ("error" in guard) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const listingId = randomUUID();
  const { data: listing, error } = await supabaseAdmin
    .from("listings")
    .insert({
      id: listingId,
      client_id: guard.client.id,
      status: "processing",
    })
    .select("id,client_id,status,created_at")
    .single();

  if (error || !listing) {
    return NextResponse.json({ error: error?.message || "Failed to initialize listing." }, { status: 500 });
  }

  await supabaseAdmin.from("listing_logs").insert({
    listing_id: listingId,
    message: "Listing initialized for direct upload",
  });

  return NextResponse.json({ listing }, { status: 200 });
}
