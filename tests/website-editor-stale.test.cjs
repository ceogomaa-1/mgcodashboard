const test = require('node:test');
const assert = require('node:assert/strict');
const loader = require('./load-ts.cjs');

test('a source update rebases only when every saved edit still matches the public page', async () => {
  const oldFetch = global.fetch;
  const document = { version: 1, patches: [{ page: '/', selector: 'body > h1:nth-of-type(1)', tag: 'h1', originalText: 'Original', text: 'Updated' }] };
  const { staleDraftIssues } = loader()('lib/website-editor/stale-guard.ts');
  try {
    global.fetch = async () => ({ ok: true, text: async () => '<html><body><h1>Original</h1></body></html>' });
    assert.deepEqual(await staleDraftIssues('https://site.example/', document), []);
    global.fetch = async () => ({ ok: true, text: async () => '<html><body><h1>Changed by new code</h1></body></html>' });
    assert.equal((await staleDraftIssues('https://site.example/', document)).length, 1);
  } finally { global.fetch = oldFetch; }
});

test('a stale conflicting draft cannot commit or replace its saved snapshot', async () => {
  let commits = 0, uploads = 0;
  const oldHead = 'a'.repeat(40), liveHead = 'b'.repeat(40);
  const query = { select(){return this}, eq(){return this}, in:async()=>({count:0,error:null}), maybeSingle:async()=>({data:{github_repo:'owner/site',github_branch:'main',website_url:'https://site.example',is_enabled:true}}) };
  const currentDocument = { version: 1, patches: [] };
  const route = loader({
    '@/lib/client-controls-server': { requireClientFeature:async()=>({ok:true,client:{id:'client'}}) },
    '@/lib/supabase/admin': { supabaseAdmin:{ from:()=>query, storage:{ from:()=>({ upload:async()=>{uploads++;return {error:null}} }) } } },
    '@/lib/github/api': {
      getBranchHeadSha:async()=>liveHead,
      getFile:async()=>({contentBase64:Buffer.from(JSON.stringify(currentDocument)).toString('base64')}),
      fromBase64:s=>Buffer.from(s,'base64').toString(),
      toBase64:s=>Buffer.from(s).toString('base64'),
      commitFiles:async()=>{commits++;return {commitSha:'c'.repeat(40)}},
    },
    '@/lib/website-editor/stale-guard': { staleDraftIssues:async()=>[{page:'/programs',selector:'body > h1:nth-of-type(1)'}] },
  })('app/api/client/website-editor/route.ts');
  const response = await route.POST(new Request('https://dashboard.example/api/client/website-editor', {
    method:'POST', body:JSON.stringify({action:'publish',baseSha:oldHead,document:{version:1,patches:[{page:"/programs",selector:"body > h1:nth-of-type(1)",tag:"h1",originalText:"Before",text:"After"}]},assets:[]}),
  }));
  assert.equal(response.status,409);
  assert.equal((await response.json()).code,'STALE_ELEMENTS');
  assert.equal(commits,0);
  assert.equal(uploads,0);
});

test('loading a saved draft bypasses a stale storage cache', async () => {
  const oldFetch = global.fetch;
  const oldUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const oldKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://storage.example';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  const query = { select(){return this}, eq(){return this}, maybeSingle:async()=>({data:{github_repo:'owner/site',github_branch:'main',website_url:'https://site.example',is_enabled:true}}) };
  const draft = { baseSha:'a'.repeat(40), repo:'owner/site', branch:'main', document:{version:1,patches:[]}, assets:[] };
  global.fetch = async (url, options) => {
    assert.match(String(url), /storage\/v1\/object\/authenticated\/rue-worker-state\/editor\/client\.json\?version=/);
    assert.equal(options.cache, 'no-store');
    assert.equal(options.headers.Authorization, 'Bearer test-service-key');
    return { ok:true, status:200, json:async()=>draft };
  };
  try {
    const route = loader({
      '@/lib/client-controls-server': { requireClientFeature:async()=>({ok:true,client:{id:'client'}}) },
      '@/lib/supabase/admin': { supabaseAdmin:{ from:()=>query } },
      '@/lib/website-editor/server': { readEditor:async()=>({head:'b'.repeat(40),installed:true,document:{version:1,patches:[]},pages:[]}) },
    })('app/api/client/website-editor/route.ts');
    const response = await route.GET(new Request('https://dashboard.example/api/client/website-editor'));
    assert.equal(response.status,200);
    assert.equal((await response.json()).draft.baseSha,draft.baseSha);
  } finally {
    global.fetch = oldFetch;
    if (oldUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = oldUrl;
    if (oldKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = oldKey;
  }
});

test('publish automatically merges a stale draft onto the latest repository head', async () => {
 const oldHead='a'.repeat(40),head='b'.repeat(40);let committed;
 const patch={page:'/',selector:'body > h1:nth-of-type(1)',tag:'h1',originalText:'Hello',text:'Base'};
 const base={version:1,patches:[patch]},live={version:1,patches:[{...patch,alt:'New description'}]},edited={version:1,patches:[{...patch,text:'Jenn'}]};
 const query={select(){return this},eq(){return this},in:async()=>({count:0}),maybeSingle:async()=>({data:{github_repo:'owner/site',github_branch:'main',website_url:'https://site.example',is_enabled:true}})};
 const route=loader({
  '@/lib/client-controls-server':{requireClientFeature:async()=>({ok:true,client:{id:'client'}})},
  '@/lib/supabase/admin':{supabaseAdmin:{from:()=>query,storage:{from:()=>({upload:async()=>({error:null})})}}},
  '@/lib/website-editor/stale-guard':{staleDraftIssues:async()=>[]},
  '@/lib/github/api':{getBranchHeadSha:async()=>head,getTree:async()=>[],getFile:async(repo,path,ref)=>({contentBase64:Buffer.from(JSON.stringify(ref===oldHead?base:live)).toString('base64')}),fromBase64:s=>Buffer.from(s,'base64').toString(),toBase64:s=>Buffer.from(s).toString('base64'),commitFiles:async(repo,branch,parent,files)=>{assert.equal(parent,head);committed=JSON.parse(Buffer.from(files[0].contentBase64,'base64').toString());return {commitSha:'c'.repeat(40)}}},
 })('app/api/client/website-editor/route.ts');
 const r=await route.POST(new Request('https://dashboard.example/api/client/website-editor',{method:'POST',body:JSON.stringify({action:'publish',baseSha:oldHead,document:edited,assets:[]})}));
 assert.equal(r.status,200);assert.equal(committed.patches[0].text,'Jenn');assert.equal(committed.patches[0].alt,'New description');assert.deepEqual((await r.json()).document.patches,committed.patches);
});

test('storage HTTP 400 with NoSuchKey means no draft, not a broken editor', async () => {
 const oldFetch=global.fetch,oldUrl=process.env.NEXT_PUBLIC_SUPABASE_URL,oldKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://storage.example';process.env.SUPABASE_SERVICE_ROLE_KEY='test';
 const query={select(){return this},eq(){return this},maybeSingle:async()=>({data:{github_repo:'owner/site',github_branch:'main',website_url:'https://site.example',is_enabled:true}})};
 global.fetch=async()=>new Response(JSON.stringify({statusCode:'404',message:'Object not found',code:'NoSuchKey'}),{status:400,headers:{'Content-Type':'application/json'}});
 try {
  const route=loader({'@/lib/client-controls-server':{requireClientFeature:async()=>({ok:true,client:{id:'client'}})},'@/lib/supabase/admin':{supabaseAdmin:{from:()=>query}},'@/lib/website-editor/server':{readEditor:async()=>({head:'b'.repeat(40),installed:true,document:{version:1,patches:[]},pages:[]})}})('app/api/client/website-editor/route.ts');
  const r=await route.GET(new Request('https://dashboard.example/api/client/website-editor'));assert.equal(r.status,200);assert.equal((await r.json()).draft,null);
  global.fetch=async()=>new Response(JSON.stringify({message:'Access denied'}),{status:403});assert.equal((await route.GET(new Request('https://dashboard.example/api/client/website-editor'))).status,503);
 } finally {global.fetch=oldFetch;if(oldUrl===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=oldUrl;if(oldKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=oldKey;}
});
