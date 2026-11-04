import { after, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { dispatchJarvisJob } from "@/lib/jarvis/checkpoint";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const maxDuration=60;
export async function POST(req:Request) {
  const secret=process.env.JARVIS_INTERNAL_SECRET;
  if (!secret || req.headers.get("authorization")!==`Bearer ${secret}`) return NextResponse.json({error:"Unauthorized"},{status:401});
  const {data,error}=await supabaseAdmin.rpc("rue_due_jobs");
  if(error)return NextResponse.json({error:"Recovery unavailable"},{status:503});
  const jobs=(data||[]) as {id:string}[];
  after(async()=>{await Promise.allSettled(jobs.map(job=>dispatchJarvisJob(job.id)));});
  return NextResponse.json({accepted:jobs.length});
}
