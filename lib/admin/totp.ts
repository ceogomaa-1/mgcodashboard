import { createHmac, createHash, timingSafeEqual } from 'crypto';

// ── Base32 decode ──────────────────────────────────────────────────────────────
function base32Decode(base32: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (const char of base32.toUpperCase().replace(/=+$/, '')) {
    const idx = alphabet.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

// ── Compute one TOTP code ──────────────────────────────────────────────────────
function computeTotp(secret: string, counter: number): string {
  const key = base32Decode(secret);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return (code % 1_000_000).toString().padStart(6, '0');
}

// ── Public: verify TOTP (allows ±1 window drift) ──────────────────────────────
export function verifyTotp(secret: string, token: string): boolean {
  const counter = Math.floor(Date.now() / 1000 / 30);
  for (const drift of [-1, 0, 1]) {
    const expected = computeTotp(secret, counter + drift);
    try {
      if (timingSafeEqual(Buffer.from(expected), Buffer.from(token))) return true;
    } catch {
      // length mismatch → not equal
    }
  }
  return false;
}

// ── Public: build otpauth URI for QR code ─────────────────────────────────────
export function getTotpUri(secret: string): string {
  const label = encodeURIComponent('MG&CO Admin');
  const issuer = encodeURIComponent('MGCO');
  return `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

// ── Session cookie signing ─────────────────────────────────────────────────────
const COOKIE_NAME = 'admin_session';
const SESSION_TTL_HOURS = 12;

function getSigningKey(): string {
  const secret = process.env.ADMIN_TOTP_SECRET;
  if (!secret) throw new Error('ADMIN_TOTP_SECRET not configured');
  return secret;
}

export function createSessionToken(): string {
  const expires = Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000;
  const payload = `admin:${expires}`;
  const sig = createHash('sha256')
    .update(payload + getSigningKey())
    .digest('hex');
  return Buffer.from(`${payload}:${sig}`).toString('base64url');
}

export function verifySessionToken(token: string): boolean {
  try {
    const decoded = Buffer.from(token, 'base64url').toString();
    const parts = decoded.split(':');
    if (parts.length !== 3) return false;
    const [prefix, expiresStr, sig] = parts;
    if (prefix !== 'admin') return false;
    const expires = parseInt(expiresStr, 10);
    if (Date.now() > expires) return false;
    const payload = `${prefix}:${expiresStr}`;
    const expected = createHash('sha256')
      .update(payload + getSigningKey())
      .digest('hex');
    return timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
  } catch {
    return false;
  }
}

export { COOKIE_NAME };
