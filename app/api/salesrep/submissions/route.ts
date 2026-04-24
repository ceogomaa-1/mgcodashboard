import { NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient } from '@supabase/supabase-js';

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(url, key, { auth: { persistSession: false } });
}

// GET — return submissions for the authenticated sales rep
export async function GET() {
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
      .eq('sales_rep_email', user.email)
      .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(data || []);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// POST — create a new submission
export async function POST(req: Request) {
  try {
    const supabase = await createServerClient();
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();

    // Required fields
    const required = ['business_name', 'owner_name', 'owner_email', 'phone', 'industry'];
    for (const field of required) {
      if (!body[field]?.trim()) {
        return NextResponse.json({ error: `Missing required field: ${field}` }, { status: 400 });
      }
    }

    const db = adminClient();

    // Look up the sales rep record
    const { data: rep } = await db
      .from('sales_reps')
      .select('id, full_name')
      .eq('email', user.email)
      .maybeSingle();

    const { data, error } = await db
      .from('onboarding_submissions')
      .insert({
        sales_rep_id: rep?.id || null,
        sales_rep_email: user.email,
        sales_rep_name: rep?.full_name || null,
        business_name: body.business_name.trim(),
        owner_name: body.owner_name.trim(),
        owner_email: body.owner_email.trim(),
        phone: body.phone.trim(),
        industry: body.industry,
        website: body.website?.trim() || null,
        address: body.address?.trim() || null,
        city: body.city?.trim() || null,
        state: body.state?.trim() || null,
        zip_code: body.zip_code?.trim() || null,
        business_hours: body.business_hours || null,
        monthly_call_volume: body.monthly_call_volume || null,
        current_setup: body.current_setup || null,
        pain_points: body.pain_points?.trim() || null,
        services_interested: body.services_interested || [],
        monthly_budget: body.monthly_budget || null,
        contract_length: body.contract_length || null,
        referral_source: body.referral_source || null,
        notes: body.notes?.trim() || null,
        signature_data_url: body.signature_data_url || null,
        proposal_signed_at: body.proposal_signed_at || null,
        status: 'pending',
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(data, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
