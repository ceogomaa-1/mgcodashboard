import { requireClientFeature } from "@/lib/client-controls-server";
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

const VALID_STATUSES = ['lead', 'quoted', 'in_progress', 'job_done'] as const;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireClientFeature("contractor_jobs");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const { id } = await params;
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { data, error } = await supabase
      .from('contractor_jobs')
      .select('*')
      .eq('id', id)
      .single();

    if (error) throw error;
    return NextResponse.json({ job: data });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireClientFeature("contractor_jobs");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const { id } = await params;
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (body.status !== undefined) {
      if (!VALID_STATUSES.includes(body.status)) {
        return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
      }
      update.status = body.status;
    }
    if (body.customer_name !== undefined) update.customer_name = body.customer_name;
    if (body.customer_email !== undefined) update.customer_email = body.customer_email || null;
    if (body.customer_phone !== undefined) update.customer_phone = body.customer_phone || null;
    if (body.services_json !== undefined) update.services_json = body.services_json;
    if (body.quote_total !== undefined) update.quote_total = Number(body.quote_total) || 0;
    if (body.notes !== undefined) update.notes = body.notes || null;
    if (body.before_photos !== undefined) update.before_photos = body.before_photos;
    if (body.after_photos !== undefined) update.after_photos = body.after_photos;

    const { data, error } = await supabase
      .from('contractor_jobs')
      .update(update)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    // When job moves to job_done, create portfolio entry if not already exists
    if (body.status === 'job_done') {
      const { data: existing } = await supabaseAdmin
        .from('contractor_portfolio')
        .select('id')
        .eq('job_id', id)
        .maybeSingle();

      if (!existing) {
        const services: Array<{ name: string }> = Array.isArray(data.services_json) ? data.services_json : [];
        await supabaseAdmin.from('contractor_portfolio').insert({
          client_id: data.client_id,
          job_id: data.id,
          service_tags: services.map((s) => s.name).filter(Boolean),
          before_photos: data.before_photos || [],
          after_photos: data.after_photos || [],
          completion_date: new Date().toISOString().slice(0, 10),
          published: false,
        });
      }
    }

    return NextResponse.json({ job: data });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireClientFeature("contractor_jobs");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const { id } = await params;
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { error } = await supabase
      .from('contractor_jobs')
      .delete()
      .eq('id', id);

    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
