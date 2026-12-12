import { seed } from '@wannalive/care';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEMO_CIRCLE_ID, demoIsFresh, reseedDemo } from '../../src/demo/seed';
import { dbOf } from '../../src/lib/session';
import { taipeiDate } from '../../src/lib/time';
import { Client, makeEnv, type TestEnv } from '../helpers/app';

let t: TestEnv;
beforeEach(() => {
  t = makeEnv();
});

const count = (table: string) => t.db.query<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE circle_id = ?`, DEMO_CIRCLE_ID)[0]!.n;

describe('POST /api/demo/login', () => {
  it('role 不正確 → 400', async () => {
    const r = await new Client(t).post('/api/demo/login', { role: 'admin' });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('bad_request');
  });

  it('第一次登入會種入示範資料並登入對應角色', async () => {
    const c = new Client(t);
    const r = await c.post('/api/demo/login', { role: 'family' });
    expect(r.status).toBe(200);
    expect(r.body.demo).toBe(true);
    expect(r.body.user).toEqual({ id: 'demo-family', email: 'demo-family@wannalive.demo', displayName: '小盧的媽媽（示範）', role: 'family', locale: 'zh-TW' });
    expect(r.body.circles).toEqual([{ id: DEMO_CIRCLE_ID, name: `${seed.patient.alias}的照護圈（示範）`, role: 'family', scopes: expect.not.arrayContaining(['labs']), patientUserId: 'demo-patient' }]);

    expect(t.db.query('SELECT id FROM users')).toHaveLength(6);
    expect(count('circle_members')).toBe(6);
    expect(count('timeline_events')).toBe(seed.timeline.length);
    expect(count('medications')).toBe(seed.medications.length);
    expect(count('labs')).toBe(seed.bloodCounts.series.length);
    expect(count('symptom_logs')).toBe(seed.allergyEvents.length);
    expect(count('wall_posts')).toBe(5);
    // 每筆回診給病人與家屬各一則，再加上材料化的今天／明天提醒
    expect(count('reminders')).toBeGreaterThan((seed.appointments.length + 1) * 2);
    const meds = t.db.query<{ start_date: string }>('SELECT start_date FROM medications');
    expect(new Set(meds.map((m) => m.start_date))).toEqual(new Set([taipeiDate()]));
    expect((await c.get('/api/auth/me')).body.user.id).toBe('demo-family');
  });

  it('一小時內再登入不會重設；過期才重設並清掉使用者新增的資料', async () => {
    await new Client(t).post('/api/demo/login', { role: 'patient' });
    t.db.execute("INSERT INTO wall_posts (id, circle_id, author_user_id, body, kind, created_at) VALUES ('mine', ?, 'demo-patient', 'hi', 'cheer', '2026-01-01T00:00:00Z')", DEMO_CIRCLE_ID);
    await new Client(t).post('/api/demo/login', { role: 'doctor' });
    expect(t.db.query("SELECT id FROM wall_posts WHERE id = 'mine'")).toHaveLength(1);

    t.db.execute("UPDATE circles SET created_at = '2000-01-01T00:00:00.000Z' WHERE id = ?", DEMO_CIRCLE_ID);
    const r = await new Client(t).post('/api/demo/login', { role: 'friend' });
    expect(r.status).toBe(200);
    expect(t.db.query("SELECT id FROM wall_posts WHERE id = 'mine'")).toHaveLength(0);
    expect(t.db.query<{ created_at: string }>('SELECT created_at FROM circles WHERE id = ?', DEMO_CIRCLE_ID)[0]!.created_at).not.toBe('2000-01-01T00:00:00.000Z');
    // 示範帳號保留，不會重複
    expect(t.db.query('SELECT id FROM users')).toHaveLength(6);
  });

  it('重設時連同服藥紀錄一起清掉', async () => {
    await new Client(t).post('/api/demo/login', { role: 'patient' });
    const [med] = t.db.query<{ id: string }>('SELECT id FROM medications LIMIT 1');
    t.db.execute("INSERT INTO dose_logs (id, medication_id, scheduled_at, status) VALUES ('d1', ?, '2026-01-01T00:00:00.000Z', 'taken')", med!.id);
    await reseedDemo(dbOf(t.env.DB));
    expect(t.db.query('SELECT * FROM dose_logs')).toHaveLength(0);
  });

  it('重設時也清掉示範圈子的費用試算', async () => {
    await new Client(t).post('/api/demo/login', { role: 'patient' });
    t.db.execute("INSERT INTO finance_plans (circle_id, json, updated_by, updated_at) VALUES (?, '{}', 'u', '2026-01-01T00:00:00.000Z')", DEMO_CIRCLE_ID);
    await reseedDemo(dbOf(t.env.DB));
    expect(t.db.query('SELECT * FROM finance_plans')).toHaveLength(0);
  });
});

describe('POST /api/demo/reset', () => {
  it('沒有示範圈子時建立；一分鐘內重複呼叫不重設；超過一分鐘才重設', async () => {
    const c = new Client(t);
    const r = await c.post('/api/demo/reset');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true, circleId: DEMO_CIRCLE_ID });
    expect(count('wall_posts')).toBe(5);

    t.db.execute("DELETE FROM wall_posts WHERE circle_id = ?", DEMO_CIRCLE_ID);
    await c.post('/api/demo/reset');
    expect(count('wall_posts')).toBe(0);

    t.db.execute("UPDATE circles SET created_at = ? WHERE id = ?", new Date(Date.now() - 2 * 60_000).toISOString(), DEMO_CIRCLE_ID);
    await c.post('/api/demo/reset');
    expect(count('wall_posts')).toBe(5);
  });
});

describe('demoIsFresh', () => {
  it('依圈子建立時間判斷', async () => {
    const d = dbOf(t.env.DB);
    expect(await demoIsFresh(d)).toBe(false);
    const now = new Date('2026-05-01T00:00:00Z');
    await reseedDemo(d, now);
    expect(await demoIsFresh(d, now.getTime() + 59 * 60_000)).toBe(true);
    expect(await demoIsFresh(d, now.getTime() + 61 * 60_000)).toBe(false);
  });
});
