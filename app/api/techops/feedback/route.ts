import { NextResponse } from "next/server";
import { requireTechOps } from "@/lib/auth/access";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const BUCKET = "client-feedback";

type StoredAttachment = { name?: string; path?: string; size?: number; mime?: string | null };

// GET — all feedback, newest first, with fresh signed URLs for attachments.
export async function GET() {
  const auth = await requireTechOps();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { data, error } = await supabaseAdmin
    .from("client_feedback")
    .select(
      "id, client_id, business_name, industry, owner_email, message, attachments, status, techops_notes, created_at, updated_at"
    )
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const feedback = await Promise.all(
    (data || []).map(async (row) => {
      const raw = Array.isArray(row.attachments) ? (row.attachments as StoredAttachment[]) : [];
      const attachments = await Promise.all(
        raw.map(async (att) => {
          let url: string | null = null;
          if (att.path) {
            const signed = await supabaseAdmin.storage
              .from(BUCKET)
              .createSignedUrl(att.path, 60 * 60);
            url = signed.data?.signedUrl || null;
          }
          return { name: att.name || "attachment", url, mime: att.mime || null };
        })
      );
      return { ...row, attachments };
    })
  );

  return NextResponse.json({ feedback }, { status: 200 });
}

// PATCH — update status / techops_notes.
export async function PATCH(req: Request) {
  const auth = await requireTechOps();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  let body: { id?: string; status?: string; techops_notes?: string } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { id, status, techops_notes } = body;
  if (!id) return NextResponse.json({ error: "Missing feedback id" }, { status: 400 });

  const validStatuses = ["pending", "reviewing", "resolved"];
  if (status && !validStatuses.includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (status) update.status = status;
  if (typeof techops_notes !== "undefined") update.techops_notes = techops_notes;

  const { data, error } = await supabaseAdmin
    .from("client_feedback")
    .update(update)
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 200 });
}

// DELETE — permanently remove a client feedback request and its uploaded files.
export async function DELETE(req: Request) {
  const auth = await requireTechOps();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  let body: { id?: string } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.id) return NextResponse.json({ error: "Missing feedback id" }, { status: 400 });

  const { data: feedback, error: lookupError } = await supabaseAdmin
    .from("client_feedback")
    .select("id, attachments")
    .eq("id", body.id)
    .maybeSingle();

  if (lookupError) return NextResponse.json({ error: lookupError.message }, { status: 500 });
  if (!feedback) return NextResponse.json({ error: "Feedback request not found" }, { status: 404 });

  const { error: deleteError } = await supabaseAdmin
    .from("client_feedback")
    .delete()
    .eq("id", feedback.id);

  if (deleteError) return NextResponse.json({ error: deleteError.message }, { status: 500 });

  const paths = (Array.isArray(feedback.attachments) ? feedback.attachments as StoredAttachment[] : [])
    .map((attachment) => attachment.path)
    .filter((path): path is string => Boolean(path));

  let attachmentCleanupFailed = false;
  if (paths.length > 0) {
    const { error } = await supabaseAdmin.storage.from(BUCKET).remove(paths);
    attachmentCleanupFailed = Boolean(error);
  }

  return NextResponse.json({ deletedId: feedback.id, attachmentCleanupFailed }, { status: 200 });
}
