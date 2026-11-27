const test = require('node:test');
const assert = require('node:assert/strict');
const {mergeEditorDocuments, changedEditorPatches} = require('./load-ts.cjs')()('lib/website-editor/merge.ts');
const p = {page:'/',selector:'body > h1:nth-of-type(1)',tag:'h1',originalText:'Hello',text:'Welcome',style:{color:'#ffffff'}};
const doc = (...patches) => ({version:1,patches});
test('unrelated website versions preserve a draft unchanged',()=>assert.deepEqual(mergeEditorDocuments(doc(),doc(),doc(p)),doc(p)));
test('newer edits to other fields and pages survive stale draft publishing',()=>{
 const other={...p,page:'/about',text:'About us'};
 const merged=mergeEditorDocuments(doc(p),doc({...p,style:{color:'#000000'}},other),doc({...p,text:'Jenn’s heading'}));
 assert.deepEqual(merged,doc({...p,text:'Jenn’s heading',style:{color:'#000000'}},other));
 assert.equal(changedEditorPatches(doc({...p,style:{color:'#000000'}},other),merged).length,1);
});
test('a stale unmodified draft cannot undo newer edits or resurrect removed elements',()=>{
 assert.deepEqual(mergeEditorDocuments(doc(p),doc({...p,text:'New'}),doc(p)),doc({...p,text:'New'}));
 assert.deepEqual(mergeEditorDocuments(doc(p),doc(),doc(p)),doc());
});
test('same-field conflicts and edit-versus-delete conflicts remain protected',()=>{
 assert.throws(()=>mergeEditorDocuments(doc(p),doc({...p,text:'Other'}),doc({...p,text:'Mine'})),/same setting/);
 assert.throws(()=>mergeEditorDocuments(doc(p),doc({...p,text:'Other'}),doc()),/same setting/);
});
test('already-published edits need no stale element validation',()=>{
 assert.deepEqual(changedEditorPatches(doc(p),mergeEditorDocuments(doc(),doc(p),doc(p))),[]);
});
