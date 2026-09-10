import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { portalCookieName, portalForPath, type Portal } from './portal'

const clients = new Map<Portal, SupabaseClient>()

export function createClient(selectedPortal?: Portal) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL')
  if (!anon) throw new Error('Missing NEXT_PUBLIC_SUPABASE_ANON_KEY')

  const portal = selectedPortal ?? portalForPath(typeof window === 'undefined' ? '/' : window.location.pathname)
  if (typeof window !== 'undefined' && clients.has(portal)) return clients.get(portal)!
  const client = createBrowserClient(url, anon, {
    isSingleton: false,
    cookieOptions: { name: portalCookieName(url, portal), path: '/', sameSite: 'lax' },
  })
  if (typeof window !== 'undefined') clients.set(portal, client)
  return client
}
