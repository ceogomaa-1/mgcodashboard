import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { verifyTotp, createSessionToken, COOKIE_NAME } from '@/lib/admin/totp';

const NONCE_COOKIE = 'admin_passcode_ok';

function verifyNonce(nonce: string): boolean {
  try {
    const decoded = Buffer.from(nonce, 'base64url').toString();
    const parts = decoded.split(':');
    if (parts.length !== 3) return false;
    const [prefix, expiresStr, sig] = parts;
    if (prefix !== 'passcode_ok') return false;
    if (Date.now() > parseInt(expiresStr, 10)) return false;
    const payload = `${prefix}:${expiresStr}`;
    const expected = createHash('sha256')
      .update(payload + (process.env.ADMIN_TOTP_SECRET || ''))
      .digest('hex');
    return expected === sig;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    // Confirm passcode step was completed
    const nonce = req.cookies.get(NONCE_COOKIE)?.value;
    if (!nonce || !verifyNonce(nonce)) {
      return NextResponse.json({ error: 'Session expired — please restart login' }, { status: 401 });
    }

    const { totpCode } = await req.json();

    const secret = process.env.ADMIN_TOTP_SECRET;
    if (!secret) {
      return NextResponse.json({ error: 'ADMIN_TOTP_SECRET not configured' }, { status: 500 });
    }

    if (!verifyTotp(secret, String(totpCode).trim())) {
      return NextResponse.json({ error: 'Invalid authenticator code — try again' }, { status: 401 });
    }

    const token = createSessionToken();
    const res = NextResponse.json({ ok: true });

    // Set session cookie
    res.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 12 * 60 * 60,
      path: '/',
    });

    // Clear nonce cookie
    res.cookies.set(NONCE_COOKIE, '', { maxAge: 0, path: '/' });

    return res;
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
