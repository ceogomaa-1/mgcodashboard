const test=require('node:test'),assert=require('node:assert/strict'),loader=require('./load-ts.cjs');
const load=loader(),m=load('lib/billing/model.ts'),c=load('lib/client-controls.ts');
const normal={features:{...c.defaultFeatures},frozen:false,revision:0};
test('every industry keeps its previous modules, with billing opt-in',()=>{
 for(const industry of ['Restaurant','Real Estate','Healthcare','Retail','trades_contractors','Legal Services','Financial Services','Automotive','Home Services','Hospitality','Technology','Other','Healthcare / Medical','Law Firm','Dental / Orthodontics','Auto Dealership','Fitness / Gym','Construction','Property management','Law firms','Clinics','Salons & spas','Professional services','Custom operations']){
  assert.equal(c.featureAllowed(normal,'calendar',industry),true);assert.equal(c.featureAllowed(normal,'billing',industry),false);
 }
 assert.equal(c.featureAllowed(normal,'healthcare','Healthcare / Medical'),false);
 assert.equal(c.featureAllowed(normal,'reservations','Restaurant'),true);
 assert.equal(c.featureAllowed(normal,'reservations','Retail'),false);
});
test('freezing blocks every operational module while preserving enabled billing/support',()=>{
 const frozen={...normal,frozen:true,features:{...normal.features,billing:true}};
 for(const industry of ['Restaurant','Real Estate','Healthcare','Retail','trades_contractors'])for(const f of c.eligibleFeatures(industry))assert.equal(c.featureAllowed(frozen,f,industry),['billing','support'].includes(f));
 assert.equal(c.featureAllowed({...frozen,features:{...frozen.features,support:false}},'support','Restaurant'),false);
});
test('route mapping covers deep industry routes and all services',()=>{
 for(const [path,feature] of [['/client/contractor/jobs/new','contractor_jobs'],['/api/contractor/portfolio/abc','contractor_portfolio'],['/client/contractor/services','contractor_services'],['/dashboard/retail-ledger','retail'],['/api/healthcare/patients/abc','healthcare'],['/client/listings','listings'],['/api/client/jarvis/requests','rue'],['/client/billing','billing']])assert.equal(c.featureForPath(path),feature);
 assert.equal(c.featureForView('constructor'),null);
});
test('TechOps requires a server-managed claim or explicit allowlist',()=>{
 assert.equal(c.isTrustedTechOps({user_metadata:{role:'techops'}},'client@example.com'),false);
 assert.equal(c.isTrustedTechOps({},'anyone@mgcotechnologies.com'),false);
 assert.equal(c.isTrustedTechOps({app_metadata:{role:'techops'}},'staff@example.com'),true);
 assert.equal(c.isTrustedTechOps({},'staff@example.com',['staff@example.com']),true);
});
test('monthly schedules clamp month-end without losing original anchor',()=>{
 assert.equal(m.monthlyDueDate('2026-01-31',2026,1),'2026-02-28');assert.equal(m.monthlyDueDate('2026-01-31',2026,2),'2026-03-31');assert.equal(m.monthlyDueDate('2024-01-31',2024,1),'2024-02-29');assert.equal(m.monthlyDueDate('2026-12-15',2026,10),null);
 assert.equal(m.validDate('2026-02-30'),false);
});
const invoice={id:'inv:test',status:'PARTIALLY_PAID',location_id:'location',timezone:'America/Toronto',public_url:'https://squareup.com/pay-invoice/test',payment_requests:[{uid:'deposit',due_date:'2026-09-07',computed_amount_money:{amount:10000,currency:'CAD'},total_completed_amount_money:{amount:10000,currency:'CAD'}},{uid:'balance',due_date:'2026-09-08',computed_amount_money:{amount:30000,currency:'CAD'},total_completed_amount_money:{amount:5000,currency:'CAD'}}]};
test('split invoice only flags the unpaid installment after its local due date',()=>{
 const before=m.invoicePayments(invoice,new Date('2026-09-09T02:00:00Z'));assert.equal(before[1].overdue,false);
 const after=m.invoicePayments(invoice,new Date('2026-09-09T05:00:00Z'));assert.equal(after[0].overdue,false);assert.equal(after[1].overdue,true);assert.equal(after[1].outstanding,25000);
});
test('draft, canceled, paid, refunded and pending invoices never become missed payments',()=>{
 for(const status of ['DRAFT','CANCELED','PAID','REFUNDED','PARTIALLY_REFUNDED','PAYMENT_PENDING'])assert(m.invoicePayments({...invoice,status},new Date('2026-10-01')).every(x=>!x.overdue));
});
test('missing or inconsistent money is unknown, not a fabricated zero/paid value',()=>{
 const rows=m.invoicePayments({...invoice,payment_requests:[{due_date:'2026-01-01',computed_amount_money:{amount:10000,currency:'CAD'}}]},new Date('2026-10-01'));assert.equal(rows[0].paid,null);assert.equal(rows[0].outstanding,null);assert.equal(rows[0].overdue,false);
});
test('provider payment links reject unsafe schemes and lookalike domains',()=>{
 for(const url of ['javascript:alert(1)','https://squareup.com.evil.example/pay','https://squareup.com@evil.example','http://squareup.com/pay'])assert.equal(m.safeSquareUrl(url),null);
 assert.equal(m.safeSquareUrl('https://square.link/u/example'),'https://square.link/u/example');
});
test('manual membership validates dates, money and unexpected fields',()=>{
 const config={...m.emptyBilling,source:'manual',name:'Membership',amount:49999,first_due_date:'2026-09-30'};assert.equal(m.validateBilling(config).amount,49999);
 for(const patch of [{amount:-1},{amount:1.5},{first_due_date:'2026-02-31'},{currency:'XXX'},{name:''},{toString:'injected'}])assert.throws(()=>m.validateBilling({...config,...patch}));
});
test('access fails closed for disabled features, freezes and database outages',async()=>{
 let row=null,err=null;const db={from:()=>({select(){return this},eq(){return this},maybeSingle:async()=>({data:row,error:err})})};
 const guard=loader({'@/lib/auth/access':{getClientByAuthEmail:async()=>({ok:true,auth:{},client:{id:'client',industry:'Restaurant'}})},'@/lib/supabase/admin':{supabaseAdmin:db}})('lib/client-controls-server.ts');
 assert.equal((await guard.requireClientFeature('calendar')).ok,true);
 row={features:{calendar:false},frozen:false,revision:1};assert.equal((await guard.requireClientFeature('calendar')).status,403);
 row={features:{billing:true},frozen:true,revision:2};assert.equal((await guard.requireClientFeature('reservations')).status,403);assert.equal((await guard.requireClientFeature('billing')).ok,true);
 err={code:'42P01'};assert.equal((await guard.requireClientFeature('calendar')).status,503);
});
test('billing endpoint cannot request another client ID and checks feature before reading',async()=>{
 let observed=[];const db={from:()=>({select(){return this},eq(k,v){observed.push([k,v]);return this},maybeSingle:async()=>({data:{billing:{}},error:null})})};
 let allowed=true;const route=loader({'@/lib/client-controls-server':{requireClientFeature:async()=>allowed?{ok:true,client:{id:'own-client'}}:{ok:false,status:403,error:'disabled'}},'@/lib/supabase/admin':{supabaseAdmin:db},'@/lib/billing/square':{billingSnapshot:async()=>({configured:false})}})('app/api/client/billing/route.ts');
 assert.equal((await route.GET(new Request('https://example.com/api/client/billing?clientId=someone-else'))).status,200);assert.deepEqual(observed,[['client_id','own-client']]);allowed=false;observed=[];assert.equal((await route.GET()).status,403);assert.equal(observed.length,0);
});
