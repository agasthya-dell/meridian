import type { Innovation } from '../data/innovations';
import type { StudyPlanEntry } from '../utils/studyPlan';

export interface AuthUser {
  id: string;
  email: string;
  username?: string;
  name?: string;
  provider: 'email' | 'google';
}

export interface AuthStatus {
  configured: boolean;
  googleConfigured: boolean;
}

export interface UserCloudData {
  savedArticles: Innovation[];
  studyEntries: StudyPlanEntry[];
}

async function sendRequest(url: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(url, {
    ...init,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    try {
      const body = (await response.json()) as { error?: unknown };
      if (typeof body.error === 'string') message = body.error;
    } catch {
      // Use the status message when the server does not return JSON.
    }
    throw new Error(message);
  }
  return response;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  return (await sendRequest(url, init).then((response) => response.json())) as T;
}

async function requestVoid(url: string, init?: RequestInit): Promise<void> {
  await sendRequest(url, init);
}

export function getAuthStatus(): Promise<AuthStatus> {
  return requestJson<AuthStatus>('/api/auth/status');
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const response = await requestJson<{ user: AuthUser | null }>('/api/auth/me');
  return response.user;
}

export async function signInWithEmail(email: string, password: string): Promise<AuthUser> {
  const response = await requestJson<{ user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  return response.user;
}

export async function signUpWithEmail(email: string, password: string): Promise<AuthUser> {
  const response = await requestJson<{ user: AuthUser }>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  return response.user;
}

export function beginGoogleSignIn(): void {
  window.location.assign('/api/auth/google');
}

export async function updateUserUsername(username: string): Promise<string> {
  const response = await requestJson<{ username: string }>('/api/auth/username', {
    method: 'PATCH',
    body: JSON.stringify({ username }),
  });
  return response.username;
}

export function signOutRequest(): Promise<void> {
  return requestVoid('/api/auth/logout', { method: 'POST' });
}

export function fetchUserCloudData(): Promise<UserCloudData> {
  return requestJson<UserCloudData>('/api/account/data');
}

export function mergeGuestDataIntoMongo(
  savedArticles: Innovation[],
  studyEntries: StudyPlanEntry[]
): Promise<UserCloudData> {
  return requestJson<UserCloudData>('/api/account/merge', {
    method: 'POST',
    body: JSON.stringify({ savedArticles, studyEntries }),
  });
}

export function upsertSavedArticle(article: Innovation): Promise<void> {
  return requestVoid(`/api/account/saved/${encodeURIComponent(article.id)}`, {
    method: 'PUT',
    body: JSON.stringify({ article }),
  });
}

export function deleteSavedArticle(articleId: string): Promise<void> {
  return requestVoid(`/api/account/saved/${encodeURIComponent(articleId)}`, {
    method: 'DELETE',
  });
}

export function upsertStudyEntry(entry: StudyPlanEntry): Promise<void> {
  return requestVoid(`/api/account/study/${encodeURIComponent(entry.innovationId)}`, {
    method: 'PUT',
    body: JSON.stringify({ entry }),
  });
}

export function deleteStudyEntry(innovationId: string): Promise<void> {
  return requestVoid(`/api/account/study/${encodeURIComponent(innovationId)}`, {
    method: 'DELETE',
  });
}
