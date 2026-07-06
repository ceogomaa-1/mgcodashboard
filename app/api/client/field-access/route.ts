// app/api/client/field-access/route.ts
// Tells the signed-in client whether they've been granted the Field app, and
// the deep-link (with their email prefilled) to open it.
import { NextResponse } from "next/server";
import { getClientByAuthEmail } from "@/lib/auth/access";
import { fieldStatus, fieldOpenUrl } from "@/lib/field/access";

export async function GET() {
  const res = await getClientByAuthEmail();
  if (!res.ok) {
    return NextResponse.json({ granted: false, error: res.error }, { status: res.status });
  }
  const email = (res.client.owner_email || res.auth.email || "").trim().toLowerCase();
  if (!email) return NextResponse.json({ granted: false }, { status: 200 });

  const st = await fieldStatus(email);
  return NextResponse.json({
    granted: !!st.granted,
    openUrl: fieldOpenUrl(email),
    email,
  });
}
