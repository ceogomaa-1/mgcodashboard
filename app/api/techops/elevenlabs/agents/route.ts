import { NextResponse } from "next/server";
import { requireTechOps } from "@/lib/auth/access";

export const dynamic = "force-dynamic";

type ElevenAgent = {
  agent_id: string;
  name: string;
  last_call_time_unix_secs?: number | null;
};

export async function GET() {
  const auth = await requireTechOps();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Missing ELEVENLABS_API_KEY on the server." },
      { status: 500 }
    );
  }

  const agents: ElevenAgent[] = [];
  let cursor: string | undefined;

  try {
    for (let page = 0; page < 10; page++) {
      const url = new URL("https://api.elevenlabs.io/v1/convai/agents");
      url.searchParams.set("page_size", "100");
      if (cursor) url.searchParams.set("cursor", cursor);

      const r = await fetch(url.toString(), {
        headers: { "xi-api-key": apiKey },
        cache: "no-store",
      });

      if (!r.ok) {
        const details = await r.text();
        return NextResponse.json(
          { error: `ElevenLabs API error: ${r.status}`, details: details.slice(0, 500) },
          { status: 502 }
        );
      }

      const json: {
        agents?: Array<{ agent_id: string; name?: string; last_call_time_unix_secs?: number | null }>;
        has_more?: boolean;
        next_cursor?: string | null;
      } = await r.json();

      for (const a of json.agents || []) {
        agents.push({
          agent_id: a.agent_id,
          name: a.name || "(unnamed agent)",
          last_call_time_unix_secs: a.last_call_time_unix_secs ?? null,
        });
      }

      if (!json.has_more || !json.next_cursor) break;
      cursor = json.next_cursor;
      if (agents.length >= 500) break;
    }
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to reach ElevenLabs." },
      { status: 502 }
    );
  }

  agents.sort((a, b) => a.name.localeCompare(b.name));
  return NextResponse.json({ agents }, { status: 200 });
}
