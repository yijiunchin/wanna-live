import { describe, expect, it } from 'vitest';
import { buildImportBody, firstArray, localKeysFor } from './transfer';

describe('data transfer', () => {
  it('takes the first array from an API response', () => {
    expect(firstArray({ events: [{ a: 1 }] })).toEqual([{ a: 1 }]);
    expect(firstArray(null)).toEqual([]);
  });
  it('drops server-owned fields and keeps the content', () => {
    expect(buildImportBody('timeline', { id: 'x', circleId: 'c', createdBy: 'u', date: '2026-03-11', phase: 'transplant', title: 'D0', detail: null }))
      .toEqual({ date: '2026-03-11', phase: 'transplant', title: 'D0' });
  });
  it('turns stored medicine times back into an array', () => {
    expect(buildImportBody('medications', { name: 'Baktar', frequency: 'QD', timesJson: '["09:00"]' })).toEqual({ name: 'Baktar', frequency: 'QD', times: ['09:00'] });
  });
  it('rejects rows missing required fields', () => {
    expect(buildImportBody('wall', { kind: 'cheer' })).toBeNull();
    expect(buildImportBody('labs', 'nope')).toBeNull();
  });
  it('never exports the AI key or login state', () => {
    const keys = ['wl-ai-key', 'wl-ai-model:openai', 'wl-demo-role', 'wl-nutrition-menu-c1', 'wl-labs-c1', 'wl-labs-c2', 'wl-stage:u1', 'wl-stage:u2', 'other'];
    expect(localKeysFor('c1', 'u1', keys)).toEqual(['wl-nutrition-menu-c1', 'wl-labs-c1', 'wl-stage:u1']);
  });
});
