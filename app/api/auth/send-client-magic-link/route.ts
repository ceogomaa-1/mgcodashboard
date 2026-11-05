import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { Resend } from 'resend';

export const dynamic='force-dynamic';
export const runtime='nodejs';
const SITE='https://www.mgcodashboard.com';
const escapeHtml=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');

export async function POST(req:NextRequest) {
  const origin=req.headers.get('origin');
  if(origin && origin!==new URL(req.url).origin)return NextResponse.json({error:'Please request your link from the client login page.'},{status:403});
  const body=await req.json().catch(()=>null);
  const email=typeof body?.email==='string'?body.email.trim().toLowerCase():'';
  if(email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return NextResponse.json({error:'Enter a valid email address.'},{status:400});
  try {
    const ip=req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const {data:allowed,error:limitError}=await supabaseAdmin.rpc('claim_client_email_login',{email_key:'email:'+hash(email),ip_key:'ip:'+hash(ip)});
    if(limitError)throw new Error('Sign-in throttling unavailable');
    if(!allowed)return NextResponse.json({error:'Please wait a minute before requesting another sign-in link.'},{status:429,headers:{'Retry-After':'60'}});
    // Exact address match, ignoring case; wildcard characters in an address remain literal.
    const {data:client,error:lookupError}=await supabaseAdmin.from('clients').select('id,business_name,owner_email').ilike('owner_email',email.replace(/[\\%_]/g,'\\$&')).maybeSingle();
    if(lookupError)throw new Error('Client lookup unavailable');
    // Do not reveal which emails have client accounts, and never create unassigned accounts.
    if(!client)return NextResponse.json({ok:true});
    if(!process.env.RESEND_API_KEY)throw new Error('Sign-in mail unavailable');
    const {data,error}=await supabaseAdmin.auth.admin.generateLink({type:'magiclink',email,options:{redirectTo:`${SITE}/client/auth/callback`}});
    if(error||!data.properties?.hashed_token)throw new Error('Sign-in link unavailable');
    const magicLink=`${SITE}/client/auth/callback?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=email`;
    const name=escapeHtml(client.business_name||'your business');
    const {error:mailError}=await new Resend(process.env.RESEND_API_KEY).emails.send({
      from:'MG&CO Technologies <onboarding@mgcodashboard.com>',to:[email],subject:'Your MG&CO Dashboard sign-in link',
      text:`Sign in to your MG&CO client dashboard: ${magicLink}\n\nThis link is private and can be used once. No Google account or password is needed. If you did not request it, ignore this email.`,
      html:`<!doctype html><html lang="en"><body style="margin:0;background:#10141d;color:#f7f7fb;font-family:Arial,sans-serif;padding:32px 16px"><div style="max-width:480px;margin:auto;padding:32px;border:1px solid #343945;border-radius:24px;background:#1b202b"><p style="color:#e7b78b;font-size:12px;letter-spacing:2px">MG&amp;CO TECHNOLOGIES</p><h1 style="font-size:28px">Your dashboard is ready</h1><p style="line-height:1.6;color:#cbd0da">Sign in to ${name} with the button below. No Google account or password is needed.</p><p style="margin:32px 0"><a href="${magicLink}" style="display:inline-block;background:#edb07d;color:#171717;padding:15px 24px;border-radius:12px;font-weight:bold;text-decoration:none">Sign in to dashboard</a></p><p style="font-size:13px;line-height:1.6;color:#aeb5c2">This private link can be used once. If it expires, request a new one from the login page. If you did not request it, you can ignore this email.</p></div></body></html>`,
    });
    if(mailError)throw new Error('Sign-in email not accepted');
    return NextResponse.json({ok:true});
  }catch(error){
    console.error('Client email sign-in unavailable',error instanceof Error?error.message:'Unknown failure');
    return NextResponse.json({error:'We could not send your sign-in link just yet. Please try again shortly.'},{status:503});
  }
}
