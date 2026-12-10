import { describe, expect, it, vi } from 'vitest';
import { runCron } from '../../src/cron';
import worker from '../../src/index';
import { taipeiDate } from '../../src/lib/time';
import { Client, makeCtx, makeEnv, signUp } from '../helpers/app';

describe('index: 全域中介層與路由', () => {
  it('GET /api/health 回傳服務名稱並帶安全標頭', async () => {
    const c = new Client(makeEnv());
    const r = await c.get('/api/health');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true, service: 'wannalive-api' });
    expect(r.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(r.headers.get('X-Frame-Options')).toBe('DENY');
    expect(r.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(r.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
    expect(r.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
    expect(r.headers.get('Strict-Transport-Security')).toContain('max-age=31536000');
    expect(r.headers.get('Cache-Control')).toBe('no-store');
  });

  it('不存在的 /api 路徑回 404 not_found', async () => {
    const r = await new Client(makeEnv()).get('/api/nope');
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ error: { code: 'not_found', message: '找不到這個 API' } });
  });

  it('非 /api 請求交給 ASSETS', async () => {
    const t = makeEnv();
    const r = await new Client(t).get('/app/today');
    expect(r.status).toBe(200);
    expect(r.text).toBe('asset:/app/today');
    expect(t.assets.fetch).toHaveBeenCalledOnce();
    // 靜態檔不加 API 安全標頭
    expect(r.headers.get('X-Frame-Options')).toBeNull();
  });

  it('有 body 但不是 JSON 的寫入請求回 415', async () => {
    const c = new Client(makeEnv());
    const r = await c.req('POST', '/api/auth/login', { body: 'email=a', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    expect(r.status).toBe(415);
    expect(r.body.error.code).toBe('unsupported_media_type');
  });

  it('跨來源的寫入請求回 403 bad_origin；同源可以通過', async () => {
    const c = new Client(makeEnv());
    const bad = await c.req('POST', '/api/auth/logout', { headers: { Origin: 'https://evil.example' } });
    expect(bad.status).toBe(403);
    expect(bad.body.error.code).toBe('bad_origin');
    const ok = await c.req('POST', '/api/auth/logout', { headers: { Origin: 'https://wannalive.test' } });
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ ok: true });
  });

  it('未預期的錯誤回 500 internal，不洩漏細節', async () => {
    const t = makeEnv();
    t.env.DB = {
      prepare() {
        throw new Error('db exploded: secret detail');
      },
    } as unknown as D1Database;
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await new Client(t).get('/api/auth/me', { headers: { Cookie: 'wl_session=abc' } });
    expect(r.status).toBe(500);
    expect(r.body).toEqual({ error: { code: 'internal', message: '伺服器發生錯誤，請稍後再試' } });
    expect(r.text).not.toContain('secret');
    spy.mockRestore();
  });
});

describe('cron: scheduled handler', () => {
  it('為每個圈子補齊今天與明天的提醒，並清掉過期 session 與舊提醒', async () => {
    const t = makeEnv();
    const p = await signUp(t, 'patient');
    const circleId = p.circles[0]!.id;
    const now = new Date();
    const today = taipeiDate(now);
    const med = await p.client.post(`/api/circles/${circleId}/medications`, { name: 'Testmed', frequency: 'QD', times: ['08:00'], startDate: today, days: 30 });
    expect(med.status).toBe(201);

    t.db.execute("INSERT INTO sessions (id, user_id, expires_at) VALUES ('old', ?, '2000-01-01T00:00:00.000Z')", p.user.id);
    t.db.execute(
      "INSERT INTO reminders (id, circle_id, target_user_id, kind, due_at, payload_json, done_at) VALUES ('stale', ?, ?, 'med', '2000-01-01T00:00:00.000Z', '{}', '2000-01-01T01:00:00.000Z')",
      circleId,
      p.user.id,
    );

    const { ctx, settle } = makeCtx();
    await worker.scheduled({ scheduledTime: now.getTime(), cron: '*/15 * * * *', noRetry() {} } as unknown as ScheduledController, t.env, ctx);
    await settle();

    const meds = t.db.query<{ id: string; due_at: string; payload_json: string }>("SELECT * FROM reminders WHERE kind = 'med' ORDER BY due_at");
    // 今天與明天各一次 08:00（台北）= 00:00Z
    expect(meds.map((r) => r.due_at)).toEqual([`${today}T00:00:00.000Z`, expect.stringMatching(/T00:00:00\.000Z$/)]);
    expect(JSON.parse(meds[0]!.payload_json)).toMatchObject({ time: '08:00', date: today });
    expect(t.db.query("SELECT id FROM sessions WHERE id = 'old'")).toHaveLength(0);
    expect(t.db.query("SELECT id FROM reminders WHERE id = 'stale'")).toHaveLength(0);
    // 目前的 session 仍在
    expect((await p.client.get('/api/auth/me')).status).toBe(200);

    // 決定式 id：重跑不會多出提醒
    const before = t.db.query('SELECT id FROM reminders').length;
    const out = await runCron(t.env, now);
    expect(out.circles).toBe(1);
    expect(out.reminders).toBeGreaterThan(0);
    expect(t.db.query('SELECT id FROM reminders').length).toBe(before);
  });

  it('單一圈子失敗只記錄錯誤，不影響其他工作', async () => {
    const t = makeEnv();
    const p = await signUp(t, 'patient');
    const circleId = p.circles[0]!.id;
    t.db.execute("INSERT INTO sessions (id, user_id, expires_at) VALUES ('old', ?, '2000-01-01T00:00:00.000Z')", p.user.id);
    // 讀用藥時讓 DB 拋錯，模擬單一圈子的資料壞掉
    const realPrepare = t.db.prepare.bind(t.db);
    t.db.prepare = (sql: string) => {
      if (sql.includes('from "medications"')) throw new Error('boom');
      return realPrepare(sql);
    };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const out = await runCron(t.env, new Date());
    expect(out).toEqual({ circles: 1, reminders: 0 });
    expect(spy).toHaveBeenCalledWith('cron circle failed', circleId, 'boom');
    // 其他清理照常執行
    expect(t.db.query("SELECT id FROM sessions WHERE id = 'old'")).toHaveLength(0);
    spy.mockRestore();
  });
});
