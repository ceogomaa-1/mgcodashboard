import { requireClientFeature } from "@/lib/client-controls-server";
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

async function getClientRow(supabase: Awaited<ReturnType<typeof createClient>>, email: string) {
  const { data } = await supabase
    .from('clients')
    .select('id, business_name')
    .eq('owner_email', email)
    .limit(1)
    .maybeSingle();
  return data;
}

export async function GET() {
  const access = await requireClientFeature("contractor_jobs");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const clientRow = await getClientRow(supabase, user.email!);
    if (!clientRow) return NextResponse.json({ error: 'Client not found' }, { status: 404 });

    const { data, error } = await supabase
      .from('contractor_jobs')
      .select('*')
      .eq('client_id', clientRow.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return NextResponse.json({ jobs: data });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const access = await requireClientFeature("contractor_jobs");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const clientRow = await getClientRow(supabase, user.email!);
    if (!clientRow) return NextResponse.json({ error: 'Client not found' }, { status: 404 });

    const body = await req.json();
    const { customer_name, customer_email, customer_phone, services_json, quote_total, notes, before_photos } = body;

    if (!customer_name) return NextResponse.json({ error: 'Customer name is required' }, { status: 400 });

    const { data, error } = await supabase
      .from('contractor_jobs')
      .insert({
        client_id: clientRow.id,
        customer_name,
        customer_email: customer_email || null,
        customer_phone: customer_phone || null,
        services_json: services_json || [],
        quote_total: Number(quote_total) || 0,
        notes: notes || null,
        status: 'lead',
        before_photos: before_photos || [],
      })
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json({ job: data }, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
