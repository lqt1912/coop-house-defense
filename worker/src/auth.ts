const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SESSION_TTL_SECONDS = 365 * 24 * 60 * 60;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    for (let j = 0; j < chunk.length; j += 1) {
      binary += String.fromCharCode(chunk[j]);
    }
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64u: string): Uint8Array | null {
  if (!b64u || !/^[A-Za-z0-9_-]+$/.test(b64u)) {
    return null;
  }
  const padLen = (4 - (b64u.length % 4)) % 4;
  const padded = b64u.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  if (!secret) {
    throw new Error('Missing HMAC secret');
  }
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

async function hmacSha256Base64Url(payload: string, secret: string): Promise<string> {
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return bytesToBase64Url(new Uint8Array(sig));
}

async function constantTimeEqualStrings(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  if (typeof crypto.subtle.timingSafeEqual === 'function') {
    return crypto.subtle.timingSafeEqual(bytesA, bytesB);
  }
  let diff = 0;
  for (let i = 0; i < bytesA.length; i += 1) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

/** Sign `${saveVersion}:${saveJson}` with HMAC-SHA256 encoded as base64url. */
export async function signState(
  saveJson: string,
  saveVersion: number,
  secret: string,
): Promise<string> {
  if (!Number.isInteger(saveVersion) || saveVersion < 0) {
    throw new Error('Invalid saveVersion for state signature');
  }
  return hmacSha256Base64Url(`${saveVersion}:${saveJson}`, secret);
}

/** Verify stateSig against `${saveVersion}:${saveJson}` using constant-time comparison. */
export async function verifyStateSig(
  saveJson: string,
  saveVersion: number,
  stateSig: string,
  secret: string,
): Promise<boolean> {
  if (
    typeof saveJson !== 'string' ||
    !Number.isInteger(saveVersion) ||
    saveVersion < 0 ||
    typeof stateSig !== 'string' ||
    !stateSig ||
    !secret
  ) {
    return false;
  }
  try {
    const expected = await signState(saveJson, saveVersion, secret);
    return constantTimeEqualStrings(stateSig, expected);
  } catch {
    return false;
  }
}

/** Generate a readable recovery code formatted as `VIT-XXXX-XX` without O/0/I/1. */
export function generateRecoveryCode(): string {
  const random = new Uint8Array(6);
  crypto.getRandomValues(random);
  let chars = '';
  for (let i = 0; i < random.length; i += 1) {
    // 32-character alphabet matches 5-bit mask with zero modulo bias.
    chars += RECOVERY_ALPHABET[random[i] & 31];
  }
  return `VIT-${chars.slice(0, 4)}-${chars.slice(4, 6)}`;
}

/** Hash a 4-digit PIN with a salt using SHA-256 hex digest. */
export async function hashPin(pin: string, salt: string): Promise<string> {
  if (!/^\d{4}$/.test(pin)) {
    throw new Error('PIN must be exactly 4 digits');
  }
  if (!salt) {
    throw new Error('Salt is required for PIN hashing');
  }
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(`${salt}:${pin}`));
  return bytesToHex(new Uint8Array(digest));
}

/** Verify a 4-digit PIN against an expected SHA-256 hex hash in constant time. */
export async function verifyPin(
  pin: string,
  salt: string,
  expectedHash: string,
): Promise<boolean> {
  if (!/^\d{4}$/.test(pin) || !salt || !expectedHash) {
    return false;
  }
  try {
    const actual = await hashPin(pin, salt);
    return constantTimeEqualStrings(actual, expectedHash.toLowerCase());
  } catch {
    return false;
  }
}

interface SessionTokenPayload {
  sub: string;
  iat: number;
  exp: number;
}

/** Issue a signed HS256 JWT-style session token valid for 365 days. */
export async function issueSessionToken(playerId: string, secret: string): Promise<string> {
  if (!playerId) {
    throw new Error('playerId is required to issue session token');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const header = bytesToBase64Url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payloadObj: SessionTokenPayload = {
    sub: playerId,
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS,
  };
  const payload = bytesToBase64Url(encoder.encode(JSON.stringify(payloadObj)));
  const signingInput = `${header}.${payload}`;
  const signature = await hmacSha256Base64Url(signingInput, secret);
  return `${signingInput}.${signature}`;
}

/** Verify a session token signature and expiration; return playerId (`sub`) or null. */
export async function verifySessionToken(
  token: string,
  secret: string,
): Promise<string | null> {
  if (typeof token !== 'string' || !token || !secret) {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }
  const [headerB64u, payloadB64u, sigB64u] = parts;
  if (!headerB64u || !payloadB64u || !sigB64u) {
    return null;
  }
  try {
    const expectedSig = await hmacSha256Base64Url(`${headerB64u}.${payloadB64u}`, secret);
    const sigMatch = await constantTimeEqualStrings(sigB64u, expectedSig);
    if (!sigMatch) {
      return null;
    }

    const headerBytes = base64UrlToBytes(headerB64u);
    const payloadBytes = base64UrlToBytes(payloadB64u);
    if (!headerBytes || !payloadBytes) {
      return null;
    }

    const header = JSON.parse(decoder.decode(headerBytes)) as { alg?: unknown };
    if (header.alg !== 'HS256') {
      return null;
    }

    const payload = JSON.parse(decoder.decode(payloadBytes)) as Partial<SessionTokenPayload>;
    if (
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      !Number.isFinite(payload.exp)
    ) {
      return null;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.exp <= nowSec) {
      return null;
    }
    return payload.sub;
  } catch {
    return null;
  }
}
