import { beforeEach, describe, expect, it } from 'vitest';
import { Client, makeEnv, signUp, type TestEnv } from '../helpers/app';

let t: TestEnv;
let me: Awaited<ReturnType<typeof signUp>>;
beforeEach(async () => {
  t = makeEnv();
  me = await signUp(t, 'patient');
});

describe('/api/me/preferences', () => {
  it('未登入 → 401', async () => {
    expect((await new Client(t).get('/api/me/preferences')).status).toBe(401);
  });

  it('沒設定時回空物件；PUT 後只保留已知且合法的欄位', async () => {
    expect((await me.client.get('/api/me/preferences')).body).toEqual({ preferences: {} });
    const r = await me.client.put('/api/me/preferences', {
      preferences: { wakeTime: '06:30', tone: 'direct', theme: 'dark', fontSize: 'lg', unknown: 1, sleepTime: '25:00', hydrationTargetMl: 1999.6, reminders: { meds: false, meals: 'yes' } },
    });
    expect(r.status).toBe(200);
    const want = { wakeTime: '06:30', tone: 'direct', theme: 'dark', fontSize: 'lg', hydrationTargetMl: 2000, reminders: { meds: false } };
    expect(r.body.preferences).toEqual(want);
    expect((await me.client.get('/api/me/preferences')).body.preferences).toEqual(want);
    const rows = t.db.query<{ json: string }>('SELECT json FROM preferences');
    expect(rows.map((x) => JSON.parse(x.json))).toEqual([want]);
  });

  it('第二次 PUT 覆蓋（upsert），也接受不包 preferences 的 body', async () => {
    await me.client.put('/api/me/preferences', { preferences: { tone: 'gentle' } });
    const r = await me.client.put('/api/me/preferences', { locale: 'en', notifications: true, fontScale: 1.5, aiProvider: 'openai', inpatient: true });
    expect(r.body.preferences).toEqual({ locale: 'en', notifications: true, fontScale: 1.5, aiProvider: 'openai', inpatient: true });
    expect(t.db.query('SELECT * FROM preferences')).toHaveLength(1);
  });

  it('preferences 不是物件或太大 → 400', async () => {
    const r = await me.client.put('/api/me/preferences', { preferences: 'dark' });
    expect(r.status).toBe(400);
    expect(r.body.error.message).toBe('偏好設定格式不正確');
    const huge = await me.client.put('/api/me/preferences', { diet: { likes: Array.from({ length: 1000 }, () => '粥粥粥粥粥') } });
    expect(huge.status).toBe(400);
  });

  it('DB 裡的 JSON 壞掉時當作沒有設定', async () => {
    t.db.execute('INSERT INTO preferences (user_id, json) VALUES (?, ?)', me.user.id, '{broken');
    expect((await me.client.get('/api/me/preferences')).body.preferences).toEqual({});
  });
});

describe('/api/me/reminders', () => {
  const insert = (id: string, dueAt: string, opts: { target?: string; doneAt?: string | null; payload?: string } = {}) =>
    t.db.execute(
      'INSERT INTO reminders (id, circle_id, target_user_id, kind, due_at, payload_json, done_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      id,
      me.circles[0]!.id,
      opts.target ?? me.user.id,
      'med',
      dueAt,
      opts.payload ?? '{"title":"x"}',
      opts.doneAt ?? null,
    );
  const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

  beforeEach(() => {
    insert('due', ago(10));
    insert('soon', ago(-60));
    insert('later', ago(-3 * 60));
    insert('done', ago(30), { doneAt: ago(20) });
    insert('other', ago(10), { target: 'someone-else' });
    insert('badjson', ago(5), { payload: '{oops' });
  });

  it('預設只回已到期且未完成的提醒，依時間排序', async () => {
    const r = await me.client.get('/api/me/reminders');
    expect(r.status).toBe(200);
    expect(r.body.reminders.map((x: { id: string }) => x.id)).toEqual(['due', 'badjson']);
    expect(r.body.reminders[0]).toEqual({ id: 'due', circleId: me.circles[0]!.id, kind: 'med', dueAt: expect.any(String), doneAt: null, payload: { title: 'x' } });
    expect(r.body.reminders[1].payload).toBeNull();
  });

  it('within=分鐘 會包含即將到期的；all=1 回全部（含已完成）', async () => {
    expect((await me.client.get('/api/me/reminders?within=120')).body.reminders.map((x: { id: string }) => x.id)).toEqual(['due', 'badjson', 'soon']);
    expect((await me.client.get('/api/me/reminders?all=1')).body.reminders.map((x: { id: string }) => x.id)).toEqual(['done', 'due', 'badjson', 'soon', 'later']);
  });

  it('標記完成：自己的提醒 → ok；別人的或不存在 → 404', async () => {
    const r = await me.client.post('/api/me/reminders/due/done');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true });
    expect(t.db.query<{ done_at: string | null }>("SELECT done_at FROM reminders WHERE id = 'due'")[0]!.done_at).toMatch(/Z$/);
    expect((await me.client.post('/api/me/reminders/other/done')).status).toBe(404);
    expect((await me.client.post('/api/me/reminders/missing/done')).status).toBe(404);
  });
});
