const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try {
 const page=await browser.newPage({viewport:{width:1440,height:1100}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const data={rep:{name:'Mohamed Gomaa',email:'sales@example.invalid'},customers:{data:[{id:'1',name:'North & Co.',contact:'Alex',email:'alex@example.invalid',phone:'+15555550123'}],error:null},products:{data:[{id:'1',name:'AI Receptionist',variation:'Standard',amount:19900,currency:'CAD',kind:'monthly'},{id:'2',name:'Website Design',variation:'Business',amount:150000,currency:'CAD',kind:'Product'},{id:'3',name:'Social Media',variation:'Monthly',amount:34900,currency:'CAD',kind:'monthly'},{id:'4',name:'Client Portal',variation:'Standard',amount:9900,currency:'CAD',kind:'monthly'}],error:null},sales:{data:{start:'2026-10-14T00:00:00Z',end:'2026-11-12T12:00:00Z',totals:[{currency:'CAD',gross:179900,refunds:0,net:179900,count:3,days:Array.from({length:30},(_,i)=>({date:new Date(Date.UTC(2026,9,14+i)).toISOString().slice(0,10),amount:i===4?19900:i===18?150000:i===26?10000:0}))}]},error:null},checkedAt:new Date().toISOString(),sandbox:false};
 let failed=false;
 await page.route('**/api/salesrep/workspace',route=>route.fulfill({status:failed?503:200,contentType:'application/json',body:JSON.stringify(failed?{error:'Test connection interruption'}:data)}));
 await page.goto('http://localhost:3083/salesrep/dashboard',{waitUntil:'networkidle',timeout:120000});
 await page.getByRole('heading',{name:'Sales overview'}).waitFor();
 await page.getByText('Square connected', {exact:true}).waitFor();
 await page.evaluate(()=>document.fonts.ready);
 assert(await page.evaluate(()=>document.fonts.check('14px \"Square Sans Text\"')), 'Square font must load');
 fs.mkdirSync('artifacts/sales',{recursive:true});
 await page.screenshot({path:'artifacts/sales/desktop.png',fullPage:true});
 for(const width of [1440,1024,768,390,360]){await page.setViewportSize({width,height:1000});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow ${width}`);}
 await page.screenshot({path:'artifacts/sales/mobile.png',fullPage:true});
 await page.getByRole('navigation',{name:'Sales navigation'}).getByRole('link',{name:'Clients',exact:true}).click();
 await page.getByRole('textbox').fill('no match');await page.getByText('No clients match your search.').waitFor();
 await page.getByRole('button',{name:'Clear search'}).click();await page.locator('.sales-client-row summary').click();assert(await page.getByRole('link',{name:'alex@example.invalid'}).isVisible());
 await page.getByRole('navigation',{name:'Sales navigation'}).getByRole('link',{name:'Products',exact:true}).click();
 await page.getByRole('textbox').fill('receptionist');await page.waitForFunction(()=>document.querySelectorAll('.sales-product').length===1);
 await page.getByRole('navigation',{name:'Sales navigation'}).getByRole('link',{name:'Total sales',exact:true}).click();await page.getByText('Completed payments, net of refunds').waitFor();
 failed=true;await page.getByRole('button',{name:'Refresh Square data'}).click();await page.locator('.sales-error').waitFor();assert(await page.getByText('Previously loaded data is shown below.',{exact:false}).isVisible());
 failed=false;data.customers={data:null,error:'Square is temporarily unavailable.'};await page.getByRole('button',{name:'Retry',exact:true}).click();await page.getByRole('navigation',{name:'Sales navigation'}).getByRole('link',{name:'Clients',exact:true}).click();await page.getByText('Square is temporarily unavailable.').waitFor();
 assert.deepEqual(errors,[]);console.log('PASS: responsive widths, navigation, search, details, refresh failures, partial failures, no runtime errors');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

