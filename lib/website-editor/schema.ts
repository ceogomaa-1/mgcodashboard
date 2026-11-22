export type EditorBlock = { id: string; kind: "section" | "text" | "button" | "image" | "video"; text: string; url?: string };
export type EditorPatch = {
  selector: string; tag: string; originalText: string; page: string;
  text?: string; href?: string; src?: string; backgroundSrc?: string; alt?: string; hidden?: boolean;
  style?: Partial<Record<"color" | "backgroundColor" | "fontSize" | "borderRadius" | "padding" | "textAlign", string>>;
  blocks?: EditorBlock[];
};
export type EditorDocument = { version: 1; patches: EditorPatch[] };
export const EMPTY_DOCUMENT: EditorDocument = { version: 1, patches: [] };
export function editorUrl(value: string, media = false): boolean {
  if (!value || value.length > 2048 || /[\u0000-\u0020\\]/.test(value)) return false;
  if (/^\/(?!\/)/.test(value) || (!media && /^#[\w-]*$/.test(value))) return true;
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password; } catch { return false; }
}
export function validateDocument(input: unknown): EditorDocument {
  if (!input || typeof input !== "object" || (input as EditorDocument).version !== 1 || !Array.isArray((input as EditorDocument).patches)) throw new Error("Invalid editing document.");
  const value = input as EditorDocument;
  if (value.patches.length > 300 || JSON.stringify(value).length > 500_000) throw new Error("This editing session is too large. Publish in smaller groups.");
  const keys = new Set<string>();
  const patches = value.patches.map(p => {
    if (!p || typeof p.selector !== "string" || p.selector.length > 1800 || !/^body(?: > [a-z][a-z0-9-]*(?::nth-of-type\([1-9]\d*\))?)*$/.test(p.selector)) throw new Error("Invalid element selection.");
    if (!/^(?:div|span|p|h[1-6]|a|button|img|video|section|article|main|header|footer|nav|ul|ol|li|strong|em|small|label|figure|figcaption|blockquote)$/.test(p.tag)) throw new Error("That element cannot be edited.");
    if (typeof p.page !== "string" || !/^\/(?!\/)/.test(p.page) || /[?#\\]/.test(p.page) || p.page.length > 1024) throw new Error("Invalid page.");
    if (typeof p.originalText !== "string" || p.originalText.length > 2000) throw new Error("Invalid element fingerprint.");
    const key = p.page + p.selector; if (keys.has(key)) throw new Error("Duplicate element selection."); keys.add(key);
    const clean: EditorPatch = { selector: p.selector, tag: p.tag, originalText: p.originalText, page: p.page };
    for (const field of ["text", "alt"] as const) if (p[field] !== undefined) {
      if (typeof p[field] !== "string" || p[field]!.length > 10000) throw new Error("Text is too long."); clean[field] = p[field];
    }
    for (const field of ["href", "src", "backgroundSrc"] as const) if (p[field] !== undefined) {
      if (typeof p[field] !== "string" || !editorUrl(p[field]!, field !== "href")) throw new Error("Use a secure URL or a website-relative path.");
      if (field === "src" && !["img", "video"].includes(p.tag)) throw new Error("Select an image or video first.");
      if (field === "href" && p.tag !== "a") throw new Error("Select a link first.");
      clean[field] = p[field];
    }
    if (p.hidden !== undefined) { if (typeof p.hidden !== "boolean") throw new Error("Invalid visibility."); clean.hidden = p.hidden; }
    if (p.style) {
      clean.style = {};
      for (const [key, val] of Object.entries(p.style)) {
        const valid = typeof val === "string" && (key === "color" || key === "backgroundColor" ? /^#[a-fA-F0-9]{6}$/.test(val) : key === "textAlign" ? /^(left|center|right)$/.test(val) : ["fontSize", "borderRadius", "padding"].includes(key) && /^(0|[1-9]\d{0,2})px$/.test(val));
        if (!valid) throw new Error("Invalid appearance setting.");
        clean.style[key as keyof typeof clean.style] = val;
      }
    }
    if (p.blocks) {
      if (!Array.isArray(p.blocks) || p.blocks.length > 30) throw new Error("Too many inserted blocks.");
      const ids = new Set<string>();
      clean.blocks = p.blocks.map(b => {
        if (!b || !/^[a-zA-Z0-9-]{1,64}$/.test(b.id) || ids.has(b.id) || !["section", "text", "button", "image", "video"].includes(b.kind) || typeof b.text !== "string" || b.text.length > 10000) throw new Error("Invalid inserted block.");
        ids.add(b.id);
        if (b.url !== undefined && (typeof b.url !== "string" || !editorUrl(b.url, b.kind !== "button"))) throw new Error("Invalid block URL.");
        if (["image", "video", "button"].includes(b.kind) && !b.url) throw new Error("Add a destination or media URL first.");
        return { id: b.id, kind: b.kind, text: b.text, ...(b.url ? { url: b.url } : {}) };
      });
    }
    return clean;
  });
  return { version: 1, patches };
}
