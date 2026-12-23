import {
  DAYS_OF_WEEK,
  type DayOfWeek,
  type Innovation,
  type InnovationCategory,
} from '../data/innovations';

export interface StudyPlanEntry {
  innovationId: string;
  assignedDay: DayOfWeek;
  completed: boolean;
  addedAt: string;
  snapshot?: Innovation;
}

export interface HydratedStudyItem {
  entry: StudyPlanEntry;
  innovation: Innovation;
}

export const STUDY_PLAN_STORAGE_KEY = 'meridian_study_plan_v1';

const VALID_DAYS = new Set<string>(DAYS_OF_WEEK);

export function createDefaultStudyPlan(innovations: Innovation[]): StudyPlanEntry[] {
  return innovations
    .filter((item) => item.defaultInStudyPlan)
    .map((item) => ({
      innovationId: item.id,
      assignedDay: item.suggestedDay,
      completed: false,
      addedAt: item.releaseIso,
    }));
}

/**
 * Adds a discovered innovation to the study plan.
 * Rejects duplicate entries and unknown innovation IDs so only
 * real discovered items ever enter the schedule.
 */
export function addInnovationToStudyPlan(
  entries: StudyPlanEntry[],
  innovationId: string,
  catalog: Innovation[],
  nowIso: string = new Date().toISOString()
): StudyPlanEntry[] {
  if (entries.some((e) => e.innovationId === innovationId)) {
    return entries;
  }
  const found = catalog.find((item) => item.id === innovationId);
  if (!found) {
    return entries;
  }
  return [
    ...entries,
    {
      innovationId: found.id,
      assignedDay: found.suggestedDay,
      completed: false,
      addedAt: nowIso,
      snapshot: found.kind === 'news' ? found : undefined,
    },
  ];
}

export function removeInnovationFromStudyPlan(
  entries: StudyPlanEntry[],
  innovationId: string
): StudyPlanEntry[] {
  return entries.filter((entry) => entry.innovationId !== innovationId);
}

export function updateStudyEntryDay(
  entries: StudyPlanEntry[],
  innovationId: string,
  day: DayOfWeek
): StudyPlanEntry[] {
  return entries.map((entry) =>
    entry.innovationId === innovationId ? { ...entry, assignedDay: day } : entry
  );
}

export function toggleStudyEntryCompleted(
  entries: StudyPlanEntry[],
  innovationId: string
): StudyPlanEntry[] {
  return entries.map((entry) =>
    entry.innovationId === innovationId
      ? { ...entry, completed: !entry.completed }
      : entry
  );
}

export function filterInnovationsByCategory(
  catalog: Innovation[],
  category: 'All' | InnovationCategory
): Innovation[] {
  if (category === 'All') {
    return catalog;
  }
  return catalog.filter((item) => item.category === category);
}

export function hydrateStudyPlan(
  entries: StudyPlanEntry[],
  catalog: Innovation[]
): HydratedStudyItem[] {
  const byId = new Map(catalog.map((item) => [item.id, item]));
  const items: HydratedStudyItem[] = [];
  for (const entry of entries) {
    const innovation = byId.get(entry.innovationId) ?? entry.snapshot;
    if (innovation) {
      items.push({ entry, innovation });
    }
  }
  return items;
}

export function groupStudyItemsByDay(
  items: HydratedStudyItem[]
): { day: DayOfWeek; items: HydratedStudyItem[] }[] {
  return DAYS_OF_WEEK.map((day) => ({
    day,
    items: items.filter((item) => item.entry.assignedDay === day),
  })).filter((group) => group.items.length > 0);
}

export function computeStudySummary(items: HydratedStudyItem[]): {
  totalItems: number;
  completedItems: number;
  totalHours: number;
  remainingHours: number;
} {
  let completedItems = 0;
  let totalHours = 0;
  let remainingHours = 0;

  for (const { entry, innovation } of items) {
    totalHours += innovation.estimatedHours;
    if (entry.completed) {
      completedItems += 1;
    } else {
      remainingHours += innovation.estimatedHours;
    }
  }

  return {
    totalItems: items.length,
    completedItems,
    totalHours: Math.round(totalHours * 10) / 10,
    remainingHours: Math.round(remainingHours * 10) / 10,
  };
}

export function loadStudyPlanFromStorage(
  raw: string | null,
  catalog: Innovation[]
): StudyPlanEntry[] {
  if (raw === null) {
    return createDefaultStudyPlan(catalog);
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return createDefaultStudyPlan(catalog);
    }
    const validIds = new Set(catalog.map((item) => item.id));
    const seen = new Set<string>();
    const sanitized: StudyPlanEntry[] = [];

    for (const candidate of parsed) {
      if (
        candidate &&
        typeof candidate === 'object' &&
        typeof candidate.innovationId === 'string' &&
        !seen.has(candidate.innovationId) &&
        typeof candidate.assignedDay === 'string' &&
        VALID_DAYS.has(candidate.assignedDay)
      ) {
        const hasCatalogMatch = validIds.has(candidate.innovationId);
        const hasValidSnapshot =
          candidate.snapshot &&
          typeof candidate.snapshot === 'object' &&
          typeof candidate.snapshot.id === 'string' &&
          typeof candidate.snapshot.name === 'string' &&
          typeof candidate.snapshot.sourceUrl === 'string';
        if (!hasCatalogMatch && !hasValidSnapshot) {
          continue;
        }
        seen.add(candidate.innovationId);
        sanitized.push({
          innovationId: candidate.innovationId,
          assignedDay: candidate.assignedDay as DayOfWeek,
          completed: Boolean(candidate.completed),
          addedAt:
            typeof candidate.addedAt === 'string'
              ? candidate.addedAt
              : '2026-12-22',
          snapshot: hasValidSnapshot ? (candidate.snapshot as Innovation) : undefined,
        });
      }
    }
    return sanitized;
  } catch {
    return createDefaultStudyPlan(catalog);
  }
}

export function formatHours(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return `${rounded} ${rounded === 1 ? 'hr' : 'hrs'}`;
}
