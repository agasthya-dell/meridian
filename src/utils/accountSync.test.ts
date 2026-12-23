import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getAuthErrorMessage,
  mergeSavedArticles,
  mergeStudyEntries,
  normalizeSupabaseUrl,
  sanitizeInnovationRecord,
} from './accountSync.ts';
import type { Innovation } from '../data/innovations.ts';
import type { StudyPlanEntry } from './studyPlan.ts';

const baseItem: Innovation = {
  id: 'art-1',
  indexLabel: 'Global News',
  kind: 'news',
  name: 'New Quantum Interconnect',
  category: 'Hardware',
  releaseDate: 'Dec 23, 2026',
  releaseIso: '2026-12-23T08:00:00.000Z',
  shortDescription: 'Low-loss optical bridge between chips.',
  fullContext: 'Detailed context.',
  problemItSolves: 'Scaling qubits.',
  whyItMatters: 'Modular racks.',
  whyLearnIt: 'Worth reading.',
  whatToExplore: ['Read report'],
  estimatedHours: 0.5,
  suggestedDay: 'Monday',
  sourceLabel: 'Ars Technica',
  sourceUrl: 'https://arstechnica.com/quantum-interconnect',
  resources: [{ label: 'Read', url: 'https://arstechnica.com/quantum-interconnect' }],
};

describe('accountSync helpers', () => {
  it('accepts only http/https Supabase URLs and strips trailing paths', () => {
    assert.equal(
      normalizeSupabaseUrl('https://xyzcompany.supabase.co/rest/v1'),
      'https://xyzcompany.supabase.co'
    );
    assert.equal(normalizeSupabaseUrl('javascript:alert(1)'), null);
    assert.equal(normalizeSupabaseUrl(''), null);
  });

  it('rejects saved article records with unsafe URLs', () => {
    assert.equal(
      sanitizeInnovationRecord({ ...baseItem, sourceUrl: 'javascript:alert(1)' }),
      null
    );
    const cleaned = sanitizeInnovationRecord({
      ...baseItem,
      resources: [
        { label: 'Bad', url: 'data:text/html,<script>' },
        { label: 'Good', url: 'https://example.com/article' },
      ],
    });
    assert.ok(cleaned);
    assert.equal(cleaned.resources.length, 1);
    assert.equal(cleaned.resources[0].url, 'https://example.com/article');
  });

  it('merges saved articles preserving account items first without duplicates', () => {
    const guestItem: Innovation = { ...baseItem, id: 'art-2', name: 'Guest Story' };
    const merged = mergeSavedArticles([baseItem], [baseItem, guestItem]);
    assert.deepEqual(
      merged.map((m) => m.id),
      ['art-1', 'art-2']
    );
  });

  it('merges study plan entries preserving account state when IDs overlap', () => {
    const accountEntry: StudyPlanEntry = {
      innovationId: 'art-1',
      assignedDay: 'Wednesday',
      completed: true,
      addedAt: '2026-12-23T08:00:00.000Z',
    };
    const guestDuplicate: StudyPlanEntry = {
      innovationId: 'art-1',
      assignedDay: 'Monday',
      completed: false,
      addedAt: '2026-12-22T08:00:00.000Z',
    };
    const guestNew: StudyPlanEntry = {
      innovationId: 'art-2',
      assignedDay: 'Friday',
      completed: false,
      addedAt: '2026-12-23T09:00:00.000Z',
    };
    const merged = mergeStudyEntries([accountEntry], [guestDuplicate, guestNew]);
    assert.equal(merged.length, 2);
    assert.equal(merged[0].assignedDay, 'Wednesday');
    assert.equal(merged[0].completed, true);
    assert.equal(merged[1].innovationId, 'art-2');
  });

  it('maps Supabase auth errors to plain language', () => {
    assert.match(getAuthErrorMessage('Invalid login credentials'), /incorrect email/i);
    assert.match(getAuthErrorMessage('provider is not enabled'), /google sign-in/i);
  });
});
