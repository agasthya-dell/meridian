import test from 'node:test';
import assert from 'node:assert/strict';
import { INNOVATIONS } from '../data/innovations';
import {
  addInnovationToStudyPlan,
  computeStudySummary,
  createDefaultStudyPlan,
  filterInnovationsByCategory,
  formatHours,
  groupStudyItemsByDay,
  hydrateStudyPlan,
  loadStudyPlanFromStorage,
  removeInnovationFromStudyPlan,
  toggleStudyEntryCompleted,
  updateStudyEntryDay,
} from './studyPlan';

test('default study plan includes only discovered catalog items', () => {
  const plan = createDefaultStudyPlan(INNOVATIONS);
  assert.ok(plan.length >= 2);
  const ids = new Set(INNOVATIONS.map((i) => i.id));
  for (const entry of plan) {
    assert.ok(ids.has(entry.innovationId));
    assert.equal(entry.completed, false);
  }
});

test('adding innovation prevents duplicates and rejects unknown IDs', () => {
  const initial = createDefaultStudyPlan(INNOVATIONS);
  const unknownAttempt = addInnovationToStudyPlan(initial, 'nonexistent-course', INNOVATIONS);
  assert.equal(unknownAttempt.length, initial.length);

  const added = addInnovationToStudyPlan(initial, 'llm-d-1-0', INNOVATIONS, '2026-12-22');
  assert.equal(added.length, initial.length + 1);
  assert.equal(added[added.length - 1].assignedDay, 'Friday');

  const duplicate = addInnovationToStudyPlan(added, 'llm-d-1-0', INNOVATIONS, '2026-12-22');
  assert.equal(duplicate.length, added.length);
});

test('removing, reassigning day, and toggling completion update cleanly', () => {
  let plan = addInnovationToStudyPlan([], 'vite-8-rolldown', INNOVATIONS);
  plan = updateStudyEntryDay(plan, 'vite-8-rolldown', 'Saturday');
  assert.equal(plan[0].assignedDay, 'Saturday');

  plan = toggleStudyEntryCompleted(plan, 'vite-8-rolldown');
  assert.equal(plan[0].completed, true);

  plan = removeInnovationFromStudyPlan(plan, 'vite-8-rolldown');
  assert.equal(plan.length, 0);
});

test('filtering innovations by category returns expected subsets', () => {
  const all = filterInnovationsByCategory(INNOVATIONS, 'All');
  assert.equal(all.length, INNOVATIONS.length);

  const security = filterInnovationsByCategory(INNOVATIONS, 'Security');
  assert.ok(security.length >= 1);
  assert.ok(security.every((item) => item.category === 'Security'));
});

test('grouping by day preserves Monday–Sunday ordering and computes exact totals', () => {
  let plan = addInnovationToStudyPlan([], 'llm-d-1-0', INNOVATIONS);
  plan = addInnovationToStudyPlan(plan, 'hf-container-repos', INNOVATIONS);
  plan = toggleStudyEntryCompleted(plan, 'hf-container-repos');

  const hydrated = hydrateStudyPlan(plan, INNOVATIONS);
  const grouped = groupStudyItemsByDay(hydrated);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].day, 'Monday');
  assert.equal(grouped[1].day, 'Friday');

  const summary = computeStudySummary(hydrated);
  assert.equal(summary.totalItems, 2);
  assert.equal(summary.completedItems, 1);
  assert.equal(summary.totalHours, 4.5);
  assert.equal(summary.remainingHours, 3);
});

test('loading empty serialized array respects intentional cleared state', () => {
  const cleared = loadStudyPlanFromStorage('[]', INNOVATIONS);
  assert.deepEqual(cleared, []);

  const malformed = loadStudyPlanFromStorage('{not valid json', INNOVATIONS);
  assert.equal(malformed.length, createDefaultStudyPlan(INNOVATIONS).length);

  const nullRaw = loadStudyPlanFromStorage(null, INNOVATIONS);
  assert.equal(nullRaw.length, createDefaultStudyPlan(INNOVATIONS).length);
});

test('formatHours handles singular and plural cleanly', () => {
  assert.equal(formatHours(1), '1 hr');
  assert.equal(formatHours(1.5), '1.5 hrs');
  assert.equal(formatHours(0), '0 hrs');
});
