import type { Innovation } from '../data/innovations.ts';

export const SAVED_ARTICLES_STORAGE_KEY = 'meridian_saved_articles_v1';

export function toggleSavedArticle(saved: Innovation[], item: Innovation): Innovation[] {
  const exists = saved.some((entry) => entry.id === item.id);
  if (exists) {
    return saved.filter((entry) => entry.id !== item.id);
  }
  return [item, ...saved];
}

export function loadSavedArticlesFromStorage(raw: string | null): Innovation[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: Innovation[] = [];
    for (const candidate of parsed) {
      if (
        candidate &&
        typeof candidate === 'object' &&
        typeof candidate.id === 'string' &&
        typeof candidate.name === 'string' &&
        typeof candidate.sourceUrl === 'string' &&
        !seen.has(candidate.id)
      ) {
        seen.add(candidate.id);
        out.push(candidate as Innovation);
      }
    }
    return out;
  } catch {
    return [];
  }
}
