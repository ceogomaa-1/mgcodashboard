import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';

const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || 'pumagluegourmet!1';
const NONCE_COOKIE = 'admin_passcode_ok';

export async function POST(req: NextRequest) {
  try {
    const { passcode } = await req.json();

    if (passcode !== ADMIN_PASSCODE) {
      return NextResponse.json({ error: 'Invalid passcode' }, { status: 401 });
    }

    // Sign a short-lived nonce so the TOTP step knows passcode was verified
    const expires = Date.now() + 10 * 60 * 1000; // 10 min
    const payload = `passcode_ok:${expires}`;
    const sig = createHash('sha256')
      .update(payload + (process.env.ADMIN_TOTP_SECRET || ''))
      .digest('hex');
    const nonce = Buffer.from(`${payload}:${sig}`).toString('base64url');

    const res = NextResponse.json({ ok: true });
    res.cookies.set(NONCE_COOKIE, nonce, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 10 * 60,
      path: '/',
    });
    return res;
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
