import { validateDocument, type EditorDocument, type EditorPatch } from "./schema";

const key = (patch: EditorPatch) => patch.page + "\n" + patch.selector;
const equal = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  return Object.keys(x).length === Object.keys(y).length && Object.keys(x).every(k => equal(x[k], y[k]));
};

// Merge edits, not repository versions. Unchanged draft fields must never undo
// somebody else's newer changes. Arrays (inserted blocks) remain atomic.
export function mergeEditorDocuments(base: EditorDocument, live: EditorDocument, draft: EditorDocument): EditorDocument {
  const maps = [base, live, draft].map(doc => new Map(doc.patches.map(p => [key(p), p])));
  function merge(b: unknown, l: unknown, d: unknown, path: string): unknown {
    if (equal(d, b)) return l;
    if (equal(l, b) || equal(l, d)) return d;
    if (l && d && typeof l === "object" && typeof d === "object" && !Array.isArray(l) && !Array.isArray(d)) {
      const before = (b || {}) as Record<string, unknown>, latest = l as Record<string, unknown>, edited = d as Record<string, unknown>;
      const result: Record<string, unknown> = {};
      for (const field of new Set([...Object.keys(before), ...Object.keys(latest), ...Object.keys(edited)])) {
        const value = merge(before[field], latest[field], edited[field], path + " · " + field);
        if (value !== undefined) result[field] = value;
      }
      return result;
    }
    throw new Error(`Two edits changed the same setting (${path}). Your draft is safe. Use “Review latest website with this draft” to review and publish your version.`);
  }
  const patches: EditorPatch[] = [];
  for (const id of new Set(maps.flatMap(map => [...map.keys()]))) {
    const patch = merge(maps[0].get(id), maps[1].get(id), maps[2].get(id), (maps[2].get(id) || maps[1].get(id))?.page || "/");
    if (patch) patches.push(patch as EditorPatch);
  }
  return validateDocument({ version: 1, patches });
}

export function changedEditorPatches(live: EditorDocument, next: EditorDocument) {
  const previous = new Map(live.patches.map(p => [key(p), p]));
  return next.patches.filter(p => !equal(previous.get(key(p)), p));
}
