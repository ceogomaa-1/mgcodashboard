import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { Resend } from 'resend';

export async function POST(req: NextRequest) {
  try {
    const { email, business_name } = await req.json();
    if (!email) return NextResponse.json({ error: 'Missing email' }, { status: 400 });

    const origin = req.headers.get('origin') || 'https://www.mgcodashboard.com';

    // Admin generates magic link — bypasses signup restrictions and rate limits
    const { data, error } = await supabaseAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email,
      options: {
        redirectTo: `${origin}/client/auth/callback`,
      },
    });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const tokenHash = data.properties?.hashed_token;
    if (!tokenHash) return NextResponse.json({ error: 'Failed to generate link' }, { status: 500 });

    // Build our own callback URL using the token_hash — bypasses Supabase's redirect
    // which can trigger Google OAuth for accounts that exist via Google auth.
    const magicLink = `https://mgcodashboard.com/client/auth/callback?token_hash=${tokenHash}&type=email`;

    const resend = new Resend(process.env.RESEND_API_KEY);

    const { error: emailError } = await resend.emails.send({
      from: 'MG&CO Technologies <onboarding@mgcodashboard.com>',
      to: [email],
      subject: `Your access link — ${business_name || 'MG&CO Client Portal'}`,
      html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#0f1117;font-family:'Segoe UI',Arial,sans-serif;color:#e2e8f0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#0f1117;padding:40px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">

        <tr><td style="background:linear-gradient(135deg,#1e293b 0%,#0f172a 100%);border-radius:16px 16px 0 0;padding:40px 40px 32px;text-align:center;border:1px solid rgba(255,255,255,0.08);border-bottom:none;">
          <div style="font-size:13px;letter-spacing:0.2em;text-transform:uppercase;color:#64748b;margin-bottom:12px;">MG&amp;CO Technologies</div>
          <h1 style="margin:0;font-size:30px;font-weight:700;color:#ffffff;letter-spacing:-0.02em;">Welcome to your portal</h1>
          <p style="margin:12px 0 0;font-size:15px;color:#94a3b8;">
            ${business_name ? `<strong style="color:#e2e8f0;">${business_name}</strong> — your client dashboard is ready.` : 'Your client dashboard is ready.'}
          </p>
        </td></tr>

        <tr><td style="background:#1e293b;padding:36px 40px;border:1px solid rgba(255,255,255,0.08);border-top:none;border-bottom:none;">
          <p style="margin:0 0 28px;font-size:15px;line-height:1.7;color:#cbd5e1;">
            Click the button below to sign in to your MG&amp;CO client dashboard. This link is valid for 24 hours and can only be used once.
          </p>
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr><td align="center">
              <a href="${magicLink}"
                 style="display:inline-block;background:linear-gradient(135deg,#2563eb,#1d4ed8);color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;padding:16px 48px;border-radius:12px;letter-spacing:0.2px;">
                Sign in to Dashboard →
              </a>
            </td></tr>
          </table>
          <p style="margin:24px 0 0;font-size:13px;color:#475569;text-align:center;">
            If you didn't expect this email, you can safely ignore it.
          </p>
        </td></tr>

        <tr><td style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);border-radius:0 0 16px 16px;padding:24px 40px;text-align:center;border:1px solid rgba(255,255,255,0.08);border-top:none;">
          <p style="margin:0 0 4px;font-size:13px;color:#475569;">MG&amp;CO Technologies · Client Portal</p>
          <p style="margin:0;font-size:12px;color:#334155;">This link expires in 24 hours.</p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`,
    });

    if (emailError) return NextResponse.json({ error: emailError.message }, { status: 500 });

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
