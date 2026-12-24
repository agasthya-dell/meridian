import { MongoClient, type Collection, type Db } from 'mongodb';
import type { DayOfWeek, Innovation } from '../src/data/innovations.ts';

export interface UserDoc {
  _id?: string;
  id: string;
  email: string;
  emailNormalized: string;
  username?: string;
  usernameNormalized?: string;
  name?: string;
  passwordHash?: string;
  googleSub?: string;
  provider: 'email' | 'google' | 'both';
  createdAt: Date;
  updatedAt: Date;
}

export interface SessionDoc {
  tokenHash: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface SavedArticleDoc {
  userId: string;
  articleId: string;
  article: Innovation;
  createdAt: Date;
}

export interface StudyPlanDoc {
  userId: string;
  innovationId: string;
  assignedDay: DayOfWeek;
  completed: boolean;
  addedAt: string;
  snapshot?: Innovation | null;
  updatedAt: Date;
}

export interface OAuthStateDoc {
  stateHash: string;
  nonceHash: string;
  expiresAt: Date;
}

export interface MongoCollections {
  db: Db;
  users: Collection<UserDoc>;
  sessions: Collection<SessionDoc>;
  oauthStates: Collection<OAuthStateDoc>;
  savedArticles: Collection<SavedArticleDoc>;
  studyPlan: Collection<StudyPlanDoc>;
}

const DEFAULT_DB_NAME = 'meridian';
const IS_SERVERLESS = process.env.VERCEL === '1';

let activeClient: MongoClient | null = null;
let clientPromise: Promise<MongoClient> | null = null;
let collectionsPromise: Promise<MongoCollections> | null = null;
let mongoReady = false;

export function getMongoUri(): string | null {
  const candidates = [
    process.env.MONGODB_URI,
    process.env.MONGO_URI,
    process.env.MONGODB_URL,
    process.env.MONGO_URL,
  ];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    let cleaned = candidate.trim();
    if (
      (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
      (cleaned.startsWith("'") && cleaned.endsWith("'"))
    ) {
      cleaned = cleaned.slice(1, -1).trim();
    }
    if (!cleaned) continue;
    if (cleaned.startsWith('mongodb://') || cleaned.startsWith('mongodb+srv://')) {
      return cleaned;
    }
  }
  return null;
}

export function isMongoConfigured(): boolean {
  return getMongoUri() !== null;
}

export function isMongoReady(): boolean {
  return mongoReady;
}

function getDbName(): string {
  const explicit = (process.env.MONGODB_DB_NAME ?? '').trim();
  if (explicit && /^[a-zA-Z0-9_-]{1,63}$/.test(explicit)) {
    return explicit;
  }
  return DEFAULT_DB_NAME;
}

export async function getMongoCollections(): Promise<MongoCollections> {
  const uri = getMongoUri();
  if (!uri) {
    mongoReady = false;
    throw new Error('MongoDB is not connected yet. Add MONGODB_URI to your environment variables.');
  }

  if (collectionsPromise) {
    return collectionsPromise;
  }

  collectionsPromise = (async () => {
    if (!clientPromise) {
      const client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 8000,
        connectTimeoutMS: 8000,
        socketTimeoutMS: 20000,
        maxPoolSize: IS_SERVERLESS ? 10 : 50,
        minPoolSize: IS_SERVERLESS ? 0 : 2,
        maxIdleTimeMS: 60000,
        retryWrites: true,
        retryReads: true,
      });

      client.on('error', () => {
        // Prevent driver error events from crashing the process
        mongoReady = false;
      });
      client.on('close', () => {
        mongoReady = false;
        if (activeClient === client) {
          activeClient = null;
          clientPromise = null;
          collectionsPromise = null;
        }
      });

      clientPromise = client.connect().then((connected) => {
        activeClient = connected;
        return connected;
      });
    }

    const client = await clientPromise;
    const db = client.db(getDbName());

    const users = db.collection<UserDoc>('users');
    const sessions = db.collection<SessionDoc>('sessions');
    const oauthStates = db.collection<OAuthStateDoc>('oauth_states');
    const savedArticles = db.collection<SavedArticleDoc>('saved_articles');
    const studyPlan = db.collection<StudyPlanDoc>('study_plan_entries');

    await Promise.all([
      users.createIndex({ id: 1 }, { unique: true }),
      users.createIndex({ emailNormalized: 1 }, { unique: true }),
      users.createIndex({ usernameNormalized: 1 }, { unique: true, sparse: true }),
      users.createIndex({ googleSub: 1 }, { unique: true, sparse: true }),
      sessions.createIndex({ tokenHash: 1 }, { unique: true }),
      sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      oauthStates.createIndex({ stateHash: 1 }, { unique: true }),
      oauthStates.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      savedArticles.createIndex({ userId: 1, articleId: 1 }, { unique: true }),
      savedArticles.createIndex({ userId: 1, createdAt: -1 }),
      studyPlan.createIndex({ userId: 1, innovationId: 1 }, { unique: true }),
      studyPlan.createIndex({ userId: 1, updatedAt: -1 }),
    ]);

    mongoReady = true;
    return { db, users, sessions, oauthStates, savedArticles, studyPlan };
  })().catch((err) => {
    mongoReady = false;
    collectionsPromise = null;
    clientPromise = null;
    activeClient = null;
    throw err;
  });

  return collectionsPromise;
}

export async function closeMongoConnection(): Promise<void> {
  const client = activeClient;
  activeClient = null;
  clientPromise = null;
  collectionsPromise = null;
  mongoReady = false;
  if (client) {
    try {
      await client.close();
    } catch {
      // Ignore close errors during shutdown
    }
  }
}
