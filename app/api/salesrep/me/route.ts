import { NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient } from '@supabase/supabase-js';

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(url, key, { auth: { persistSession: false } });
}

// GET — return the current sales rep record (creates one if it doesn't exist)
export async function GET() {
  try {
    const supabase = await createServerClient();
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = adminClient();
    let { data: rep } = await db
      .from('sales_reps')
      .select('*')
      .eq('email', user.email)
      .maybeSingle();

    // Auto-create record on first login
    if (!rep) {
      const { data: newRep, error: insertErr } = await db
        .from('sales_reps')
        .insert({
          email: user.email,
          full_name: user.user_metadata?.full_name || null,
          commission_rate: 10,
          monthly_goal: 5000,
          status: 'active',
        })
        .select()
        .single();

      if (insertErr) return NextResponse.json({ error: insertErr.message }, { status: 500 });
      rep = newRep;
    }

    return NextResponse.json(rep);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
