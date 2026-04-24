import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { supabaseAdmin } from '@/lib/supabase/admin'

export async function GET(req: Request) {
  const url = new URL(req.url)

  const code = url.searchParams.get('code')
  const role = (url.searchParams.get('role') || '').toUpperCase()
  const next = url.searchParams.get('next') || ''

  const techopsRedirect = next || '/techops/dashboard'
  const clientRedirect = next || '/client/dashboard'
  const salesRepRedirect = next || '/salesrep/dashboard'

  try {
    const supabase = await createClient()

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (error) {
        const dest =
          role === 'TECHOPS'
            ? `/techops/login?error=${encodeURIComponent(error.message)}`
            : `/client/login?error=${encodeURIComponent(error.message)}`
        return NextResponse.redirect(new URL(dest, url.origin))
      }
    }

    const { data } = await supabase.auth.getSession()
    if (!data?.session) {
      const dest = role === 'TECHOPS' ? '/techops/login' : '/client/login'
      return NextResponse.redirect(new URL(dest, url.origin))
    }

    const userId = data.session.user.id
    const userEmail = data.session.user.email || ''
    const userName =
      data.session.user.user_metadata?.full_name ||
      data.session.user.user_metadata?.name ||
      userEmail.split('@')[0]

    // ── Tag TechOps users so the Admin CRM picks them up automatically ──
    if (role === 'TECHOPS') {
      // Enforce domain: only @mgcotechnologies.com accounts are allowed
      if (!userEmail.toLowerCase().endsWith('@mgcotechnologies.com')) {
        await supabase.auth.signOut()
        return NextResponse.redirect(
          new URL(
            `/techops/login?error=${encodeURIComponent('Access restricted to mgcotechnologies.com accounts')}`,
            url.origin
          )
        )
      }

      // 1. Stamp app_metadata so getTechOpsMembers() finds them via auth scan
      await supabaseAdmin.auth.admin.updateUserById(userId, {
        app_metadata: { role: 'techops' },
      })

      // 2. Upsert into techops_members table (same pattern as sales_reps)
      await supabaseAdmin.from('techops_members').upsert(
        {
          email: userEmail.toLowerCase(),
          full_name: String(userName),
          role: 'TechOps Engineer',
          status: 'active',
        },
        { onConflict: 'email', ignoreDuplicates: false }
      )

      return NextResponse.redirect(new URL(techopsRedirect, url.origin))
    }

    if (role === 'CLIENT') return NextResponse.redirect(new URL(clientRedirect, url.origin))
    if (role === 'SALESREP') return NextResponse.redirect(new URL(salesRepRedirect, url.origin))

    return NextResponse.redirect(new URL('/', url.origin))
  } catch (e: any) {
    const msg = encodeURIComponent(e?.message || 'Auth callback failed')
    return NextResponse.redirect(new URL(`/techops/login?error=${msg}`, url.origin))
  }
}
