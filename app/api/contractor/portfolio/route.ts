import { requireClientFeature } from "@/lib/client-controls-server";
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

async function getClientId(supabase: Awaited<ReturnType<typeof createClient>>, email: string) {
  const { data } = await supabase
    .from('clients')
    .select('id')
    .eq('owner_email', email)
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

export async function GET() {
  const access = await requireClientFeature("contractor_portfolio");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const clientId = await getClientId(supabase, user.email!);
    if (!clientId) return NextResponse.json({ error: 'Client not found' }, { status: 404 });

    const { data, error } = await supabase
      .from('contractor_portfolio')
      .select('*')
      .eq('client_id', clientId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return NextResponse.json({ entries: data });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const access = await requireClientFeature("contractor_portfolio");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const clientId = await getClientId(supabase, user.email!);
    if (!clientId) return NextResponse.json({ error: 'Client not found' }, { status: 404 });

    const body = await req.json();
    const { job_id, service_tags, location, before_photos, after_photos, completion_date } = body;

    const { data, error } = await supabase
      .from('contractor_portfolio')
      .insert({
        client_id: clientId,
        job_id: job_id || null,
        service_tags: service_tags || [],
        location: location || null,
        before_photos: before_photos || [],
        after_photos: after_photos || [],
        completion_date: completion_date || null,
        published: false,
      })
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json({ entry: data }, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
