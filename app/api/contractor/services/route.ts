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
  const access = await requireClientFeature("contractor_services");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const clientId = await getClientId(supabase, user.email!);
    if (!clientId) return NextResponse.json({ error: 'Client not found' }, { status: 404 });

    const { data, error } = await supabase
      .from('contractor_services')
      .select('*')
      .eq('client_id', clientId)
      .order('created_at', { ascending: true });

    if (error) throw error;
    return NextResponse.json({ services: data });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const access = await requireClientFeature("contractor_services");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const clientId = await getClientId(supabase, user.email!);
    if (!clientId) return NextResponse.json({ error: 'Client not found' }, { status: 404 });

    const body = await req.json();
    const { name, description, price, price_type } = body;
    if (!name) return NextResponse.json({ error: 'Service name is required' }, { status: 400 });

    const { data, error } = await supabase
      .from('contractor_services')
      .insert({
        client_id: clientId,
        name,
        description: description || null,
        price: Number(price) || 0,
        price_type: price_type === 'starting_from' ? 'starting_from' : 'flat',
      })
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json({ service: data }, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
