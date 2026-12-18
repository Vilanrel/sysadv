import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function newTotpSecret() {
  // Each independent byte contributes five uniform bits (160 bits total).
  return Array.from(randomBytes(32), (byte) => alphabet[byte & 31]).join('');
}

function totp(secret: string, step: number) {
  const bits = Array.from(secret, (char) => {
    const digit = alphabet.indexOf(char);
    if (digit < 0) throw new Error('INVALID_TOTP_SECRET');
    return digit.toString(2).padStart(5, '0');
  }).join('');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac('sha1', key).update(counter).digest();
  const value = digest.readUInt32BE(digest[digest.length - 1] & 15) & 0x7fffffff;
  return (value % 1000000).toString().padStart(6, '0');
}

export function matchTotp(secret: string, code: string, lastStep: number | null, now = Date.now()) {
  if (!/^\d{6}$/.test(code)) return null;
  const current = Math.floor(now / 30000);
  for (const step of [current, current - 1, current + 1]) {
    if (
      step >= 0 &&
      (lastStep === null || step > lastStep) &&
      timingSafeEqual(Buffer.from(totp(secret, step)), Buffer.from(code))
    )
      return step;
  }
  return null;
}

export function sessionAllowed(
  session: {
    authVersion: number;
    expiresAt: Date;
    revokedAt: Date | null;
    mfaVerifiedAt: Date | null;
  },
  user: { status: string; lockedUntil: Date | null; mfaRequired: boolean; mfaEnabled: boolean },
) {
  const now = new Date();
  if (
    session.authVersion !== 1 ||
    session.revokedAt ||
    session.expiresAt <= now ||
    user.status !== 'ACTIVE' ||
    (user.lockedUntil && user.lockedUntil > now)
  )
    return false;
  return (
    (!user.mfaRequired && !user.mfaEnabled) || (user.mfaEnabled && Boolean(session.mfaVerifiedAt))
  );
}
