import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);

  const token_hash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as "magiclink" | "email" | null;

  if (!token_hash || !type) {
    return NextResponse.redirect(
      new URL("/client/login?error=invalid_link", url.origin)
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash, type });

  if (error) {
    await supabase.auth.signOut();
    return NextResponse.redirect(
      new URL("/client/login?error=invalid_link", url.origin)
    );
  }

  return NextResponse.redirect(new URL("/client/dashboard", url.origin));
}
