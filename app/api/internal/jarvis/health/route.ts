import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { capturePage } from "@/lib/jarvis/verification";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=120;
// Read-only smoke check on our own public page; no arbitrary URL or website mutations.
export async function POST(req:Request) {
  const secret=process.env.JARVIS_INTERNAL_SECRET;
  if(!secret||req.headers.get('authorization')!==`Bearer ${secret}`)return NextResponse.json({error:'Unauthorized'},{status:401});
  try {
    const id=randomUUID();
    const evidence=await capturePage({url:'https://www.mgcodashboard.com',path:'/techops/login',jobId:id,stage:'health'});
    return NextResponse.json({browserStarted:true,viewports:evidence.map(e=>({viewport:e.viewport,textPresent:!!e.text,errors:e.errors})),evidenceId:id});
  }catch(error){console.error('Rue browser health',error);return NextResponse.json({browserStarted:false},{status:503});}
}
