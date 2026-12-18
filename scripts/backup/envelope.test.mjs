import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decryptBackup, encryptBackup } from './envelope.mjs';

const PASSPHRASE = 'senha-de-backup-de-teste-123';

test('roundtrip: cifra e decifra o mesmo conteúdo', () => {
  const original = Buffer.from('dump fictício do banco \x00\x01\x02');
  const envelope = encryptBackup(original, PASSPHRASE, { format: 'pg_dump-custom' });
  assert.ok(!envelope.includes('dump fictício'));
  const { plaintext, meta } = decryptBackup(envelope, PASSPHRASE);
  assert.deepEqual(plaintext, original);
  assert.equal(meta.format, 'pg_dump-custom');
});

test('senha errada não abre o backup', () => {
  const envelope = encryptBackup(Buffer.from('segredo'), PASSPHRASE);
  assert.throws(() => decryptBackup(envelope, 'senha-errada-com-16-chars'));
});

test('adulteração é detectada', () => {
  const envelope = JSON.parse(encryptBackup(Buffer.from('segredo'), PASSPHRASE));
  const bytes = Buffer.from(envelope.ciphertext, 'base64');
  bytes[0] ^= 0xff;
  envelope.ciphertext = bytes.toString('base64');
  assert.throws(() => decryptBackup(JSON.stringify(envelope), PASSPHRASE));
});

test('senha curta é recusada', () => {
  assert.throws(() => encryptBackup(Buffer.from('x'), 'curta'), /TOO_SHORT/);
});
