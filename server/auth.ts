import {
  createHmac,
  randomBytes,
  randomUUID,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { getDatabase, isMongoConfigured, type UserDocument } from './mongo.ts';

const SESSION_COOKIE = 'meridian_session';
const OAUTH_STATE_COOKIE = 'meridian_google_state';
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
const USERNAME_RE = /^[a-zA-Z0-9_-]{3,24}$/;

export interface AuthUser {
  id: string;
  email: string;
  username?: string;
  name?: string;
  provider: 'email' | 'google';
}

export class AuthConfigurationError extends Error {
  constructor() {
    super('Authentication is not fully configured.');
    this.name = 'AuthConfigurationError';
  }
}

export function isAuthConfigured(): boolean {
  return isMongoConfigured() && (process.env.SESSION_SECRET?.trim().length ?? 0) >= 32;
}

export function isGoogleConfigured(): boolean {
  return (
    isAuthConfigured() &&
    hasUsableAppOrigin() &&
    Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim())
  );
}

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret || Buffer.byteLength(secret) < 32) throw new AuthConfigurationError();
  return secret;
}

function appendCookie(res: Response, cookie: string): void {
  const existing = res.getHeader('Set-Cookie');
  const cookies = Array.isArray(existing) ? existing : existing ? [String(existing)] : [];
  res.setHeader('Set-Cookie', [...cookies, cookie]);
}

function cookieAttributes(maxAge: number): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function setSessionCookie(res: Response, userId: string): void {
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS })
  ).toString('base64url');
  const signature = createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  appendCookie(res, `${SESSION_COOKIE}=${payload}.${signature}; ${cookieAttributes(SESSION_MAX_AGE_SECONDS)}`);
}

function clearCookie(res: Response, name: string): void {
  appendCookie(res, `${name}=; ${cookieAttributes(0)}; Expires=Thu, 01 Jan 1970 00:00:00 GMT`);
}

function readCookie(req: Request, name: string): string | undefined {
  const prefix = `${name}=`;
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const cookie = part.trim();
    if (cookie.startsWith(prefix)) return cookie.slice(prefix.length);
  }
  return undefined;
}

function readSessionUserId(req: Request): string | null {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;
  const separator = token.lastIndexOf('.');
  if (separator <= 0) return null;

  const payload = token.slice(0, separator);
  const providedSignature = Buffer.from(token.slice(separator + 1), 'base64url');
  const expectedSignature = createHmac('sha256', getSessionSecret()).update(payload).digest();
  if (
    providedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(providedSignature, expectedSignature)
  ) {
    return null;
  }

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: unknown;
      exp?: unknown;
    };
    if (
      typeof data.sub !== 'string' ||
      typeof data.exp !== 'number' ||
      data.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return data.sub;
  } catch {
    return null;
  }
}

function toAuthUser(user: UserDocument): AuthUser {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    name: user.name,
    provider: user.provider,
  };
}

export async function getAuthenticatedUser(req: Request): Promise<UserDocument | null> {
  const id = readSessionUserId(req);
  if (!id) return null;
  const db = await getDatabase();
  return db.collection<UserDocument>('users').findOne({ id });
}

function getAppOrigin(): string {
  const configuredOrigin = process.env.APP_URL?.trim();
  if (!configuredOrigin) {
    if (process.env.NODE_ENV === 'production') throw new AuthConfigurationError();
    const port = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;
    return `http://localhost:${port}`;
  }
  try {
    const parsed = new URL(configuredOrigin);
    if (
      (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
      parsed.username ||
      parsed.password
    ) {
      throw new AuthConfigurationError();
    }
    return parsed.origin;
  } catch (error) {
    if (error instanceof AuthConfigurationError) throw error;
    throw new AuthConfigurationError();
  }
}

function hasUsableAppOrigin(): boolean {
  try {
    getAppOrigin();
    return true;
  } catch {
    return false;
  }
}

function getGoogleCallbackUrl(): string {
  return new URL('/api/auth/google/callback', getAppOrigin()).toString();
}

function equalStrings(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

async function hashPassword(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, 64, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

async function exchangeGoogleCode(
  code: string,
  redirectUri: string
): Promise<{ sub: string; email: string; name?: string }> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) throw new AuthConfigurationError();

  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
    signal: AbortSignal.timeout(10000),
  });
  const tokenData = (await tokenResponse.json()) as { access_token?: unknown };
  if (!tokenResponse.ok || typeof tokenData.access_token !== 'string') {
    throw new Error('Google token exchange failed.');
  }

  const userResponse = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
    signal: AbortSignal.timeout(10000),
  });
  const profile = (await userResponse.json()) as {
    sub?: unknown;
    email?: unknown;
    email_verified?: unknown;
    name?: unknown;
  };
  if (
    !userResponse.ok ||
    typeof profile.sub !== 'string' ||
    typeof profile.email !== 'string' ||
    profile.email_verified !== true
  ) {
    throw new Error('Google did not return a verified email address.');
  }
  return {
    sub: profile.sub,
    email: profile.email.trim(),
    name: typeof profile.name === 'string' ? profile.name.trim() : undefined,
  };
}

async function findOrCreateGoogleUser(
  profile: { sub: string; email: string; name?: string }
): Promise<UserDocument> {
  const db = await getDatabase();
  const users = db.collection<UserDocument>('users');
  const existingGoogleUser = await users.findOne({ googleSub: profile.sub });
  if (existingGoogleUser) return existingGoogleUser;

  const emailNormalized = profile.email.toLowerCase();
  const existingEmailUser = await users.findOne({ emailNormalized });
  if (existingEmailUser) {
    if (existingEmailUser.googleSub && existingEmailUser.googleSub !== profile.sub) {
      throw new Error('This email is already linked to another Google account.');
    }
    await users.updateOne(
      { id: existingEmailUser.id },
      {
        $set: {
          googleSub: profile.sub,
          name: profile.name || existingEmailUser.name,
          updatedAt: new Date(),
        },
      }
    );
    return {
      ...existingEmailUser,
      googleSub: profile.sub,
      name: profile.name || existingEmailUser.name,
    };
  }

  const newUser: UserDocument = {
    id: randomUUID(),
    email: profile.email,
    emailNormalized,
    name: profile.name,
    provider: 'google',
    googleSub: profile.sub,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  await users.insertOne(newUser);
  return newUser;
}

function redirectGoogleError(res: Response, code: string): void {
  res.redirect(`/?authError=${encodeURIComponent(code)}`);
}

export function registerAuthRoutes(app: Express): void {
  app.get('/api/auth/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      configured: isAuthConfigured(),
      googleConfigured: isGoogleConfigured(),
    });
  });

  app.get('/api/auth/me', async (req, res, next) => {
    try {
      const user = await getAuthenticatedUser(req);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ user: user ? toAuthUser(user) : null });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/auth/signup', async (req, res, next) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password must be 8–128 characters long.' });
        return;
      }
      getSessionSecret();

      const salt = randomBytes(16).toString('base64url');
      const passwordHash = await hashPassword(password, salt);
      const user: UserDocument = {
        id: randomUUID(),
        email,
        emailNormalized: email.toLowerCase(),
        provider: 'email',
        passwordSalt: salt,
        passwordHash: passwordHash.toString('base64url'),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      try {
        await (await getDatabase()).collection<UserDocument>('users').insertOne(user);
      } catch (error) {
        if ((error as { code?: number }).code === 11000) {
          res.status(409).json({ error: 'An account with this email already exists. Try signing in instead.' });
          return;
        }
        throw error;
      }
      setSessionCookie(res, user.id);
      res.status(201).json({ user: toAuthUser(user) });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!email || !password || password.length > 128) {
        res.status(400).json({ error: 'Enter your email and password.' });
        return;
      }
      getSessionSecret();

      const user = await (await getDatabase())
        .collection<UserDocument>('users')
        .findOne({ emailNormalized: email.toLowerCase() });
      if (!user?.passwordSalt || !user.passwordHash) {
        res.status(401).json({ error: 'Incorrect email or password. Please double-check and try again.' });
        return;
      }
      const suppliedHash = await hashPassword(password, user.passwordSalt);
      const storedHash = Buffer.from(user.passwordHash, 'base64url');
      if (
        storedHash.length !== suppliedHash.length ||
        !timingSafeEqual(storedHash, suppliedHash)
      ) {
        res.status(401).json({ error: 'Incorrect email or password. Please double-check and try again.' });
        return;
      }
      setSessionCookie(res, user.id);
      res.json({ user: toAuthUser(user) });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/auth/logout', (_req, res) => {
    clearCookie(res, SESSION_COOKIE);
    res.status(204).end();
  });

  app.patch('/api/auth/username', async (req, res, next) => {
    try {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({ error: 'Please sign in first.' });
        return;
      }
      const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      if (!USERNAME_RE.test(username)) {
        res.status(400).json({
          error: 'Username must be 3–24 characters using only letters, numbers, underscores, or hyphens.',
        });
        return;
      }
      const usernameNormalized = username.toLowerCase();
      try {
        await (await getDatabase()).collection<UserDocument>('users').updateOne(
          { id: user.id },
          { $set: { username, usernameNormalized, updatedAt: new Date() } }
        );
      } catch (error) {
        if ((error as { code?: number }).code === 11000) {
          res.status(409).json({ error: 'That username is already taken. Please choose another.' });
          return;
        }
        throw error;
      }
      res.json({ username });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/auth/google', (_req, res) => {
    const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
    if (!isGoogleConfigured() || !googleClientId) {
      res.status(503).json({ error: 'Google sign-in is not configured on the server.' });
      return;
    }
    const state = randomBytes(32).toString('base64url');
    appendCookie(res, `${OAUTH_STATE_COOKIE}=${state}; ${cookieAttributes(600)}`);
    const authorizationUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authorizationUrl.search = new URLSearchParams({
      client_id: googleClientId,
      redirect_uri: getGoogleCallbackUrl(),
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    }).toString();
    res.redirect(authorizationUrl.toString());
  });

  app.get('/api/auth/google/callback', async (req, res) => {
    const returnedState = typeof req.query.state === 'string' ? req.query.state : '';
    const savedState = readCookie(req, OAUTH_STATE_COOKIE) ?? '';
    clearCookie(res, OAUTH_STATE_COOKIE);

    if (!returnedState || !savedState || !equalStrings(returnedState, savedState)) {
      redirectGoogleError(res, 'google_state');
      return;
    }
    if (typeof req.query.error === 'string') {
      redirectGoogleError(res, 'google_cancelled');
      return;
    }
    if (typeof req.query.code !== 'string' || !isGoogleConfigured()) {
      redirectGoogleError(res, 'google_not_configured');
      return;
    }

    try {
      const profile = await exchangeGoogleCode(req.query.code, getGoogleCallbackUrl());
      const user = await findOrCreateGoogleUser(profile);
      setSessionCookie(res, user.id);
      res.redirect('/');
    } catch (error) {
      console.error(
        'Google sign-in failed:',
        error instanceof Error ? error.name : 'Error'
      );
      redirectGoogleError(res, 'google_failed');
    }
  });
}
