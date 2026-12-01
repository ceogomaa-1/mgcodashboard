const test = require('node:test');
const assert = require('node:assert/strict');
const loader = require('./load-ts.cjs');

test('large media checkpoints round-trip without embedding all media in the state object',async(t)=>{
 const objects=new Map();let uploads=0;
 const previousUrl=process.env.NEXT_PUBLIC_SUPABASE_URL,previousKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://storage.example';process.env.SUPABASE_SERVICE_ROLE_KEY='test';
 t.after(()=>{if(previousUrl===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=previousUrl;if(previousKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=previousKey;});
 t.mock.method(global,'fetch',async(url,options)=>{assert(new URL(url).searchParams.has('version'));assert.equal(options.cache,'no-store');return new Response(objects.get('job.json'));});
 const db={storage:{from:()=>({upload:async(key,value)=>{objects.set(key,value);uploads++;return {error:null}},download:async key=>({data:{text:async()=>objects.get(key)},error:null})})}};
 const overrides={'@/lib/supabase/admin':{supabaseAdmin:db}};
 const api=loader(overrides)('lib/jarvis/checkpoint.ts');
 const state={retries:1,agent:{baseSha:'base',staged:[['public/a.mp4','a'.repeat(700000)],['public/b.png','b'.repeat(700000)]],messages:[],step:2}};
 await api.saveWorkerState('job',state);assert(objects.get('job.json').length<1000);assert.equal(uploads,3);
 await api.saveWorkerState('job',state);assert.equal(uploads,4);
 const restored=await loader(overrides)('lib/jarvis/checkpoint.ts').loadWorkerState('job');assert.deepEqual(restored,state);
 objects.set('job.json',JSON.stringify({...state,agent:{...state.agent,staged:[['photo','@blob:other-job/blobs/file']]}}));
 await assert.rejects(api.loadWorkerState('job'),/Invalid saved media/);
});

test('wrapped Supabase missing-object responses are distinguished from permission failures',async()=>{
  const {isMissingStorageObject}=loader()('lib/storage-errors.ts');
  assert.equal(await isMissingStorageObject({message:'{}',originalError:new Response(JSON.stringify({statusCode:'404',message:'Object not found',code:'NoSuchKey'}),{status:400})}),true);
  assert.equal(await isMissingStorageObject({message:'{}',originalError:new Response(JSON.stringify({statusCode:'403',message:'Unauthorized'}),{status:400})}),false);
});

test('provider backpressure preserves Retry-After; permanent failures are not retried', async () => {
  const load = loader();
  const {AgentRetryableError, AgentPermanentError, retryDelay} = load('lib/jarvis/retry.ts');
  process.env.ANTHROPIC_API_KEY='test';
  const {requestClaude}=load('lib/jarvis/claude.ts');
  assert.equal(retryDelay('30'),30000);
  assert.equal(retryDelay(new Date(90000).toUTCString(),30000),60000);
  const before=global.fetch;
  try {
    global.fetch=async()=>new Response('{}',{status:429,headers:{'retry-after':'35'}});
    await assert.rejects(requestClaude({},1000),e=>e instanceof AgentRetryableError && e.retryAfterMs===35000);
    global.fetch=async()=>new Response('{}',{status:401});
    await assert.rejects(requestClaude({},1000),e=>e instanceof AgentPermanentError && e.message.includes('401'));
    global.fetch=async()=>{throw new DOMException('timeout','TimeoutError')};
    await assert.rejects(requestClaude({},1000),AgentRetryableError);
  } finally {global.fetch=before;}
});

test('agent resumes staged files after a 429 without redoing or publishing partial changes',async()=>{
  process.env.ANTHROPIC_API_KEY='test';
  const before=global.fetch;let checkpoint, calls=0, commits=0;
  const github={getBranchHeadSha:async()=> 'base',getTree:async()=>[{path:'index.html',type:'blob',size:20}],getFile:async()=>({size:20,contentBase64:Buffer.from('<h1>Old</h1>').toString('base64')}),toBase64:s=>Buffer.from(s).toString('base64'),fromBase64:s=>Buffer.from(s,'base64').toString(),commitFiles:async(r,b,base,files)=>{commits++;assert.equal(base,'base');assert.equal(Buffer.from(files[0].contentBase64,'base64').toString(),'<h1>New</h1>');return {commitSha:'done',commitUrl:'url'}}};
  const {runCodingAgent}=loader({'@/lib/github/api':github})('lib/jarvis/agent.ts');
  const tool=(name,args)=>new Response(JSON.stringify({content:[{type:'tool_use',id:'tool'+calls,name,input:args}],stop_reason:'tool_use'}));
  global.fetch=async(url,options)=>{assert.equal(url,'https://api.anthropic.com/v1/messages');const body=JSON.parse(options.body);assert.equal(body.model,'claude-sonnet-5-5');calls++;if(calls===3)assert.deepEqual(body.messages.at(-1).content.map(b=>b.type),['tool_result']);if(calls===1)return tool('write_file',{path:'index.html',content:'<h1>New</h1>',message:'edit'});if(calls===2)return new Response('{}',{status:429});return tool('done',{summary:'Updated heading'});};
  const input={repo:'owner/site',branch:'main',clientMessage:'Change heading',isRestaurant:false,attachments:[],resolveAttachment:async()=>null,saveCheckpoint:async c=>{checkpoint=structuredClone(c)}};
  try {
    await assert.rejects(runCodingAgent(input),e=>e.constructor.name==='AgentRetryableError');
    assert.equal(commits,0);assert.equal(checkpoint.step,1);assert.equal(checkpoint.staged.length,1);
    const result=await runCodingAgent({...input,checkpoint});assert.equal(result.lastCommitSha,'done');assert.equal(commits,1);
    await runCodingAgent({...input,checkpoint});assert.equal(commits,1,'saved completed work must not commit twice');
  }finally{global.fetch=before;}
});

test('visual editor rejects executable URLs, hostile selectors, CSS injection and oversized edits',()=>{
  const {validateDocument}=loader()('lib/website-editor/schema.ts');
  const patch={selector:'body > main:nth-of-type(1) > a:nth-of-type(1)',tag:'a',page:'/',originalText:'Hello',text:'Goodbye'};
  assert.equal(validateDocument({version:1,patches:[patch]}).patches[0].text,'Goodbye');
  for(const href of ['javascript:alert(1)','//attacker.test','https://user:password@site.test','/\\attacker.test'])assert.throws(()=>validateDocument({version:1,patches:[{...patch,href}]}));
  assert.throws(()=>validateDocument({version:1,patches:[{...patch,selector:'script'}]}));
  assert.throws(()=>validateDocument({version:1,patches:[{...patch,style:{backgroundColor:'url(https://attacker.test)'}}]}));
  assert.throws(()=>validateDocument({version:1,patches:[{...patch,blocks:[{id:'x',kind:'script',text:'alert(1)'}]}]}));
  assert.throws(()=>validateDocument({version:1,patches:[patch,patch]}));
});
