// app/api/techops/github/repos/route.ts
import { NextResponse } from "next/server";
import { requireTechOps } from "@/lib/auth/access";
import { listRepos } from "@/lib/github/api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const auth = await requireTechOps();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const repos = await listRepos();
    return NextResponse.json({ repos }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to list GitHub repos.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
