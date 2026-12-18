import { describe, expect, it } from 'vitest';
import { sanitizeAuditValue } from './audit.service.js';

describe('sanitizeAuditValue', () => {
  it('remove segredos por marcador, em qualquer profundidade e caixa', () => {
    const out = sanitizeAuditValue({
      name: 'Maria',
      passwordHash: 'x',
      nested: { accessToken: 'y', API_KEY: 'z', keep: 1 },
      list: [{ mfaSecretEncrypted: 's', ok: true }],
    }) as Record<string, any>;
    expect(out.name).toBe('Maria');
    expect(out.passwordHash).toBeUndefined();
    expect(out.nested).toEqual({ keep: 1 });
    expect(out.list[0]).toEqual({ ok: true });
  });

  it('trunca textos longos e limita profundidade', () => {
    const long = sanitizeAuditValue('a'.repeat(3000)) as string;
    expect(long.length).toBeLessThan(2100);
    let deep: any = { v: 1 };
    for (let i = 0; i < 10; i++) deep = { next: deep };
    expect(JSON.stringify(sanitizeAuditValue(deep))).toContain('profundidade máxima');
  });
});
