import { NextResponse, after } from "next/server";
import { randomUUID } from "crypto";
import { getClientByAuthEmail } from "@/lib/auth/access";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { uploadJarvisAttachment } from "@/lib/jarvis/storage";
import { processJarvisJob } from "@/lib/jarvis/process-job";
import { allowJarvisAutomationCall, hasActiveJarvisJob, underDailyJarvisLimit } from "@/lib/jarvis/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

const XAI_API_BASE = "https://api.x.ai/v1";
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;
const MAX_FILES = 8;

type ChatHistoryItem = {
  role: "user" | "assistant";
  content: string;
};

type UploadedAttachment = {
  name: string;
  mimeType: string;
  size: number;
  kind: "image" | "file";
  fileId?: string;
  dataUrl?: string;
};

type WebsiteConnection = {
  client_id: string;
  github_repo: string;
  github_branch: string;
  vercel_project_id: string;
  vercel_team_id: string | null;
  is_enabled: boolean;
};

function asString(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value : "";
}

function safeJsonArray(value: string): ChatHistoryItem[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const record = item as Record<string, unknown>;
        const role = record.role === "assistant" ? "assistant" : record.role === "user" ? "user" : null;
        const content = typeof record.content === "string" ? record.content.trim() : "";
        if (!role || !content) return null;
        return { role, content } satisfies ChatHistoryItem;
      })
      .filter((item): item is ChatHistoryItem => Boolean(item))
      .slice(-8);
  } catch {
    return [];
  }
}

function isAllowedFile(file: File) {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  if (type.startsWith("image/")) return true;
  if (type.startsWith("text/")) return true;
  return (
    type === "application/pdf" ||
    type === "application/json" ||
    type === "text/csv" ||
    name.endsWith(".pdf") ||
    name.endsWith(".csv") ||
    name.endsWith(".txt") ||
    name.endsWith(".md") ||
    name.endsWith(".json")
  );
}

async function getWebsiteConnection(clientId: string): Promise<WebsiteConnection | null> {
  const { data } = await supabaseAdmin
    .from("client_website_connections")
    .select("client_id,github_repo,github_branch,vercel_project_id,vercel_team_id,is_enabled")
    .eq("client_id", clientId)
    .maybeSingle();
  return (data as WebsiteConnection | null) || null;
}

async function uploadFileToXai(file: File, apiKey: string): Promise<string> {
  const form = new FormData();
  form.append("purpose", "assistants");
  form.append("expires_after", "86400");
  form.append("file", file, file.name || "attachment");

  const res = await fetch(`${XAI_API_BASE}/files`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
  });

  const json = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
  if (!res.ok || !json.id) {
    throw new Error(json.error?.message || `Failed to upload ${file.name} to xAI.`);
  }
  return json.id;
}

async function prepareAttachment(file: File, apiKey: string): Promise<UploadedAttachment> {
  if (!isAllowedFile(file)) {
    throw new Error(`Unsupported file type: ${file.name}. Use images, PDFs, CSVs, JSON, Markdown, or text files.`);
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(`File too large: ${file.name}. Max size is 25MB.`);
  }

  const mimeType = file.type || "application/octet-stream";

  if (mimeType.startsWith("image/")) {
    const bytes = Buffer.from(await file.arrayBuffer());
    return {
      name: file.name,
      mimeType,
      size: file.size,
      kind: "image",
      dataUrl: `data:${mimeType};base64,${bytes.toString("base64")}`,
    };
  }

  const fileId = await uploadFileToXai(file, apiKey);
  return {
    name: file.name,
    mimeType,
    size: file.size,
    kind: "file",
    fileId,
  };
}

function extractXaiText(value: unknown): string {
  if (!value || typeof value !== "object") return "";
  const record = value as Record<string, unknown>;
  if (typeof record.output_text === "string") return record.output_text.trim();

  const chunks: string[] = [];
  const output = Array.isArray(record.output) ? record.output : [];
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const content = (item as Record<string, unknown>).content;
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (!part || typeof part !== "object") continue;
      const partRecord = part as Record<string, unknown>;
      const text = partRecord.text;
      if (typeof text === "string") chunks.push(text);
    }
  }
  return chunks.join("\n").trim();
}

type AutomationOutcome = {
  status: "queued" | "not_connected" | "disabled" | "busy" | "rate_limited" | "not_requested";
  message: string;
  requestId?: string;
};

async function maybeQueueAutomation(
  clientId: string,
  message: string,
  files: File[]
): Promise<AutomationOutcome> {
  if (process.env.JARVIS_AUTOMATION_ENABLED === "false") {
    return { status: "disabled", message: "Website automation is temporarily paused." };
  }

  const connection = await getWebsiteConnection(clientId);
  if (!connection || !connection.is_enabled) {
    return {
      status: "not_connected",
      message: "This website isn't connected to Jarvis automation yet — the MG&CO team needs to finish that setup first.",
    };
  }

  if (await hasActiveJarvisJob(clientId)) {
    return {
      status: "busy",
      message: "Jarvis is still working on a previous request — check the Activity tab for status before sending another change.",
    };
  }

  if (!(await underDailyJarvisLimit(clientId)) || !allowJarvisAutomationCall(clientId)) {
    return { status: "rate_limited", message: "Too many change requests recently — please try again shortly." };
  }

  const requestId = randomUUID();
  const manifest: Array<{ name: string; mimeType: string; size: number; storagePath: string }> = [];

  for (const file of files) {
    const { storagePath } = await uploadJarvisAttachment(clientId, requestId, file);
    manifest.push({ name: file.name, mimeType: file.type || "application/octet-stream", size: file.size, storagePath });
  }

  const { error: insertErr } = await supabaseAdmin.from("jarvis_change_requests").insert({
    id: requestId,
    client_id: clientId,
    user_message: message,
    attachments: manifest,
    status: "queued",
  });

  if (insertErr) {
    return { status: "not_connected", message: `Could not queue this request: ${insertErr.message}` };
  }

  after(() => processJarvisJob(requestId).catch((error) => console.error("processJarvisJob failed", error)));

  return { status: "queued", message: "Queued — Jarvis is working on this now.", requestId };
}

export async function POST(req: Request) {
  const auth = await getClientByAuthEmail();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Missing XAI_API_KEY. Add it to the dashboard environment before enabling Jarvis." },
      { status: 500 }
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data." }, { status: 400 });
  }

  const message = asString(formData.get("message")).trim();
  if (!message) return NextResponse.json({ error: "Message is required." }, { status: 400 });

  const history = safeJsonArray(asString(formData.get("history")));
  const files = formData
    .getAll("files")
    .filter((file): file is File => file instanceof File && file.size > 0)
    .slice(0, MAX_FILES);

  let integration: {
    restaurant_menu_url?: string | null;
    google_calendar_connected?: boolean | null;
    retell_connected?: boolean | null;
  } | null = null;

  const { data: integrationRow } = await supabaseAdmin
    .from("integrations")
    .select("restaurant_menu_url,google_calendar_connected,retell_connected")
    .eq("client_id", auth.client.id)
    .maybeSingle();
  integration = integrationRow || null;

  let attachments: UploadedAttachment[];
  try {
    attachments = await Promise.all(files.map((file) => prepareAttachment(file, apiKey)));
  } catch (error) {
    const messageText = error instanceof Error ? error.message : "Failed to read attachments.";
    return NextResponse.json({ error: messageText }, { status: 400 });
  }

  const industry = auth.client.industry || "Unknown";
  const isRestaurant = industry.trim().toLowerCase() === "restaurant";
  const automationIntent = /change|update|replace|edit|menu|price|photo|image|hours|website|site|publish|deploy/i.test(
    message
  );

  const automation: AutomationOutcome = automationIntent
    ? await maybeQueueAutomation(auth.client.id, message, files)
    : { status: "not_requested", message: "No website change requested." };

  const content: Array<Record<string, unknown>> = [
    {
      type: "input_text",
      text: [
        `Client request: ${message}`,
        "",
        "Dashboard context:",
        `- Client: ${auth.client.business_name || "Unnamed client"}`,
        `- Industry: ${industry}`,
        `- Account status: ${auth.client.status || "unknown"}`,
        `- Restaurant smart menu URL: ${integration?.restaurant_menu_url || "not connected"}`,
        `- Voice agent connected: ${integration?.retell_connected ? "yes" : "no"}`,
        `- Calendar connected: ${integration?.google_calendar_connected ? "yes" : "no"}`,
        `- Website automation: ${automation.status} — ${automation.message}`,
        "",
        isRestaurant
          ? "Restaurant mode: prioritize menu price edits, item descriptions, photos, hours, offers, reservations, and smart-menu website copy."
          : "All-industry mode: help with website content, images, service pages, offers, and client-facing updates.",
      ].join("\n"),
    },
  ];

  for (const attachment of attachments) {
    if (attachment.kind === "image" && attachment.dataUrl) {
      content.push({
        type: "input_image",
        image_url: attachment.dataUrl,
      });
    } else if (attachment.fileId) {
      content.push({
        type: "input_file",
        file_id: attachment.fileId,
      });
    }
  }

  const input = [
    {
      role: "system",
      content:
        "You are Jarvis, MG&CO's client portal AI. Help clients request website changes clearly and safely. You can read their attachments and dashboard context. If the website automation status is 'queued', tell the client their change is being made now and to check the Activity tab for live status — do not claim it is already live. If status is 'not_connected', explain the website needs to be connected by the MG&CO team before Jarvis can make live edits, and offer to write up the exact change brief instead. If status is 'busy', tell them a previous request is still in progress. If status is 'rate_limited', tell them to try again shortly. Never claim you personally edited code or deployed anything — the automation pipeline does that separately and reports back its own status. For restaurant clients, be precise about menu items, prices, photos, hours, and smart-menu changes. Keep replies concise, confident, and action-oriented.",
    },
    ...history.map((item) => ({ role: item.role, content: item.content })),
    { role: "user", content },
  ];

  const res = await fetch(`${XAI_API_BASE}/responses`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.XAI_JARVIS_MODEL || "grok-4.3",
      input,
      tools: attachments.some((attachment) => attachment.kind === "file")
        ? [{ type: "code_interpreter" }]
        : undefined,
    }),
  });

  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const error = json.error as { message?: string } | undefined;
    return NextResponse.json(
      { error: error?.message || "xAI did not return a successful response." },
      { status: 502 }
    );
  }

  const reply = extractXaiText(json) || "I processed the request, but I did not receive a readable response.";

  return NextResponse.json(
    {
      ok: true,
      reply,
      automation,
      model: process.env.XAI_JARVIS_MODEL || "grok-4.3",
    },
    { status: 200 }
  );
}
