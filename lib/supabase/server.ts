import { createServerClient } from '@supabase/ssr'
import { cookies, headers } from 'next/headers'
import { portalCookieName, portalForRole, type Portal } from './portal'

export async function createClient(selectedPortal?: Portal) {
  const cookieStore = await cookies()
  const portal = selectedPortal ?? portalForRole((await headers()).get('x-mgco-portal'))

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !anonKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY')
  }

  return createServerClient(url, anonKey, {
    cookieOptions: { name: portalCookieName(url, portal), path: '/', sameSite: 'lax' },
    cookies: {
      // Next.js 16: cookies() is async + cookie APIs changed.
      // Supabase SSR wants getAll/setAll.
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options)
          }
        } catch {
          // In some Next rendering modes, setting cookies may throw.
          // Safe to ignore; auth will still work where allowed.
        }
      },
    },
  })
}
