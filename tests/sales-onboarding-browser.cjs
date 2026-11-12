const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const fs = require('node:fs');
(async () => {
 const browser = await chromium.launch({channel:'msedge',headless:true});
 try {
  const page = await browser.newPage({viewport:{width:1440,height:1050}});
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  let sent;
  await page.route('**/api/salesrep/submissions',async route=>{
   assert.equal(route.request().method(),'POST'); sent=route.request().postDataJSON();
   return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({id:'test-only'})});
  });
  await page.goto('http://localhost:3083/salesrep/onboarding/new',{waitUntil:'networkidle',timeout:120000});
  await page.evaluate(()=>document.fonts.ready);
  assert(await page.evaluate(()=>[...document.fonts].some(f=>f.family.includes('Square Sans Text')&&f.status==='loaded')));
  await page.getByRole('heading',{name:'Business Information'}).waitFor();
  fs.mkdirSync('artifacts/sales',{recursive:true});
  await page.screenshot({path:'artifacts/sales/onboarding-desktop.png',fullPage:true});
  for(const width of [1440,1024,768,390,360]) {
   await page.setViewportSize({width,height:1000});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`onboarding overflow ${width}`);
  }
  await page.screenshot({path:'artifacts/sales/onboarding-mobile.png',fullPage:true});
  const next=()=>page.getByRole('button',{name:'Continue',exact:true}).click();
  await next();await page.getByText('Business name is required.',{exact:true}).waitFor();
  await page.getByLabel('Business Name',{exact:false}).fill('Verification Client');
  await page.getByLabel('Industry',{exact:false}).selectOption('Restaurant');
  await page.getByLabel('Owner / Contact Name',{exact:false}).fill('Test Contact');
  await page.getByLabel('Phone Number',{exact:false}).fill('+15555550123');
  await page.getByLabel('Email Address',{exact:false}).fill('test@example.invalid');
  await next();await page.getByRole('heading',{name:'Current Operations'}).waitFor();
  await page.getByLabel('Business Hours',{exact:false}).selectOption({index:1});
  await page.getByLabel('Estimated Monthly Call Volume',{exact:false}).selectOption({index:1});
  await page.getByLabel('Current Receptionist Setup',{exact:false}).selectOption({index:1});
  await page.getByRole('button',{name:'Back',exact:true}).click();await page.getByRole('heading',{name:'Business Information'}).waitFor();
  assert.equal(await page.getByLabel('Business Name',{exact:false}).inputValue(),'Verification Client');
  await next();await page.getByRole('heading',{name:'Current Operations'}).waitFor();
  assert.notEqual(await page.getByLabel('Business Hours',{exact:false}).inputValue(),'');
  await next();await page.getByRole('heading',{name:'Services & Deal Details'}).waitFor();
  await page.getByRole('button',{name:'AI Voice Receptionist',exact:true}).click();
  await page.getByLabel('Monthly Budget',{exact:false}).selectOption({index:1});
  await page.getByLabel('How Did They Hear About Us?',{exact:false}).selectOption({index:1});
  await next();await page.getByRole('heading',{name:'Review Proposal & Sign'}).waitFor();
  await page.getByRole('button',{name:'Submit to TechOps'}).click();
  await page.getByText('Please confirm you have reviewed the proposal.',{exact:true}).waitFor();
  await page.getByRole('button',{name:/I confirm that I have reviewed/}).click();
  const canvas=page.locator('canvas');await canvas.scrollIntoViewIfNeeded();const box=await canvas.boundingBox();
  await page.mouse.move(box.x+25,box.y+40);await page.mouse.down();await page.mouse.move(box.x+80,box.y+70,{steps:10});await page.mouse.up();
  await page.getByRole('button',{name:'Confirm Signature'}).click();await page.getByText('Document signed',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Submit to TechOps'}).click();await page.getByRole('heading',{name:'Submitted!'}).waitFor();
  assert.equal(sent.business_name,'Verification Client');assert(sent.signature_data_url.startsWith('data:image/png'));assert.equal(sent.services_interested[0],'AI Voice Receptionist');
  assert(await page.locator('.sales-workspace').isVisible());
  await page.getByRole('button',{name:'Submit Another Client'}).click();await page.getByRole('heading',{name:'Business Information'}).waitFor();
  assert.equal(await page.getByLabel('Business Name',{exact:false}).inputValue(),'');
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.locator('.sales-input').first().evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
  assert.deepEqual(errors,[]);console.log('PASS: shared font, desktop/mobile layout, all four steps, back navigation and data retention, validation, signature, mocked submission, success/reset, reduced motion');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
