import { MongoClient, type Db } from 'mongodb';

export type UserDocument = {
  id: string;
  email: string;
  emailNormalized: string;
  username?: string;
  usernameNormalized?: string;
  name?: string;
  provider: 'email' | 'google';
  googleSub?: string;
  passwordSalt?: string;
  passwordHash?: string;
  createdAt: Date;
  updatedAt?: Date;
};

export type SavedArticleDocument = {
  userId: string;
  articleId: string;
  article: unknown;
  createdAt: Date;
};

export type StudyPlanDocument = {
  userId: string;
  innovationId: string;
  assignedDay: string;
  completed: boolean;
  addedAt: string;
  snapshot?: unknown;
  updatedAt: Date;
};

export class MongoConfigurationError extends Error {
  constructor() {
    super('MongoDB is not configured.');
    this.name = 'MongoConfigurationError';
  }
}

export class MongoUnavailableError extends Error {
  constructor() {
    super('MongoDB is unavailable.');
    this.name = 'MongoUnavailableError';
  }
}

let client: MongoClient | null = null;
let databasePromise: Promise<Db> | null = null;

export function isMongoConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI?.trim());
}

export async function getDatabase(): Promise<Db> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new MongoConfigurationError();

  if (!databasePromise) {
    client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    databasePromise = client
      .connect()
      .then(async (connectedClient) => {
        const db = connectedClient.db(process.env.MONGODB_DB?.trim() || 'meridian');
        await Promise.all([
          db.collection<UserDocument>('users').createIndexes([
            { key: { id: 1 }, unique: true },
            { key: { emailNormalized: 1 }, unique: true },
            {
              key: { usernameNormalized: 1 },
              unique: true,
              sparse: true,
            },
            {
              key: { googleSub: 1 },
              unique: true,
              sparse: true,
            },
          ]),
          db.collection<SavedArticleDocument>('saved_articles').createIndex(
            { userId: 1, articleId: 1 },
            { unique: true }
          ),
          db.collection<SavedArticleDocument>('saved_articles').createIndex({
            userId: 1,
            createdAt: -1,
          }),
          db.collection<StudyPlanDocument>('study_plan_entries').createIndex(
            { userId: 1, innovationId: 1 },
            { unique: true }
          ),
          db.collection<StudyPlanDocument>('study_plan_entries').createIndex({
            userId: 1,
            updatedAt: -1,
          }),
        ]);
        return db;
      })
      .catch((error: unknown) => {
        console.error(
          'MongoDB initialization failed:',
          error instanceof Error ? error.name : 'Error'
        );
        databasePromise = null;
        const failedClient = client;
        client = null;
        void failedClient?.close().catch((closeError: unknown) => {
          console.error(
            'MongoDB client cleanup failed:',
            closeError instanceof Error ? closeError.name : 'Error'
          );
        });
        throw new MongoUnavailableError();
      });
  }

  return databasePromise;
}

export async function closeDatabase(): Promise<void> {
  const activeClient = client;
  client = null;
  databasePromise = null;
  if (activeClient) await activeClient.close();
}
