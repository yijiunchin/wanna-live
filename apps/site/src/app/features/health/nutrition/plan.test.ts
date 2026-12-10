// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeApi, installDom } from '../../test-utils';
import { LOCAL_PLAN, SUPPLEMENT, applyCustom, avoidHits, cacheSuggested, currentMenu, fetchMenu, mealFor, menuKey, normalizePlan, planExtras, saveCustomMenu, suggestDishes } from './plan';

installDom();
beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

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

describe('normalizePlan', () => {
  it('接受 { plan: { meals } }、字串或物件菜名，依時間排序並重新編號', () => {
    const meals = normalizePlan({
      plan: {
        meals: [
          { slot: 'dinner', time: '18:00', planZh: '白飯、滷豆腐', planEn: 'Rice, braised tofu' },
          { slot: 'brunch', items: ['香蕉', { zh: '蘇打餅乾' }, null] },
          { slot: 'breakfast', zh: '白粥', protein: false },
          { slot: 'lunch' },
        ],
      },
    })!;
    expect(meals.map((m) => `${m.id} ${m.time}`)).toEqual(['breakfast-1 08:00', 'snack-1 15:30', 'dinner-1 18:00']);
    // 早餐即使 protein:false 也補上高蛋白補品 → protein 變成 true
    expect(meals[0]!.dishes.map((d) => d.zh)).toEqual(['白粥', '高蛋白補品']);
    expect(meals[0]!.protein).toBe(true);
    // 點心不補；物件菜名沒有 en 時用 zh
    expect(meals[1]!.dishes).toEqual([{ zh: '香蕉', en: '香蕉' }, { zh: '蘇打餅乾', en: '蘇打餅乾' }]);
    expect(meals[1]!.en).toBe('香蕉, 蘇打餅乾');
    // 中英文道數一致時一一對應
    expect(meals[2]!.dishes.slice(0, 2)).toEqual([{ zh: '白飯', en: 'Rice' }, { zh: '滷豆腐', en: 'braised tofu' }]);
  });

  it('中英道數對不上時英文沿用中文；沒有任何菜時回 null', () => {
    const [m] = normalizePlan([{ slot: 'snack', plan: '豆花、地瓜', en: 'Tofu pudding' }])!;
    expect(m!.dishes).toEqual([{ zh: '豆花', en: '豆花' }, { zh: '地瓜', en: '地瓜' }]);
    expect(normalizePlan({ plan: null, meals: [] })).toBeNull();
    expect(normalizePlan([{ slot: 'lunch' }])).toBeNull();
  });
});

describe('planExtras', () => {
  it('取出住院提醒（缺英文用中文）與喝水說明；格式不對就給 null', () => {
    expect(planExtras({ inpatientReminders: [{ time: '07:00', zh: '量體重' }, { time: 7, zh: 'x' }], hydration: { noteZh: '少量多次', noteEn: 'Sip often' } })).toEqual({
      reminders: [{ time: '07:00', zh: '量體重', en: '量體重' }],
      hydrationZh: '少量多次',
      hydrationEn: 'Sip often',
    });
    expect(planExtras(null)).toEqual({ reminders: null, hydrationZh: null, hydrationEn: null });
    expect(planExtras({ inpatientReminders: [] }).reminders).toBeNull();
  });
});

describe('目前菜單與快取', () => {
  it('currentMenu：自訂 > 伺服器快取 > 離線建議；壞快取退回離線建議', () => {
    expect(currentMenu('c')).toEqual(LOCAL_PLAN);
    const server = normalizePlan([{ slot: 'lunch', time: '12:00', items: ['雞肉飯'] }])!;
    cacheSuggested('c', server);
    expect(currentMenu('c')).toEqual(server);
    saveCustomMenu('c', { 'lunch-1': { slot: 'lunch', time: '12:00', dishes: ['蒸蛋'] } });
    expect(currentMenu('c')[0]).toMatchObject({ custom: true, zh: '蒸蛋' });
    expect(localStorage.getItem(menuKey('c'))).toContain('蒸蛋');
    localStorage.setItem('wl-nutrition-suggested-d', JSON.stringify([{ id: 'x' }]));
    expect(currentMenu('d')).toEqual(LOCAL_PLAN);
  });

  it('applyCustom 只套到同一餐別', () => {
    const out = applyCustom(LOCAL_PLAN, { 'breakfast-1': { slot: 'lunch', time: '08:00', dishes: ['x'] } });
    expect(out[0]).toBe(LOCAL_PLAN[0]);
  });

  it('fetchMenu：帶住院模式參數；成功就快取並套上自訂，失敗回 null', async () => {
    localStorage.setItem('wl-nutrition-inpatient-c', 'true');
    saveCustomMenu('c', { 'dinner-1': { slot: 'dinner', time: '18:30', dishes: ['粥'] } });
    const api = fakeApi(() => ({ json: { meals: [{ slot: 'dinner', time: '18:30', plan: '麵線' }] } }));
    const menu = (await fetchMenu('c', '2026-12-10'))!;
    expect(api.calls[0]!.query.get('inpatient')).toBe('1');
    expect(api.calls[0]!.query.get('date')).toBe('2026-12-10');
    expect(menu[0]).toMatchObject({ zh: '粥', custom: true });
    expect(currentMenu('c')[0]!.custom).toBe(true);
    fakeApi(() => ({ status: 500, json: {} }));
    expect(await fetchMenu('c', '2026-12-10')).toBeNull();
  });

  it('mealFor：只有一份或沒給時間時取第一份；找不到回 undefined', () => {
    expect(mealFor(LOCAL_PLAN, 'lunch')!.id).toBe('lunch-1');
    expect(mealFor(LOCAL_PLAN, 'snack')!.time).toBe('10:30');
    expect(mealFor(LOCAL_PLAN, 'snack', '10:00')!.time).toBe('10:30');
    expect(mealFor([], 'dinner')).toBeUndefined();
  });

  it('suggestDishes：輸入字會把符合的菜排前面，並遵守數量上限', () => {
    expect(suggestDishes('dinner', [], '蛋')[0]!.zh).toBe('全熟蒸蛋');
    expect(suggestDishes('lunch', [], '', 2)).toHaveLength(2);
    expect(suggestDishes('breakfast', ['Rice congee'], '').some((d) => d.zh === '白粥')).toBe(false);
  });
});
