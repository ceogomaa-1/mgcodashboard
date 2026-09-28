const test=require('node:test');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const load=require('./load-ts.cjs')();
const {EDITOR_BRIDGE}=load('lib/website-editor/bridge.ts');
const selector='body > main:nth-of-type(1) > p:nth-of-type(1)';
const patch={selector,tag:'p',page:'/',originalText:'Hello',text:'Welcome'};
const pause=()=>new Promise(r=>setTimeout(r,25));
async function setup(document={version:1,patches:[]},framed=false){
 const dom=new JSDOM('<!doctype html><body><main><p>Hello<span>★</span></p><p>Second</p><a href="/contact">Contact</a></main></body>',{url:'https://client.example/',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window;const messages=[];const parent={postMessage:data=>messages.push(data)};
 if(framed)Object.defineProperty(w,'parent',{value:parent});
 w.fetch=async()=>({ok:true,json:async()=>document});w.eval(EDITOR_BRIDGE);await pause();
 const send=(data,origin='https://www.mgcodashboard.com',source=parent)=>w.dispatchEvent(new w.MessageEvent('message',{origin,source,data:{channel:'mgco-editor',session:'12345678-1234-1234-1234-123456789012',...data}}));
 return {dom,w,parent,messages,send};
}
test('normal visitors see published edits with no editor controls; nested icons survive',async()=>{
 const {dom,w}=await setup({version:1,patches:[patch]});
 assert.equal(w.document.querySelector('p').textContent,'Welcome★');
 assert.equal(w.document.querySelectorAll('[data-mgco-overlay]').length,0);
 assert.equal(w.document.querySelector('p span').textContent,'★');dom.window.close();
});
test('only the exact dashboard parent can activate editing; draft undo restores originals',async()=>{
 const {dom,w,parent,send,messages}=await setup(undefined,true);
 send({type:'connect'},'https://attacker.example');assert.equal(messages.length,0);
 send({type:'connect'},'https://www.mgcodashboard.com',{});assert.equal(messages.length,0);
 send({type:'connect'});assert.equal(messages[0].type,'ready');
 send({type:'document',document:{version:1,patches:[patch]}});assert.equal(w.document.querySelector('p').textContent,'Welcome★');
 send({type:'document',document:{version:1,patches:[]}});assert.equal(w.document.querySelector('p').textContent,'Hello★');
 w.document.querySelector('p').dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));
 assert.equal(messages.find(m=>m.type==='selected').element.selector,selector);
 dom.window.close();
});
test('inserted siblings do not move existing element selections and hostile HTML remains text',async()=>{
 const {dom,w,send}=await setup(undefined,true);send({type:'connect'});
 send({type:'document',document:{version:1,patches:[{...patch,blocks:[{id:'first',kind:'text',text:'<script>alert(1)</script>'}]},{...patch,selector:'body > main:nth-of-type(1) > p:nth-of-type(2)',originalText:'Second',text:'Still second'}]}});
 assert.equal(w.document.querySelectorAll('p')[2].textContent,'Still second');
 assert.equal(w.document.querySelectorAll('script').length,0);
 assert.equal(w.document.querySelector('[data-mgco-block]').textContent,'<script>alert(1)</script>');
 send({type:'document',document:{version:1,patches:[]}});assert.equal(w.document.querySelectorAll('p').length,2);
 dom.window.close();
});
test('outdated content fingerprints are skipped instead of modifying a different element',async()=>{
 const {dom,w,send,messages}=await setup(undefined,true);send({type:'connect'});
 send({type:'document',document:{version:1,patches:[{...patch,originalText:'An old unrelated heading'}]}});
 assert.equal(w.document.querySelector('p').textContent,'Hello★');
 assert.equal(messages.filter(m=>m.type==='applied').at(-1).skipped,1);dom.window.close();
});

test('editor denies unauthenticated access before looking up a connection',async()=>{
 const route=require('./load-ts.cjs')({'@/lib/client-controls-server':{requireClientFeature:async()=>({ok:false,status:401,error:'Unauthorized'})},'@/lib/supabase/admin':{supabaseAdmin:{from:()=>{throw Error('must not query')}}}})('app/api/client/website-editor/route.ts');
 assert.equal((await route.GET(new Request('https://www.mgcodashboard.com/api/client/website-editor?clientId=other'))).status,401);
 assert.equal((await route.POST(new Request('https://www.mgcodashboard.com/api/client/website-editor',{method:'POST',body:'{}'}))).status,401);
});
test('editor ignores requested client IDs and rejects another client’s media',async()=>{
 const clientId='11111111-1111-1111-1111-111111111111';let scoped;
 const query={select(){return this},eq(key,value){scoped=value;return this},async maybeSingle(){return {data:{github_repo:'owner/own-site',github_branch:'main',website_url:'https://own-site.example',is_enabled:true}}}};
 const route=require('./load-ts.cjs')({'@/lib/client-controls-server':{requireClientFeature:async()=>({ok:true,client:{id:clientId}})},'@/lib/supabase/admin':{supabaseAdmin:{from:()=>query,storage:{from:()=>{throw Error('Must not access another client media')}}}}})('app/api/client/website-editor/route.ts');
 const response=await route.POST(new Request('https://www.mgcodashboard.com/api/client/website-editor',{method:'POST',body:JSON.stringify({action:'media',clientId:'victim',github_repo:'owner/victim',storagePath:'22222222-2222-2222-2222-222222222222/uploads/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa-photo.png'})}));
 assert.equal(scoped,clientId);assert.equal(response.status,400);assert.match((await response.json()).error,/does not belong/);
});
