import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseCareCostInput } from '../../src/routes/finance';
import { Client, makeEnv, signUp, type TestEnv } from '../helpers/app';

let t: TestEnv;
let c: Client;
beforeEach(async () => {
  t = makeEnv();
  c = (await signUp(t, 'family')).client;
});

// 手算案例：期初 300 元、每天藥費 100 元、第 2 天收到 50 元。
// 第 1–5 天餘額：200、150、50、-50、-150 → 最大缺口 150（第 4 天開始），期初需 450 元。
const HAND = { days: 5, startingCash: 300, dailyDrugCost: 100, events: [{ day: 2, amount: 50, label: 'gift' }] };
const HAND_BALANCES = [200, 150, 50, -50, -150];

describe('finance /api/finance/estimate', () => {
  it('未登入 → 401', async () => {
    expect((await new Client(t).get('/api/finance/estimate')).status).toBe(401);
  });

  it('GET：query 參數（events 為 JSON 字串）與手算結果一致', async () => {
    const q = new URLSearchParams({ days: '5', startingCash: '300', dailyDrugCost: '100', events: JSON.stringify(HAND.events) });
    const r = await c.get(`/api/finance/estimate?${q}`);
    expect(r.status).toBe(200);
    expect(r.body.input).toEqual({ ...HAND, monthlyIncome: 0, monthlyLiving: 0, reserveFloor: 0 });
    expect(r.body.result.path.map((p: { balance: number }) => p.balance)).toEqual(HAND_BALANCES);
    expect(r.body.result).toMatchObject({ maxShortfall: 150, firstShortfallDay: 4, requiredStartingCash: 450 });
  });

  it('POST：JSON body 得到同樣結果', async () => {
    const r = await c.post('/api/finance/estimate', HAND);
    expect(r.status).toBe(200);
    expect(r.body.result.path.map((p: { balance: number }) => p.balance)).toEqual(HAND_BALANCES);
  });

  it('沒有參數時使用預設值（365 天、全部 0）', async () => {
    const r = await c.get('/api/finance/estimate');
    expect(r.status).toBe(200);
    expect(r.body.input).toEqual({ days: 365, startingCash: 0, dailyDrugCost: 0, monthlyIncome: 0, monthlyLiving: 0, reserveFloor: 0, events: [] });
    expect(r.body.result).toMatchObject({ maxShortfall: 0, firstShortfallDay: null });
  });

  it.each([
    ['days 超出範圍', '?days=0', 'days 需介於 1–3650'],
    ['days 不是數字', '?days=abc', 'days 需介於 1–3650'],
    ['events 不是 JSON', '?events=%7Bnope', 'events 需為 JSON 陣列'],
    ['events 不是陣列', `?events=${encodeURIComponent('{"day":1}')}`, 'events 需為 JSON 陣列'],
    ['events 缺 day', `?events=${encodeURIComponent('[{"amount":1}]')}`, '缺少 events.day'],
  ])('GET %s → 400', async (_n, qs, message) => {
    const r = await c.get(`/api/finance/estimate${qs}`);
    expect(r.status).toBe(400);
    expect(r.body.error).toEqual({ code: 'bad_request', message });
  });

  it('POST body 不是 JSON → 400；null body 視為空物件', async () => {
    const bad = await c.req('POST', '/api/finance/estimate', { json: '{bad' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.message).toBe('請送出 JSON');
    const nul = await c.req('POST', '/api/finance/estimate', { json: 'null' });
    expect(nul.status).toBe(200);
    expect(nul.body.input.days).toBe(365);
  });

  it('POST events 超過 200 筆 → 400', async () => {
    const events = Array.from({ length: 201 }, () => ({ day: 1, amount: 1 }));
    expect((await c.post('/api/finance/estimate', { events })).status).toBe(400);
  });

  // API 的下限與 estimateCareCost 一致：不接受的值要回 400，不能讓模型丟錯變成 500。
  it('模型不接受的輸入回 400', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await c.post('/api/finance/estimate', { reserveFloor: -1 })).status).toBe(400);
    expect((await c.post('/api/finance/estimate', { events: [{ day: 0, amount: 1 }] })).status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('parseCareCostInput', () => {
  it('截斷 label、四捨五入 days、null 事件視為空物件', () => {
    const out = parseCareCostInput({ days: '10.6', events: [{ day: 1, amount: -5, label: 'x'.repeat(150) }, { day: 2, amount: 3, label: 7 }] });
    expect(out.days).toBe(11);
    expect(out.events[0]!.label).toHaveLength(100);
    expect(out.events[1]!.label).toBe('');
    expect(() => parseCareCostInput({ events: [null] })).toThrow('缺少 events.day');
  });
});
