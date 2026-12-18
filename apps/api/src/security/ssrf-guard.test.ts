import { describe, expect, it } from 'vitest';
import { assertPublicHttpsUrl, isPrivateIp } from './ssrf-guard.js';

describe('guard anti-SSRF', () => {
  it('classifica IPs privados, loopback e metadata', () => {
    for (const ip of [
      '127.0.0.1',
      '10.0.0.5',
      '172.16.1.1',
      '192.168.0.1',
      '169.254.169.254',
      '100.64.0.1',
      '::1',
      'fe80::1',
      'fd00::1',
      '::ffff:127.0.0.1',
    ]) {
      expect(isPrivateIp(ip), ip).toBe(true);
    }
    for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) {
      expect(isPrivateIp(ip), ip).toBe(false);
    }
  });

  it('bloqueia http, localhost, IP privado e credenciais na URL', async () => {
    await expect(assertPublicHttpsUrl('http://example.com')).rejects.toThrow(/SSRF_BLOCKED/);
    await expect(assertPublicHttpsUrl('https://localhost/admin')).rejects.toThrow(/SSRF_BLOCKED/);
    await expect(assertPublicHttpsUrl('https://127.0.0.1/admin')).rejects.toThrow(/SSRF_BLOCKED/);
    await expect(assertPublicHttpsUrl('https://169.254.169.254/latest/meta-data')).rejects.toThrow(
      /SSRF_BLOCKED/,
    );
    await expect(assertPublicHttpsUrl('https://user:pass@example.com')).rejects.toThrow(
      /SSRF_BLOCKED/,
    );
  });

  it('aceita IP público https', async () => {
    const url = await assertPublicHttpsUrl('https://8.8.8.8/test');
    expect(url.hostname).toBe('8.8.8.8');
  });
});
