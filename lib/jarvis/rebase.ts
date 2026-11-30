import { getTree, getFile, createPreviewBranch, commitFiles } from "@/lib/github/api";

// A client may publish a manual edit while Rue verifies its preview. Rebuild
// that preview on the new production tree without overwriting either change.
export async function rebasePreview(repo:string, base:string, edited:string, latest:string, branch:string) {
  const [before, after, current] = await Promise.all([getTree(repo,base),getTree(repo,edited),getTree(repo,latest)]);
  const maps = [before,after,current].map(tree=>new Map(tree.filter(e=>e.type==='blob').map(e=>[e.path,e.sha])));
  const changed = [...new Set([...maps[0].keys(),...maps[1].keys()])].filter(path=>maps[0].get(path)!==maps[1].get(path));
  const conflicts = changed.filter(path=>maps[2].get(path)!==maps[0].get(path) && maps[2].get(path)!==maps[1].get(path));
  if(conflicts.length) throw new Error(`The same website files changed during verification: ${conflicts.join(', ')}. A fresh edit is required.`);
  const files = await Promise.all(changed.map(async path=>{
    if(!maps[1].has(path)) return {path,contentBase64:null};
    const file=await getFile(repo,path,edited);
    if(!file)throw new Error("Preview content is unavailable.");
    return {path,contentBase64:file.contentBase64};
  }));
  await createPreviewBranch(repo,branch,latest);
  return commitFiles(repo,branch,latest,files,"Rue: preserve newer client edits in verified preview");
}
