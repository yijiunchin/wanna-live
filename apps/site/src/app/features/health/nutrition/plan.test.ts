import { describe, expect, it } from 'vitest';
import { LOCAL_PLAN, SUPPLEMENT, applyCustom, avoidHits, mealFor, normalizePlan, suggestDishes } from './plan';

describe('nutrition plan helpers', () => {
  it('adds the high-protein supplement to every main meal, not snacks', () => {
    for (const m of LOCAL_PLAN) {
      const has = m.dishes.some((d) => d.zh === SUPPLEMENT.zh);
      expect(has).toBe(m.slot !== 'snack');
    }
    const server = normalizePlan({ meals: [{ slot: 'lunch', time: '12:00', items: [{ id: 'x', zh: '清蒸鱸魚配白飯', en: 'Steamed sea bass with rice' }] }] })!;
    expect(server[0]!.dishes.map((d) => d.zh)).toEqual(['清蒸鱸魚配白飯', '高蛋白補品']);
    expect(server[0]!.id).toBe('lunch-1');
  });

  it('flags avoid-list foods, including the new raw milk and hand-shaken drinks', () => {
    expect(avoidHits('葡萄柚汁').map((a) => a.id)).toEqual(['grapefruit']);
    expect(avoidHits('生魚片').map((a) => a.id)).toContain('raw');
    expect(avoidHits('一杯珍珠奶茶').map((a) => a.id)).toContain('bubble-tea');
    expect(avoidHits('生乳').map((a) => a.id)).toContain('raw-milk');
    expect(avoidHits('啤酒').map((a) => a.id)).toContain('alcohol');
    expect(avoidHits('全熟蒸蛋')).toEqual([]);
    expect(avoidHits('高蛋白補品')).toEqual([]);
  });

  it('suggests safe dishes and safer swaps for avoid items', () => {
    const recs = suggestDishes('snack', [], '手搖飲');
    expect(recs[0]!.zh).toBe('溫豆漿');
    for (const r of suggestDishes('lunch', ['軟飯'], '')) {
      expect(avoidHits(`${r.zh} ${r.en}`)).toEqual([]);
      expect(r.zh).not.toBe('軟飯');
    }
  });

  it('applies a saved custom menu and picks the nearest snack', () => {
    const menu = applyCustom(LOCAL_PLAN, { 'breakfast-1': { slot: 'breakfast', time: '08:00', dishes: ['地瓜粥', '高蛋白補品'] } });
    const b = mealFor(menu, 'breakfast')!;
    expect(b.custom).toBe(true);
    expect(b.zh).toBe('地瓜粥、高蛋白補品');
    expect(mealFor(menu, 'snack', '15:00')!.time).toBe('15:30');
  });
});
