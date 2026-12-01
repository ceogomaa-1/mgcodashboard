// Real EBCA markup in an isolated browser. Upload/save/publish requests are mocked;
// no test content or media is written to EBCA or Supabase.
const assert=require('node:assert/strict');const {chromium}=require('playwright-core');
const {EDITOR_BRIDGE}=require('./load-ts.cjs')()('lib/website-editor/bridge.ts');
const png=require('node:fs').readFileSync('public/jarvis-logo.png');
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const context=await browser.newContext({viewport:{width:1500,height:1000}});let published={version:1,patches:[]},draft=null,uploadCount=0,publishStatus="VERIFYING";
 const asset={path:'/mgco-media/test-photo.png',storagePath:'test/uploads/test-photo.png',previewUrl:'https://media.example.test/photo.png'};
 await context.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());const json=body=>route.fulfill({contentType:'application/json',body:JSON.stringify(body)});
  if(u.hostname==='media.example.test'||u.pathname==='/mgco-media/test-photo.png')return route.fulfill({contentType:'image/png',body:png});
  if(u.hostname.endsWith('.supabase.co')){assert(u.pathname.includes('/storage/v1/object/upload/sign/'));uploadCount++;return json({Key:asset.storagePath});}
  if(!process.env.EDITOR_TEST_LIVE_BRIDGE&&u.hostname==='ebca-sports-club.vercel.app'&&u.pathname==='/mgco-editor.js')return route.fulfill({contentType:'application/javascript',body:EDITOR_BRIDGE});
  if(u.hostname==='ebca-sports-club.vercel.app'&&u.pathname==='/mgco-content.json')return json(published);
  if(u.hostname==='www.mgcodashboard.com'){
   if(u.pathname==='/api/client/workspace')return json({client:{id:'test',industry:'Retail'},settings:{features:{rue:true},frozen:false},integration:{}});
   if(u.pathname==='/api/client/jarvis/uploads')return json({path:asset.storagePath,token:'test-only'});
   if(u.pathname==='/api/client/website-editor'){
    if(u.searchParams.has('deployment'))return json({status:publishStatus});
    if(req.method()==='GET')return json({head:'a'.repeat(40),installed:true,websiteUrl:'https://ebca-sports-club.vercel.app/',document:published,draft,pages:[{path:'/',label:'Home'},{path:'/about',label:'About'},{path:'/gallery',label:'Gallery'}]});
    const body=req.postDataJSON();if(body.action==='media')return json(asset);
    if(body.action==='draft'){draft={document:body.document,baseSha:body.baseSha,assets:body.assets};return json({saved:true});}
    if(body.action==='publish'){published=body.document;draft={document:body.document,baseSha:'b'.repeat(40),pendingHead:'b'.repeat(40),assets:body.assets};return json({head:'b'.repeat(40),published:true});}
    throw Error('Unexpected action '+body.action);
   }
   if(process.env.EDITOR_TEST_ORIGIN){const response=await route.fetch({url:process.env.EDITOR_TEST_ORIGIN+u.pathname+u.search});return route.fulfill({response});}return route.continue();
  }
  return route.continue();
 });
 const p=await context.newPage();p.setDefaultTimeout(60000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('https://www.mgcodashboard.com/client/website-editor',{waitUntil:'domcontentloaded',timeout:120000});
 const picker=p.getByLabel('Website page');await picker.waitFor();
 const frame=()=>p.frameLocator('iframe[title="Private website editing preview"]');
 await frame().locator('img[srcset]').first().waitFor({timeout:60000});
 await p.waitForFunction(()=>[...document.querySelectorAll('select[aria-label="Website page"] option')].some(o=>o.value==='/programs/soccer'));
 const img=frame().locator('img[srcset]').first();await img.dispatchEvent('click');await p.getByRole('button',{name:'Replace with an upload'}).waitFor();
 const original=await img.getAttribute('src');await p.locator('input[type=file]').setInputFiles({name:'replacement.png',mimeType:'image/png',buffer:png});
 await p.waitForFunction(()=>document.querySelector('input[aria-label="Page path"]'));
 await frame().locator('img[src="https://media.example.test/photo.png"]').waitFor();
 assert(await frame().locator('img[src="https://media.example.test/photo.png"]').evaluate(i=>!i.srcset));
 await p.getByRole('button',{name:'Undo',exact:true}).click();await frame().locator('img[src='+JSON.stringify(original)+'][srcset]').waitFor();
 await p.getByRole('button',{name:'Redo',exact:true}).click();await frame().locator('img[src="https://media.example.test/photo.png"]').waitFor();
 await picker.selectOption('/about');await frame().locator('h1').waitFor();await p.getByText('Connecting the editing canvas…',{exact:true}).waitFor({state:'hidden'});
 await picker.selectOption('/');await frame().locator('img[src="https://media.example.test/photo.png"]').waitFor();
 await frame().locator('h1').first().dispatchEvent('click');await p.getByRole('button',{name:'Copy',exact:true}).click();
 await picker.selectOption('/about');await frame().locator('h1').first().waitFor();await p.getByText('Connecting the editing canvas…',{exact:true}).waitFor({state:'hidden'});
 await frame().locator('h1').first().dispatchEvent('click');await p.getByRole('button',{name:'Paste',exact:true}).click();
 const pasted=frame().locator('[data-mgco-block]').first();await pasted.waitFor();await pasted.locator('span').last().dispatchEvent('click');
 await p.getByRole('textbox',{name:'Text',exact:true}).fill('Copied EBCA heading');
 await pasted.getByText('Copied EBCA heading').waitFor();
 await pasted.scrollIntoViewIfNeeded();const dragHandle=frame().locator('[data-mgco-drag-handle]');const box=await dragHandle.boundingBox();assert(box);await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.mouse.move(box.x+box.width/2+35,box.y+box.height/2+25,{steps:5});await p.mouse.up();
 await p.waitForTimeout(250);assert.match(await pasted.evaluate(el=>el.style.translate),/px/);
 await picker.selectOption('/');await frame().locator('img[src="https://media.example.test/photo.png"]').waitFor();
 await p.getByRole('button',{name:'Save draft',exact:true}).click();await p.getByText('Draft saved privately. Your live website is unchanged.',{exact:true}).waitFor();
 await p.reload();await frame().locator('img[src="https://media.example.test/photo.png"]').waitFor();
 await p.getByRole('button',{name:'Publish changes',exact:true}).click();await p.getByText('Checking your live website',{exact:true}).waitFor();assert.equal(await p.getByRole('progressbar').getAttribute('aria-valuenow'),'3');assert.equal(await p.getByText('Published. Your website is live.',{exact:true}).count(),0);await p.reload();await p.getByRole('status',{name:'Publishing progress'}).waitFor();await p.getByText('Checking your live website',{exact:true}).waitFor();await p.screenshot({path:'artifacts/editor/studio-publishing.png',fullPage:true});publishStatus='READY';await p.getByText('Published. Your website is live.',{exact:true}).waitFor({timeout:20000});assert.equal(await p.getByRole('progressbar').getAttribute('aria-valuenow'),'4');assert.equal(published.patches[0].src,asset.path);assert.equal(uploadCount,1);
 const visitor=await context.newPage();await visitor.goto('https://ebca-sports-club.vercel.app/',{waitUntil:'networkidle'});const live=visitor.locator('img[src="/mgco-media/test-photo.png"]');await live.waitFor();await visitor.waitForFunction(()=>{const i=document.querySelector('img[src="/mgco-media/test-photo.png"]');return i?.complete&&i.naturalWidth>0&&!i.srcset&&i.currentSrc.endsWith('/mgco-media/test-photo.png');},{},{timeout:15000});
 const visitorAbout=await context.newPage();await visitorAbout.goto('https://ebca-sports-club.vercel.app/about',{waitUntil:'networkidle'});await visitorAbout.locator('[data-mgco-block]').getByText('Copied EBCA heading').waitFor();
 assert(!await visitor.locator('[data-mgco-overlay]').count());assert.deepEqual(errors,[]);
 console.log('PASS: real EBCA photo upload, cross-page component copy/paste/edit/drag, draft reload, simulated publish, and visitor render. No live content changed.');
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});

