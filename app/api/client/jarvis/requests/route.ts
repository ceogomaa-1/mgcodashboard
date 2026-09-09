// app/api/client/jarvis/requests/route.ts
import { NextResponse } from "next/server";
import { requireClientFeature } from "@/lib/client-controls-server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const auth = await requireClientFeature("rue");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { data, error } = await supabaseAdmin
    .from("jarvis_change_requests")
    .select(
      "id,user_message,status,commit_sha,commit_url,files_changed,deployment_url,summary,error_message,created_at,completed_at"
    )
    .eq("client_id", auth.client.id)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ requests: data || [] }, { status: 200 });
}
