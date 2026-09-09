import { NextResponse } from "next/server";
import { requireClientFeature } from "@/lib/client-controls-server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

type VisitRow = {
  visited_at: string;
  referrer: string | null;
  device: string | null;
  session_id: string | null;
  visitor_hash: string | null;
};

function normalizeReferrer(ref: string | null): string {
  if (!ref) return "(direct)";
  try {
    const host = new URL(ref).hostname.replace(/^www\./, "");
    return host || "(direct)";
  } catch {
    return "(direct)";
  }
}

export async function GET() {
  const auth = await requireClientFeature("smart_menu");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabaseAdmin
    .from("restaurant_site_visits")
    .select("visited_at,referrer,device,session_id,visitor_hash")
    .eq("client_id", auth.client.id)
    .gte("visited_at", since)
    .order("visited_at", { ascending: true })
    .limit(50000);

  if (error) {
    // Degrade gracefully (e.g. table not migrated yet) — return empty stats.
    return NextResponse.json(
      {
        total30d: 0,
        uniqueVisitors30d: 0,
        byDay: {},
        topReferrers: [],
        deviceSplit: { mobile: 0, desktop: 0, tablet: 0 },
      },
      { status: 200 }
    );
  }

  const rows = (data || []) as VisitRow[];

  const byDay: Record<string, number> = {};
  const refCounts: Record<string, number> = {};
  const deviceSplit = { mobile: 0, desktop: 0, tablet: 0 };
  const uniques = new Set<string>();

  for (const row of rows) {
    const day = row.visited_at.slice(0, 10);
    byDay[day] = (byDay[day] || 0) + 1;

    const source = normalizeReferrer(row.referrer);
    refCounts[source] = (refCounts[source] || 0) + 1;

    if (row.device === "mobile") deviceSplit.mobile += 1;
    else if (row.device === "tablet") deviceSplit.tablet += 1;
    else deviceSplit.desktop += 1;

    uniques.add(row.session_id || row.visitor_hash || `${row.visited_at}`);
  }

  const topReferrers = Object.entries(refCounts)
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  return NextResponse.json(
    {
      total30d: rows.length,
      uniqueVisitors30d: uniques.size,
      byDay,
      topReferrers,
      deviceSplit,
    },
    { status: 200 }
  );
}
