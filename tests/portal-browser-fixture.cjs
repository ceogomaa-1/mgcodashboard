// Isolated browser verification only. No requests reach live providers.
const staff = {id:'11111111-1111-4111-8111-111111111111',email:'staff@mgcotechnologies.com',role:'authenticated',aud:'authenticated',app_metadata:{role:'techops'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
const clientUser = {...staff,id:'22222222-2222-4222-8222-222222222222',email:'demo@example.invalid',app_metadata:{}};
function session(user, expired=false) {
 const exp=Math.floor(Date.now()/1000)+(expired?-3600:3600);
 const access_token=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({...user,sub:user.id,exp})).toString('base64url')+'.isolated-test';
 return {access_token,refresh_token:user.email,token_type:'bearer',expires_in:3600,expires_at:exp,user};
}
function actor(headers){try {const jwt=(new Headers(headers).get('authorization')||'').split(' ')[1];return JSON.parse(Buffer.from(jwt.split('.')[1],'base64url').toString()).email===staff.email?staff:clientUser;}catch{return clientUser;}}
async function handle(input,options={}) {
 const url=new URL(typeof input==='string'?input:input.url||String(input));
 const headers=options.headers||input.headers;
 if(url.pathname==='/auth/v1/user') return Response.json(actor(headers));
 if(url.pathname==='/auth/v1/verify') return Response.json(session(clientUser));
 if(url.pathname==='/auth/v1/logout') return new Response(null,{status:204});
 if(url.pathname==='/auth/v1/token') {
  const body=JSON.parse(options.body||'{}');
  if(url.searchParams.get('grant_type')==='pkce') return Response.json({msg:'Code already used'},{status:400});
  return Response.json(session(body.refresh_token===staff.email?staff:clientUser));
 }
 if(url.pathname.startsWith('/rest/v1/')) {
  let rows=[];
  const table=url.pathname.split('/').pop();
  if(table==='clients') rows=[{id:clientUser.id,business_name:'Session verification restaurant',owner_email:clientUser.email,industry:'Restaurant',status:'ONBOARDING'}];
  if(table==='clients' && url.searchParams.has('owner_email') && !url.searchParams.get('owner_email').includes(clientUser.email)) rows=[];
  if(table==='techops_members' && (!url.searchParams.has('email')||url.searchParams.get('email').includes(staff.email))) rows=[{...staff,full_name:'Verification Staff',status:'active'}];
  if(table==='integrations') rows=[{client_id:clientUser.id,retell_connected:false,google_calendar_connected:false}];
  const object=(new Headers(headers).get('accept')||'').includes('vnd.pgrst.object');
  return Response.json(object?rows[0]||null:rows,{headers:{'content-range':`0-0/${rows.length}`}});
 }
 throw new Error('Blocked external request during verification: '+url.pathname);
}
module.exports={staff,clientUser,session,handle};
if(process.env.MGCO_SESSION_FIXTURE==='1') globalThis.fetch=handle;
