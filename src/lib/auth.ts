import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'strava_session';
export const UNIT_COOKIE_NAME = 'unit_system';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function getEnv(name: string): string | undefined {
  const fromProcess = typeof process !== 'undefined' ? process.env[name] : undefined;
  if (fromProcess) return fromProcess;
  const metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env;
  return metaEnv?.[name];
}

function getCookieSecret(): string {
  const secret = getEnv('AUTH_COOKIE_SECRET');
  if (secret && secret.length >= 16) return secret;
  // Deterministic fallback warning for misconfigured environments
  const fallback = getEnv('DASHBOARD_PASSCODE') ?? 'dev-only-secret-change-me';
  return crypto.createHash('sha256').update(`strava-session:${fallback}`).digest('hex');
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

export function verifyPasscode(candidate: string): boolean {
  const expected = getEnv('DASHBOARD_PASSCODE');
  if (!expected || !candidate) return false;
  const a = sha256Buffer(candidate);
  const b = sha256Buffer(expected);
  return crypto.timingSafeEqual(a, b);
}

function signPayload(payload: string): string {
  return crypto
    .createHmac('sha256', getCookieSecret())
    .update(payload, 'utf8')
    .digest('hex');
}

export function createSessionToken(ttlSeconds = SESSION_TTL_SECONDS): string {
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `v1.${expiresAt}`;
  const sig = signPayload(payload);
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [version, expiresRaw, sig] = parts;
  if (version !== 'v1' || !/^\d+$/.test(expiresRaw) || !/^[a-f0-9]{64}$/i.test(sig)) {
    return false;
  }
  const expiresAt = Number(expiresRaw);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(expiresAt) || expiresAt <= nowSec) {
    return false;
  }
  const expectedSig = signPayload(`${version}.${expiresRaw}`);
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expectedSig, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sanitizeNextPath(next: string | null | undefined): string {
  if (!next || typeof next !== 'string') return '/';
  const trimmed = next.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return '/';
  }
  return trimmed;
}

export function verifyIngestToken(tokenOrHeader: string | null | undefined): boolean {
  const expected = getEnv('INGEST_API_TOKEN');
  if (!expected || !tokenOrHeader) return false;
  const trimmed = tokenOrHeader.trim();
  const token = trimmed.toLowerCase().startsWith('bearer ')
    ? trimmed.slice(7).trim()
    : trimmed;
  if (!token) return false;
  const a = sha256Buffer(token);
  const b = sha256Buffer(expected);
  return crypto.timingSafeEqual(a, b);
}
