// lib/jarvis/guardrails.ts
// Safety bounds for the Jarvis coding agent. There is no human review step before
// a commit deploys to production, so these carry the safety weight for that decision.

const PATH_DENYLIST_PATTERNS = [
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
  "ts",
  "tsx",
  "js",
  "jsx",
  "yml",
  "yaml",
]);

// SVG is intentionally excluded — it's executable XML, not a safe raster format.
const WRITABLE_IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "gif"]);

function extOf(path: string) {
  const clean = path.split("?")[0].split("#")[0];
  const idx = clean.lastIndexOf(".");
  return idx === -1 ? "" : clean.slice(idx + 1).toLowerCase();
}

export function isPathAllowed(path: string): boolean {
  const normalized = path.replace(/^\/+/, "");
  if (!normalized || normalized.includes("..")) return false;
  return !PATH_DENYLIST_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function isWritableTextFile(path: string): boolean {
  return WRITABLE_TEXT_EXTENSIONS.has(extOf(path));
}

export function isWritableImageFile(path: string): boolean {
  return WRITABLE_IMAGE_EXTENSIONS.has(extOf(path));
}

export function isWritableFileType(path: string): boolean {
  return isWritableTextFile(path) || isWritableImageFile(path);
}

export const MAX_FILES_PER_REQUEST = Number(process.env.JARVIS_MAX_FILES_PER_REQUEST || 5);
export const MAX_FILE_BYTES = Number(process.env.JARVIS_MAX_FILE_BYTES || 8 * 1024 * 1024);
export const MAX_AGENT_STEPS = Number(process.env.JARVIS_MAX_AGENT_STEPS || 12);
export const MAX_SEARCH_FILES_SCANNED = Number(process.env.JARVIS_MAX_SEARCH_FILES_SCANNED || 40);
