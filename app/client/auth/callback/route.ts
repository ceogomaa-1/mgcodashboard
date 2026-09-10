import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);

  const code = url.searchParams.get("code");
  const token_hash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as "magiclink" | "email" | "signup" | null;
  const errorParam = url.searchParams.get("error");

  if (errorParam) {
    return NextResponse.redirect(new URL("/client/login?error=invalid_link", url.origin));
  }

  const supabase = await createClient('client');

  // PKCE flow — Supabase sends a `code`
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      const { data } = await supabase.auth.getUser();
      if (data.user) return NextResponse.redirect(new URL('/client/dashboard', url.origin));
      return NextResponse.redirect(new URL("/client/login?error=invalid_link", url.origin));
    }
    return NextResponse.redirect(new URL("/client/dashboard", url.origin));
  }

  // Token-hash flow — Supabase sends token_hash + type
  if (token_hash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash, type });
    if (error) {
      const { data } = await supabase.auth.getUser();
      if (data.user) return NextResponse.redirect(new URL('/client/dashboard', url.origin));
      return NextResponse.redirect(new URL("/client/login?error=invalid_link", url.origin));
    }
    return NextResponse.redirect(new URL("/client/dashboard", url.origin));
  }

  return NextResponse.redirect(new URL("/client/login?error=invalid_link", url.origin));
}
