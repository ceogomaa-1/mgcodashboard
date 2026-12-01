const test=require('node:test'),assert=require('node:assert/strict'),loader=require('./load-ts.cjs');
function harness(options={}) {
  let state={retries:0,...(options.spentBudget?{budget:{calls:64,usd:0.2,cachedInputTokens:0}}:{})},head='base',published=0,restored=0,captures=[],assessments=0;
  const connection={github_repo:'company/site',github_branch:'main',vercel_project_id:'project',vercel_team_id:'team',is_enabled:true};
  const row={id:'job',client_id:'client',user_message:'Make the heading blue',attachments:[],website_connection:connection,status:'queued'};
  const db={rpc:async()=>({data:options.claim!==false}),from(table){let patch;return {select(){return this},eq(){return this},update(value){patch=value;return this},async single(){return {data:table==='clients'?{industry:'Retail'}:row}},async maybeSingle(){if(patch)Object.assign(row,patch);return {data:table==='client_website_connections'?connection:row}}};}};
  class PageError extends Error {constructor(path,status){super(`Page ${path} HTTP ${status}`);this.status=status;}}
  class Retry extends Error {retryAfterMs=15000;} class Permanent extends Error {} class Cannot extends Error {} class Guard extends Error {}
  const load=loader({'@/lib/supabase/admin':{supabaseAdmin:db},'@/lib/client-controls-server':{readDashboardSettings:async()=>({})},'@/lib/client-controls':{featureAllowed:()=>true},'./retry':{AgentRetryableError:Retry,AgentPermanentError:Permanent},'./checkpoint':{dispatchJarvisJob:async()=>{},loadWorkerState:async()=>structuredClone(state),saveWorkerState:async(_,s)=>{state=structuredClone(s)}},'./storage':{},'./agent':{AgentCannotCompleteError:Cannot,AgentGuardrailError:Guard,runCodingAgent:async input=>{assert.notEqual(input.branch,'main');if(options.busy)throw new Retry('sensitive provider detail');if(options.permanent)throw new Permanent('model unavailable');return {lastCommitSha:'edited',lastCommitUrl:'commit',filesChanged:['index.html'],verificationPaths:['/'],steps:4}}},'@/lib/github/api':{getBranchHeadSha:async()=>head,createPreviewBranch:async()=>{},publishVerifiedCommit:async(r,b,base,sha)=>{assert.equal(base,head);head=sha;published++;},restoreWebsiteTree:async()=>{restored++;head='restored';return 'restored';}},'@/lib/vercel/api':{VercelAccessError:Guard,publicWebsiteAlias:async()=>({origin:'https://site.test',deploymentId:head==='base'?'base-deploy':head==='restored'?'restore-deploy':options.aliasMovesDuringAssessment&&assessments===2?'older-deploy':'live-deploy'}),ensurePreviewAccess:async()=>{},previewEnvironmentIssues:async()=>options.missingEnv?["SUPABASE_SECRET_KEY"]:[],websiteProject:async()=>({repo:'company/site',productionBranch:'main',websiteUrl:'https://site.test',productionId:head==='base'?'base-deploy':head==='restored'?'restore-deploy':'live-deploy'}),websiteDeployment:async(p,sha,b,production)=>({id:sha==='restored'?'restore-deploy':production?'live-deploy':'preview-deploy',url:production?'https://live.test':'https://preview.test',state:'READY'}),ensureWebsiteDeployment:async()=>{throw Error('unexpected')}},'./verification':{VerificationPageError:PageError,verifiedPaths:()=>['/'],capturePage:async input=>{captures.push(input);if(options.pageFailure)throw new PageError("/",500);return ['mobile','desktop'].map(viewport=>({path:'/',viewport,errors:[],screenshot:'evidence'}))},assessEvidence:async()=>{assessments++;if(options.liveProviderFailure && assessments===2)throw new Permanent('model unavailable during live verification');return {passed:options.previewFail?false:options.liveFail?assessments!==2:true,findings:'The requested color is absent',checked:['heading color']};}}});
  return {run:()=>load('lib/jarvis/process-job.ts').processJarvisJob('job'),row,get state(){return state},get published(){return published},get restored(){return restored},captures};
}
test('a READY build cannot finish a job: preview AND live browser evidence are required',async()=>{
  const h=harness();
  for(let i=0;i<4;i++){await h.run();assert.notEqual(h.row.status,'deployed');assert.equal(h.published,0);}
  assert.equal(h.state.pipeline.phase,'publish');await h.run();assert.equal(h.published,1);assert.notEqual(h.row.status,'deployed');
  for(let i=0;i<3;i++)await h.run();
  assert.equal(h.row.status,'deployed');assert.equal(h.row.verification.sha,'edited');assert.equal(h.row.phase,'verified');assert.equal(h.row.verification.publicOrigin,'https://site.test');
  assert.deepEqual(h.captures.map(c=>c.url),['https://preview.test','https://site.test']);
});
test('failed preview repairs stay isolated and never publish',async()=>{
  const h=harness({previewFail:true});for(let i=0;i<16;i++)await h.run();
  assert.equal(h.published,0);assert.equal(h.row.status,'failed');assert(!h.row.error_message.includes('color'));assert(h.row.internal_error.includes('color'));
});
test('failed live verification restores previous tree and never claims completion',async()=>{
  const h=harness({liveFail:true});for(let i=0;i<9;i++)await h.run();
  assert.equal(h.published,1);assert.equal(h.restored,1);assert.equal(h.row.status,'failed');assert.equal(h.row.phase,'restored');assert.equal(h.row.verification,undefined);
});
test('provider outage saves work and schedules recovery without exposing technical details',async()=>{
  const h=harness({busy:true});await h.run();assert.equal(h.published,0);assert.equal(h.state.retries,1);assert.equal(h.row.error_message,undefined);assert(h.row.next_attempt_at);
});
test('provider model errors fail once instead of repeatedly preparing a preview',async()=>{
  const h=harness({permanent:true});await h.run();assert.equal(h.published,0);assert.equal(h.state.retries,0);assert.equal(h.row.status,'failed');assert.equal(h.row.phase,'editing');assert.equal(h.row.internal_error,'model unavailable');
});
test('duplicate worker deliveries cannot start a job without a database lease',async()=>{
  const h=harness({claim:false});await h.run();assert.equal(h.state.pipeline,undefined);assert.equal(h.published,0);
});

test('missing preview configuration stops before AI work instead of burning retries',async()=>{
 const h=harness({missingEnv:true});await h.run();assert.equal(h.row.status,'failed');assert.equal(h.row.phase,'configuration');assert.equal(h.published,0);assert.match(h.row.error_message,/preview connection/);
});
test('HTTP 500 sends preview back to repair immediately, not twenty identical retries',async()=>{
 const h=harness({pageFailure:true});await h.run();await h.run();await h.run();assert.equal(h.state.pipeline.phase,'editing');assert.equal(h.state.pipeline.attempts,1);assert.equal(h.state.retries,0);assert.equal(h.published,0);
});


test('a permanent provider error during live review restores the last verified site',async()=>{
  const h=harness({liveProviderFailure:true});
  for(let i=0;i<9;i++)await h.run();
  assert.equal(h.published,1);assert.equal(h.restored,1);assert.equal(h.row.status,'failed');assert.equal(h.row.phase,'restored');assert.equal(h.row.verification,undefined);
});


test('an alias switch during the live verdict invalidates browser evidence',async()=>{
  const h=harness({aliasMovesDuringAssessment:true});
  for(let i=0;i<8;i++)await h.run();
  assert.equal(h.published,1);
  assert.notEqual(h.row.status,'deployed');
  assert.equal(h.row.verification,undefined);
  assert.equal(h.state.pipeline.phase,'live_build');
  assert.deepEqual(h.state.pipeline.evidence,[]);
});

test('a spent job budget cannot publish a preview',async()=>{
  const h=harness({spentBudget:true});
  for(let i=0;i<5;i++)await h.run();
  assert.equal(h.published,0);
  assert.equal(h.row.status,'failed');
  assert.equal(h.row.phase,'budget');
});
