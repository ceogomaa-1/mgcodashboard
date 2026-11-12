const test = require('node:test');
const assert = require('node:assert/strict');
const loader = require('./load-ts.cjs');
const start = new Date('2026-10-14T00:00:00Z'), end = new Date('2026-11-12T12:00:00Z');
test('sales totals separate currencies, deduct refunds, and exclude incomplete payments', () => {
  const { summarizePayments } = loader()('lib/billing/sales.ts');
  const payment = (status,currency,amount,refund=0) => ({status,created_at:'2026-11-01T12:00:00Z',total_money:{currency,amount},refunded_money:{currency,amount:refund}});
  const {totals} = summarizePayments([payment('COMPLETED','CAD',10000,2000),payment('COMPLETED','USD',5000),payment('CANCELED','CAD',9000),payment('PENDING','CAD',7000)],start,end);
  assert.equal(totals.length,2); assert.equal(totals[0].net,8000); assert.equal(totals[0].count,1); assert.equal(totals[0].days.reduce((sum,d)=>sum+d.amount,0),8000); assert.equal(totals[1].net,5000);
});
test('directory consumes every page and strips unneeded customer fields', async () => {
  let calls=0;
  const {salesCustomers} = loader({'@/lib/billing/square':{squareRequest:async path=>{calls++; return path.includes('cursor=next')?{customers:[{id:'b',company_name:'Beta'}]}:{customers:[{id:'a',company_name:'Alpha',note:'private'}],cursor:'next'};}}})('lib/billing/sales.ts');
  const rows=await salesCustomers();assert.equal(calls,2);assert.equal(rows.length,2);assert.equal(rows[0].note,undefined);
});
test('repeated cursors fail instead of showing partial data',async()=>{
 const {salesCustomers}=loader({'@/lib/billing/square':{squareRequest:async()=>({customers:[],cursor:'same'})}})('lib/billing/sales.ts');
 await assert.rejects(salesCustomers(),/more records/);
});
test('workspace denies unauthenticated and inactive accounts before reading Square',async()=>{
 for(const authenticated of [false,true]) {
 let reads=0;
 const query={select(){return this},ilike(){return this},async maybeSingle(){return {data:{status:'inactive'},error:null}}};
 const {GET}=loader({'@/lib/auth/access':{requireAuthenticatedUser:async()=>authenticated?{ok:true,auth:{email:'test@example.invalid'}}:{ok:false,error:'Unauthorized',status:401}},'@/lib/supabase/admin':{supabaseAdmin:{from:()=>query}},'@/lib/billing/sales':{salesCustomers:async()=>{reads++},salesProducts:async()=>{reads++},salesTotals:async()=>{reads++}}})('app/api/salesrep/workspace/route.ts');
 assert.equal((await GET()).status,authenticated?403:401);assert.equal(reads,0);
 }
});
test('catalog includes non-monthly plans, respects location exclusions, and preserves zero prices',async()=>{
 process.env.SQUARE_LOCATION_ID='test-location';
 const objects=[{id:'item',item_data:{name:'Setup',variations:[{id:'free',item_variation_data:{name:'Trial',price_money:{amount:0,currency:'CAD'}}},{id:'hidden',absent_at_location_ids:['test-location'],item_variation_data:{name:'Hidden'}}]}},{id:'plan',subscription_plan_data:{name:'Annual service'}},{id:'annual',subscription_plan_variation_data:{name:'Annual',subscription_plan_id:'plan',phases:[{cadence:'ANNUAL',pricing:{price_money:{amount:100000,currency:'CAD'}}}]}}];
 const {salesProducts}=loader({'@/lib/billing/square':{squareRequest:async()=>({objects})}})('lib/billing/sales.ts');
 const rows=await salesProducts();assert.equal(rows.length,2);assert.equal(rows.find(p=>p.id==='free').amount,0);assert.equal(rows.find(p=>p.id==='annual').kind,'annual');
});
test('one Square section failing does not hide successful sections',async()=>{
 const query={select(){return this},ilike(){return this},async maybeSingle(){return {data:{status:'active',full_name:'Test rep'},error:null}}};
 const {GET}=loader({'@/lib/auth/access':{requireAuthenticatedUser:async()=>({ok:true,auth:{email:'test@example.invalid'}})},'@/lib/supabase/admin':{supabaseAdmin:{from:()=>query}},'@/lib/billing/sales':{salesCustomers:async()=>{throw new Error('Square unavailable')},salesProducts:async()=>[{id:'1'}],salesTotals:async()=>({totals:[]})}})('app/api/salesrep/workspace/route.ts');
 const response=await GET(),body=await response.json();assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal(body.customers.data,null);assert.equal(body.customers.error,'Square unavailable');assert.equal(body.products.data.length,1);
});
