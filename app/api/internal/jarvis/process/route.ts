import { after, NextResponse } from "next/server";
import { requireTechOps } from "@/lib/auth/access";
import { processJarvisJob } from "@/lib/jarvis/process-job";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const maxDuration=300;
export async function POST(req:Request) {
  const secret=process.env.JARVIS_INTERNAL_SECRET;
  if (!(secret && req.headers.get("authorization")===`Bearer ${secret}`) && !(await requireTechOps()).ok) return NextResponse.json({error:"Unauthorized"},{status:401});
  const body=await req.json().catch(()=>({}));
  if (!/^[a-f0-9-]{36}$/i.test(body.jobId||"")) return NextResponse.json({error:"Invalid request"},{status:400});
  after(()=>processJarvisJob(body.jobId).catch(error=>console.error("Rue worker recovery required",body.jobId,error)));
  return NextResponse.json({accepted:true},{status:202});
}
