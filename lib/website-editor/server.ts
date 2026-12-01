import { createHash } from "node:crypto";
import { getBranchHeadSha, getFile, getTree, fromBase64, toBase64, commitFiles } from "@/lib/github/api";
import { EDITOR_BRIDGE } from "./bridge";
import { EMPTY_DOCUMENT, validateDocument } from "./schema";

export type EditorConnection = { github_repo: string; github_branch: string; website_url: string; vercel_project_id: string; vercel_team_id: string | null };
export const CONTENT_PATH = "public/mgco-content.json";
export const EDITOR_BRIDGE_SRC = `/mgco-editor.js?v=${createHash("sha256").update(EDITOR_BRIDGE).digest("hex").slice(0, 12)}`;
const bridgeScriptPattern = /src=(['"])\/mgco-editor\.js(?:\?[^'\"]*)?\1/;
export function versionEditorBridgeScript(source: string) {
  return source.replace(bridgeScriptPattern, `src="${EDITOR_BRIDGE_SRC}"`);
}
export async function readEditor(connection: EditorConnection) {
  const head = await getBranchHeadSha(connection.github_repo, connection.github_branch);
  const [content, bridge, tree] = await Promise.all([
    getFile(connection.github_repo, CONTENT_PATH, head), getFile(connection.github_repo, "public/mgco-editor.js", head), getTree(connection.github_repo, head),
  ]);
  return { pages: editorPages(tree.map(e => e.path)), head, installed: !!bridge, document: content ? validateDocument(JSON.parse(fromBase64(content.contentBase64))) : EMPTY_DOCUMENT };
}
export async function installEditor(connection: EditorConnection) {
  const current = await readEditor(connection);
  const repo = connection.github_repo;
  const tree = await getTree(repo, current.head);
  const entry = ["index.html", "app/layout.tsx", "app/layout.jsx", "src/app/layout.tsx", "src/app/layout.jsx", "pages/_document.tsx", "pages/_document.jsx"].find(path => tree.some(e => e.path === path));
  if (!entry) throw new Error("This website needs a custom editor connection. Your team can enable it for this framework.");
  const file = await getFile(repo, entry, current.head);
  if (!file) throw new Error("Website entry point is unavailable.");
  const original = fromBase64(file.contentBase64);
  const files = [{ path: "public/mgco-editor.js", contentBase64: toBase64(EDITOR_BRIDGE) }];
  if (!bridgeScriptPattern.test(original)) {
    if (!original.includes("</body>")) throw new Error("Your team needs to connect this website layout before visual editing can start.");
    const script = entry.endsWith(".html") ? `<script defer src="${EDITOR_BRIDGE_SRC}"></script>` : `<script defer src="${EDITOR_BRIDGE_SRC}" />`;
    files.push({ path: entry, contentBase64: toBase64(original.replace("</body>", script + "\n</body>")) });
  } else {
    const updated = versionEditorBridgeScript(original);
    if (updated !== original) files.push({ path: entry, contentBase64: toBase64(updated) });
  }
  if (!tree.some(e => e.path === CONTENT_PATH)) files.push({ path: CONTENT_PATH, contentBase64: toBase64(JSON.stringify(EMPTY_DOCUMENT)) });
  const result = await commitFiles(repo, connection.github_branch, current.head, files, "Enable private MG&CO visual website editing");
  return { head: result.commitSha, document: current.document };
}

// Static file routes seed the picker; the running website adds concrete dynamic links.
export function editorPages(paths: string[]) {
  const routes = new Set<string>(['/']);
  for (const file of paths) {
    let route: string | undefined;
    const app = file.match(/^(?:src\/)?app\/(.*?)\/?page\.(?:tsx|jsx|js|ts)$/);
    const pages = file.match(/^(?:src\/)?pages\/(.+)\.(?:tsx|jsx|js|ts)$/);
    if (app) route = '/' + app[1].split('/').filter(p => p && !/^\(.*\)$/.test(p)).join('/');
    else if (pages && !pages[1].startsWith('_') && !pages[1].startsWith('api/')) route = '/' + pages[1].replace(/(?:^|\/)index$/, '');
    else if (/^(?:public\/)?[^.]+\.html$/.test(file)) route = '/' + file.replace(/^public\//,'').replace(/^index\.html$/,'');
    if (route !== undefined && !/[\[\]@]/.test(route) && !route.startsWith('/api/')) routes.add(route);
  }
  return [...routes].sort().map(path => ({path,label:path === '/' ? 'Home' : path.split('/').filter(Boolean).join(' / ').replace(/[-_]/g,' ')}));
}
