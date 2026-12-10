import { describe, expect, it } from 'vitest';
import { seed } from '@wannalive/care';
import { dict, homeHref, t, WBC_SERIES } from './i18n';

/** 把巢狀物件攤平成「路徑 → 型別」，用來比對兩種語言的結構。 */
function shape(value: unknown, path = ''): string[] {
  if (Array.isArray(value)) return [`${path}:array`];
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => shape(v, path ? `${path}.${k}` : k));
  }
  return [`${path}:${typeof value}`];
}

describe('marketing copy', () => {
  it('has the same keys and value types in Chinese and English', () => {
    expect(shape(dict.en).sort()).toEqual(shape(dict['zh-TW']).sort());
  });

  it('keeps timelines the same length in both languages', () => {
    expect(dict.en.story.timeline.map((e) => e.date)).toEqual(dict['zh-TW'].story.timeline.map((e) => e.date));
  });

  it('never leaves a string empty', () => {
    for (const lang of ['zh-TW', 'en'] as const) expect(JSON.stringify(t(lang))).not.toContain('""');
  });

  it('picks the right home page per language', () => {
    expect(homeHref('en')).toBe('/en/');
    expect(homeHref('zh-TW')).toBe('/');
    expect(t('en')).toBe(dict.en);
  });
});

describe('rebirth curve', () => {
  it('matches the white-cell series in the seed data', () => {
    const fromSeed = new Map(seed.bloodCounts.series.map((p: { day: number; wbc: number }) => [p.day, p.wbc]));
    for (const p of WBC_SERIES) expect(fromSeed.get(p.day)).toBe(p.wbc);
  });

  it('runs in day order from before the transplant to recovery', () => {
    const days = WBC_SERIES.map((p) => p.day);
    expect(days).toEqual([...days].sort((a, b) => a - b));
    expect(Math.min(...WBC_SERIES.map((p) => p.wbc))).toBe(20);
    expect(WBC_SERIES.at(-1)?.wbc).toBe(5100);
  });
});
