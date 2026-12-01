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
 await new Promise(r=>setTimeout(r,1600));
 assert.equal(w.document.querySelector('p').textContent,'Welcome★');
 assert.equal(w.document.querySelectorAll('[data-mgco-overlay]').length,0);
 assert.equal(w.document.querySelector('p span').textContent,'★');dom.window.close();
});
test('an open public tab refreshes published edits when it regains focus',async()=>{
 const first={version:1,publishId:'first',bridgeVersion:4,patches:[patch]};
 const {dom,w}=await setup(first);
 await new Promise(r=>setTimeout(r,1600));
 assert.equal(w.document.querySelector('p').textContent,'Welcome★');
 w.fetch=async()=>({ok:true,json:async()=>({...first,publishId:'second',patches:[{...patch,text:'Now live'}]})});
 w.dispatchEvent(new w.Event('focus'));await pause();
 assert.equal(w.document.querySelector('p').textContent,'Now live★');dom.window.close();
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

test('responsive replacements override picture sources, survive rerenders and undo exactly',async()=>{
 const {dom,w,send,messages}=await setup(undefined,true);
 const picture=w.document.createElement('picture');picture.innerHTML='<source srcset="/wide.webp 2x" sizes="100vw"><img src="/old.webp" srcset="/old-small.webp 1x, /old-large.webp 2x" sizes="100vw" loading="lazy">';w.document.querySelector('main').append(picture);
 send({type:'connect'});picture.querySelector('img').dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));
 const selected=messages.filter(m=>m.type==='selected').at(-1).element;
 const imagePatch={selector:selected.selector,page:'/',tag:'img',originalText:'',src:'https://media.example/new.png'};
 send({type:'document',document:{version:1,patches:[imagePatch]}});
 const img=picture.querySelector('img');assert.equal(img.srcset,'');assert.equal(picture.querySelector('source').srcset,'');assert.equal(img.src,imagePatch.src);
 img.setAttribute('srcset','/old-again.webp 2x');await new Promise(r=>setTimeout(r,180));assert.equal(img.srcset,'');
 send({type:'document',document:{version:1,patches:[]}});assert.equal(img.getAttribute('src'),'/old.webp');assert.equal(img.srcset,'/old-small.webp 1x, /old-large.webp 2x');assert.equal(picture.querySelector('source').srcset,'/wide.webp 2x');assert.equal(img.getAttribute('loading'),'lazy');dom.window.close();
});
test('page discovery includes same-site dynamic pages and excludes external/download links',async()=>{
 const {dom,w,send,messages}=await setup(undefined,true);w.document.querySelector('main').insertAdjacentHTML('beforeend','<a href="/programs/soccer">Soccer</a><a href="https://elsewhere.example/about">Elsewhere</a><a href="/file.pdf">Download</a>');send({type:'connect'});
 const pages=messages.find(m=>m.type==='pages').pages;assert(pages.some(p=>p.path==='/contact'));assert(pages.some(p=>p.path==='/programs/soccer'));assert(!pages.some(p=>p.path==='/file.pdf'));assert(!pages.some(p=>p.label==='Elsewhere'));dom.window.close();
});
test('background images preview, restore, and reject unsafe URLs',async()=>{
 const {dom,w,send,messages}=await setup(undefined,true);const main=w.document.querySelector('main');main.style.backgroundImage='url("https://example.com/original.png")';send({type:'connect'});main.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));const selection=messages.filter(m=>m.type==='selected').at(-1).element;assert.equal(selection.backgroundSrc,'https://example.com/original.png');
 const p={selector:selection.selector,tag:'main',originalText:'',page:'/',backgroundSrc:'https://example.com/new.png'};send({type:'document',document:{version:1,patches:[p]}});assert(main.style.backgroundImage.includes('new.png'));send({type:'document',document:{version:1,patches:[]}});assert(main.style.backgroundImage.includes('original.png'));
 const {validateDocument}=load('lib/website-editor/schema.ts');assert.throws(()=>validateDocument({version:1,patches:[{...p,backgroundSrc:'javascript:alert(1)'}]}));dom.window.close();
});
test('repository pages include static app routes and route groups without guessing dynamic URLs',()=>{
 const {editorPages}=load('lib/website-editor/server.ts');const paths=editorPages(['src/app/page.tsx','src/app/about/page.tsx','src/app/(public)/gallery/page.tsx','src/app/programs/[slug]/page.tsx','src/app/api/data/route.ts','pages/contact.tsx']).map(p=>p.path);
 assert.deepEqual(paths,['/','/about','/contact','/gallery']);
});
test('website entry uses a content-derived editor script URL',()=>{
 const {EDITOR_BRIDGE_SRC,versionEditorBridgeScript}=load('lib/website-editor/server.ts');
 assert.match(EDITOR_BRIDGE_SRC,/^\/mgco-editor\.js\?v=[a-f0-9]{12}$/);
 assert.equal(versionEditorBridgeScript('<script defer src="/mgco-editor.js?v=old" />'),`<script defer src="${EDITOR_BRIDGE_SRC}" />`);
 assert.equal(versionEditorBridgeScript(`<script defer src="${EDITOR_BRIDGE_SRC}" />`),`<script defer src="${EDITOR_BRIDGE_SRC}" />`);
});
test('copied components can be selected, edited, moved and restored across document updates',async()=>{
 const {dom,w,send,messages}=await setup(undefined,true);send({type:'connect'});
 const source=w.document.querySelector('main');source.insertAdjacentHTML('beforeend','<section class="card"><h2>Welcome</h2><a href="/about">Learn more</a></section>');
 const section=source.querySelector('section');section.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));
 send({type:'copy'});const html=messages.filter(m=>m.type==='copied').at(-1).html;
 assert.match(html,/Welcome/);assert.match(html,/class="card"/);
 const {validateDocument}=load('lib/website-editor/schema.ts');
 const component={id:'copied-1',kind:'component',text:'Copied component',html};
 const document={version:1,patches:[{...patch,blocks:[component],x:25,y:40}]};
 assert.deepEqual(validateDocument(document),document);
 send({type:'document',document});
 const pasted=w.document.querySelector('[data-mgco-block="copied-1"]');assert.equal(pasted.querySelector('h2').textContent,'Welcome');
 assert.equal(w.document.querySelector('p').style.translate,'25px 40px');
 pasted.querySelector('h2').dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));
 const selection=messages.filter(m=>m.type==='component-selected').at(-1).element;assert.equal(selection.blockId,'copied-1');assert.equal(selection.text,'Welcome');
 send({type:'component-edit',blockId:'copied-1',path:selection.path,field:'text',value:'New welcome'});
 const updated=messages.filter(m=>m.type==='component-updated').at(-1).html;assert.match(updated,/New welcome/);
 send({type:'component-edit',blockId:'copied-1',path:selection.path,field:'style',key:'color',value:'#ff0000'});
 const styled=messages.filter(m=>m.type==='component-updated').at(-1).html;assert.match(styled,/color: rgb\(255, 0, 0\)/);
 assert.doesNotThrow(()=>validateDocument({version:1,patches:[{...patch,blocks:[{...component,html:styled}]}]}));
 send({type:'document',document:{version:1,patches:[{...patch,blocks:[{...component,html:updated,x:120,y:80}]}]}});
 assert.equal(w.document.querySelector('[data-mgco-block]').querySelector('h2').textContent,'New welcome');
 assert.equal(w.document.querySelector('[data-mgco-block]').style.translate,'120px 80px');
 send({type:'document',document:{version:1,patches:[]}});assert.equal(w.document.querySelectorAll('[data-mgco-block]').length,0);dom.window.close();
});
test('copied component validation rejects active content and unsafe links',()=>{
 const {validateDocument}=load('lib/website-editor/schema.ts');
 const base={...patch,blocks:[{id:'x',kind:'component',text:'Copy',html:'<div><a href="/about">Safe</a></div>'}]};
 assert.doesNotThrow(()=>validateDocument({version:1,patches:[base]}));
 for(const html of ['<div onclick="alert(1)">Bad</div>','<script>alert(1)</script>','<a href="javascript:alert(1)">Bad</a>'])
  assert.throws(()=>validateDocument({version:1,patches:[{...base,blocks:[{...base.blocks[0],html}]}]}));
});

