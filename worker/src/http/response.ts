const SESSION_COOKIE_NAME = 'vit_session';
const SESSION_MAX_AGE_SEC = 365 * 24 * 60 * 60;
const COUPLE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function getCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin');
  const headers: Record<string, string> = {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Session-Token',
    Vary: 'Origin',
  };
  if (origin) {
    headers['Access-Control-Allow-Credentials'] = 'true';
  }
  return headers;
}

export function jsonResponse(
  request: Request,
  data: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    ...getCorsHeaders(request),
    ...(extraHeaders || {}),
  });
  return new Response(JSON.stringify(data), { status, headers });
}

export async function withCorsFromStub(
  request: Request,
  stubResponse: Response,
): Promise<Response> {
  if (stubResponse.status === 101) {
    return stubResponse;
  }
  const headers = new Headers(stubResponse.headers);
  for (const [k, v] of Object.entries(getCorsHeaders(request))) {
    headers.set(k, v);
  }
  return new Response(stubResponse.body, {
    status: stubResponse.status,
    headers,
  });
}

export function buildSessionCookie(request: Request, token: string): string {
  const url = new URL(request.url);
  const isHttps =
    url.protocol === 'https:' ||
    request.headers.get('X-Forwarded-Proto')?.toLowerCase() === 'https';
  const secureAttr = isHttps ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SEC}${secureAttr}`;
}

export function extractSessionToken(request: Request, bodyToken?: unknown): string | null {
  if (typeof bodyToken === 'string' && bodyToken.trim()) {
    return bodyToken.trim();
  }
  const authHeader = request.headers.get('Authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const headerToken = request.headers.get('X-Session-Token')?.trim();
  if (headerToken) {
    return headerToken;
  }
  const cookieHeader = request.headers.get('Cookie');
  if (cookieHeader) {
    const pairs = cookieHeader.split(';');
    for (const pair of pairs) {
      const idx = pair.indexOf('=');
      if (idx === -1) continue;
      const key = pair.slice(0, idx).trim();
      if (key === SESSION_COOKIE_NAME) {
        const rawVal = pair.slice(idx + 1).trim();
        try {
          return decodeURIComponent(rawVal);
        } catch {
          return rawVal;
        }
      }
    }
  }
  return null;
}

export async function parseOptionalJsonBody(
  request: Request,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false }> {
  const contentLength = request.headers.get('content-length');
  if (contentLength === '0') {
    return { ok: true, data: {} };
  }
  const raw = await request.text();
  if (!raw.trim()) {
    return { ok: true, data: {} };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { ok: false };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return { ok: false };
  }
}

export async function parseRequiredJsonBody(
  request: Request,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false }> {
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { ok: false };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return { ok: false };
  }
}

export function generateCoupleCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += COUPLE_ALPHABET[bytes[i] & 31];
  }
  return out;
}
