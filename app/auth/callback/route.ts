import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { portalForRole } from '@/lib/supabase/portal'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { isCrmUserAllowed } from '@/lib/crm/access'
import { Resend } from 'resend'

const resend = new Resend(process.env.RESEND_API_KEY)

function buildTechOpsWelcomeEmail(name: string, email: string): string {
  const firstName = String(name).split(' ')[0]
  const signInTime = new Date().toLocaleString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short',
  })

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Welcome to MG&CO Technologies TechOps</title>
</head>
<body style="margin:0;padding:0;background-color:#0f172a;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0f172a;padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#1e3a5f 0%,#1e40af 100%);border-radius:12px 12px 0 0;padding:48px 40px 40px;text-align:center;">
              <div style="display:inline-block;background:rgba(255,255,255,0.1);border-radius:50%;width:72px;height:72px;line-height:72px;text-align:center;margin-bottom:20px;">
                <span style="font-size:32px;">🛡️</span>
              </div>
              <h1 style="margin:0 0 8px;color:#ffffff;font-size:28px;font-weight:700;letter-spacing:-0.5px;">
                MG&amp;CO Technologies
              </h1>
              <p style="margin:0;color:#93c5fd;font-size:14px;font-weight:500;letter-spacing:2px;text-transform:uppercase;">
                TechOps Portal
              </p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="background:#1e293b;padding:48px 40px;">
              <p style="margin:0 0 8px;color:#94a3b8;font-size:13px;font-weight:600;letter-spacing:1.5px;text-transform:uppercase;">
                Welcome back
              </p>
              <h2 style="margin:0 0 24px;color:#f1f5f9;font-size:24px;font-weight:700;">
                Hello, ${firstName} 👋
              </h2>
              <p style="margin:0 0 20px;color:#cbd5e1;font-size:16px;line-height:1.7;">
                You've successfully signed in to the <strong style="color:#60a5fa;">MG&amp;CO Technologies TechOps Portal</strong>.
                Your access has been verified and your session is now active.
              </p>
              <p style="margin:0 0 32px;color:#cbd5e1;font-size:16px;line-height:1.7;">
                As a member of the TechOps team, you have full access to the operations
                dashboard, client infrastructure tools, and internal management systems.
                If you did not initiate this sign-in, please contact your administrator immediately.
              </p>

              <!-- Sign-in detail card -->
              <table width="100%" cellpadding="0" cellspacing="0" style="background:#0f172a;border:1px solid #334155;border-radius:8px;margin-bottom:32px;">
                <tr>
                  <td style="padding:24px;">
                    <p style="margin:0 0 16px;color:#64748b;font-size:12px;font-weight:600;letter-spacing:1px;text-transform:uppercase;">Sign-in Details</p>
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td style="padding:6px 0;color:#94a3b8;font-size:14px;width:90px;">Account</td>
                        <td style="padding:6px 0;color:#e2e8f0;font-size:14px;font-weight:500;">${email}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#94a3b8;font-size:14px;">Time</td>
                        <td style="padding:6px 0;color:#e2e8f0;font-size:14px;font-weight:500;">${signInTime}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#94a3b8;font-size:14px;">Portal</td>
                        <td style="padding:6px 0;color:#e2e8f0;font-size:14px;font-weight:500;">TechOps Dashboard</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- CTA Button -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center">
                    <a href="https://mgcodashboard.com/techops/dashboard"
                       style="display:inline-block;background:linear-gradient(135deg,#2563eb,#1d4ed8);color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;padding:14px 40px;border-radius:8px;letter-spacing:0.3px;">
                      Go to TechOps Dashboard →
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="background:#1e293b;padding:0 40px;">
              <div style="height:1px;background:#334155;"></div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#1e293b;border-radius:0 0 12px 12px;padding:32px 40px;text-align:center;">
              <p style="margin:0 0 8px;color:#f1f5f9;font-size:14px;font-weight:600;">
                The MG&amp;CO Technologies Team
              </p>
              <p style="margin:0 0 16px;color:#64748b;font-size:13px;line-height:1.6;">
                This is an automated security notification. Please do not reply to this email.<br/>
                For support, contact your TechOps administrator.
              </p>
              <p style="margin:0;color:#475569;font-size:12px;">
                © ${new Date().getFullYear()} MG&amp;CO Technologies. All rights reserved.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

export async function GET(req: Request) {
  const url = new URL(req.url)

  const code = url.searchParams.get('code')
  const role = (url.searchParams.get('role') || '').toUpperCase()
  const requestedNext = url.searchParams.get('next') || ''
  const next = requestedNext.startsWith('/') && !requestedNext.startsWith('//') && !requestedNext.includes('\\') ? requestedNext : ''

  const techopsRedirect = next || '/techops/dashboard'
  const clientRedirect = next || '/client/dashboard'
  const salesRepRedirect = next || '/salesrep/dashboard'

  try {
    const supabase = await createClient(portalForRole(role))

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (error) {
        // Back can revisit an already consumed OAuth code. Keep a valid session.
        const { data: existing } = await supabase.auth.getUser()
        if (existing.user) {
          const destination = role === 'TECHOPS' ? '/techops/dashboard' : role === 'SALESREP' ? '/salesrep/dashboard' : role === 'CRM' ? '/crm' : '/client/dashboard'
          return NextResponse.redirect(new URL(destination, url.origin))
        }
        const isOtpError =
          error.message.toLowerCase().includes('expired') ||
          error.message.toLowerCase().includes('invalid') ||
          error.message.toLowerCase().includes('otp')
        const dest =
          role === 'TECHOPS'
            ? `/techops/login?error=${encodeURIComponent(error.message)}`
            : role === 'CRM'
            ? `/crm/login?error=${encodeURIComponent(error.message)}`
            : `/client/login?error=${encodeURIComponent(
                isOtpError
                  ? 'Your sign-in link has expired or is invalid. Please request a new one.'
                  : error.message
              )}`
        return NextResponse.redirect(new URL(dest, url.origin))
      }
    }

    const { data } = await supabase.auth.getSession()
    if (!data?.session) {
      await supabase.auth.signOut({ scope: 'local' })
      const dest =
        role === 'TECHOPS' ? '/techops/login' : role === 'CRM' ? '/crm/login' : '/client/login'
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
        await supabase.auth.signOut({ scope: 'local' })
        return NextResponse.redirect(
          new URL(
            `/techops/login?error=${encodeURIComponent('Access restricted to mgcotechnologies.com accounts')}`,
            url.origin
          )
        )
      }

      // 1. Stamp app_metadata so getTechOpsMembers() finds them via auth scan
      const { error: roleError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        app_metadata: { role: 'techops' },
      })
      if (roleError) {
        await supabase.auth.signOut({ scope: 'local' })
        return NextResponse.redirect(new URL('/techops/login?error=Unable_to_verify_staff_access', url.origin))
      }
      // The browser's RLS queries need the newly stamped, server-managed role.
      const { error: refreshError } = await supabase.auth.refreshSession()
      if (refreshError) return NextResponse.redirect(new URL('/techops/login?error=Please_sign_in_again', url.origin))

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

      // 3. Send welcome/sign-in notification email via Resend (non-blocking)
      resend.emails.send({
        from: 'MG&CO Technologies <noreply@mgcodashboard.com>',
        to: userEmail,
        subject: `Welcome to TechOps, ${String(userName).split(' ')[0]} — Sign-in Confirmed`,
        html: buildTechOpsWelcomeEmail(String(userName), userEmail),
      }).catch(() => { /* never block auth for email failure */ })

      return NextResponse.redirect(new URL(techopsRedirect, url.origin))
    }

    // ── Team CRM access — Google sign-in is open; Microsoft is restricted to
    // @mgcotechnologies.com (+ CRM_ALLOWED_EMAILS) ──
    if (role === 'CRM') {
      if (!isCrmUserAllowed(data.session.user)) {
        await supabase.auth.signOut({ scope: 'local' })
        return NextResponse.redirect(
          new URL(
            `/crm/login?error=${encodeURIComponent('Microsoft sign-in is restricted to mgcotechnologies.com accounts — use Sign in with Google instead')}`,
            url.origin
          )
        )
      }
      return NextResponse.redirect(new URL(next || '/crm', url.origin))
    }

    if (role === 'CLIENT') return NextResponse.redirect(new URL(clientRedirect, url.origin))
    if (role === 'SALESREP') return NextResponse.redirect(new URL(salesRepRedirect, url.origin))

    return NextResponse.redirect(new URL('/', url.origin))
  } catch (e: any) {
    const msg = encodeURIComponent(e?.message || 'Auth callback failed')
    return NextResponse.redirect(new URL(`/techops/login?error=${msg}`, url.origin))
  }
}
