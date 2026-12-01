// Browser UI regression with isolated API fixtures; no production writes or AI calls.
const assert=require('node:assert/strict'),{chromium}=require('playwright-core'),fixture=require('./portal-browser-fixture.cjs');
const {defaultFeatures}=require('./load-ts.cjs')()('lib/client-controls.ts');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try {
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await context.addCookies([{name:'sb-hncjufossxegrxmqnamz-client-auth-token',value:'base64-'+Buffer.from(JSON.stringify(fixture.session(fixture.clientUser))).toString('base64url'),domain:'localhost',path:'/'}]);
  const messages=[{id:'earlier',role:'user',content:'Keep my brand orange.'},{id:'earlier-reply',role:'assistant',content:'We can use orange accents.'}];let attempts=0,requestId,live=false;
  await context.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
   if(url.hostname.endsWith('.supabase.co')){const r=await fixture.handle(req.url(),{headers:req.headers(),body:req.postData()});return route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:await r.text()});}
   if(url.hostname!=='localhost')return route.abort();
   if(url.pathname==='/api/client/workspace')return json({client:{id:fixture.clientUser.id,business_name:'Rue browser fixture',industry:'Restaurant',status:'Active'},integration:{},settings:{features:defaultFeatures,frozen:false,revision:0}});
   if(url.pathname==='/api/client/voice-agent/analytics')return json({connected:false});
   if(url.pathname==='/api/restaurant/site-visits')return json({total30d:0,uniqueVisitors30d:0,byDay:{},topReferrers:[],deviceSplit:{mobile:0,desktop:0,tablet:0}});
   if(url.pathname==='/api/restaurant/reservations')return json({reservations:[]});
   if(url.pathname==='/api/client/website')return json({websiteUrl:null});
   if(url.pathname==='/api/client/jarvis'){
    if(req.method()==='GET')return json({messages,before:null});
    const id=req.postData().match(/name="requestId"\r\n\r\n([^\r\n]+)/)[1];attempts++;
    if(attempts===1){requestId=id;messages.push({id,role:'user',content:'Change the heading to Welcome.'});return json({error:'SECRET_INTERNAL_STACK_TRACE provider credentials invalid'},503);}
    assert.equal(id,requestId,'retry after reload must reuse the same turn ID');
    const reply='Your request is saved. Follow its progress in Activity.';messages.push({id:id+'-reply',role:'assistant',content:reply,automationStatus:'queued'});return json({ok:true,reply,automation:{status:'queued',requestId:id}});
   }
   if(url.pathname==='/api/client/jarvis/requests')return json({requests:[{id:requestId||'pending',user_message:'Change the heading to Welcome.',status:live?'deployed':'working',phase:live?'verified':'preview_check',verified:live,created_at:new Date().toISOString()}]});
   if(url.pathname.startsWith('/api/'))return json({reports:[],report:null});
   return route.continue();
  });
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://localhost:3081/client/dashboard');
  await page.getByRole('button',{name:'Open Rue client portal'}).click();
  const dialog=()=>page.getByRole('dialog',{name:'Rue client portal'});
  await dialog().getByText('Keep my brand orange.',{exact:true}).waitFor();
  await dialog().locator('textarea').fill('Change the heading to Welcome.');await dialog().getByRole('button',{name:'Send message'}).click();
  await dialog().getByText(/I couldn't finish responding just yet/).waitFor();assert(!await page.getByText('SECRET_INTERNAL_STACK_TRACE',{exact:false}).count());
  await page.reload();await page.getByRole('button',{name:'Open Rue client portal'}).click();
  await dialog().getByText('Keep my brand orange.',{exact:true}).waitFor();assert.equal(await dialog().locator('textarea').inputValue(),'Change the heading to Welcome.');
  await dialog().getByRole('button',{name:'Send message'}).click();await dialog().getByText('Your request is saved. Follow its progress in Activity.',{exact:true}).waitFor();
  assert.equal(await dialog().getByText('Change the heading to Welcome.',{exact:true}).count(),1);
  await dialog().getByText('Checking mobile and desktop previews',{exact:true}).waitFor();
  await dialog().getByRole('button',{name:'Activity',exact:true}).click();await dialog().getByText('Checking mobile and desktop previews',{exact:true}).waitFor();assert.equal(await dialog().getByText('Verified live',{exact:true}).count(),0);
  live=true;await dialog().getByRole('button',{name:'Chat',exact:true}).click();await dialog().getByRole('button',{name:'Activity',exact:true}).click();await dialog().getByText('Verified live',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);assert.deepEqual(errors,[]);
  console.log('PASS mobile saved history, retry after reload, stable request ID, hidden internal errors, unique messages and honest activity status');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
