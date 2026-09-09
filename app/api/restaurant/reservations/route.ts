import { requireClientFeature } from "@/lib/client-controls-server";
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

async function sendReservationSMS(
  phone: string,
  customerName: string,
  businessName: string,
  date: string,
  time: string,
  partySize: number,
) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_PHONE_NUMBER;
  if (!sid || !token || !from) return; // SMS not configured — skip silently

  const fmtTime = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const hour = h > 12 ? h - 12 : h === 0 ? 12 : h;
    return `${hour}:${String(m).padStart(2, '0')} ${ampm}`;
  };
  const fmtDate = (d: string) =>
    new Date(d + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  const body =
    `Hey ${customerName}! 🍽️ Your reservation at ${businessName} is confirmed for ${fmtDate(date)} at ${fmtTime(time)} for ${partySize} ${partySize === 1 ? 'guest' : 'guests'}. We can't wait to see you! — ${businessName}`;

  try {
    const twilio = (await import('twilio')).default;
    const client = twilio(sid, token);
    await client.messages.create({ body, from, to: phone });
    return { ok: true };
  } catch (err: any) {
    const msg = err?.message || String(err);
    console.error('[SMS] Failed to send reservation confirmation:', msg);
    return { ok: false, error: msg };
  }
}

// GET: list reservations for current client (optionally filter by date)
export async function GET(req: NextRequest) {
  const access = await requireClientFeature("reservations");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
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
  const access = await requireClientFeature("reservations");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { data: clientRow } = await supabase
      .from('clients')
      .select('id, business_name')
      .eq('owner_email', user.email)
      .limit(1)
      .maybeSingle();

    if (!clientRow) return NextResponse.json({ error: 'Client not found' }, { status: 404 });

    const body = await req.json();
    const { customer_name, party_size, reservation_date, reservation_time, phone, special_requests, desired_dish } = body;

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
        desired_dish: desired_dish || null,
        status: 'confirmed',
      })
      .select()
      .single();

    if (error) throw error;

    // Send SMS confirmation if phone is provided
    let smsResult: { ok: boolean; error?: string } | undefined;
    if (phone) {
      smsResult = await sendReservationSMS(
        phone,
        customer_name,
        clientRow.business_name || 'the restaurant',
        reservation_date,
        reservation_time,
        Number(party_size),
      );
    }

    return NextResponse.json({ reservation: data, sms: smsResult ?? null }, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// PATCH: update reservation — status only OR full edit
export async function PATCH(req: NextRequest) {
  const access = await requireClientFeature("reservations");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { id, status, customer_name, party_size, reservation_date, reservation_time, phone, special_requests, desired_dish } = body;

    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

    // Build update payload — supports both status-only and full edits
    const updatePayload: Record<string, unknown> = {};

    if (status !== undefined) {
      if (!['confirmed', 'cancelled', 'no_show'].includes(status)) {
        return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
      }
      updatePayload.status = status;
    }
    if (customer_name !== undefined) updatePayload.customer_name = customer_name;
    if (party_size !== undefined) updatePayload.party_size = Number(party_size);
    if (reservation_date !== undefined) updatePayload.reservation_date = reservation_date;
    if (reservation_time !== undefined) updatePayload.reservation_time = reservation_time;
    if (phone !== undefined) updatePayload.phone = phone || null;
    if (special_requests !== undefined) updatePayload.special_requests = special_requests || null;
    if (desired_dish !== undefined) updatePayload.desired_dish = desired_dish || null;

    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('restaurant_reservations')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ reservation: data });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// DELETE: permanently remove a reservation (client can only delete their own)
export async function DELETE(req: NextRequest) {
  const access = await requireClientFeature("reservations");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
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

    // accept id from JSON body or ?id= query param
    let id: string | null = req.nextUrl.searchParams.get('id');
    if (!id) {
      try { id = (await req.json())?.id ?? null; } catch { /* no body */ }
    }
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

    const { error } = await supabase
      .from('restaurant_reservations')
      .delete()
      .eq('id', id)
      .eq('client_id', clientRow.id); // hard scope to this client
    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
