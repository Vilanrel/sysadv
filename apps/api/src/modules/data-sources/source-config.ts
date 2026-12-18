export function sanitizeSourceForResponse<T extends Record<string, unknown>>(
  source: T,
): Omit<T, 'secrets'> & { secretTypes: string[] } {
  const secrets = Array.isArray(source.secrets)
    ? (source.secrets as Array<{ secretType?: unknown }>)
    : [];
  const { secrets: _ignored, ...rest } = source;
  return {
    ...rest,
    secretTypes: secrets.map((s) => String(s.secretType ?? '')).filter(Boolean),
  } as Omit<T, 'secrets'> & { secretTypes: string[] };
}
export function buildAuthHeaders(
  authType: string,
  secrets: Record<string, string>,
  settings: Record<string, unknown> = {},
): Record<string, string> {
  const headers: Record<string, string> = {};
  if (authType === 'API_KEY' && secrets.API_KEY) {
    const header =
      typeof settings.apiKeyHeader === 'string' ? settings.apiKeyHeader : 'authorization';
    const prefix = typeof settings.apiKeyPrefix === 'string' ? settings.apiKeyPrefix : '';
    headers[header] = `${prefix}${secrets.API_KEY}`;
  } else if (authType === 'BEARER' && secrets.BEARER_TOKEN) {
    headers.authorization = `Bearer ${secrets.BEARER_TOKEN}`;
  } else if (
    authType === 'BASIC' &&
    secrets.USERNAME !== undefined &&
    secrets.PASSWORD !== undefined
  ) {
    headers.authorization = `Basic ${Buffer.from(`${secrets.USERNAME}:${secrets.PASSWORD}`).toString('base64')}`;
  }
  return headers;
}
