import { beforeEach, describe, expect, it } from 'vitest';
import { Client, makeEnv, signUp, type TestEnv } from '../helpers/app';

type User = Awaited<ReturnType<typeof signUp>>;
let t: TestEnv;
let patient: User;
let family: User;
let friend: User;
let base: string;

beforeEach(async () => {
  t = makeEnv();
  patient = await signUp(t, 'patient', '小盧');
  base = `/api/circles/${patient.circles[0]!.id}/finance-plan`;
  const join = async (role: string) => {
    const u = await signUp(t, role);
    const inv = await patient.client.post(`/api/circles/${patient.circles[0]!.id}/invites`, { role });
    const acc = await u.client.post(`/api/invites/${inv.body.code}/accept`, { relation: role });
    if (acc.status !== 200) throw new Error(acc.text);
    return u;
  };
  family = await join('family');
  friend = await join('friend');
});

const month = (m: number, over: Record<string, unknown> = {}) => ({
  month: m,
  status: 'actual',
  netIncome: 50000,
  insuranceReceived: 0,
  living: 30000,
  medical: 1000,
  copay: 0,
  transport: 500,
  paidCare: null,
  ...over,
});
const PLAN = {
  mode: 'monthly',
  daily: {
    days: 180,
    startingCash: 300000,
    dailyDrugCost: null,
    monthlyIncome: 45000,
    monthlyLiving: 35000,
    reserveFloor: 50000,
    events: [{ day: 30, amount: 20000, kind: 'out', label: '住院自費' }],
  },
  monthly: { initialCash: 10000, months: Array.from({ length: 12 }, (_, i) => month(i + 1)) },
};

describe('/api/circles/:id/finance-plan', () => {
  it('還沒存過 → plan 為 null', async () => {
    const r = await patient.client.get(base);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ plan: null, updatedAt: null, updatedBy: null });
  });

  it('家屬存檔後，病人讀到同一份，並看到是誰、何時更新', async () => {
    const put = await family.client.put(base, { plan: PLAN });
    expect(put.status).toBe(200);
    expect(put.body.plan).toEqual(PLAN);
    const r = await patient.client.get(base);
    expect(r.body.plan).toEqual(PLAN);
    expect(r.body.updatedBy).toBe(family.user.id);
    expect(typeof r.body.updatedAt).toBe('string');
    // 再存一次覆蓋舊的
    const next = { ...PLAN, mode: 'daily' };
    expect((await patient.client.put(base, { plan: next })).status).toBe(200);
    expect((await family.client.get(base)).body.plan.mode).toBe('daily');
    expect(t.db.query('SELECT * FROM finance_plans')).toHaveLength(1);
  });

  it('沒有 finance 範圍（朋友）讀寫都 403；非成員 404；未登入 401', async () => {
    expect((await friend.client.get(base)).status).toBe(403);
    expect((await friend.client.put(base, { plan: PLAN })).status).toBe(403);
    const outsider = await signUp(t, 'patient');
    expect((await outsider.client.get(base)).status).toBe(404);
    expect((await new Client(t).get(base)).status).toBe(401);
  });

  it('拒絕格式不對的內容', async () => {
    const bad = async (plan: unknown) => (await patient.client.put(base, { plan })).status;
    expect(await bad(null)).toBe(400);
    expect(await bad({ ...PLAN, mode: 'weekly' })).toBe(400);
    expect(await bad({ ...PLAN, daily: { ...PLAN.daily, days: 0 } })).toBe(400);
    expect(await bad({ ...PLAN, daily: { ...PLAN.daily, startingCash: 'x' } })).toBe(400);
    expect(await bad({ ...PLAN, daily: { ...PLAN.daily, events: [{ day: 1, amount: -5, kind: 'out', label: '' }] } })).toBe(400);
    expect(await bad({ ...PLAN, daily: { ...PLAN.daily, events: Array.from({ length: 201 }, () => PLAN.daily.events[0]) } })).toBe(400);
    expect(await bad({ ...PLAN, monthly: { ...PLAN.monthly, months: PLAN.monthly.months.slice(0, 11) } })).toBe(400);
    expect(await bad({ ...PLAN, monthly: { ...PLAN.monthly, months: [month(1, { status: 'maybe' }), ...PLAN.monthly.months.slice(1)] } })).toBe(400);
    expect(await bad({ ...PLAN, monthly: { ...PLAN.monthly, months: [month(1, { living: -1 }), ...PLAN.monthly.months.slice(1)] } })).toBe(400);
    expect(await bad({ ...PLAN, monthly: { ...PLAN.monthly, months: [month(1, { living: 1.5 }), ...PLAN.monthly.months.slice(1)] } })).toBe(400);
    expect(await bad({ ...PLAN, monthly: { ...PLAN.monthly, months: [month(2), ...PLAN.monthly.months.slice(1)] } })).toBe(400);
    expect(t.db.query('SELECT * FROM finance_plans')).toHaveLength(0);
  });

  it('說明文字超過 100 字會截斷，未知欄位會被丟掉', async () => {
    const plan = { ...PLAN, extra: 1, daily: { ...PLAN.daily, events: [{ ...PLAN.daily.events[0], label: 'x'.repeat(150), hack: true }] } };
    const r = await patient.client.put(base, { plan });
    expect(r.status).toBe(200);
    expect(r.body.plan.extra).toBeUndefined();
    expect(r.body.plan.daily.events[0]).toEqual({ day: 30, amount: 20000, kind: 'out', label: 'x'.repeat(100) });
  });

  const YEAR = { cash: 320000, floor: 20000, keep: false };
  const COURSE = { years: 1.5, cash: 15000, reserve: 2000, interval: 30, fee: 8000, events: [{ type: 'claim', day: 45, amount: 5000 }] };

  it('存首年準備金與依療程回推的輸入，讀回一樣', async () => {
    const r = await family.client.put(base, { plan: { ...PLAN, mode: 'course', year: YEAR, course: COURSE } });
    expect(r.status).toBe(200);
    const g = await patient.client.get(base);
    expect(g.body.plan).toMatchObject({ mode: 'course', year: YEAR, course: COURSE });
  });

  it('舊格式（沒有 year、course）照樣可以存', async () => {
    const r = await patient.client.put(base, { plan: PLAN });
    expect(r.status).toBe(200);
    expect(r.body.plan.year).toBeUndefined();
  });

  it('拒絕格式不對的首年準備金或療程輸入', async () => {
    const bad = async (plan: unknown) => (await patient.client.put(base, { plan })).status;
    expect(await bad({ ...PLAN, year: { ...YEAR, keep: 'yes' } })).toBe(400);
    expect(await bad({ ...PLAN, year: { ...YEAR, cash: 1.5 } })).toBe(400);
    expect(await bad({ ...PLAN, course: { ...COURSE, years: 101 } })).toBe(400);
    expect(await bad({ ...PLAN, course: { ...COURSE, fee: -1 } })).toBe(400);
    expect(await bad({ ...PLAN, course: { ...COURSE, events: [{ type: 'gift', day: 1, amount: 1 }] } })).toBe(400);
    expect(await bad({ ...PLAN, course: { ...COURSE, events: [{ type: 'claim', day: 36501, amount: 1 }] } })).toBe(400);
    expect(await bad({ ...PLAN, course: { ...COURSE, events: Array.from({ length: 201 }, () => COURSE.events[0]) } })).toBe(400);
    expect(await bad({ ...PLAN, course: 'x' })).toBe(400);
    expect(t.db.query('SELECT * FROM finance_plans')).toHaveLength(0);
  });
});
