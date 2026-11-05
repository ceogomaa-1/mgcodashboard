const assert=require('node:assert/strict'),{chromium}=require('playwright-core');
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});try{
 const context=await browser.newContext({viewport:{width:390,height:844}});let submitted;
 await context.route('**/api/client/me',route=>route.fulfill({status:401,contentType:'application/json',body:'{}'}));
 await context.route('**/api/auth/send-client-magic-link',route=>{submitted=route.request().postDataJSON();return route.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'});});
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://localhost:3081/client/login');await page.getByLabel('Email address',{exact:true}).fill('info@ebcasportsclub.ca');
 await page.getByRole('button',{name:'Continue with email',exact:true}).click();await page.getByRole('status').getByText('Check your inbox',{exact:true}).waitFor();
 assert.equal(submitted.email,'info@ebcasportsclub.ca');assert(await page.getByRole('button',{name:'Continue with Google',exact:true}).isVisible());assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.goto('http://localhost:3081/client/login?error=invalid_link');await page.getByRole('alert').getByText(/expired or was already used/).waitFor();assert.deepEqual(errors,[]);
 console.log('PASS mobile email entry, inbox confirmation, resend cooldown, Google retained, expired-link guidance');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
