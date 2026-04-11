import { NextRequest, NextResponse } from 'next/server';
import { verifyTotp, createSessionToken, COOKIE_NAME } from '@/lib/admin/totp';

const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || 'mgco303';

export async function POST(req: NextRequest) {
  try {
    const { passcode, totpCode } = await req.json();

    if (passcode !== ADMIN_PASSCODE) {
      return NextResponse.json({ error: 'Invalid passcode' }, { status: 401 });
    }

    const secret = process.env.ADMIN_TOTP_SECRET;
    if (!secret) {
      return NextResponse.json(
        { error: 'ADMIN_TOTP_SECRET not configured' },
        { status: 500 }
      );
    }

    if (!verifyTotp(secret, String(totpCode))) {
      return NextResponse.json({ error: 'Invalid authenticator code' }, { status: 401 });
    }

    const token = createSessionToken();
    const res = NextResponse.json({ ok: true });

    res.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 12 * 60 * 60, // 12 hours
      path: '/',
    });

    return res;
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
