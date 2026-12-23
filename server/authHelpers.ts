import crypto from 'node:crypto';
import type { Request, Response } from 'express';

export const SESSION_COOKIE_NAME = 'meridian_session';
export const OAUTH_STATE_COOKIE_NAME = 'meridian_oauth_state_nonce';
export const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const STATE_TTL_MS = OAUTH_STATE_TTL_MS;
const MAX_PENDING_STATES = 2000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_RATE_ENTRIES = 10000;

interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __meridianOAuthStates?: Map<string, PendingStateEntry>;
  __meridianAuthRateLimits?: Map<string, RateBucket>;
};

const pendingStates = (globalStore.__meridianOAuthStates ??= new Map());
const authRateLimits = (globalStore.__meridianAuthRateLimits ??= new Map());

export function getAppUrl(req?: Request): string {
  const explicit = (process.env.APP_URL ?? '').trim();
  if (explicit) {
    return explicit.replace(/\/+$/, '');
  }
  const prodVercel = (process.env.VERCEL_PROJECT_PRODUCTION_URL ?? '').trim();
  if (prodVercel) {
    return `https://${prodVercel.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }
  if (req) {
    const fwdHost = req.headers['x-forwarded-host'];
    const host =
      typeof fwdHost === 'string' ? fwdHost.split(',')[0].trim() : req.headers.host;
    if (host && /^[a-zA-Z0-9.:-]+$/.test(host)) {
      const proto = shouldUseSecureCookie(req) ? 'https' : 'http';
      return `${proto}://${host}`;
    }
  }
  const previewVercel = (process.env.VERCEL_URL ?? '').trim();
  if (previewVercel) {
    return `https://${previewVercel.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }
  return 'http://localhost:3000';
}

export function getGoogleRedirectUri(req?: Request): string {
  return `${getAppUrl(req)}/auth/google/callback`;
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    (process.env.GOOGLE_CLIENT_ID ?? '').trim() &&
      (process.env.GOOGLE_CLIENT_SECRET ?? '').trim()
  );
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function safeHexEquals(expectedHash: string, actualValue: string): boolean {
  const expectedBuf = Buffer.from(expectedHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(actualValue), 'utf8');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

function scryptAsync(password: string, salt: string, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

/**
 * Non-blocking password hashing on libuv's threadpool so concurrent logins
 * never stall the Node.js event loop.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(password, salt, 64);
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string | undefined
): Promise<boolean> {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = await scryptAsync(password, salt, 64);
    const expected = Buffer.from(keyHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function createSessionToken(): { rawToken: string; tokenHash: string; expiresAt: Date } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  return { rawToken, tokenHash, expiresAt };
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawValue = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(rawValue);
    } catch {
      out[key] = rawValue;
    }
  }
  return out;
}

export function getCookieValue(req: Request, name: string): string | undefined {
  const cookies = parseCookies(req.headers.cookie);
  return cookies[name];
}

function shouldUseSecureCookie(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') {
    return true;
  }
  return false;
}

export function setSessionCookie(req: Request, res: Response, rawToken: string): void {
  const secure = shouldUseSecureCookie(req);
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    `Max-Age=${maxAge}`,
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    attrs.push('Secure');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const secure = shouldUseSecureCookie(req);
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    attrs.push('Secure');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

export function createOAuthState(): { state: string; nonce: string } {
  const now = Date.now();
  if (pendingStates.size >= MAX_PENDING_STATES) {
    for (const [key, entry] of pendingStates.entries()) {
      if (entry.expiresAt <= now) pendingStates.delete(key);
    }
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldest = pendingStates.keys().next().value;
    if (!oldest) break;
    pendingStates.delete(oldest);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

export function setOAuthStateCookie(req: Request, res: Response, nonce: string): void {
  const secure = shouldUseSecureCookie(req);
  const attrs = [
    `${OAUTH_STATE_COOKIE_NAME}=${encodeURIComponent(nonce)}`,
    'Path=/auth/google/callback',
    'Max-Age=600',
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    attrs.push('Secure');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

export function clearOAuthStateCookie(req: Request, res: Response): void {
  const secure = shouldUseSecureCookie(req);
  const attrs = [
    `${OAUTH_STATE_COOKIE_NAME}=`,
    'Path=/auth/google/callback',
    'Max-Age=0',
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    attrs.push('Secure');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

/**
 * Verifies same-origin CSRF protection on cookie-authenticated mutations.
 */
export function isTrustedMutationRequest(req: Request): boolean {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.length > 0) {
    try {
      const originUrl = new URL(origin);
      const expectedOrigin = new URL(getAppUrl()).origin;
      if (originUrl.origin === expectedOrigin) return true;
      const forwardedHost = req.headers['x-forwarded-host'];
      const host =
        typeof forwardedHost === 'string'
          ? forwardedHost.split(',')[0].trim()
          : req.headers.host;
      if (host && originUrl.host === host) return true;
    } catch {
      return false;
    }
    return false;
  }
  return req.headers['x-requested-with'] === 'meridian';
}

export function checkAuthRateLimit(key: string, maxAttempts = 60): boolean {
  const now = Date.now();
  if (authRateLimits.size >= MAX_RATE_ENTRIES) {
    for (const [k, v] of authRateLimits.entries()) {
      if (v.resetAt <= now) authRateLimits.delete(k);
    }
  }
  while (authRateLimits.size >= MAX_RATE_ENTRIES) {
    const oldest = authRateLimits.keys().next().value;
    if (!oldest) break;
    authRateLimits.delete(oldest);
  }
  const existing = authRateLimits.get(key);
  if (!existing || existing.resetAt <= now) {
    authRateLimits.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (existing.count >= maxAttempts) {
    return false;
  }
  existing.count += 1;
  return true;
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string,
  req?: Request
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Google sign-in failed.' };
  const safePayload = JSON.stringify(payload).replace(/</g, '\\u003c');
  const targetOrigin = JSON.stringify(new URL(getAppUrl(req)).origin).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Signed in successfully. You can close this window.'
    : 'Sign-in could not be completed. Please close this window and try again.';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>meridian — Sign In</title>
  </head>
  <body style="font-family:system-ui,sans-serif;background:#080424;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center">
    <p>${statusText}</p>
    <script>
      (function () {
        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage(${safePayload}, ${targetOrigin});
          }
        } catch (e) {}
        setTimeout(function () { window.close(); }, 300);
      })();
    </script>
  </body>
</html>`;
}
