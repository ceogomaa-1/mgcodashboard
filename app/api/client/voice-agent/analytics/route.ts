import { NextResponse } from "next/server";
import { requireClientFeature } from "@/lib/client-controls-server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

type Conversation = {
  start_time_unix_secs?: number | null;
  call_duration_secs?: number | null;
  call_successful?: "success" | "failure" | "unknown" | string | null;
  direction?: "inbound" | "outbound" | string | null;
  rating?: number | null;
};

export async function GET() {
  const auth = await requireClientFeature("voice");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  // Load assignment. Degrade gracefully if the columns aren't migrated yet.
  const { data: integ } = await supabaseAdmin
    .from("integrations")
    .select("elevenlabs_agent_id, elevenlabs_agent_name, elevenlabs_connected")
    .eq("client_id", auth.client.id)
    .maybeSingle();

  const agentId = integ?.elevenlabs_agent_id || null;
  if (!integ?.elevenlabs_connected || !agentId) {
    return NextResponse.json({ connected: false }, { status: 200 });
  }

  const agent = { id: agentId, name: integ.elevenlabs_agent_name || "Voice Agent" };

  const apiKey = process.env.ELEVENLABS_API_KEY;
  const endUnix = Math.floor(Date.now() / 1000);
  const startUnix = endUnix - 30 * 24 * 60 * 60;
  const range = { startUnix, endUnix };

  if (!apiKey) {
    return NextResponse.json(
      { connected: true, agent, range, error: "Missing ELEVENLABS_API_KEY on the server." },
      { status: 200 }
    );
  }

  const conversations: Conversation[] = [];
  let cursor: string | undefined;

  try {
    for (let page = 0; page < 10; page++) {
      const url = new URL("https://api.elevenlabs.io/v1/convai/conversations");
      url.searchParams.set("agent_id", agentId);
      url.searchParams.set("page_size", "100");
      url.searchParams.set("call_start_after_unix", String(startUnix));
      if (cursor) url.searchParams.set("cursor", cursor);

      const r = await fetch(url.toString(), {
        headers: { "xi-api-key": apiKey },
        cache: "no-store",
      });

      if (!r.ok) {
        const details = await r.text();
        return NextResponse.json(
          {
            connected: true,
            agent,
            range,
            error: `ElevenLabs API error: ${r.status} ${details.slice(0, 200)}`,
          },
          { status: 200 }
        );
      }

      const json: {
        conversations?: Conversation[];
        has_more?: boolean;
        next_cursor?: string | null;
      } = await r.json();

      for (const c of json.conversations || []) conversations.push(c);

      if (!json.has_more || !json.next_cursor) break;
      cursor = json.next_cursor;
    }
  } catch (e: unknown) {
    return NextResponse.json(
      {
        connected: true,
        agent,
        range,
        error: e instanceof Error ? e.message : "Failed to reach ElevenLabs.",
      },
      { status: 200 }
    );
  }

  let successful = 0;
  let unsuccessful = 0;
  let unknown = 0;
  let totalDurationSec = 0;
  let inbound = 0;
  let outbound = 0;
  let ratingSum = 0;
  let ratingCount = 0;
  const byDay: Record<string, number> = {};

  for (const c of conversations) {
    const outcome = (c.call_successful || "unknown").toString().toLowerCase();
    if (outcome === "success") successful += 1;
    else if (outcome === "failure") unsuccessful += 1;
    else unknown += 1;

    const dur = typeof c.call_duration_secs === "number" ? c.call_duration_secs : 0;
    totalDurationSec += dur;

    const dir = (c.direction || "").toString().toLowerCase();
    if (dir === "inbound") inbound += 1;
    else if (dir === "outbound") outbound += 1;

    if (typeof c.rating === "number" && Number.isFinite(c.rating)) {
      ratingSum += c.rating;
      ratingCount += 1;
    }

    if (typeof c.start_time_unix_secs === "number" && c.start_time_unix_secs > 0) {
      const day = new Date(c.start_time_unix_secs * 1000).toISOString().slice(0, 10);
      byDay[day] = (byDay[day] || 0) + 1;
    }
  }

  const totalConversations = conversations.length;
  const successDenom = successful + unsuccessful;

  return NextResponse.json(
    {
      connected: true,
      agent,
      range,
      totals: {
        totalConversations,
        successful,
        unsuccessful,
        unknown,
        successRatePct: successDenom ? Math.round((successful / successDenom) * 100) : 0,
        totalMinutes: Math.round(totalDurationSec / 60),
        avgDurationSec: totalConversations ? Math.round(totalDurationSec / totalConversations) : 0,
        avgRating: ratingCount ? Math.round((ratingSum / ratingCount) * 10) / 10 : null,
        inbound,
        outbound,
      },
      byDay,
    },
    { status: 200 }
  );
}
