import crypto from 'node:crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import { DAYS_OF_WEEK, type DayOfWeek } from '../src/data/innovations.ts';
import { sanitizeInnovationRecord } from '../src/utils/accountSync.ts';
import {
  OAUTH_STATE_COOKIE_NAME,
  OAUTH_STATE_TTL_MS,
  SESSION_COOKIE_NAME,
  checkAuthRateLimit,
  clearOAuthStateCookie,
  clearSessionCookie,
  createSessionToken,
  getCookieValue,
  getGoogleRedirectUri,
  hashPassword,
  isGoogleOAuthConfigured,
  isTrustedMutationRequest,
  renderOAuthCallbackHtml,
  safeHexEquals,
  setOAuthStateCookie,
  setSessionCookie,
  sha256Hex,
  verifyPassword,
} from './authHelpers.ts';
import {
  getMongoCollections,
  isMongoConfigured,
  type MongoCollections,
  type UserDoc,
} from './mongo.ts';

const VALID_DAYS = new Set<string>(DAYS_OF_WEEK);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_RE = /^[a-zA-Z0-9_-]{3,24}$/;
const MAX_MERGE_ITEMS = 100;
const MAX_SAVED_PER_USER = 250;
const MAX_STUDY_ITEMS_PER_USER = 100;
const GOOGLE_FETCH_TIMEOUT_MS = 8500;

export interface PublicUser {
  id: string;
  email: string;
  username?: string;
  name?: string;
  provider: 'email' | 'google' | 'both';
}

interface AuthedRequest extends Request {
  authUser?: PublicUser;
}

function toPublicUser(user: UserDoc): PublicUser {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    name: user.name,
    provider: user.provider,
  };
}

function getClientIpKey(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

async function resolveSessionUser(
  req: Request,
  cols: MongoCollections
): Promise<PublicUser | null> {
  const rawToken = getCookieValue(req, SESSION_COOKIE_NAME);
  if (!rawToken || rawToken.length < 20 || rawToken.length > 256) return null;

  const tokenHash = sha256Hex(rawToken);
  const session = await cols.sessions.findOne({ tokenHash });
  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await cols.sessions.deleteOne({ tokenHash }).catch(() => {});
    return null;
  }

  const user = await cols.users.findOne({ id: session.userId });
  if (!user) return null;
  return toPublicUser(user);
}

async function createAndAttachSession(
  req: Request,
  res: Response,
  cols: MongoCollections,
  userId: string
): Promise<void> {
  const { rawToken, tokenHash, expiresAt } = createSessionToken();
  await cols.sessions.insertOne({
    tokenHash,
    userId,
    createdAt: new Date(),
    expiresAt,
  });
  setSessionCookie(req, res, rawToken);
}

async function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!isMongoConfigured()) {
    res.status(503).json({ error: 'MongoDB is not connected yet.' });
    return;
  }
  try {
    const cols = await getMongoCollections();
    const user = await resolveSessionUser(req, cols);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }
    req.authUser = user;
    next();
  } catch {
    res.status(503).json({ error: 'Database is temporarily unavailable. Please try again.' });
  }
}

function requireTrustedOrigin(req: Request, res: Response, next: NextFunction): void {
  if (!isTrustedMutationRequest(req)) {
    res.status(403).json({ error: 'Cross-origin request rejected.' });
    return;
  }
  next();
}

export function registerMongoAuthRoutes(app: Express): void {
  // Status check: never exposes credentials or URIs
  app.get('/api/auth/status', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const mongoConfigured = isMongoConfigured();
    const googleConfigured = isGoogleOAuthConfigured();

    if (!mongoConfigured) {
      res.json({
        mongoConfigured: false,
        googleConfigured,
        user: null,
      });
      return;
    }

    try {
      const cols = await getMongoCollections();
      const user = await resolveSessionUser(req, cols);
      res.json({
        mongoConfigured: true,
        googleConfigured,
        user,
      });
    } catch (err: unknown) {
      const errorObj = err as { name?: string; code?: number; message?: string };
      const msg = (errorObj?.message ?? '').toLowerCase();
      const name = errorObj?.name ?? '';
      let connectionError =
        'Could not reach MongoDB. Verify your MONGODB_URI secret and Atlas Network Access.';

      if (errorObj?.code === 8000 || msg.includes('bad auth') || msg.includes('authentication failed')) {
        connectionError =
          'MongoDB authentication failed. Double-check your username and password in MONGODB_URI (remove any < or > brackets around the password).';
      } else if (msg.includes('querysrv') || msg.includes('enotfound') || msg.includes('invalid scheme')) {
        connectionError =
          'MongoDB address could not be resolved. Check the cluster hostname and prefix in MONGODB_URI.';
      } else if (
        msg.includes('tlsv1 alert internal error') ||
        msg.includes('ssl') ||
        name === 'MongoServerSelectionError' ||
        msg.includes('timed out')
      ) {
        connectionError =
          'MongoDB Atlas blocked or timed out the connection. In Atlas -> Network Access, add 0.0.0.0/0 (Allow Access From Anywhere) and wait a minute.';
      } else if (msg.includes('unescaped') || msg.includes('invalid connection string')) {
        connectionError =
          'MONGODB_URI format looks invalid. Ensure special characters in the password are URL-encoded and there are no spaces or brackets.';
      }

      res.json({
        mongoConfigured: true,
        googleConfigured,
        connectionError,
        errorKind: name || 'MongoError',
        user: null,
      });
    }
  });

  // Email / Password Sign-Up (async scrypt keeps event loop responsive for concurrent users)
  app.post('/api/auth/signup', requireTrustedOrigin, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ipKey = getClientIpKey(req);
    if (!checkAuthRateLimit(`signup-ip:${ipKey}`, 60)) {
      res.status(429).json({ error: 'Too many sign-up attempts. Please wait a few minutes.' });
      return;
    }
    if (!isMongoConfigured()) {
      res.status(503).json({ error: 'MongoDB is not connected yet. Add MONGODB_URI in AI Studio Secrets.' });
      return;
    }

    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const emailNormalized = rawEmail.toLowerCase();

    if (!EMAIL_RE.test(emailNormalized) || emailNormalized.length > 254) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    try {
      const cols = await getMongoCollections();
      const existing = await cols.users.findOne({ emailNormalized });
      if (existing) {
        res.status(409).json({
          error: 'An account with this email already exists. Try signing in instead.',
        });
        return;
      }

      const passwordHash = await hashPassword(password);
      const now = new Date();
      const newUser: UserDoc = {
        id: crypto.randomUUID(),
        email: rawEmail,
        emailNormalized,
        passwordHash,
        provider: 'email',
        createdAt: now,
        updatedAt: now,
      };
      await cols.users.insertOne(newUser);
      await createAndAttachSession(req, res, cols, newUser.id);
      res.status(201).json({ user: toPublicUser(newUser) });
    } catch (err: unknown) {
      const code = (err as { code?: number })?.code;
      if (code === 11000) {
        res.status(409).json({
          error: 'An account with this email already exists. Try signing in instead.',
        });
        return;
      }
      res.status(500).json({ error: 'Could not create account right now. Please try again.' });
    }
  });

  // Email / Password Sign-In (dual IP + per-email rate limit so shared networks stay usable)
  app.post('/api/auth/login', requireTrustedOrigin, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ipKey = getClientIpKey(req);
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const emailNormalized = rawEmail.toLowerCase();

    if (
      !checkAuthRateLimit(`login-ip:${ipKey}`, 100) ||
      (emailNormalized && !checkAuthRateLimit(`login-acct:${ipKey}:${emailNormalized}`, 15))
    ) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes.' });
      return;
    }
    if (!isMongoConfigured()) {
      res.status(503).json({ error: 'MongoDB is not connected yet. Add MONGODB_URI in AI Studio Secrets.' });
      return;
    }
    if (!EMAIL_RE.test(emailNormalized) || !password || password.length > 128) {
      res.status(400).json({ error: 'Please enter both your email and password.' });
      return;
    }

    try {
      const cols = await getMongoCollections();
      const user = await cols.users.findOne({ emailNormalized });
      if (!user || !user.passwordHash) {
        res.status(401).json({ error: 'Incorrect email or password.' });
        return;
      }
      const valid = await verifyPassword(password, user.passwordHash);
      if (!valid) {
        res.status(401).json({ error: 'Incorrect email or password.' });
        return;
      }

      await createAndAttachSession(req, res, cols, user.id);
      res.json({ user: toPublicUser(user) });
    } catch {
      res.status(500).json({ error: 'Could not sign in right now. Please try again.' });
    }
  });

  // Sign-Out
  app.post('/api/auth/logout', requireTrustedOrigin, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawToken = getCookieValue(req, SESSION_COOKIE_NAME);
    if (rawToken && isMongoConfigured()) {
      try {
        const cols = await getMongoCollections();
        await cols.sessions.deleteOne({ tokenHash: sha256Hex(rawToken) });
      } catch {
        // Still clear cookie cleanly even if DB is temporarily unreachable
      }
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Set or update display username for the signed-in user
  app.put('/api/auth/username', requireTrustedOrigin, requireAuth, async (req: AuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    if (!USERNAME_RE.test(rawUsername)) {
      res.status(400).json({
        error: 'Username must be 3–24 characters using only letters, numbers, underscores, or hyphens.',
      });
      return;
    }

    const usernameNormalized = rawUsername.toLowerCase();
    const userId = req.authUser!.id;

    try {
      const cols = await getMongoCollections();
      const taken = await cols.users.findOne({
        usernameNormalized,
        id: { $ne: userId },
      });
      if (taken) {
        res.status(409).json({ error: 'That username is already taken. Please choose another.' });
        return;
      }

      await cols.users.updateOne(
        { id: userId },
        {
          $set: {
            username: rawUsername,
            usernameNormalized,
            updatedAt: new Date(),
          },
        }
      );

      const updated = await cols.users.findOne({ id: userId });
      if (!updated) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      res.json({ user: toPublicUser(updated) });
    } catch (err: unknown) {
      const code = (err as { code?: number })?.code;
      if (code === 11000) {
        res.status(409).json({ error: 'That username is already taken. Please choose another.' });
        return;
      }
      res.status(500).json({ error: 'Could not save username right now. Please try again.' });
    }
  });

  // Google OAuth 2.0 popup initiation (state persisted in MongoDB for multi-instance/serverless safety)
  app.get('/api/auth/google/url', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isMongoConfigured()) {
      res.status(503).json({ error: 'Connect MongoDB (MONGODB_URI) first to enable accounts.' });
      return;
    }
    if (!isGoogleOAuthConfigured()) {
      res.status(503).json({
        error: 'Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your environment variables.',
      });
      return;
    }

    try {
      const cols = await getMongoCollections();
      const state = crypto.randomBytes(32).toString('hex');
      const nonce = crypto.randomBytes(32).toString('hex');
      await cols.oauthStates.insertOne({
        stateHash: sha256Hex(state),
        nonceHash: sha256Hex(nonce),
        expiresAt: new Date(Date.now() + OAUTH_STATE_TTL_MS),
      });

      const clientId = (process.env.GOOGLE_CLIENT_ID ?? '').trim();
      setOAuthStateCookie(req, res, nonce);

      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: getGoogleRedirectUri(req),
        response_type: 'code',
        scope: 'openid email profile',
        state,
        prompt: 'select_account',
      });

      res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
    } catch {
      res.status(503).json({ error: 'Could not start Google Sign-In right now. Please try again.' });
    }
  });

  // Google OAuth 2.0 callback
  app.get('/auth/google/callback', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');

    const incomingState = typeof req.query.state === 'string' ? req.query.state : undefined;
    const incomingCode = typeof req.query.code === 'string' ? req.query.code : undefined;
    const cookieNonce = getCookieValue(req, OAUTH_STATE_COOKIE_NAME);
    clearOAuthStateCookie(req, res);

    if (!incomingState || !cookieNonce || !incomingCode || incomingState.length > 256) {
      res
        .status(400)
        .send(renderOAuthCallbackHtml(false, 'Security check failed. Please retry Google Sign-In.', req));
      return;
    }

    if (!isMongoConfigured() || !isGoogleOAuthConfigured()) {
      res
        .status(503)
        .send(renderOAuthCallbackHtml(false, 'Server authentication is not fully configured.', req));
      return;
    }

    try {
      const cols = await getMongoCollections();
      const consumedState = await cols.oauthStates.findOneAndDelete({
        stateHash: sha256Hex(incomingState),
      });

      if (
        !consumedState ||
        consumedState.expiresAt.getTime() <= Date.now() ||
        !safeHexEquals(consumedState.nonceHash, cookieNonce)
      ) {
        res
          .status(400)
          .send(renderOAuthCallbackHtml(false, 'Security check failed. Please retry Google Sign-In.', req));
        return;
      }

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: incomingCode,
          client_id: (process.env.GOOGLE_CLIENT_ID ?? '').trim(),
          client_secret: (process.env.GOOGLE_CLIENT_SECRET ?? '').trim(),
          redirect_uri: getGoogleRedirectUri(req),
          grant_type: 'authorization_code',
        }),
      });
      if (!tokenRes.ok) {
        res
          .status(401)
          .send(renderOAuthCallbackHtml(false, 'Could not exchange Google sign-in token.', req));
        return;
      }
      const tokenData = (await tokenRes.json()) as { access_token?: string };
      if (!tokenData.access_token) {
        res
          .status(401)
          .send(renderOAuthCallbackHtml(false, 'Google did not return an access token.', req));
        return;
      }

      const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      if (!profileRes.ok) {
        res
          .status(401)
          .send(renderOAuthCallbackHtml(false, 'Could not verify your Google profile.', req));
        return;
      }
      const profile = (await profileRes.json()) as {
        sub?: string;
        email?: string;
        email_verified?: boolean;
        name?: string;
      };

      if (!profile.sub || !profile.email || !profile.email_verified) {
        res
          .status(401)
          .send(renderOAuthCallbackHtml(false, 'A verified Google email address is required.', req));
        return;
      }

      const emailNormalized = profile.email.trim().toLowerCase();
      const now = new Date();

      let user: UserDoc | null = await cols.users.findOne({
        $or: [{ googleSub: profile.sub }, { emailNormalized }],
      });

      if (!user) {
        const createdUser: UserDoc = {
          id: crypto.randomUUID(),
          email: profile.email.trim(),
          emailNormalized,
          name: profile.name?.trim() || undefined,
          googleSub: profile.sub,
          provider: 'google',
          createdAt: now,
          updatedAt: now,
        };
        await cols.users.insertOne(createdUser);
        user = createdUser;
      } else {
        const nextProvider: UserDoc['provider'] = user.passwordHash ? 'both' : 'google';
        await cols.users.updateOne(
          { id: user.id },
          {
            $set: {
              googleSub: profile.sub,
              name: user.name || profile.name?.trim() || undefined,
              provider: nextProvider,
              updatedAt: now,
            },
          }
        );
        user = {
          ...user,
          googleSub: profile.sub,
          name: user.name || profile.name?.trim() || undefined,
          provider: nextProvider,
        };
      }

      await createAndAttachSession(req, res, cols, user.id);
      res.send(renderOAuthCallbackHtml(true, undefined, req));
    } catch {
      res
        .status(500)
        .send(renderOAuthCallbackHtml(false, 'Could not complete Google Sign-In.', req));
    }
  });

  // Per-user data endpoints (strictly scoped to req.authUser.id)
  app.get('/api/user/data', requireAuth, async (req: AuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const cols = await getMongoCollections();
      const userId = req.authUser!.id;
      const [savedDocs, studyDocs] = await Promise.all([
        cols.savedArticles
          .find({ userId })
          .sort({ createdAt: -1 })
          .limit(MAX_SAVED_PER_USER)
          .toArray(),
        cols.studyPlan
          .find({ userId })
          .sort({ updatedAt: -1 })
          .limit(MAX_STUDY_ITEMS_PER_USER)
          .toArray(),
      ]);

      const savedArticles = savedDocs
        .map((doc) => sanitizeInnovationRecord(doc.article))
        .filter((item): item is NonNullable<typeof item> => item !== null);

      const studyEntries = studyDocs.map((doc) => ({
        innovationId: doc.innovationId,
        assignedDay: doc.assignedDay,
        completed: Boolean(doc.completed),
        addedAt: doc.addedAt,
        snapshot: doc.snapshot ? sanitizeInnovationRecord(doc.snapshot) ?? undefined : undefined,
      }));

      res.json({ savedArticles, studyEntries });
    } catch {
      res.status(500).json({ error: 'Could not load your account data.' });
    }
  });

  app.put('/api/user/saved', requireTrustedOrigin, requireAuth, async (req: AuthedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cleaned = sanitizeInnovationRecord(req.body?.article);
    if (!cleaned) {
      res.status(400).json({ error: 'Invalid article data.' });
      return;
    }

    try {
      const cols = await getMongoCollections();
      const userId = req.authUser!.id;
      const existing = await cols.savedArticles.findOne({ userId, articleId: cleaned.id });
      if (!existing) {
        const count = await cols.savedArticles.countDocuments({ userId });
        if (count >= MAX_SAVED_PER_USER) {
          res.status(400).json({
            error: `You can keep up to ${MAX_SAVED_PER_USER} saved articles. Remove older ones to save more.`,
          });
          return;
        }
      }
      await cols.savedArticles.updateOne(
        { userId, articleId: cleaned.id },
        {
          $set: { article: cleaned },
          $setOnInsert: { userId, articleId: cleaned.id, createdAt: new Date() },
        },
        { upsert: true }
      );
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Could not save article to MongoDB.' });
    }
  });

  app.delete(
    '/api/user/saved/:articleId',
    requireTrustedOrigin,
    requireAuth,
    async (req: AuthedRequest, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const articleId = typeof req.params.articleId === 'string' ? req.params.articleId.trim() : '';
      if (!articleId || articleId.length > 200) {
        res.status(400).json({ error: 'Invalid article identifier.' });
        return;
      }

      try {
        const cols = await getMongoCollections();
        await cols.savedArticles.deleteOne({ userId: req.authUser!.id, articleId });
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Could not remove saved article.' });
      }
    }
  );

  app.put(
    '/api/user/study-plan',
    requireTrustedOrigin,
    requireAuth,
    async (req: AuthedRequest, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const entry = req.body?.entry as Record<string, unknown> | undefined;
      if (
        !entry ||
        typeof entry.innovationId !== 'string' ||
        entry.innovationId.trim().length === 0 ||
        entry.innovationId.length > 200 ||
        typeof entry.assignedDay !== 'string' ||
        !VALID_DAYS.has(entry.assignedDay)
      ) {
        res.status(400).json({ error: 'Invalid study plan entry.' });
        return;
      }

      const snapshot = entry.snapshot ? sanitizeInnovationRecord(entry.snapshot) : null;
      const addedAt =
        typeof entry.addedAt === 'string' && !Number.isNaN(new Date(entry.addedAt).getTime())
          ? entry.addedAt
          : new Date().toISOString();

      try {
        const cols = await getMongoCollections();
        const userId = req.authUser!.id;
        const existing = await cols.studyPlan.findOne({
          userId,
          innovationId: entry.innovationId,
        });
        if (!existing) {
          const count = await cols.studyPlan.countDocuments({ userId });
          if (count >= MAX_STUDY_ITEMS_PER_USER) {
            res.status(400).json({
              error: `You can keep up to ${MAX_STUDY_ITEMS_PER_USER} study plan items. Remove completed ones to add more.`,
            });
            return;
          }
        }
        await cols.studyPlan.updateOne(
          { userId, innovationId: entry.innovationId },
          {
            $set: {
              assignedDay: entry.assignedDay as DayOfWeek,
              completed: Boolean(entry.completed),
              addedAt,
              snapshot,
              updatedAt: new Date(),
            },
            $setOnInsert: { userId, innovationId: entry.innovationId },
          },
          { upsert: true }
        );
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Could not update study plan in MongoDB.' });
      }
    }
  );

  app.delete(
    '/api/user/study-plan/:innovationId',
    requireTrustedOrigin,
    requireAuth,
    async (req: AuthedRequest, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const innovationId =
        typeof req.params.innovationId === 'string' ? req.params.innovationId.trim() : '';
      if (!innovationId || innovationId.length > 200) {
        res.status(400).json({ error: 'Invalid study plan item identifier.' });
        return;
      }

      try {
        const cols = await getMongoCollections();
        await cols.studyPlan.deleteOne({ userId: req.authUser!.id, innovationId });
        res.json({ ok: true });
      } catch {
        res.status(500).json({ error: 'Could not remove study plan item.' });
      }
    }
  );

  // Batched bulkWrite merge so sign-in with guest items completes in 2 DB round-trips max
  app.post(
    '/api/user/merge-guest',
    requireTrustedOrigin,
    requireAuth,
    async (req: AuthedRequest, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const rawSaved = Array.isArray(req.body?.savedArticles)
        ? req.body.savedArticles.slice(0, MAX_MERGE_ITEMS)
        : [];
      const rawStudy = Array.isArray(req.body?.studyEntries)
        ? req.body.studyEntries.slice(0, MAX_MERGE_ITEMS)
        : [];

      try {
        const cols = await getMongoCollections();
        const userId = req.authUser!.id;
        const now = new Date();

        const savedOps = [];
        for (const candidate of rawSaved) {
          const cleaned = sanitizeInnovationRecord(candidate);
          if (!cleaned) continue;
          savedOps.push({
            updateOne: {
              filter: { userId, articleId: cleaned.id },
              update: {
                $setOnInsert: {
                  userId,
                  articleId: cleaned.id,
                  article: cleaned,
                  createdAt: now,
                },
              },
              upsert: true,
            },
          });
        }

        const studyOps = [];
        for (const candidate of rawStudy) {
          if (!candidate || typeof candidate !== 'object') continue;
          const entry = candidate as Record<string, unknown>;
          if (
            typeof entry.innovationId !== 'string' ||
            entry.innovationId.trim().length === 0 ||
            entry.innovationId.length > 200 ||
            typeof entry.assignedDay !== 'string' ||
            !VALID_DAYS.has(entry.assignedDay)
          ) {
            continue;
          }
          const snapshot = entry.snapshot ? sanitizeInnovationRecord(entry.snapshot) : null;
          const addedAt =
            typeof entry.addedAt === 'string' && !Number.isNaN(new Date(entry.addedAt).getTime())
              ? entry.addedAt
              : now.toISOString();
          studyOps.push({
            updateOne: {
              filter: { userId, innovationId: entry.innovationId },
              update: {
                $setOnInsert: {
                  userId,
                  innovationId: entry.innovationId,
                  assignedDay: entry.assignedDay as DayOfWeek,
                  completed: Boolean(entry.completed),
                  addedAt,
                  snapshot,
                  updatedAt: now,
                },
              },
              upsert: true,
            },
          });
        }

        await Promise.all([
          savedOps.length > 0
            ? cols.savedArticles.bulkWrite(savedOps, { ordered: false })
            : Promise.resolve(),
          studyOps.length > 0
            ? cols.studyPlan.bulkWrite(studyOps, { ordered: false })
            : Promise.resolve(),
        ]);

        const [savedDocs, studyDocs] = await Promise.all([
          cols.savedArticles
            .find({ userId })
            .sort({ createdAt: -1 })
            .limit(MAX_SAVED_PER_USER)
            .toArray(),
          cols.studyPlan
            .find({ userId })
            .sort({ updatedAt: -1 })
            .limit(MAX_STUDY_ITEMS_PER_USER)
            .toArray(),
        ]);

        const savedArticles = savedDocs
          .map((doc) => sanitizeInnovationRecord(doc.article))
          .filter((item): item is NonNullable<typeof item> => item !== null);

        const studyEntries = studyDocs.map((doc) => ({
          innovationId: doc.innovationId,
          assignedDay: doc.assignedDay,
          completed: Boolean(doc.completed),
          addedAt: doc.addedAt,
          snapshot: doc.snapshot ? sanitizeInnovationRecord(doc.snapshot) ?? undefined : undefined,
        }));

        res.json({ savedArticles, studyEntries });
      } catch {
        res.status(500).json({ error: 'Could not merge saved items into your account.' });
      }
    }
  );
}
