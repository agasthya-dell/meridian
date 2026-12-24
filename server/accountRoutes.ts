import type { Express } from 'express';
import { DAYS_OF_WEEK, type DayOfWeek, type Innovation } from '../src/data/innovations.ts';
import {
  mergeSavedArticles,
  mergeStudyEntries,
  sanitizeInnovationRecord,
} from '../src/utils/accountSync.ts';
import type { StudyPlanEntry } from '../src/utils/studyPlan.ts';
import { getAuthenticatedUser } from './auth.ts';
import {
  getDatabase,
  type SavedArticleDocument,
  type StudyPlanDocument,
} from './mongo.ts';

const VALID_DAYS = new Set<string>(DAYS_OF_WEEK);
const MAX_SAVED_PER_USER = 250;
const MAX_STUDY_ITEMS_PER_USER = 100;

interface AccountCloudData {
  savedArticles: Innovation[];
  studyEntries: StudyPlanEntry[];
}

function sanitizeStudyEntry(raw: unknown): StudyPlanEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const entry = raw as Record<string, unknown>;
  if (
    typeof entry.innovationId !== 'string' ||
    entry.innovationId.trim().length === 0 ||
    entry.innovationId.length > 200
  ) {
    return null;
  }
  const assignedDay: DayOfWeek = VALID_DAYS.has(String(entry.assignedDay))
    ? (entry.assignedDay as DayOfWeek)
    : 'Monday';
  return {
    innovationId: entry.innovationId,
    assignedDay,
    completed: Boolean(entry.completed),
    addedAt:
      typeof entry.addedAt === 'string' && !Number.isNaN(new Date(entry.addedAt).getTime())
        ? entry.addedAt
        : new Date().toISOString(),
    snapshot: entry.snapshot ? sanitizeInnovationRecord(entry.snapshot) ?? undefined : undefined,
  };
}

async function loadAccountData(userId: string): Promise<AccountCloudData> {
  const db = await getDatabase();
  const [savedRows, studyRows] = await Promise.all([
    db.collection<SavedArticleDocument>('saved_articles')
      .find({ userId })
      .sort({ createdAt: -1 })
      .limit(MAX_SAVED_PER_USER)
      .toArray(),
    db.collection<StudyPlanDocument>('study_plan_entries')
      .find({ userId })
      .sort({ updatedAt: -1 })
      .limit(MAX_STUDY_ITEMS_PER_USER)
      .toArray(),
  ]);
  const savedArticles = savedRows
    .map((row) => sanitizeInnovationRecord(row.article))
    .filter((item): item is Innovation => item !== null);
  const studyEntries = studyRows
    .map((row) => sanitizeStudyEntry(row))
    .filter((entry): entry is StudyPlanEntry => entry !== null);
  return { savedArticles, studyEntries };
}

async function mergeGuestData(
  userId: string,
  guestSavedRaw: unknown,
  guestStudyRaw: unknown
): Promise<AccountCloudData> {
  const accountData = await loadAccountData(userId);
  const guestSaved = Array.isArray(guestSavedRaw)
    ? guestSavedRaw
        .slice(0, MAX_SAVED_PER_USER)
        .map((item) => sanitizeInnovationRecord(item))
        .filter((item): item is Innovation => item !== null)
    : [];
  const guestStudy = Array.isArray(guestStudyRaw)
    ? guestStudyRaw
        .slice(0, MAX_STUDY_ITEMS_PER_USER)
        .map((entry) => sanitizeStudyEntry(entry))
        .filter((entry): entry is StudyPlanEntry => entry !== null)
    : [];
  const db = await getDatabase();
  const savedArticles = mergeSavedArticles(accountData.savedArticles, guestSaved).slice(
    0,
    MAX_SAVED_PER_USER
  );
  const studyEntries = mergeStudyEntries(accountData.studyEntries, guestStudy).slice(
    0,
    MAX_STUDY_ITEMS_PER_USER
  );
  const now = new Date();

  await Promise.all([
    ...guestSaved.map((article) =>
      db.collection<SavedArticleDocument>('saved_articles').updateOne(
        { userId, articleId: article.id },
        { $setOnInsert: { userId, articleId: article.id, article, createdAt: now } },
        { upsert: true }
      )
    ),
    ...guestStudy.map((entry) =>
      db.collection<StudyPlanDocument>('study_plan_entries').updateOne(
        { userId, innovationId: entry.innovationId },
        {
          $setOnInsert: {
            userId,
            innovationId: entry.innovationId,
            assignedDay: entry.assignedDay,
            completed: entry.completed,
            addedAt: entry.addedAt,
            snapshot: entry.snapshot,
            updatedAt: now,
          },
        },
        { upsert: true }
      )
    ),
  ]);

  return { savedArticles, studyEntries };
}

export function registerAccountRoutes(app: Express): void {
  app.get('/api/account/data', async (req, res, next) => {
    try {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({ error: 'Please sign in first.' });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json(await loadAccountData(user.id));
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/merge', async (req, res, next) => {
    try {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({ error: 'Please sign in first.' });
        return;
      }
      res.json(
        await mergeGuestData(user.id, req.body?.savedArticles, req.body?.studyEntries)
      );
    } catch (error) {
      next(error);
    }
  });

  app.put('/api/account/saved/:articleId', async (req, res, next) => {
    try {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({ error: 'Please sign in first.' });
        return;
      }
      const article = sanitizeInnovationRecord(req.body?.article);
      if (!article || article.id !== req.params.articleId) {
        res.status(400).json({ error: 'Invalid saved article.' });
        return;
      }
      const db = await getDatabase();
      await db.collection<SavedArticleDocument>('saved_articles').updateOne(
        { userId: user.id, articleId: article.id },
        {
          $set: { article },
          $setOnInsert: { userId: user.id, articleId: article.id, createdAt: new Date() },
        },
        { upsert: true }
      );
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/account/saved/:articleId', async (req, res, next) => {
    try {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({ error: 'Please sign in first.' });
        return;
      }
      await (await getDatabase())
        .collection<SavedArticleDocument>('saved_articles')
        .deleteOne({ userId: user.id, articleId: req.params.articleId });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.put('/api/account/study/:innovationId', async (req, res, next) => {
    try {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({ error: 'Please sign in first.' });
        return;
      }
      const entry = sanitizeStudyEntry(req.body?.entry);
      if (!entry || entry.innovationId !== req.params.innovationId) {
        res.status(400).json({ error: 'Invalid study plan entry.' });
        return;
      }
      await (await getDatabase())
        .collection<StudyPlanDocument>('study_plan_entries')
        .updateOne(
          { userId: user.id, innovationId: entry.innovationId },
          {
            $set: {
              assignedDay: entry.assignedDay,
              completed: entry.completed,
              addedAt: entry.addedAt,
              snapshot: entry.snapshot,
              updatedAt: new Date(),
            },
            $setOnInsert: { userId: user.id, innovationId: entry.innovationId },
          },
          { upsert: true }
        );
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/account/study/:innovationId', async (req, res, next) => {
    try {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({ error: 'Please sign in first.' });
        return;
      }
      await (await getDatabase())
        .collection<StudyPlanDocument>('study_plan_entries')
        .deleteOne({ userId: user.id, innovationId: req.params.innovationId });
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });
}
