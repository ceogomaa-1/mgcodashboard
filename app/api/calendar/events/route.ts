import { requireTechOps } from "@/lib/auth/access";
import { requireClientFeature } from "@/lib/client-controls-server";
// app/api/calendar/events/route.ts
import { NextResponse } from "next/server";
import { google } from "googleapis";
import type { VEvent } from "node-ical";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type OutEvent = {
  id: string;
  summary: string;
  start: string;
  end?: string;
  location?: string;
};

// node-ical types some VEVENT fields (summary/location) as string | { val, params }.
function icalStr(v: unknown): string {
  if (typeof v === "string") return v;
  if (v && typeof v === "object" && "val" in v) {
    return String((v as { val: unknown }).val ?? "");
  }
  return "";
}

// Read the SAME public calendar the embed iframe uses, via its iCal feed.
// No OAuth required — works for clients connected by embed URL only.
async function fetchPublicICal(
  calendarId: string,
  winStart: Date,
  winEnd: Date
): Promise<{ events?: OutEvent[]; warning?: string }> {
  const feedUrl = `https://calendar.google.com/calendar/ical/${encodeURIComponent(
    calendarId
  )}/public/basic.ics`;

  const r = await fetch(feedUrl, { cache: "no-store" });
  if (r.status === 404) {
    return {
      events: [],
      warning: "Calendar is private; connect via OAuth or make it public.",
    };
  }
  if (!r.ok) {
    return { events: [], warning: `Could not load calendar feed (${r.status}).` };
  }

  const icsText = await r.text();
  const mod = await import("node-ical");
  const maybeDefault = (mod as unknown as { default?: typeof mod }).default;
  const ical = maybeDefault ?? mod;
  const data = await ical.async.parseICS(icsText);
  const out: OutEvent[] = [];

  for (const k in data) {
    const ev = data[k] as VEvent;
    if (!ev || ev.type !== "VEVENT") continue;

    if (ev.rrule) {
      const durMs =
        (ev.end?.getTime?.() ?? 0) - (ev.start?.getTime?.() ?? 0);
      for (const d of ev.rrule.between(winStart, winEnd, true)) {
        out.push({
          id: `${ev.uid}-${d.toISOString()}`,
          summary: icalStr(ev.summary) || "(No title)",
          start: d.toISOString(),
          end: new Date(d.getTime() + (durMs > 0 ? durMs : 0)).toISOString(),
          location: icalStr(ev.location),
        });
      }
    } else if (ev.start && ev.start >= winStart && ev.start <= winEnd) {
      out.push({
        id: String(ev.uid),
        summary: icalStr(ev.summary) || "(No title)",
        start: new Date(ev.start).toISOString(),
        end: ev.end ? new Date(ev.end).toISOString() : undefined,
        location: icalStr(ev.location),
      });
    }
  }

  out.sort((a, b) => +new Date(a.start) - +new Date(b.start));
  return { events: out };
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const clientId = searchParams.get("clientId");
    const staff = await requireTechOps();
    if (!staff.ok) {
      const access = await requireClientFeature("calendar");
      if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
      if (clientId !== access.client.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const start = searchParams.get("start");
    const end = searchParams.get("end");

    if (!clientId || !start || !end) {
      return NextResponse.json(
        { error: "Missing clientId/start/end" },
        { status: 400 }
      );
    }

    const winStart = new Date(start);
    const winEnd = new Date(end);

    const { data: integ, error: iErr } = await supabaseAdmin
      .from("integrations")
      .select(
        "google_calendar_connected,google_calendar_id,google_access_token,google_refresh_token"
      )
      .eq("client_id", clientId)
      .maybeSingle();

    if (iErr) return NextResponse.json({ error: iErr.message }, { status: 500 });
    if (!integ) return NextResponse.json({ error: "Integration not found" }, { status: 404 });

    if (!integ.google_calendar_connected) {
      return NextResponse.json({ events: [], warning: "Calendar not connected" });
    }

    const calendarId = integ.google_calendar_id || "primary";

    // ── Path 1: OAuth (correct when a refresh token is present) ──
    if (integ.google_refresh_token) {
      const clientIdEnv = process.env.GOOGLE_CLIENT_ID;
      const clientSecretEnv = process.env.GOOGLE_CLIENT_SECRET;

      if (clientIdEnv && clientSecretEnv) {
        const oauth2Client = new google.auth.OAuth2(clientIdEnv, clientSecretEnv);
        oauth2Client.setCredentials({
          access_token: integ.google_access_token || undefined,
          refresh_token: integ.google_refresh_token || undefined,
        });
        const calendar = google.calendar({ version: "v3", auth: oauth2Client });

        try {
          const resp = await calendar.events.list({
            calendarId,
            timeMin: start,
            timeMax: end,
            singleEvents: true,
            orderBy: "startTime",
            maxResults: 2500,
          });

          const events: OutEvent[] = (resp.data.items || []).map((ev) => ({
            id: String(ev.id),
            summary: ev.summary || "(No title)",
            start: String(ev.start?.dateTime || ev.start?.date),
            end: ev.end?.dateTime || ev.end?.date || undefined,
            location: ev.location || "",
          }));

          return NextResponse.json({ events, calendarId });
        } catch (e: any) {
          const msg = String(e?.message || e);
          // Token revoked/expired → fall through to the public iCal feed.
          if (!msg.includes("invalid_grant")) {
            // Non-auth error: still try the public feed before giving up.
          }
          const fallback = await fetchPublicICal(calendarId, winStart, winEnd);
          if (fallback.events && fallback.events.length) {
            return NextResponse.json({ events: fallback.events, calendarId });
          }
          return NextResponse.json({
            events: fallback.events ?? [],
            calendarId,
            warning:
              fallback.warning ||
              "Google token expired/revoked. Reconnect Google Calendar.",
          });
        }
      }
      // Missing OAuth env → fall through to public feed.
    }

    // ── Path 2: public iCal feed (embed-only clients, no refresh token) ──
    const fallback = await fetchPublicICal(calendarId, winStart, winEnd);
    return NextResponse.json({
      events: fallback.events ?? [],
      calendarId,
      ...(fallback.warning ? { warning: fallback.warning } : {}),
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: String(e?.message || e) },
      { status: 500 }
    );
  }
}
