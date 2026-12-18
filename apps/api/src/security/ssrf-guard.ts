import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/**
 * Guard anti-SSRF (I2/P1) para chamadas a URLs configuráveis pelo usuário
 * (ex.: teste de conexão de fontes de dados). Regras:
 * - somente https (http só com SYSADV_ALLOW_HTTP_SOURCES=true, p/ dev local);
 * - hostname não pode ser localhost nem resolver para IP privado,
 *   loopback, link-local (incl. metadata 169.254.169.254) ou reservado;
 * - chamadores devem usar redirect: 'error' para não seguir redirect
 *   para destino interno depois da validação.
 * Limite conhecido: TOCTOU de DNS (rebinding) entre lookup e fetch;
 * mitigação completa exigiria pinning de IP, fora do escopo atual.
 */

export class SsrfBlockedError extends Error {
  constructor(reason: string) {
    super(`SSRF_BLOCKED:${reason}`);
  }
}

export function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    );
  }
  if (isIP(ip) === 6) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (
      normalized.startsWith('fe8') ||
      normalized.startsWith('fe9') ||
      normalized.startsWith('fea') ||
      normalized.startsWith('feb')
    )
      return true; // fe80::/10
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // fc00::/7
    const mapped = normalized.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIp(mapped[1]);
    return false;
  }
  return true; // não é IP válido: tratar como bloqueado
}

export async function assertPublicHttpsUrl(rawUrl: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new SsrfBlockedError('INVALID_URL');
  }
  const allowHttp = process.env.SYSADV_ALLOW_HTTP_SOURCES === 'true';
  if (url.protocol !== 'https:' && !(allowHttp && url.protocol === 'http:')) {
    throw new SsrfBlockedError('PROTOCOL_NOT_ALLOWED');
  }
  if (url.username || url.password) throw new SsrfBlockedError('CREDENTIALS_IN_URL');
  const host = url.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new SsrfBlockedError('LOCAL_HOSTNAME');
  }
  if (isIP(host)) {
    if (isPrivateIp(host)) throw new SsrfBlockedError('PRIVATE_IP');
    return url;
  }
  const addresses = await lookup(host, { all: true, verbatim: true }).catch(() => {
    throw new SsrfBlockedError('DNS_LOOKUP_FAILED');
  });
  if (!addresses.length || addresses.some(({ address }) => isPrivateIp(address))) {
    throw new SsrfBlockedError('RESOLVES_TO_PRIVATE_IP');
  }
  return url;
}
