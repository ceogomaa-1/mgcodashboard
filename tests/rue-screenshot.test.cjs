const test=require('node:test'),assert=require('node:assert/strict'),sharp=require('sharp');
test('long-page evidence uses bounded viewport captures and stitches the full image',async()=>{
 const png=await sharp({create:{width:100,height:100,channels:3,background:'#123456'}}).png().toBuffer();let top=0,shots=0,detached=false;
 const page={context:()=>({newCDPSession:async()=>({send:async(method,options)=>{assert.equal(method,'Page.captureScreenshot');assert.equal(options.captureBeyondViewport,false);shots++;return {data:png.toString('base64')}},detach:async()=>{detached=true}})}),evaluate:async(fn,arg)=>{if(typeof arg==='number')top=Math.min(arg,150);return top},waitForTimeout:async()=>{}};
 const {screenshotPage}=require('./load-ts.cjs')({'@/lib/supabase/admin':{supabaseAdmin:{}}})('lib/jarvis/verification.ts');const result=await screenshotPage(page,{width:100,height:100},250);const meta=await sharp(result).metadata();assert.equal(meta.width,100);assert.equal(meta.height,250);assert.equal(shots,3);assert(detached);
});
