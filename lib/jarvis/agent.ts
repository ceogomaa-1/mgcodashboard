// lib/jarvis/agent.ts
// The Jarvis coding agent: a tool-calling loop against xAI's agentic coding model,
// with tools backed directly by the GitHub REST API (no clone, no disk). This is
// the piece that actually turns a client's plain-English request into a real commit.

import { getFile, getTree, putFile, toBase64, fromBase64, type GithubTreeEntry } from "@/lib/github/api";
import {
  isPathAllowed,
  isWritableFileType,
  isWritableImageFile,
  MAX_AGENT_STEPS,
  MAX_FILES_PER_REQUEST,
  MAX_FILE_BYTES,
  MAX_SEARCH_FILES_SCANNED,
} from "@/lib/jarvis/guardrails";

const XAI_API_BASE = "https://api.x.ai/v1";

export class AgentGuardrailError extends Error {}
export class AgentCannotCompleteError extends Error {}

export type AgentAttachment = { name: string; mimeType: string; size: number };
export type ResolveAttachment = (name: string) => Promise<{ contentBase64: string; mimeType: string } | null>;

export type RunCodingAgentInput = {
  repo: string;
  branch: string;
  clientMessage: string;
  isRestaurant: boolean;
  attachments: AgentAttachment[];
  resolveAttachment: ResolveAttachment;
};

export type RunCodingAgentResult = {
  filesChanged: string[];
  lastCommitSha: string;
  lastCommitUrl: string;
  summary: string;
  steps: number;
};

type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
type ChatMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
};

const TOOLS = [
  {
    type: "function",
    function: {
      name: "list_dir",
      description: "List files and subdirectories at a path in the repo. Use an empty string for the repo root.",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "Directory path, e.g. 'data' or '' for root." } },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "read_file",
      description: "Read the full text content of a file in the repo.",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "File path relative to repo root." } },
        required: ["path"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_repo",
      description:
        "Search for files whose path or content matches a query string. Use this to find where menu items, prices, or image references live before reading them.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Substring to search for (case-insensitive)." },
          extensions: {
            type: "array",
            items: { type: "string" },
            description: "Optional file extensions to restrict content search to, e.g. ['json','tsx'].",
          },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_file",
      description:
        "Create or update a text file with new full content (not a diff/patch — always pass the complete new file content). Commits immediately to the deploy branch.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string" },
          content: { type: "string", description: "The full new file content." },
          message: { type: "string", description: "Short commit message describing this specific file change." },
        },
        required: ["path", "content", "message"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_file_from_attachment",
      description:
        "Commit a client-uploaded image attachment into the repo at the given path (e.g. replacing a photo). Only use this for attachments listed in the client's attachment manifest.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "Destination path in the repo, e.g. 'public/images/patio.jpg'." },
          attachmentName: { type: "string", description: "Exact file name from the attachment manifest." },
          message: { type: "string" },
        },
        required: ["path", "attachmentName", "message"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "done",
      description: "Call this once all necessary commits have been made. Ends the session.",
      parameters: {
        type: "object",
        properties: {
          summary: { type: "string", description: "Human-readable summary of what changed, for the client." },
          filesChanged: { type: "array", items: { type: "string" } },
        },
        required: ["summary"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "cannot_complete",
      description:
        "Call this instead of write_file if the request is unclear, impossible, or you cannot locate what needs to change after searching. Do not guess.",
      parameters: {
        type: "object",
        properties: { reason: { type: "string", description: "Plain-English explanation for the client." } },
        required: ["reason"],
      },
    },
  },
];

function buildSystemPrompt(input: RunCodingAgentInput) {
  const attachmentLines = input.attachments.length
    ? input.attachments.map((a) => `- ${a.name} (${a.mimeType}, ${a.size} bytes)`).join("\n")
    : "(no attachments)";

  return [
    "You are Jarvis's coding agent. You have direct write access to a client's live production website repository.",
    "There is no human review before your commits deploy — be precise, minimal, and conservative.",
    "",
    "Rules:",
    "- Only touch files necessary to satisfy the client's request.",
    "- Never touch package.json, lockfiles, vercel.json, next.config.*, .env files, tsconfig.json, middleware, or anything under .github/ or .git/ — these writes will be rejected.",
    "- write_file requires the COMPLETE new file content, not a diff.",
    "- Preserve the existing code style, structure, and formatting of any file you edit.",
    "- Explore first with list_dir / read_file / search_repo before writing anything.",
    "- If you cannot confidently find what to change, call cannot_complete with a clear reason instead of guessing.",
    "- When finished, call done with a concise, client-facing summary of exactly what changed.",
    "",
    input.isRestaurant
      ? "This is a restaurant client. Common requests: menu item prices, descriptions, hours, photos, promos. Menu data is often in a JSON/data file or directly in page components — search for the item name or price first."
      : "General website client. Common requests: text/copy changes, images, hours, contact info.",
    "",
    `Client's attachments (use write_file_from_attachment for images from this list, referencing them by exact name):\n${attachmentLines}`,
  ].join("\n");
}

export async function runCodingAgent(input: RunCodingAgentInput): Promise<RunCodingAgentResult> {
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) throw new Error("Missing XAI_API_KEY.");
  const model = process.env.XAI_JARVIS_AGENT_MODEL || "grok-code-fast-1";

  const { repo, branch } = input;
  const tree = await getTree(repo, branch);
  const filesChanged = new Set<string>();
  let lastCommitSha = "";
  let lastCommitUrl = "";

  function assertWritable(path: string) {
    if (!isPathAllowed(path)) {
      throw new AgentGuardrailError(`Path is not allowed: ${path}`);
    }
    if (!isWritableFileType(path)) {
      throw new AgentGuardrailError(`File type is not allowed for automated edits: ${path}`);
    }
    if (!filesChanged.has(path) && filesChanged.size >= MAX_FILES_PER_REQUEST) {
      throw new AgentGuardrailError(`Too many files changed in one request (max ${MAX_FILES_PER_REQUEST}).`);
    }
  }

  async function toolListDir(args: { path?: string }) {
    const path = (args.path || "").replace(/^\/+|\/+$/g, "");
    const prefix = path ? `${path}/` : "";
    const seen = new Map<string, "dir" | "file">();
    for (const entry of tree) {
      if (!entry.path.startsWith(prefix)) continue;
      const rest = entry.path.slice(prefix.length);
      if (!rest) continue;
      const [first, ...more] = rest.split("/");
      seen.set(first, more.length > 0 ? "dir" : entry.type === "tree" ? "dir" : "file");
    }
    return { path: path || "/", entries: Array.from(seen.entries()).map(([name, type]) => ({ name, type })) };
  }

  async function toolReadFile(args: { path: string }) {
    const file = await getFile(repo, args.path, branch);
    if (!file) return { error: `File not found: ${args.path}` };
    if (file.size > MAX_FILE_BYTES) return { error: `File too large to read: ${args.path}` };
    return { path: args.path, content: fromBase64(file.contentBase64) };
  }

  async function toolSearchRepo(args: { query: string; extensions?: string[] }) {
    const query = args.query.toLowerCase();
    const extFilter = args.extensions?.map((e) => e.toLowerCase().replace(/^\./, ""));
    const blobs = tree.filter((entry: GithubTreeEntry) => entry.type === "blob");

    const pathMatches = blobs
      .filter((entry) => entry.path.toLowerCase().includes(query))
      .filter((entry) => !extFilter || extFilter.some((ext) => entry.path.toLowerCase().endsWith(`.${ext}`)))
      .slice(0, 20)
      .map((entry) => ({ path: entry.path, matchedOn: "path" as const }));

    if (pathMatches.length > 0) return { matches: pathMatches };

    const candidates = blobs
      .filter((entry) => (extFilter ? extFilter.some((ext) => entry.path.toLowerCase().endsWith(`.${ext}`)) : true))
      .filter((entry) => (entry.size || 0) < MAX_FILE_BYTES)
      .slice(0, MAX_SEARCH_FILES_SCANNED);

    const contentMatches: Array<{ path: string; matchedOn: "content"; snippet: string }> = [];
    for (const entry of candidates) {
      const file = await getFile(repo, entry.path, branch).catch(() => null);
      if (!file) continue;
      const text = fromBase64(file.contentBase64);
      const lowerText = text.toLowerCase();
      const idx = lowerText.indexOf(query);
      if (idx === -1) continue;
      const snippet = text.slice(Math.max(0, idx - 60), idx + query.length + 60).replace(/\n/g, " ");
      contentMatches.push({ path: entry.path, matchedOn: "content", snippet });
      if (contentMatches.length >= 10) break;
    }

    return { matches: contentMatches };
  }

  async function toolWriteFile(args: { path: string; content: string; message: string }) {
    assertWritable(args.path);
    const bytes = Buffer.byteLength(args.content, "utf-8");
    if (bytes > MAX_FILE_BYTES) throw new AgentGuardrailError(`File too large: ${args.path}`);

    const existing = await getFile(repo, args.path, branch);
    const commit = await putFile(repo, args.path, {
      contentBase64: toBase64(args.content),
      message: `${args.message}\n\nRequested via Jarvis: "${input.clientMessage.slice(0, 200)}"`,
      branch,
      sha: existing?.sha,
    });

    filesChanged.add(args.path);
    lastCommitSha = commit.commitSha;
    lastCommitUrl = commit.commitUrl;
    return { ok: true, path: args.path, commitSha: commit.commitSha };
  }

  async function toolWriteFileFromAttachment(args: { path: string; attachmentName: string; message: string }) {
    assertWritable(args.path);
    if (!isWritableImageFile(args.path)) {
      throw new AgentGuardrailError(`write_file_from_attachment only supports raster image paths: ${args.path}`);
    }

    const manifestEntry = input.attachments.find((a) => a.name === args.attachmentName);
    if (!manifestEntry) throw new AgentGuardrailError(`Attachment not in manifest: ${args.attachmentName}`);

    const resolved = await input.resolveAttachment(args.attachmentName);
    if (!resolved) throw new AgentGuardrailError(`Could not load attachment: ${args.attachmentName}`);
    if (!resolved.mimeType.startsWith("image/")) {
      throw new AgentGuardrailError(`Attachment is not an image: ${args.attachmentName}`);
    }

    const bytes = Buffer.from(resolved.contentBase64, "base64").length;
    if (bytes > MAX_FILE_BYTES) throw new AgentGuardrailError(`Attachment too large: ${args.attachmentName}`);

    const existing = await getFile(repo, args.path, branch);
    const commit = await putFile(repo, args.path, {
      contentBase64: resolved.contentBase64,
      message: `${args.message}\n\nRequested via Jarvis: "${input.clientMessage.slice(0, 200)}"`,
      branch,
      sha: existing?.sha,
    });

    filesChanged.add(args.path);
    lastCommitSha = commit.commitSha;
    lastCommitUrl = commit.commitUrl;
    return { ok: true, path: args.path, commitSha: commit.commitSha };
  }

  const messages: ChatMessage[] = [
    { role: "system", content: buildSystemPrompt(input) },
    { role: "user", content: input.clientMessage },
  ];

  for (let step = 0; step < MAX_AGENT_STEPS; step++) {
    const res = await fetch(`${XAI_API_BASE}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages, tools: TOOLS, tool_choice: "auto" }),
    });

    const json = (await res.json().catch(() => ({}))) as {
      choices?: Array<{ message?: ChatMessage }>;
      error?: { message?: string };
    };
    if (!res.ok) throw new Error(json.error?.message || `xAI agent call failed (${res.status})`);

    const assistantMessage = json.choices?.[0]?.message;
    if (!assistantMessage) throw new Error("xAI agent returned no message.");

    messages.push(assistantMessage);

    const toolCalls = assistantMessage.tool_calls || [];
    if (toolCalls.length === 0) {
      // Model replied without calling a tool — nudge it back toward finishing via a tool call.
      messages.push({
        role: "user",
        content: "Please continue using the available tools, and call done or cannot_complete when finished.",
      });
      continue;
    }

    for (const call of toolCalls) {
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(call.function.arguments || "{}");
      } catch {
        args = {};
      }

      if (call.function.name === "done") {
        const summary = String(args.summary || "Changes committed.");
        if (filesChanged.size === 0) {
          throw new AgentGuardrailError("Agent called done without committing any changes.");
        }
        return { filesChanged: Array.from(filesChanged), lastCommitSha, lastCommitUrl, summary, steps: step + 1 };
      }

      if (call.function.name === "cannot_complete") {
        throw new AgentCannotCompleteError(String(args.reason || "Jarvis could not complete this request."));
      }

      let result: unknown;
      try {
        switch (call.function.name) {
          case "list_dir":
            result = await toolListDir(args as { path?: string });
            break;
          case "read_file":
            result = await toolReadFile(args as { path: string });
            break;
          case "search_repo":
            result = await toolSearchRepo(args as { query: string; extensions?: string[] });
            break;
          case "write_file":
            result = await toolWriteFile(args as { path: string; content: string; message: string });
            break;
          case "write_file_from_attachment":
            result = await toolWriteFileFromAttachment(
              args as { path: string; attachmentName: string; message: string }
            );
            break;
          default:
            result = { error: `Unknown tool: ${call.function.name}` };
        }
      } catch (error) {
        if (error instanceof AgentGuardrailError) {
          result = { error: error.message };
        } else {
          throw error;
        }
      }

      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
    }
  }

  throw new Error(`Agent exceeded ${MAX_AGENT_STEPS} steps without finishing.`);
}
