const test = require('node:test');
const assert = require('node:assert/strict');
const loader = require('./load-ts.cjs');
const json = (body, headers = {}) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', ...headers } });

test('authenticated GitHub listing follows pages and includes private repositories', async t => {
  t.mock.method(process, 'cwd', process.cwd);
  const old = process.env.GITHUB_ORG; process.env.GITHUB_ORG = 'company'; process.env.GITHUB_TOKEN = 'test';
  const urls = [];
  t.mock.method(global, 'fetch', async url => { urls.push(url); return urls.length === 1 ? json([{full_name:'company/private',owner:{login:'company'},private:true}], {link:'<https://api.github.com/user/repos?page=2>; rel="next"'}) : json([{full_name:'company/new',owner:{login:'company'}}]); });
  try { const result = await loader()('lib/github/api.ts').listRepos(); assert.equal(result.length, 2); assert.equal(result[0].private, true); assert(urls.every(u => u.includes('/user/repos?'))); assert(urls[1].includes('page=2')); }
  finally { if(old === undefined) delete process.env.GITHUB_ORG; else process.env.GITHUB_ORG=old; }
});

test('Vercel includes personal, discovered teams, and later project pages', async t => {
  process.env.VERCEL_API_TOKEN = 'test'; const old = process.env.VERCEL_TEAM_ID; process.env.VERCEL_TEAM_ID = 'team_a';
  t.mock.method(global, 'fetch', async url => {
    const u = new URL(url); if(u.pathname === '/v2/teams') return json({teams:[{id:'team_a'},{id:'team_b'}]});
    const scope=u.searchParams.get('teamId')||'personal'; const next=u.searchParams.get('until');
    return json({projects:[{id:scope+(next?'2':'1'),name:scope,accountId:scope,link:{org:'company',repo:'site'}}], pagination:{next:scope==='team_b'&&!next?123:null}});
  });
  try { const result=await loader()('lib/vercel/api.ts').listProjects(); assert.equal(result.length,4); assert(result.some(p=>p.id==='personal1')); assert(result.some(p=>p.id==='team_b2')); }
  finally { if(old===undefined) delete process.env.VERCEL_TEAM_ID; else process.env.VERCEL_TEAM_ID=old; }
});

test('deployment confirmation never accepts a different commit', async t => {
  t.mock.method(global,'fetch',async()=>json({deployments:[{uid:'wrong',state:'READY',meta:{githubCommitSha:'other'}}]}));
  assert.equal(await loader()('lib/vercel/api.ts').getDeploymentByCommitSha('project','requested'),null);
});

test('atomic commits preserve base parent and reject concurrent updates without force', async t => {
  const calls=[];
  t.mock.method(global,'fetch',async(url,init)=>{ const body=init.body?JSON.parse(init.body):null; calls.push({url,body}); if(url.endsWith('/git/commits/base'))return json({tree:{sha:'base-tree'}}); if(init.method==='PATCH')return new Response(JSON.stringify({message:'Not a fast forward'}),{status:422}); return json({sha:'new-sha'}); });
  const api=loader()('lib/github/api.ts');
  await assert.rejects(api.commitFiles('company/site','main','base',[{path:'app/page.tsx',contentBase64:'YQ=='},{path:'public/photo.png',contentBase64:'Yg=='}],'change'),/Not a fast forward/);
  assert.equal(calls.at(-1).body.force,false); assert.deepEqual(calls.find(c=>c.url.endsWith('/git/commits')&&c.body).body.parents,['base']); assert.equal(calls.find(c=>c.url.endsWith('/git/trees')).body.tree.length,2);
});

test('website URLs and media paths reject unsafe values while supporting videos',()=>{
  const load=loader(); const guard=load('lib/jarvis/guardrails.ts'); const {safeWebsiteUrl}=load('lib/website-url.ts');
  for(const path of ['../page.tsx','/page.tsx','public/../x.tsx','public\\x.tsx','.env','.github/workflows/test.yml','x.tsx?foo','x.tsx%00'])assert.equal(guard.isPathAllowed(path),false,path);
  assert.equal(guard.isWritableFileType('public/hero.mp4'),true); assert.equal(guard.mediaTypeMatches('public/hero.mp4','video/mp4'),true); assert.equal(guard.mediaTypeMatches('public/hero.mp4','image/png'),false);
  for(const url of ['javascript:alert(1)','data:text/html,hi','https://user:pass@example.com'])assert.equal(safeWebsiteUrl(url),null);
  assert.equal(safeWebsiteUrl('https://example.com'),'https://example.com/');
});

function agentHarness(t, responses, overrides={}) {
  process.env.ANTHROPIC_API_KEY='test'; const commits=[];
  t.mock.method(global,'fetch',async()=>json({content:responses.shift().map(call=>({type:'tool_use',id:call.id,name:call.function.name,input:JSON.parse(call.function.arguments)})),stop_reason:'tool_use'}));
  const agent=loader({'@/lib/github/api':{
    getBranchHeadSha:async()=> 'base',getTree:async()=>[],getFile:async()=>null,
    toBase64:s=>Buffer.from(s).toString('base64'),fromBase64:s=>Buffer.from(s,'base64').toString(),
    commitFiles:async(...args)=>{commits.push(args);return {commitSha:'published',commitUrl:'https://github.com/company/site/commit/published'};},...overrides,
  }})('lib/jarvis/agent.ts');
  return {agent,commits};
}
const call=(name,args)=>({id:name,type:'function',function:{name,arguments:JSON.stringify(args)}});
const input={repo:'company/site',branch:'main',clientMessage:'Add a hero video',isRestaurant:false,attachments:[{name:'hero.mp4',mimeType:'video/mp4',size:2}],resolveAttachment:async()=>({contentBase64:'YWI=',mimeType:'video/mp4'})};

test('Rue stages media and page together, reads staged files, and publishes once',async t=>{
 const {agent,commits}=agentHarness(t,[[call('write_file_from_attachment',{path:'public/hero.mp4',attachmentName:'hero.mp4',message:'video'})],[call('write_file',{path:'app/page.tsx',content:'export default function Page(){return <video src="/hero.mp4" controls/>}',message:'page'})],[call('read_file',{path:'app/page.tsx'})],[call('done',{summary:'Added hero video'})]]);
 const result=await agent.runCodingAgent(input);assert.equal(commits.length,1);assert.equal(commits[0][3].length,2);assert.equal(result.lastCommitSha,'published');
});

test('Rue inability to complete after staging does not publish partial changes',async t=>{
 const {agent,commits}=agentHarness(t,[[call('write_file',{path:'app/page.tsx',content:'test',message:'test'})],[call('cannot_complete',{reason:'Need more detail'})]]);
 await assert.rejects(agent.runCodingAgent(input),/Need more detail/);assert.equal(commits.length,0);
});

test('client website endpoint derives client ID from authentication and exposes only URL and frameability',async t=>{
 let observed=[];
 const realFetch=globalThis.fetch;t.after(()=>{globalThis.fetch=realFetch;});
 globalThis.fetch=async()=>new Response('',{headers:{'x-frame-options':'DENY'}});
 const db={from:()=>({select(v){observed.push(v);return this},eq(k,v){observed.push([k,v]);return this},maybeSingle:async()=>({data:{website_url:'https://example.com'},error:null})})};
 const route=loader({'@/lib/auth/access':{getClientByAuthEmail:async()=>({ok:true,client:{id:'own-client'}})},'@/lib/supabase/admin':{supabaseAdmin:db}})('app/api/client/website/route.ts');
 const response=await route.GET(new Request('https://dashboard/api/client/website?clientId=other'));assert.deepEqual(await response.json(),{websiteUrl:'https://example.com/',embeddable:false});assert.deepEqual(observed,['website_url',['client_id','own-client']]);
});

test('Rue chat queues only a tool-requested edit and binds it to authenticated client connection',async t=>{
  process.env.ANTHROPIC_API_KEY='test';
  const inserts=[], jobs=[]; let implement=false;
  const connection={client_id:'own-client',github_repo:'company/site',github_branch:'main',vercel_project_id:'project',vercel_team_id:'team',is_enabled:true};
  const db={rpc:async()=>({data:true}),from:table=>({select(){return this},eq(){return this},neq(){return this},order(){return this},limit:async()=>({data:[]}),update(){return this},then(resolve){return Promise.resolve({error:null}).then(resolve)},maybeSingle:async()=>({data:table==='client_website_connections'?connection:null,error:null}),insert:async row=>{inserts.push(row);return {error:null}}})};
  t.mock.method(global,'fetch',async()=>json(implement?{content:[{type:'tool_use',id:'toolu_queue',name:'queue_website_change',input:{request:'Make the hero background blue',attachmentNames:[]}}],stop_reason:'tool_use'}:{content:[{type:'text',text:'What would you like to know?'}],stop_reason:'end_turn'}));
  const route=loader({'next/server':{NextResponse:require('next/server').NextResponse,after:fn=>jobs.push(fn)},'@/lib/client-controls-server':{requireClientFeature:async()=>({ok:true,client:{id:'own-client',industry:'Other'}})},'@/lib/supabase/admin':{supabaseAdmin:db},'@/lib/jarvis/storage':{BUCKET:'jarvis-attachments'},'@/lib/jarvis/process-job':{processJarvisJob:async()=>{}},'@/lib/jarvis/rate-limit':{hasActiveJarvisJob:async()=>false,underDailyJarvisLimit:async()=>true,allowJarvisAutomationCall:()=>true}})('app/api/client/jarvis/route.ts');
  const request=message=>{const form=new FormData();form.set('message',message);form.set('clientId','other-client');return new Request('https://dashboard/api/client/jarvis',{method:'POST',body:form});};
  let res=await route.POST(request('What colors are on my website?'));assert.equal(res.status,200);assert.equal(inserts.length,0);
  implement=true;res=await route.POST(request('Make that blue please'));assert.equal(res.status,200);assert.equal(inserts.length,1);assert.equal(inserts[0].client_id,'own-client');assert.deepEqual(inserts[0].website_connection,connection);assert.equal(jobs.length,1);
});

test('Vercel team-scoped token keeps accessible projects and reports inaccessible scopes',async t=>{
 process.env.VERCEL_TEAM_ID='team_only';process.env.VERCEL_API_TOKEN='test';
 t.mock.method(global,'fetch',async url=>new URL(url).searchParams.get('teamId')==='team_only'?json({projects:[{id:'p',name:'site',accountId:'team_only'}]}):new Response(JSON.stringify({error:{message:'Forbidden'}}),{status:403}));
 const warnings=[];const rows=await loader()('lib/vercel/api.ts').listProjects(warnings);assert.equal(rows.length,1);assert.equal(warnings.length,2);
});

test('premature done is corrected within the same editing session',async t=>{
 const {agent,commits}=agentHarness(t,[[call('done',{summary:'Done'})],[call('write_file',{path:'app/page.tsx',content:'export default function Page(){return <h1>Updated</h1>}',message:'heading'})],[call('done',{summary:'Updated heading'})]]);
 const result=await agent.runCodingAgent(input);assert.equal(commits.length,1);assert.equal(result.lastCommitSha,'published');
});
test('preview checks distinguish shared variables from wrong-branch overrides',async t=>{
 process.env.VERCEL_API_TOKEN='test';
 t.mock.method(global,'fetch',async()=>json({envs:[{key:'SUPABASE_SECRET_KEY',target:['production']},{key:'SUPABASE_SECRET_KEY',target:['preview'],gitBranch:'unrelated'},{key:'NEXT_PUBLIC_SUPABASE_URL',target:['production','preview']},{key:'MAIL_KEY',target:['production']}]}));
 const api=loader()('lib/vercel/api.ts');assert.deepEqual(await api.previewEnvironmentIssues('project','rue/job','team'),['SUPABASE_SECRET_KEY']);assert.deepEqual(await api.previewEnvironmentIssues('project','unrelated','team'),[]);
});

test('public alias resolution follows the assigned project and rejects a redirected foreign project', async t => {
  process.env.VERCEL_API_TOKEN = 'test';
  let foreign = false;
  t.mock.method(global, 'fetch', async url => {
    const host = new URL(url).pathname.split('/').at(-1);
    return json(host === 'client.example'
      ? { alias: host, projectId: 'prj_site', redirect: 'www.client.example' }
      : { alias: host, projectId: foreign ? 'prj_other' : 'prj_site', deployment: { id: 'dpl_live' } });
  });
  const {publicWebsiteAlias} = loader()('lib/vercel/api.ts');
  assert.deepEqual(await publicWebsiteAlias('https://client.example','prj_site'), {origin:'https://www.client.example',deploymentId:'dpl_live'});
  foreign = true;
  assert.equal(await publicWebsiteAlias('https://client.example','prj_site'), null);
});
