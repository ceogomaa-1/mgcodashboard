import { requireClientFeature } from "@/lib/client-controls-server";
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { Resend } from 'resend';

type ServiceLine = { name: string; price: number; price_type?: string };

function formatCurrency(n: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
}

function buildProposalHtml(opts: {
  businessName: string;
  customerName: string;
  customerEmail: string;
  services: ServiceLine[];
  quoteTotal: number;
  notes: string | null;
  proposalDate: string;
}) {
  const { businessName, customerName, services, quoteTotal, notes, proposalDate } = opts;

  const serviceRows = services
    .map(
      (s) => `
      <tr>
        <td style="padding:12px 16px;border-bottom:1px solid rgba(255,255,255,0.06);color:#cbd5e1;font-size:14px;">${s.name}</td>
        <td style="padding:12px 16px;border-bottom:1px solid rgba(255,255,255,0.06);color:#e2e8f0;font-size:14px;text-align:right;white-space:nowrap;">
          ${s.price_type === 'starting_from' ? 'From ' : ''}${formatCurrency(s.price)}
        </td>
      </tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <title>Proposal — ${businessName}</title>
</head>
<body style="margin:0;padding:0;background:#0f1117;font-family:'Segoe UI',Arial,sans-serif;color:#e2e8f0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#0f1117;padding:40px 0;">
    <tr><td align="center">
      <table width="620" cellpadding="0" cellspacing="0" style="max-width:620px;width:100%;">

        <!-- Header -->
        <tr><td style="background:linear-gradient(135deg,#1e293b 0%,#0f172a 100%);border-radius:16px 16px 0 0;padding:40px 40px 32px;border:1px solid rgba(255,255,255,0.08);border-bottom:none;">
          <div style="font-size:12px;letter-spacing:0.2em;text-transform:uppercase;color:#64748b;margin-bottom:8px;">Service Proposal</div>
          <h1 style="margin:0;font-size:28px;font-weight:700;color:#ffffff;letter-spacing:-0.02em;">${businessName}</h1>
          <p style="margin:10px 0 0;font-size:14px;color:#94a3b8;">Prepared for <strong style="color:#e2e8f0;">${customerName}</strong> · ${proposalDate}</p>
        </td></tr>

        <!-- Body -->
        <tr><td style="background:#1e293b;padding:32px 40px;border:1px solid rgba(255,255,255,0.08);border-top:none;border-bottom:none;">

          <p style="margin:0 0 24px;font-size:15px;line-height:1.7;color:#cbd5e1;">
            Thank you for choosing <strong style="color:#e2e8f0;">${businessName}</strong>. Below is your detailed service proposal. Please review and reach out with any questions.
          </p>

          <!-- Services table -->
          <table width="100%" cellpadding="0" cellspacing="0" style="border-radius:10px;overflow:hidden;border:1px solid rgba(255,255,255,0.08);margin-bottom:24px;">
            <thead>
              <tr style="background:rgba(255,255,255,0.05);">
                <th style="padding:12px 16px;text-align:left;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#64748b;">Service</th>
                <th style="padding:12px 16px;text-align:right;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#64748b;">Price</th>
              </tr>
            </thead>
            <tbody>${serviceRows}</tbody>
          </table>

          <!-- Total -->
          <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:${notes ? '24px' : '0'};">
            <tr>
              <td style="text-align:right;">
                <span style="font-size:13px;color:#64748b;text-transform:uppercase;letter-spacing:0.12em;">Estimated Total</span><br/>
                <span style="font-size:28px;font-weight:700;color:#ffffff;letter-spacing:-0.02em;">${formatCurrency(quoteTotal)}</span>
              </td>
            </tr>
          </table>

          ${notes ? `
          <!-- Notes -->
          <div style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:18px 20px;">
            <p style="margin:0 0 6px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#64748b;">Notes</p>
            <p style="margin:0;font-size:14px;line-height:1.7;color:#cbd5e1;">${notes}</p>
          </div>` : ''}

        </td></tr>

        <!-- Footer -->
        <tr><td style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);border-radius:0 0 16px 16px;padding:24px 40px;text-align:center;border:1px solid rgba(255,255,255,0.08);border-top:none;">
          <p style="margin:0 0 4px;font-size:13px;color:#475569;">${businessName}</p>
          <p style="margin:0;font-size:12px;color:#334155;">This proposal was generated via MG&amp;CO Technologies.</p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export async function POST(req: NextRequest) {
  const access = await requireClientFeature("contractor_jobs");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { data: clientRow } = await supabase
      .from('clients')
      .select('id, business_name')
      .eq('owner_email', user.email)
      .limit(1)
      .maybeSingle();

    if (!clientRow) return NextResponse.json({ error: 'Client not found' }, { status: 404 });

    const body = await req.json();
    const { job_id, customer_name, customer_email, services_json, quote_total, notes } = body;

    if (!customer_email) return NextResponse.json({ error: 'Customer email is required' }, { status: 400 });

    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey) return NextResponse.json({ error: 'Email service not configured' }, { status: 500 });

    const resend = new Resend(resendApiKey);
    const proposalDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

    const html = buildProposalHtml({
      businessName: clientRow.business_name || 'Your Contractor',
      customerName: customer_name || 'Valued Customer',
      customerEmail: customer_email,
      services: Array.isArray(services_json) ? services_json : [],
      quoteTotal: Number(quote_total) || 0,
      notes: notes || null,
      proposalDate,
    });

    const { error: emailError } = await resend.emails.send({
      from: 'MG&CO Technologies <onboarding@mgco.tech>',
      to: [customer_email],
      subject: `Service Proposal from ${clientRow.business_name || 'Your Contractor'}`,
      html,
    });

    if (emailError) {
      console.error('Resend error:', emailError);
      return NextResponse.json({ ok: false, error: emailError.message }, { status: 500 });
    }

    // Mark job as "quoted" after proposal is sent
    if (job_id) {
      await supabase
        .from('contractor_jobs')
        .update({ status: 'quoted', updated_at: new Date().toISOString() })
        .eq('id', job_id)
        .eq('status', 'lead');
    }

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
