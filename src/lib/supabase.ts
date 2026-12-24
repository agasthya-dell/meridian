import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DAYS_OF_WEEK, type DayOfWeek, type Innovation } from '../data/innovations';
import {
  normalizeSupabaseUrl,
  sanitizeInnovationRecord,
} from '../utils/accountSync';
import type { StudyPlanEntry } from '../utils/studyPlan';

const VALID_DAYS = new Set<string>(DAYS_OF_WEEK);
const USERNAME_RE = /^[a-zA-Z0-9_-]{3,24}$/;
const MAX_SAVED_PER_USER = 250;
const MAX_STUDY_ITEMS_PER_USER = 100;

function stripMatchingQuotes(raw: string | undefined): string {
  if (typeof raw !== 'string') return '';
  let trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

const rawSupabaseUrl = stripMatchingQuotes(import.meta.env.VITE_SUPABASE_URL);
const rawSupabaseAnonKey = stripMatchingQuotes(import.meta.env.VITE_SUPABASE_ANON_KEY);

const normalizedUrl = normalizeSupabaseUrl(rawSupabaseUrl);
export const isSupabaseConfigured = Boolean(normalizedUrl && rawSupabaseAnonKey.length > 0);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(normalizedUrl!, rawSupabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export interface UserCloudData {
  savedArticles: Innovation[];
  studyEntries: StudyPlanEntry[];
}

function getFriendlyDbError(error: { code?: string; message?: string } | null, fallback: string): string {
  if (!error) return fallback;
  const msg = (error.message ?? '').toLowerCase();
  if (error.code === '42P01' || msg.includes('does not exist') || msg.includes('schema cache')) {
    return 'Supabase tables are not set up yet. Run supabase/schema.sql in your Supabase SQL Editor.';
  }
  if (error.code === '23505' || msg.includes('duplicate key')) {
    return 'That username is already taken. Please choose another.';
  }
  return fallback;
}

export async function fetchUserUsername(userId: string): Promise<string | undefined> {
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data || typeof data.username !== 'string') {
    return undefined;
  }
  const trimmed = data.username.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export async function updateUserUsername(
  userId: string,
  rawUsername: string
): Promise<{ username: string | null; error: string | null }> {
  if (!supabase) {
    return { username: null, error: 'Supabase is not configured yet.' };
  }
  const username = rawUsername.trim();
  if (!USERNAME_RE.test(username)) {
    return {
      username: null,
      error: 'Username must be 3–24 characters using only letters, numbers, underscores, or hyphens.',
    };
  }

  const usernameNormalized = username.toLowerCase();
  const { error } = await supabase.from('profiles').upsert(
    {
      id: userId,
      username,
      username_normalized: usernameNormalized,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );

  if (error) {
    return {
      username: null,
      error: getFriendlyDbError(error, 'Could not save username right now. Please try again.'),
    };
  }
  return { username, error: null };
}

export async function fetchUserCloudData(userId: string): Promise<UserCloudData> {
  if (!supabase) {
    throw new Error('Supabase is not configured yet.');
  }

  const [savedRes, studyRes] = await Promise.all([
    supabase
      .from('saved_articles')
      .select('article')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(MAX_SAVED_PER_USER),
    supabase
      .from('study_plan_entries')
      .select('innovation_id, assigned_day, completed, added_at, snapshot')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(MAX_STUDY_ITEMS_PER_USER),
  ]);

  if (savedRes.error) {
    throw new Error(getFriendlyDbError(savedRes.error, 'Could not load saved articles from Supabase.'));
  }
  if (studyRes.error) {
    throw new Error(getFriendlyDbError(studyRes.error, 'Could not load study plan from Supabase.'));
  }

  const savedArticles = (savedRes.data ?? [])
    .map((row) => sanitizeInnovationRecord(row.article))
    .filter((item): item is Innovation => item !== null);

  const studyEntries: StudyPlanEntry[] = (studyRes.data ?? []).map((row) => {
    const day: DayOfWeek = VALID_DAYS.has(String(row.assigned_day))
      ? (row.assigned_day as DayOfWeek)
      : 'Monday';
    return {
      innovationId: String(row.innovation_id),
      assignedDay: day,
      completed: Boolean(row.completed),
      addedAt: typeof row.added_at === 'string' ? row.added_at : new Date().toISOString(),
      snapshot: row.snapshot ? sanitizeInnovationRecord(row.snapshot) ?? undefined : undefined,
    };
  });

  return { savedArticles, studyEntries };
}

export async function mergeGuestDataIntoSupabase(
  userId: string,
  guestSaved: Innovation[],
  guestStudy: StudyPlanEntry[]
): Promise<UserCloudData> {
  if (!supabase) {
    throw new Error('Supabase is not configured yet.');
  }

  const now = new Date().toISOString();

  const savedRows = guestSaved
    .slice(0, MAX_SAVED_PER_USER)
    .map((item) => sanitizeInnovationRecord(item))
    .filter((item): item is Innovation => item !== null)
    .map((article) => ({
      user_id: userId,
      article_id: article.id,
      article,
      created_at: now,
    }));

  const studyRows = guestStudy
    .slice(0, MAX_STUDY_ITEMS_PER_USER)
    .filter((entry) => typeof entry?.innovationId === 'string' && entry.innovationId.length > 0)
    .map((entry) => ({
      user_id: userId,
      innovation_id: entry.innovationId,
      assigned_day: VALID_DAYS.has(entry.assignedDay) ? entry.assignedDay : 'Monday',
      completed: Boolean(entry.completed),
      added_at: typeof entry.addedAt === 'string' ? entry.addedAt : now,
      snapshot: entry.snapshot ? sanitizeInnovationRecord(entry.snapshot) : null,
      updated_at: now,
    }));

  const ops: PromiseLike<{ error: { code?: string; message?: string } | null }>[] = [];
  if (savedRows.length > 0) {
    ops.push(
      supabase
        .from('saved_articles')
        .upsert(savedRows, { onConflict: 'user_id,article_id', ignoreDuplicates: true })
    );
  }
  if (studyRows.length > 0) {
    ops.push(
      supabase
        .from('study_plan_entries')
        .upsert(studyRows, { onConflict: 'user_id,innovation_id', ignoreDuplicates: true })
    );
  }

  if (ops.length > 0) {
    const results = await Promise.all(ops);
    for (const res of results) {
      if (res.error) {
        throw new Error(getFriendlyDbError(res.error, 'Could not sync local items to Supabase.'));
      }
    }
  }

  return fetchUserCloudData(userId);
}

export async function upsertSavedArticle(userId: string, article: Innovation): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured yet.');
  const clean = sanitizeInnovationRecord(article);
  if (!clean) throw new Error('Invalid article record.');

  const { error } = await supabase.from('saved_articles').upsert(
    {
      user_id: userId,
      article_id: clean.id,
      article: clean,
      created_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,article_id' }
  );
  if (error) {
    throw new Error(getFriendlyDbError(error, 'Could not save article to Supabase.'));
  }
}

export async function deleteSavedArticle(userId: string, articleId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured yet.');
  const { error } = await supabase
    .from('saved_articles')
    .delete()
    .eq('user_id', userId)
    .eq('article_id', articleId);
  if (error) {
    throw new Error(getFriendlyDbError(error, 'Could not remove saved article.'));
  }
}

export async function upsertStudyEntry(userId: string, entry: StudyPlanEntry): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured yet.');
  const { error } = await supabase.from('study_plan_entries').upsert(
    {
      user_id: userId,
      innovation_id: entry.innovationId,
      assigned_day: VALID_DAYS.has(entry.assignedDay) ? entry.assignedDay : 'Monday',
      completed: Boolean(entry.completed),
      added_at: entry.addedAt,
      snapshot: entry.snapshot ? sanitizeInnovationRecord(entry.snapshot) : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,innovation_id' }
  );
  if (error) {
    throw new Error(getFriendlyDbError(error, 'Could not update study plan in Supabase.'));
  }
}

export async function deleteStudyEntry(userId: string, innovationId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured yet.');
  const { error } = await supabase
    .from('study_plan_entries')
    .delete()
    .eq('user_id', userId)
    .eq('innovation_id', innovationId);
  if (error) {
    throw new Error(getFriendlyDbError(error, 'Could not remove study plan item.'));
  }
}
