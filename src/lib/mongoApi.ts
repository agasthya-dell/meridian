import type { Innovation } from '../data/innovations';
import type { StudyPlanEntry } from '../utils/studyPlan';

export interface AuthUser {
  id: string;
  email: string;
  username?: string;
  name?: string;
  provider: 'email' | 'google' | 'both';
}

export interface AuthStatusResponse {
  mongoConfigured: boolean;
  googleConfigured: boolean;
  connectionError?: string;
  user: AuthUser | null;
}

export interface UserDataResponse {
  savedArticles: Innovation[];
  studyEntries: StudyPlanEntry[];
}

const MUTATION_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'meridian',
};

async function parseError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    if (body && typeof body.error === 'string' && body.error.trim()) {
      return body.error;
    }
  } catch {
    // ignore invalid JSON
  }
  return fallback;
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  try {
    const res = await fetch('/api/auth/status', {
      cache: 'no-store',
      credentials: 'include',
    });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok) {
      return {
        mongoConfigured: false,
        googleConfigured: false,
        connectionError: `Could not reach the authentication server (HTTP ${res.status}). Check your deployment logs and redeploy.`,
        user: null,
      };
    }
    if (!contentType.includes('application/json')) {
      return {
        mongoConfigured: false,
        googleConfigured: false,
        connectionError:
          'The API route did not respond with JSON. Make sure your Vercel deployment includes the serverless API function (api/index.mjs) and redeploy.',
        user: null,
      };
    }
    return (await res.json()) as AuthStatusResponse;
  } catch {
    return {
      mongoConfigured: false,
      googleConfigured: false,
      connectionError: 'Network error while checking account status. Please try again.',
      user: null,
    };
  }
}

export async function apiSignUp(
  email: string,
  password: string
): Promise<{ user: AuthUser | null; error: string | null }> {
  const res = await fetch('/api/auth/signup', {
    method: 'POST',
    credentials: 'include',
    headers: MUTATION_HEADERS,
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    return { user: null, error: await parseError(res, 'Could not create account.') };
  }
  const data = (await res.json()) as { user: AuthUser };
  return { user: data.user, error: null };
}

export async function apiLogin(
  email: string,
  password: string
): Promise<{ user: AuthUser | null; error: string | null }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: MUTATION_HEADERS,
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    return { user: null, error: await parseError(res, 'Incorrect email or password.') };
  }
  const data = (await res.json()) as { user: AuthUser };
  return { user: data.user, error: null };
}

export async function apiLogout(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: MUTATION_HEADERS,
  });
}

export async function apiSetUsername(
  username: string
): Promise<{ user: AuthUser | null; error: string | null }> {
  const res = await fetch('/api/auth/username', {
    method: 'PUT',
    credentials: 'include',
    headers: MUTATION_HEADERS,
    body: JSON.stringify({ username }),
  });
  if (!res.ok) {
    return { user: null, error: await parseError(res, 'Could not save username.') };
  }
  const data = (await res.json()) as { user: AuthUser };
  return { user: data.user, error: null };
}

export async function apiGetGoogleAuthUrl(): Promise<{
  url: string | null;
  error: string | null;
}> {
  const res = await fetch('/api/auth/google/url', {
    cache: 'no-store',
    credentials: 'include',
  });
  if (!res.ok) {
    return { url: null, error: await parseError(res, 'Google Sign-In is not available yet.') };
  }
  const data = (await res.json()) as { url: string };
  return { url: data.url, error: null };
}

export async function apiFetchUserData(): Promise<UserDataResponse> {
  const res = await fetch('/api/user/data', {
    cache: 'no-store',
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error(await parseError(res, 'Could not load your saved data from MongoDB.'));
  }
  return (await res.json()) as UserDataResponse;
}

export async function apiMergeGuestData(
  savedArticles: Innovation[],
  studyEntries: StudyPlanEntry[]
): Promise<UserDataResponse> {
  const res = await fetch('/api/user/merge-guest', {
    method: 'POST',
    credentials: 'include',
    headers: MUTATION_HEADERS,
    body: JSON.stringify({ savedArticles, studyEntries }),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, 'Could not sync local items to your MongoDB account.'));
  }
  return (await res.json()) as UserDataResponse;
}

export async function apiUpsertSavedArticle(article: Innovation): Promise<void> {
  const res = await fetch('/api/user/saved', {
    method: 'PUT',
    credentials: 'include',
    headers: MUTATION_HEADERS,
    body: JSON.stringify({ article }),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, 'Could not save article to MongoDB.'));
  }
}

export async function apiDeleteSavedArticle(articleId: string): Promise<void> {
  const res = await fetch(`/api/user/saved/${encodeURIComponent(articleId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'X-Requested-With': 'meridian' },
  });
  if (!res.ok) {
    throw new Error(await parseError(res, 'Could not remove saved article.'));
  }
}

export async function apiUpsertStudyEntry(entry: StudyPlanEntry): Promise<void> {
  const res = await fetch('/api/user/study-plan', {
    method: 'PUT',
    credentials: 'include',
    headers: MUTATION_HEADERS,
    body: JSON.stringify({ entry }),
  });
  if (!res.ok) {
    throw new Error(await parseError(res, 'Could not update study plan in MongoDB.'));
  }
}

export async function apiDeleteStudyEntry(innovationId: string): Promise<void> {
  const res = await fetch(`/api/user/study-plan/${encodeURIComponent(innovationId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'X-Requested-With': 'meridian' },
  });
  if (!res.ok) {
    throw new Error(await parseError(res, 'Could not remove study plan item.'));
  }
}
