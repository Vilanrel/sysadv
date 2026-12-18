import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { env } from '../../config/env.js';
const key = () =>
  createHash('sha256')
    .update(env.SOURCE_ENCRYPTION_KEY || env.REFRESH_TOKEN_SECRET)
    .digest();
export function encryptSecret(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}
export function decryptSecret(value: string): string {
  const [version, ivB64, tagB64, dataB64] = value.split('.');
  if (version !== 'v1' || !ivB64 || !tagB64 || !dataB64)
    throw new Error('INVALID_ENCRYPTED_SECRET');
  const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(ivB64, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}
