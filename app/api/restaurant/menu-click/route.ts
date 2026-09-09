import { requireClientFeature } from "@/lib/client-controls-server";
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

// POST: track a menu link click
export async function POST(req: NextRequest) {
  const access = await requireClientFeature("smart_menu");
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

    await supabase.from('restaurant_menu_clicks').insert({ client_id: clientRow.id });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// GET: return total click count + clicks in the last 30 days grouped by day
export async function GET() {
  const access = await requireClientFeature("smart_menu");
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

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const { data, error } = await supabase
      .from('restaurant_menu_clicks')
      .select('clicked_at')
      .eq('client_id', clientRow.id)
      .gte('clicked_at', thirtyDaysAgo.toISOString())
      .order('clicked_at', { ascending: true });

    if (error) throw error;

    // Group by date (YYYY-MM-DD)
    const byDay: Record<string, number> = {};
    for (const row of data ?? []) {
      const day = row.clicked_at.slice(0, 10);
      byDay[day] = (byDay[day] || 0) + 1;
    }

    return NextResponse.json({
      total: data?.length ?? 0,
      byDay,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
