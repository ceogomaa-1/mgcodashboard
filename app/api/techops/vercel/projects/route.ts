// app/api/techops/vercel/projects/route.ts
import { NextResponse } from "next/server";
import { requireTechOps } from "@/lib/auth/access";
import { listProjects } from "@/lib/vercel/api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const auth = await requireTechOps();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const warnings: string[] = [];
    const projects = await listProjects(warnings);
    return NextResponse.json({ projects, warnings }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to list Vercel projects.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
