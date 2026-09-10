import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';
import { portalForPath } from '@/lib/supabase/portal';

export async function POST(request: Request) {
  const url = new URL(request.url);
  const referer = request.headers.get('referer');
  const source = referer ? new URL(referer) : url;
  const portal = portalForPath(source.origin === url.origin ? source.pathname : '/client');
  const supabase = await createClient(portal);

  await supabase.auth.signOut({ scope: 'local' });

  return NextResponse.redirect(new URL(`/${portal}/login`, request.url), 303);
}
