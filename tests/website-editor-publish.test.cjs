const test = require('node:test');
const assert = require('node:assert/strict');
const loader = require('./load-ts.cjs');
const connection = {github_repo:'owner/site',github_branch:'main',website_url:'https://site.example',vercel_project_id:'project',vercel_team_id:null};
const document = {version:1,patches:[{page:'/',selector:'body > img:nth-of-type(1)',tag:'img',originalText:'',src:'/mgco-media/photo.png'}],publishId:'unique-release'};

test('publishing is only live when the public domain serves the exact release, editor bridge, and media', async () => {
 const originalFetch = global.fetch;
 const bridge='current-editor-bridge';
 let state = 'BUILDING', live = {...document,publishId:'old-release'}, liveBridge=bridge, mediaOK = true;
 const {editorPublishStatus} = loader({
  '@/lib/vercel/api':{getDeploymentByCommitSha:async()=>({state})},
  '@/lib/github/api':{getFile:async(_repo,path)=>({contentBase64:Buffer.from(path.endsWith('.js')?bridge:JSON.stringify(document)).toString('base64')}),fromBase64:s=>Buffer.from(s,'base64').toString()},
 })('lib/website-editor/publish-status.ts');
 global.fetch = async (url, options) => {
  assert.equal(new URL(url).origin,'https://site.example');
  assert.equal(options.cache,'no-store');
  return options.method === 'HEAD' ? {ok:mediaOK} : new URL(url).pathname.endsWith('.js') ? {ok:true,text:async()=>liveBridge} : {ok:true,json:async()=>live};
 };
 try {
  assert.equal((await editorPublishStatus(connection,'a'.repeat(40))).status,'BUILDING');
  state='READY'; assert.equal((await editorPublishStatus(connection,'a'.repeat(40))).status,'VERIFYING');
  live=document; liveBridge='old-editor-bridge'; assert.equal((await editorPublishStatus(connection,'a'.repeat(40))).status,'VERIFYING');
  liveBridge=bridge; mediaOK=false; assert.equal((await editorPublishStatus(connection,'a'.repeat(40))).status,'VERIFYING');
  mediaOK=true; assert.equal((await editorPublishStatus(connection,'a'.repeat(40))).status,'READY');
  global.fetch=async()=>{throw Error('offline')}; assert.equal((await editorPublishStatus(connection,'a'.repeat(40))).status,'VERIFYING');
  state='ERROR'; assert.equal((await editorPublishStatus(connection,'a'.repeat(40))).status,'ERROR');
 } finally { global.fetch=originalFetch; }
});

test('publish protects the draft before committing and retains recovery state until live', async () => {
 const events=[];let backupFailure=false;const sha='a'.repeat(40),newSha='b'.repeat(40);
 const query={select(){return this},eq(){return this},in:async()=>({count:0,error:null}),maybeSingle:async()=>({data:{...connection,is_enabled:true}})};
 const route=loader({
  '@/lib/client-controls-server':{requireClientFeature:async()=>({ok:true,client:{id:'client'}})},
  '@/lib/supabase/admin':{supabaseAdmin:{from:()=>query,storage:{from:()=>({upload:async(path,body)=>{events.push(JSON.parse(body));return {error:backupFailure?new Error('offline'):null}},remove:async()=>{throw Error('Must keep draft until verified')}})}}},
  '@/lib/github/api':{getBranchHeadSha:async()=>sha,getTree:async()=>[],toBase64:s=>Buffer.from(s).toString('base64'),commitFiles:async(repo,branch,head,files)=>{events.push('commit');assert.equal(head,sha);const content=JSON.parse(Buffer.from(files[0].contentBase64,'base64').toString());assert(content.publishId);return {commitSha:newSha}}},
 })('app/api/client/website-editor/route.ts');
 const req=()=>new Request('https://www.mgcodashboard.com/api/client/website-editor',{method:'POST',body:JSON.stringify({action:'publish',baseSha:sha,document:{version:1,patches:[]},assets:[]})});
 assert.equal((await route.POST(req())).status,200);
 assert.equal(events[0].baseSha,sha); assert.equal(events[1],'commit');assert.equal(events[2].pendingHead,newSha);assert.equal(events[2].baseSha,newSha);
 events.length=0;backupFailure=true;assert.equal((await route.POST(req())).status,400);assert(!events.includes('commit'));
});
