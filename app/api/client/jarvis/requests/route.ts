import { after, NextResponse } from "next/server";
import { requireClientFeature } from "@/lib/client-controls-server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { dispatchJarvisJob } from "@/lib/jarvis/checkpoint";
import { allowJarvisAutomationCall,underDailyJarvisLimit } from "@/lib/jarvis/rate-limit";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET() {
  const auth=await requireClientFeature("rue");
  if(!auth.ok)return NextResponse.json({error:"Please sign in to view your updates."},{status:auth.status});
  const {data,error}=await supabaseAdmin.from("jarvis_change_requests").select("id,user_message,status,phase,agent_steps,pipeline_version,verification,deployment_url,created_at,completed_at").eq("client_id",auth.client.id).order("created_at",{ascending:false}).limit(50);
  if(error)return NextResponse.json({error:"Your updates are temporarily unavailable. Please try again."},{status:503});
  const requests=(data||[]).map(({verification,...row})=>({...row,verified:row.status==="deployed" && row.pipeline_version===2 && Boolean(verification?.checkedAt),deployment_url:row.status==="deployed"?row.deployment_url:null,summary:row.status==="failed"?(row.phase==="restored"?"The update did not pass live checks. Your previous website version was restored.":"Your update needs our team's attention. Your request and progress are saved."):null}));
  return NextResponse.json({requests}, {headers:{"Cache-Control":"private, no-store"}});
}
export async function POST(req:Request) {
  const auth=await requireClientFeature("rue");
  if(!auth.ok)return NextResponse.json({error:"Please sign in to continue."},{status:auth.status});
  const {id}=await req.json().catch(()=>({}));
  if(typeof id!=="string" || !/^[a-f0-9-]{36}$/i.test(id))return NextResponse.json({error:"Please select an update to retry."},{status:400});
  const {data:existing}=await supabaseAdmin.from("jarvis_change_requests").select("id").eq("retry_of",id).eq("client_id",auth.client.id).maybeSingle();
  if(existing)return NextResponse.json({queued:true,id:existing.id});
  if(!allowJarvisAutomationCall(auth.client.id)||!await underDailyJarvisLimit(auth.client.id))return NextResponse.json({error:"Please wait a little before retrying another update."},{status:429});
  // A retry is a new, linked attempt based on the latest website. It cannot replay an old publish.
  const {data:old}=await supabaseAdmin.from("jarvis_change_requests").select("client_id,user_message,attachments,website_connection").eq("id",id).eq("client_id",auth.client.id).eq("status","failed").maybeSingle();
  if(!old)return NextResponse.json({error:"This update cannot be retried."},{status:409});
  const {data,error}=await supabaseAdmin.from("jarvis_change_requests").insert({...old,retry_of:id,pipeline_version:2,status:"queued"}).select("id").single();
  if(error)return NextResponse.json({error:"Could not save your retry. Please try again."},{status:503});
  after(()=>dispatchJarvisJob(data.id).catch(()=>undefined));
  return NextResponse.json({queued:true,id:data.id});
}
