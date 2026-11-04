// lib/jarvis/guardrails.ts
// Safety bounds for the Jarvis coding agent. There is no human review step before
// a commit deploys to production, so these carry the safety weight for that decision.

const PATH_DENYLIST_PATTERNS = [
  /(^|\/)(api|auth|supabase|migrations|node_modules)\//i,
  /(^|\/)(proxy|instrumentation)\.(js|ts)$/i,
  /(^|\/)(server|secrets|credentials)(\.|\/)/i,
  /(^|\/)route\.[jt]s$/i,
  /(^|\/)mgco-editor\.js$/i,
  /(^|\/)package(-lock)?\.json$/i,
  /(^|\/)pnpm-lock\.ya?ml$/i,
  /(^|\/)yarn\.lock$/i,
  /(^|\/)bun\.lockb?$/i,
  /(^|\/)vercel\.json$/i,
  /(^|\/)next\.config\.(js|ts|mjs|cjs)$/i,
  /(^|\/)\.env(\..*)?$/i,
  /(^|\/)\.github\//i,
  /(^|\/)\.git\//i,
  /(^|\/)tsconfig(\..*)?\.json$/i,
  /(^|\/)middleware\.(js|ts)$/i,
];

// Allowlist, not denylist — unknown extensions are rejected by default.
const WRITABLE_TEXT_EXTENSIONS = new Set([
  "json",
  "md",
  "mdx",
  "txt",
  "csv",
  "html",
  "htm",
  "css",
  "scss",
  "sass",
  "less",
  "vue",
  "svelte",
  "astro",
  "ts",
  "tsx",
  "js",
  "jsx",
  "yml",
  "yaml",
]);

// SVG is intentionally excluded — it's executable XML, not a safe raster format.
const WRITABLE_IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "gif"]);
const MEDIA_TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", avif: "image/avif", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime" };
export function isWritableMediaFile(path: string) { return Boolean(MEDIA_TYPES[extOf(path)]); }
export function mediaTypeMatches(path: string, mime: string) { return MEDIA_TYPES[extOf(path)] === mime; }

function extOf(path: string) {
  const clean = path.split("?")[0].split("#")[0];
  const idx = clean.lastIndexOf(".");
  return idx === -1 ? "" : clean.slice(idx + 1).toLowerCase();
}

export function isPathAllowed(path: string): boolean {
  const normalized = path;
  if (!normalized || normalized.startsWith("/") || /[\\\\\x00-\x1f?#%:]/.test(normalized) || normalized.split("/").some(p => !p || p === "." || p === "..")) return false;
  return !PATH_DENYLIST_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function isWritableTextFile(path: string): boolean {
  return WRITABLE_TEXT_EXTENSIONS.has(extOf(path));
}

export function isWritableImageFile(path: string): boolean {
  return WRITABLE_IMAGE_EXTENSIONS.has(extOf(path));
}

export function isWritableFileType(path: string): boolean {
  return isWritableTextFile(path) || isWritableMediaFile(path);
}

export const MAX_FILES_PER_REQUEST = Math.min(120, Math.max(60, Number(process.env.JARVIS_MAX_FILES_PER_REQUEST) || 60));
export const MAX_FILE_BYTES = Number(process.env.JARVIS_MAX_FILE_BYTES || 8 * 1024 * 1024);
export const MAX_MEDIA_BYTES = 25 * 1024 * 1024;
export const MAX_AGENT_STEPS = Math.min(240, Math.max(120, Number(process.env.JARVIS_MAX_AGENT_STEPS) || 120));
export const MAX_SEARCH_FILES_SCANNED = Number(process.env.JARVIS_MAX_SEARCH_FILES_SCANNED || 40);
