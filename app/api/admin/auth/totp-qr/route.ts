import { NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { getTotpUri } from '@/lib/admin/totp';

export async function GET() {
  const secret = process.env.ADMIN_TOTP_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: 'ADMIN_TOTP_SECRET not configured in environment variables' },
      { status: 500 }
    );
  }

  const uri = getTotpUri(secret);
  const qrDataUrl = await QRCode.toDataURL(uri, {
    width: 280,
    margin: 2,
    color: { dark: '#000000', light: '#ffffff' },
  });

  return NextResponse.json({ qrDataUrl, uri, secret });
}
