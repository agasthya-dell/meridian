import {
  DAYS_OF_WEEK,
  type DayOfWeek,
  type Innovation,
  type InnovationCategory,
} from '../data/innovations.ts';
import { sanitizeExternalUrl } from './newsFeed.ts';
import type { StudyPlanEntry } from './studyPlan.ts';

const VALID_DAYS = new Set<string>(DAYS_OF_WEEK);
const VALID_CATEGORIES = new Set<string>([
  'World Tech',
  'AI & Models',
  'Infrastructure',
  'Developer Tooling',
  'Security',
  'Hardware',
  'Cloud & Web',
  'Science',
]);

export function normalizeSupabaseUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function sanitizeInnovationRecord(raw: unknown): Innovation | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;

  if (
    typeof candidate.id !== 'string' ||
    candidate.id.trim().length === 0 ||
    typeof candidate.name !== 'string' ||
    candidate.name.trim().length === 0 ||
    typeof candidate.sourceUrl !== 'string'
  ) {
    return null;
  }

  const safeUrl = sanitizeExternalUrl(candidate.sourceUrl);
  if (!safeUrl) return null;

  const category: InnovationCategory =
    typeof candidate.category === 'string' && VALID_CATEGORIES.has(candidate.category)
      ? (candidate.category as InnovationCategory)
      : 'World Tech';

  const suggestedDay: DayOfWeek =
    typeof candidate.suggestedDay === 'string' && VALID_DAYS.has(candidate.suggestedDay)
      ? (candidate.suggestedDay as DayOfWeek)
      : 'Monday';

  const resources = Array.isArray(candidate.resources)
    ? candidate.resources
        .map((res) => {
          if (!res || typeof res !== 'object') return null;
          const r = res as Record<string, unknown>;
          const url = typeof r.url === 'string' ? sanitizeExternalUrl(r.url) : null;
          if (!url || typeof r.label !== 'string') return null;
          return { label: r.label, url };
        })
        .filter((item): item is { label: string; url: string } => item !== null)
    : [{ label: 'Open source', url: safeUrl }];

  const whatToExplore = Array.isArray(candidate.whatToExplore)
    ? candidate.whatToExplore.filter((item): item is string => typeof item === 'string')
    : [];

  const estimatedHours =
    typeof candidate.estimatedHours === 'number' &&
    Number.isFinite(candidate.estimatedHours) &&
    candidate.estimatedHours > 0
      ? Math.min(20, Math.round(candidate.estimatedHours * 10) / 10)
      : 0.5;

  const releaseIso =
    typeof candidate.releaseIso === 'string' && !Number.isNaN(new Date(candidate.releaseIso).getTime())
      ? candidate.releaseIso
      : new Date().toISOString();

  return {
    id: candidate.id,
    indexLabel: typeof candidate.indexLabel === 'string' ? candidate.indexLabel : 'Saved Story',
    kind: candidate.kind === 'innovation' ? 'innovation' : 'news',
    name: candidate.name,
    category,
    releaseDate: typeof candidate.releaseDate === 'string' ? candidate.releaseDate : 'Saved',
    releaseIso,
    shortDescription:
      typeof candidate.shortDescription === 'string' ? candidate.shortDescription : '',
    fullContext: typeof candidate.fullContext === 'string' ? candidate.fullContext : '',
    problemItSolves:
      typeof candidate.problemItSolves === 'string' ? candidate.problemItSolves : '',
    whyItMatters: typeof candidate.whyItMatters === 'string' ? candidate.whyItMatters : '',
    whyLearnIt: typeof candidate.whyLearnIt === 'string' ? candidate.whyLearnIt : '',
    whatToExplore,
    estimatedHours,
    suggestedDay,
    sourceLabel: typeof candidate.sourceLabel === 'string' ? candidate.sourceLabel : 'Web Source',
    sourceDomain: typeof candidate.sourceDomain === 'string' ? candidate.sourceDomain : undefined,
    sourceUrl: safeUrl,
    countryCode: typeof candidate.countryCode === 'string' ? candidate.countryCode : undefined,
    resources: resources.length > 0 ? resources : [{ label: 'Open source', url: safeUrl }],
    defaultInStudyPlan: Boolean(candidate.defaultInStudyPlan),
  };
}

export function mergeSavedArticles(
  accountItems: Innovation[],
  guestItems: Innovation[]
): Innovation[] {
  const seen = new Set<string>();
  const out: Innovation[] = [];
  for (const item of [...accountItems, ...guestItems]) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

export function mergeStudyEntries(
  accountEntries: StudyPlanEntry[],
  guestEntries: StudyPlanEntry[]
): StudyPlanEntry[] {
  const seen = new Set<string>();
  const out: StudyPlanEntry[] = [];
  for (const entry of [...accountEntries, ...guestEntries]) {
    if (!seen.has(entry.innovationId)) {
      seen.add(entry.innovationId);
      out.push(entry);
    }
  }
  return out;
}

export function getAuthErrorMessage(rawMessage: string | undefined): string {
  if (!rawMessage) return 'Something went wrong. Please try again.';
  const lower = rawMessage.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please double-check and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email address from your inbox before signing in.';
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password must be at least 6 characters long.';
  }
  if (lower.includes('provider is not enabled')) {
    return 'Google Sign-In is not enabled yet in your Supabase project Authentication settings.';
  }
  return rawMessage;
}
