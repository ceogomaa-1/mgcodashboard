import { requireClientFeature } from "@/lib/client-controls-server";
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireClientFeature("contractor_portfolio");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const { id } = await params;
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const update: Record<string, unknown> = {};

    if (body.service_tags !== undefined) update.service_tags = body.service_tags;
    if (body.location !== undefined) update.location = body.location || null;
    if (body.before_photos !== undefined) update.before_photos = body.before_photos;
    if (body.after_photos !== undefined) update.after_photos = body.after_photos;
    if (body.completion_date !== undefined) update.completion_date = body.completion_date || null;
    if (body.published !== undefined) update.published = Boolean(body.published);

    const { data, error } = await supabase
      .from('contractor_portfolio')
      .update(update)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json({ entry: data });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireClientFeature("contractor_portfolio");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const { id } = await params;
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { error } = await supabase
      .from('contractor_portfolio')
      .delete()
      .eq('id', id);

    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
