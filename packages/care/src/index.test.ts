import { describe, expect, it } from 'vitest';
import { DEFAULT_SCOPES, ROLES, seed } from './index';

describe('care roles and default scopes', () => {
  it('defines default scopes for every role and nothing else', () => {
    expect(Object.keys(DEFAULT_SCOPES).sort()).toEqual([...ROLES].sort());
  });

  it('gives the patient every scope any other role can see', () => {
    const patient = new Set(DEFAULT_SCOPES.patient);
    for (const role of ROLES) {
      for (const scope of DEFAULT_SCOPES[role]) expect(patient.has(scope)).toBe(true);
    }
  });

  it('keeps finance away from clinicians and friends', () => {
    expect(DEFAULT_SCOPES.doctor).not.toContain('finance');
    expect(DEFAULT_SCOPES.friend).toEqual(['mood', 'wall']);
  });
});

describe('seed data', () => {
  it('uses the pseudonym and a dated, ordered timeline', () => {
    const dates = seed.timeline.map((e: { date: string }) => e.date);
    expect(dates).toEqual([...dates].sort());
    const text = JSON.stringify(seed);
    expect(text).not.toMatch(/\b[A-Z][12]\d{8}\b/); // 身分證字號格式
    expect(text).not.toMatch(/\b09\d{2}-?\d{3}-?\d{3}\b/); // 手機號碼格式
  });

  it('has transplant day 0 inside the blood-count series', () => {
    expect(seed.bloodCounts.series.some((p: { day: number }) => p.day === 0)).toBe(true);
    expect(seed.bloodCounts.transplantDay0).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
