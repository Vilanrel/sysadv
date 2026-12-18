// Envelope de backup cifrado (I2): AES-256-GCM com chave derivada por
// scrypt da senha de backup. Formato: JSON com salt/iv/tag + ciphertext
// base64 e manifesto com sha256 do conteúdo original.
// A senha nunca é gravada; sem ela o backup é irrecuperável por desenho.
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from 'node:crypto';

const MAGIC = 'SYSADV-BACKUP-1';

function deriveKey(passphrase, salt) {
  if (!passphrase || passphrase.length < 16) {
    throw new Error('BACKUP_PASSPHRASE_TOO_SHORT: use pelo menos 16 caracteres');
  }
  return scryptSync(passphrase, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
}

export function encryptBackup(plaintext, passphrase, meta = {}) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = deriveKey(passphrase, salt);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return JSON.stringify({
    magic: MAGIC,
    createdAt: new Date().toISOString(),
    meta,
    sha256: createHash('sha256').update(plaintext).digest('hex'),
    bytes: plaintext.length,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64'),
  });
}

export function decryptBackup(envelopeJson, passphrase) {
  const envelope = JSON.parse(envelopeJson);
  if (envelope.magic !== MAGIC) throw new Error('BACKUP_FORMAT_UNKNOWN');
  const key = deriveKey(passphrase, Buffer.from(envelope.salt, 'base64'));
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext, 'base64')),
    decipher.final(),
  ]);
  const sha256 = createHash('sha256').update(plaintext).digest('hex');
  if (sha256 !== envelope.sha256) throw new Error('BACKUP_CHECKSUM_MISMATCH');
  return { plaintext, meta: envelope.meta ?? {}, createdAt: envelope.createdAt };
}
