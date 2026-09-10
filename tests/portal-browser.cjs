const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require(process.env.MGCO_PLAYWRIGHT_PATH||'playwright');
const fixture=require('./portal-browser-fixture.cjs');
const root='http://localhost:3081';
const ref=process.env.NEXT_PUBLIC_SUPABASE_URL?new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname.split('.')[0]:'hncjufossxegrxmqnamz';
const cookie=(portal,value)=>({name:`sb-${ref}-${portal}-auth-token`,value:'base64-'+Buffer.from(JSON.stringify(value)).toString('base64url'),domain:'localhost',path:'/'});
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try {
  const context=await browser.newContext();
  context.setDefaultTimeout(15000);
  await context.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.hostname==='localhost') return route.continue();
   if(url.hostname.endsWith('.supabase.co')) {
    const response=await fixture.handle(req.url(),{headers:req.headers(),body:req.postData()});
    return route.fulfill({status:response.status,body:await response.text(),headers:Object.fromEntries(response.headers)});
   }
   return route.abort();
  });
  // Use expired staff tokens to exercise server refresh and response cookies.
  await context.addCookies([cookie('techops',fixture.session(fixture.staff,true))]);
  const staff=await context.newPage();
  staff.on('framenavigated', frame=>{if(frame===staff.mainFrame()) console.log('Staff navigation:',new URL(frame.url()).pathname)});
  await staff.goto(root+'/techops/dashboard',{waitUntil:'domcontentloaded'});
  console.log('Staff page:', new URL(staff.url()).pathname);
  await staff.getByRole('heading',{name:'TechOps Dashboard'}).waitFor();
  const client=await context.newPage();
  await client.goto(root+'/client/auth/callback?token_hash=isolated&type=magiclink',{waitUntil:'domcontentloaded'});
  console.log('Client callback:', new URL(client.url()).pathname);
  await client.getByRole('heading',{name:'Session verification restaurant',exact:true}).waitFor();
  const cookies=await context.cookies();
  assert(cookies.some(c=>c.name===`sb-${ref}-techops-auth-token`));
  assert(cookies.some(c=>c.name===`sb-${ref}-client-auth-token`));
  assert.equal((await (await staff.request.get(root+'/api/techops/me')).json()).email,fixture.staff.email);
  assert.equal((await (await client.request.get(root+'/api/client/me')).json()).client.owner_email,fixture.clientUser.email);
  await staff.reload({waitUntil:'domcontentloaded'});
  await client.reload({waitUntil:'domcontentloaded'});
  await staff.goto(root+'/techops/login',{waitUntil:'domcontentloaded'});
  await staff.waitForURL('**/techops/dashboard');
  await client.goto(root+'/client/login',{waitUntil:'domcontentloaded'});
  await client.waitForURL('**/client/dashboard');
  await staff.getByRole('button',{name:'Open',exact:true}).click();
  await staff.waitForURL('**/techops/clients/*');
  await staff.goBack({waitUntil:'domcontentloaded'});
  await staff.getByRole('heading',{name:'TechOps Dashboard'}).waitFor();
  await client.goto(root+'/client/auth/callback?code=already-used',{waitUntil:'domcontentloaded'});
  await client.waitForURL('**/client/dashboard');
  // Actual browser SDK sign-out must leave staff cookie and server identity intact.
  await client.locator('.client-account-menu summary').click();
  await client.getByRole('button',{name:'Sign out',exact:true}).click();
  await client.waitForURL('**/client/login');
  assert.equal((await staff.request.get(root+'/api/techops/me')).status(),200);
  assert.equal((await client.request.get(root+'/api/client/me')).status(),401);
  console.log('PASS shared-browser accounts, expired-token refresh, reload, Back, login resume, consumed callback and isolated sign-out');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
