export type EditorBlock = { id: string; kind: "section" | "text" | "button" | "image" | "video" | "component"; text: string; url?: string; html?: string; x?: number; y?: number };
export type EditorPatch = {
  selector: string; tag: string; originalText: string; page: string;
  text?: string; href?: string; src?: string; backgroundSrc?: string; alt?: string; hidden?: boolean;
  style?: Partial<Record<"color" | "backgroundColor" | "fontSize" | "borderRadius" | "padding" | "textAlign", string>>;
  blocks?: EditorBlock[];
  x?: number; y?: number;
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
    for (const axis of ["x", "y"] as const) if (p[axis] !== undefined) {
      if (!Number.isInteger(p[axis]) || Math.abs(p[axis]!) > 10000) throw new Error("Invalid element position.");
      clean[axis] = p[axis];
    }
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
        if (!b || !/^[a-zA-Z0-9-]{1,64}$/.test(b.id) || ids.has(b.id) || !["section", "text", "button", "image", "video", "component"].includes(b.kind) || typeof b.text !== "string" || b.text.length > 10000) throw new Error("Invalid inserted block.");
        ids.add(b.id);
        if (b.url !== undefined && (typeof b.url !== "string" || !editorUrl(b.url, b.kind !== "button"))) throw new Error("Invalid block URL.");
        if (["image", "video", "button"].includes(b.kind) && !b.url) throw new Error("Add a destination or media URL first.");
        for (const axis of ["x", "y"] as const) if (b[axis] !== undefined && (!Number.isInteger(b[axis]) || Math.abs(b[axis]!) > 10000)) throw new Error("Invalid block position.");
        if (b.kind === "component" && (typeof b.html !== "string" || b.html.length > 100000 || !safeComponentHtml(b.html))) throw new Error("Invalid copied component.");
        return { id: b.id, kind: b.kind, text: b.text, ...(b.url ? { url: b.url } : {}), ...(b.kind === "component" ? { html: b.html } : {}), ...(b.x !== undefined ? { x: b.x } : {}), ...(b.y !== undefined ? { y: b.y } : {}) };
      });
    }
    return clean;
  });
  return { version: 1, patches };
}
const componentTags = new Set("div span p h1 h2 h3 h4 h5 h6 a button img video section article main header footer nav ul ol li strong em small label figure figcaption blockquote picture source svg path circle rect line polyline polygon g br hr sup sub time details summary table thead tbody tr th td".split(" "));
const componentAttrs = new Set("class href src alt title role aria-label aria-hidden aria-expanded aria-current width height viewbox d fill stroke stroke-width cx cy r x y x1 x2 y1 y2 points controls poster type srcset sizes loading".split(" "));
// jsdom is used only by server-side document validation.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { JSDOM } = require("jsdom") as { JSDOM: new (html: string) => { window: { document: Document; close(): void } } };
const safeInlineStyle = (value: string) => value.length <= 4000 && value.split(";").every(part => !part.trim() || /^[a-z-]+\s*:\s*[a-zA-Z0-9\s#.,%()+\-/]*$/.test(part) && !/url\s*\(|expression\s*\(|var\s*\(/i.test(part));
export function safeComponentHtml(html: string): boolean {
  const dom = new JSDOM(`<body>${html}</body>`);
  try {
    const root = dom.window.document.body;
    if (root.children.length !== 1 || root.querySelectorAll("*").length > 300) return false;
    for (const el of root.querySelectorAll("*")) {
      if (!componentTags.has(el.tagName.toLowerCase())) return false;
      for (const attr of el.attributes) {
        const name = attr.name.toLowerCase();
        if (name === "style") { if (!safeInlineStyle(attr.value)) return false; continue; }
        if (!componentAttrs.has(name)) return false;
        if (["href", "src", "poster", "srcset"].includes(name) && !editorUrl(attr.value, name !== "href")) return false;
        if (attr.value.length > 4000) return false;
      }
    }
    return true;
  } finally { dom.window.close(); }
}
