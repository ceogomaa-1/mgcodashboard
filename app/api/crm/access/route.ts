import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getCrmEmbedUrl, isCrmUserAllowed } from '@/lib/crm/access'

// Session-gated resolver for the /crm page: only a signed-in, allowed user
// ever receives the CRM embed URL.
export async function GET() {
  try {
    const supabase = await createClient()
    const { data } = await supabase.auth.getSession()

    if (!data?.session) {
      return NextResponse.json({ allowed: false, reason: 'unauthenticated' }, { status: 401 })
    }

    const email = data.session.user.email || ''
    if (!isCrmUserAllowed(data.session.user)) {
      return NextResponse.json({ allowed: false, reason: 'forbidden' }, { status: 403 })
    }

    return NextResponse.json({ allowed: true, email, embedUrl: getCrmEmbedUrl() })
  } catch {
    return NextResponse.json({ allowed: false, reason: 'error' }, { status: 500 })
  }
}
