import { requireTechOps } from "@/lib/auth/access";
import { NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient } from '@supabase/supabase-js';

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(url, key, { auth: { persistSession: false } });
}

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

    const { data: member } = await db
      .from('techops_members')
      .select('*')
      .eq('email', user.email!.toLowerCase())
      .maybeSingle();

    const { count: clientsCount } = await db
      .from('clients')
      .select('*', { count: 'exact', head: true });

    const { count: totalSubmissions } = await db
      .from('onboarding_submissions')
      .select('*', { count: 'exact', head: true });

    const { count: convertedCount } = await db
      .from('onboarding_submissions')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'converted');

    return NextResponse.json({
      id: member?.id || null,
      email: user.email,
      full_name: member?.full_name || user.user_metadata?.full_name || user.email?.split('@')[0],
      role: member?.role || 'TechOps Engineer',
      status: member?.status || 'active',
      joined_at: member?.joined_at || member?.created_at || user.created_at,
      total_clients: clientsCount ?? 0,
      total_submissions: totalSubmissions ?? 0,
      converted_count: convertedCount ?? 0,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
