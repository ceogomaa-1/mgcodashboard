import { requireTechOps } from "@/lib/auth/access";
import { NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient } from '@supabase/supabase-js';

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(url, key, { auth: { persistSession: false } });
}

// GET — return ALL onboarding submissions (TechOps read-only view)
export async function GET() {
  const staffAccess = await requireTechOps();
  if (!staffAccess.ok) return NextResponse.json({ error: staffAccess.error }, { status: staffAccess.status });
  try {
    const supabase = await createServerClient();
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = adminClient();
    const { data, error } = await db
      .from('onboarding_submissions')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(data || []);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// PATCH — update submission status / add techops notes
export async function PATCH(req: Request) {
  const staffAccess = await requireTechOps();
  if (!staffAccess.ok) return NextResponse.json({ error: staffAccess.error }, { status: staffAccess.status });
  try {
    const supabase = await createServerClient();
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { id, status, techops_notes } = body;

    if (!id) return NextResponse.json({ error: 'Missing submission id' }, { status: 400 });

    const validStatuses = ['pending', 'reviewing', 'approved', 'rejected', 'converted'];
    if (status && !validStatuses.includes(status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }

    const db = adminClient();
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (status) update.status = status;
    if (typeof techops_notes !== 'undefined') update.techops_notes = techops_notes;

    const { data, error } = await db
      .from('onboarding_submissions')
      .update(update)
      .eq('id', id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(data);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// DELETE — permanently remove an intake submission from TechOps, Sales, and reporting views.
export async function DELETE(req: Request) {
  const staffAccess = await requireTechOps();
  if (!staffAccess.ok) return NextResponse.json({ error: staffAccess.error }, { status: staffAccess.status });

  let body: { id?: string } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body.id) return NextResponse.json({ error: 'Missing submission id' }, { status: 400 });

  const { data, error } = await adminClient()
    .from('onboarding_submissions')
    .delete()
    .eq('id', body.id)
    .select('id')
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Submission not found' }, { status: 404 });

  return NextResponse.json({ deletedId: data.id }, { status: 200 });
}
