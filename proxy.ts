import { createServerClient } from '@supabase/ssr';
import { NextRequest, NextResponse } from 'next/server';
import { portalCookieName, portalForPath, portalForRole } from '@/lib/supabase/portal';

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const portal = path === '/auth/callback'
    ? portalForRole(request.nextUrl.searchParams.get('role'))
    : portalForPath(path);
  const forwarded = new Headers(request.headers);
  // Always overwrite caller-provided routing metadata. Authorization remains in guards.
  forwarded.set('x-mgco-portal', portal);
  let response = NextResponse.next({ request: { headers: forwarded } });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const name = portalCookieName(url, portal);
  const hasSession = request.cookies.getAll().some(c => c.name === name || c.name.startsWith(`${name}.`));

  // Callbacks own the code/OTP exchange; don't race them with a token refresh.
  if (hasSession && !path.endsWith('/callback')) {
    const supabase = createServerClient(url, key, {
      cookieOptions: { name, path: '/', sameSite: 'lax' },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          forwarded.set('cookie', request.headers.get('cookie') || '');
          response = NextResponse.next({ request: { headers: forwarded } });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        },
      },
    });
    await supabase.auth.getUser();
    response.headers.set('Cache-Control', 'private, no-store');
  }
  return response;
}

export const config = {
  matcher: ['/techops/:path*', '/client/:path*', '/salesrep/:path*', '/crm/:path*', '/dashboard/:path*', '/api/:path*', '/auth/:path*'],
};
