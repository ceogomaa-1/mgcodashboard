import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';

export async function POST(req: NextRequest) {
  try {
    const { email, business_name } = await req.json();
    const resendApiKey = process.env.RESEND_API_KEY;

    if (!email) return NextResponse.json({ error: 'Missing email' }, { status: 400 });
    if (!resendApiKey) {
      return NextResponse.json({ ok: false, error: 'RESEND_API_KEY is not configured.' }, { status: 500 });
    }

    const resend = new Resend(resendApiKey);

    const { error } = await resend.emails.send({
      from: 'MG&CO Technologies <onboarding@mgco.tech>',
      to: [email],
      subject: `Welcome to MG&CO Technologies, ${business_name || 'valued client'}!`,
      html: `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Welcome to MG&CO Technologies</title>
</head>
<body style="margin:0;padding:0;background:#0f1117;font-family:'Segoe UI',Arial,sans-serif;color:#e2e8f0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#0f1117;padding:40px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#1e293b 0%,#0f172a 100%);border-radius:16px 16px 0 0;padding:40px 40px 32px;text-align:center;border:1px solid rgba(255,255,255,0.08);border-bottom:none;">
              <div style="font-size:13px;letter-spacing:0.2em;text-transform:uppercase;color:#64748b;margin-bottom:12px;">MG&amp;CO Technologies</div>
              <h1 style="margin:0;font-size:32px;font-weight:700;color:#ffffff;letter-spacing:-0.02em;">Welcome aboard</h1>
              <p style="margin:12px 0 0;font-size:16px;color:#94a3b8;">${business_name ? `We're thrilled to have <strong style="color:#e2e8f0;">${business_name}</strong> in our family.` : "We're thrilled to have you in our family."}</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="background:#1e293b;padding:36px 40px;border:1px solid rgba(255,255,255,0.08);border-top:none;border-bottom:none;">
              <p style="margin:0 0 20px;font-size:15px;line-height:1.7;color:#cbd5e1;">
                Your client portal is now being set up by our TechOps team. You'll receive a separate magic link to access your personalized dashboard — a powerful command center built just for you.
              </p>

              <table width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0;">
                <tr>
                  <td style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:20px 24px;">
                    <p style="margin:0 0 12px;font-size:13px;letter-spacing:0.15em;text-transform:uppercase;color:#64748b;">What's inside your portal</p>
                    <ul style="margin:0;padding:0 0 0 18px;color:#cbd5e1;font-size:14px;line-height:2;">
                      <li>Live Google Calendar integration</li>
                      <li>Weekly performance reports &amp; KPIs</li>
                      <li>Downloadable reports &amp; files</li>
                      <li>Industry-specific tools tailored to your business</li>
                    </ul>
                  </td>
                </tr>
              </table>

              <p style="margin:0;font-size:14px;line-height:1.7;color:#94a3b8;">
                Questions? Our team is always reachable. We're here to make sure your experience is seamless from day one.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);border-radius:0 0 16px 16px;padding:28px 40px;text-align:center;border:1px solid rgba(255,255,255,0.08);border-top:none;">
              <p style="margin:0 0 6px;font-size:13px;color:#475569;">MG&amp;CO Technologies · TechOps Division</p>
              <p style="margin:0;font-size:12px;color:#334155;">This email was sent because a new client account was created for your business.</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
      `.trim(),
    });

    if (error) {
      console.error('Resend error:', error);
      // Don't fail the whole request over a welcome email
      return NextResponse.json({ ok: false, error: error.message });
    }

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error('send-welcome error:', e);
    return NextResponse.json({ ok: false, error: e.message });
  }
}
