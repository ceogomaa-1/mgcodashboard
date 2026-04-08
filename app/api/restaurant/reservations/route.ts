import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

// GET: list reservations for current client (optionally filter by date)
export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { data: clientRow } = await supabase
      .from('clients')
      .select('id')
      .eq('owner_email', user.email)
      .limit(1)
      .maybeSingle();

    if (!clientRow) return NextResponse.json({ error: 'Client not found' }, { status: 404 });

    const date = req.nextUrl.searchParams.get('date');
    let query = supabase
      .from('restaurant_reservations')
      .select('*')
      .eq('client_id', clientRow.id)
      .order('reservation_date', { ascending: true })
      .order('reservation_time', { ascending: true });

    if (date) query = query.eq('reservation_date', date);

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json({ reservations: data });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// POST: create a new reservation
export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { data: clientRow } = await supabase
      .from('clients')
      .select('id')
      .eq('owner_email', user.email)
      .limit(1)
      .maybeSingle();

    if (!clientRow) return NextResponse.json({ error: 'Client not found' }, { status: 404 });

    const body = await req.json();
    const { customer_name, party_size, reservation_date, reservation_time, phone, special_requests } = body;

    if (!customer_name || !party_size || !reservation_date || !reservation_time) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('restaurant_reservations')
      .insert({
        client_id: clientRow.id,
        customer_name,
        party_size: Number(party_size),
        reservation_date,
        reservation_time,
        phone: phone || null,
        special_requests: special_requests || null,
        status: 'confirmed',
      })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ reservation: data }, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// PATCH: update reservation status (confirmed / cancelled / no_show)
export async function PATCH(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { id, status } = body;

    if (!id || !status) return NextResponse.json({ error: 'Missing id or status' }, { status: 400 });
    if (!['confirmed', 'cancelled', 'no_show'].includes(status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('restaurant_reservations')
      .update({ status })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ reservation: data });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
