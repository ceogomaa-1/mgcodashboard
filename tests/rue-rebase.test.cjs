const test=require('node:test'),assert=require('node:assert/strict'),loader=require('./load-ts.cjs');
test('Rue rebases only its changed files and preserves newer manual edits',async()=>{
 let committed;const trees={base:[{path:'page.tsx',type:'blob',sha:'old'},{path:'public/mgco-content.json',type:'blob',sha:'draft-old'}],edited:[{path:'page.tsx',type:'blob',sha:'new'},{path:'public/mgco-content.json',type:'blob',sha:'draft-old'}],latest:[{path:'page.tsx',type:'blob',sha:'old'},{path:'public/mgco-content.json',type:'blob',sha:'draft-new'}]};
 const api=loader({'@/lib/github/api':{getTree:async(r,sha)=>trees[sha],getFile:async()=>({contentBase64:'bmV3'}),createPreviewBranch:async()=>{},commitFiles:async(r,b,parent,files)=>{committed={parent,files};return {commitSha:'merged'}}}})('lib/jarvis/rebase.ts');
 await api.rebasePreview('repo','base','edited','latest','rue/new');assert.equal(committed.parent,'latest');assert.deepEqual(committed.files,[{path:'page.tsx',contentBase64:'bmV3'}]);
 trees.latest[0].sha='client-change';await assert.rejects(api.rebasePreview('repo','base','edited','latest','rue/new'),/same website files/);
});
