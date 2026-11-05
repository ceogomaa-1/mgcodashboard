const test=require('node:test'),assert=require('node:assert/strict'),loader=require('./load-ts.cjs');
const {NextRequest}=require('next/server');
function setup(options={}) {
 const sent=[],generated=[],matches=[];process.env.RESEND_API_KEY='isolated-test';
 const db={rpc:async()=>({data:options.allowed!==false}),from:()=>({select(){return this},ilike(column,value){matches.push([column,value]);return this},maybeSingle:async()=>({data:options.unknown?null:{id:'client',business_name:'EBCA <Sport>',owner_email:'info@ebcasportsclub.ca'}})}),auth:{admin:{generateLink:async args=>{generated.push(args);return {data:{properties:{hashed_token:'private-token'}},error:null}}}}};
 const route=loader({'@/lib/supabase/admin':{supabaseAdmin:db},resend:{Resend:class{emails={send:async body=>{sent.push(body);return {error:options.deliveryError?{message:'PRIVATE_PROVIDER_DETAIL'}:null}}}}}})('app/api/auth/send-client-magic-link/route.ts');
 const request=(email,origin='https://www.mgcodashboard.com')=>new NextRequest('https://www.mgcodashboard.com/api/auth/send-client-magic-link',{method:'POST',headers:{'content-type':'application/json',origin},body:JSON.stringify({email,business_name:'FORGED NAME'})});
 return {route,request,sent,generated,matches};
}
test('assigned email gets a canonical private link, with server-owned business name',async()=>{
 const h=setup();const res=await h.route.POST(h.request(' Info@EBCASportsClub.ca '));assert.equal(res.status,200);
 assert.deepEqual(h.matches,[['owner_email','info@ebcasportsclub.ca']]);assert.equal(h.generated[0].email,'info@ebcasportsclub.ca');
 assert.deepEqual(h.sent[0].to,['info@ebcasportsclub.ca']);assert(h.sent[0].html.includes('https://www.mgcodashboard.com/client/auth/callback?token_hash='));assert(h.sent[0].html.includes('EBCA &lt;Sport&gt;'));assert(!h.sent[0].html.includes('FORGED NAME'));assert(!JSON.stringify(await res.json()).includes('private-token'));
});
test('unknown address gets the same generic response but no account or email is created',async()=>{
 const h=setup({unknown:true});assert.deepEqual(await (await h.route.POST(h.request('unknown@example.test'))).json(),{ok:true});assert.equal(h.generated.length,0);assert.equal(h.sent.length,0);
});
test('email wildcard characters remain literal in profile lookup',async()=>{
 const h=setup({unknown:true});await h.route.POST(h.request('some_%@example.test'));assert.equal(h.matches[0][1],'some\\_\\%@example.test');
});
test('cross-origin and malformed requests cannot send email',async()=>{
 const h=setup();assert.equal((await h.route.POST(h.request('x@example.test','https://attacker.test'))).status,403);assert.equal((await h.route.POST(h.request('not-an-email'))).status,400);assert.equal(h.sent.length,0);
});
test('duplicate requests are throttled before token generation',async()=>{
 const h=setup({allowed:false});const res=await h.route.POST(h.request('x@example.test'));assert.equal(res.status,429);assert.equal(h.generated.length,0);
});
test('mail failures are honest and never return internal provider details',async()=>{
 const h=setup({deliveryError:true});const res=await h.route.POST(h.request('x@example.test'));assert.equal(res.status,503);assert(!(await res.text()).includes('PRIVATE_PROVIDER_DETAIL'));
});
