import { beforeEach, describe, expect, it } from 'vitest';
import { sha256Hex } from '../../src/lib/crypto';
import { Client, makeEnv, signUp, type TestEnv, uniqueEmail } from '../helpers/app';

let t: TestEnv;
beforeEach(() => {
  t = makeEnv();
});

describe('POST /api/auth/register', () => {
  it('病人註冊：建立帳號、照護圈與 session cookie', async () => {
    const c = new Client(t);
    const r = await c.post('/api/auth/register', { email: '  Alice@Example.COM ', password: 'password123', displayName: '小艾' });
    expect(r.status).toBe(201);
    expect(r.body.user).toEqual({ id: expect.any(String), email: 'alice@example.com', displayName: '小艾', role: 'patient', locale: 'zh-TW' });

    const setCookie = r.headers.get('Set-Cookie')!;
    expect(setCookie).toMatch(/^wl_session=[\w-]{43};/);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('SameSite=Lax');

    // session 存的是 token 的 SHA-256，不是 token 本身
    const token = c.cookie!.split('=')[1]!;
    const sessions = t.db.query<{ id: string; user_id: string }>('SELECT * FROM sessions');
    expect(sessions).toEqual([expect.objectContaining({ id: await sha256Hex(token), user_id: r.body.user.id })]);

    const [user] = t.db.query<{ password_hash: string }>('SELECT password_hash FROM users');
    expect(user!.password_hash).toMatch(/^pbkdf2-sha256\$100000\$/);

    const circles = t.db.query<{ name: string; patient_user_id: string }>('SELECT * FROM circles');
    expect(circles).toEqual([expect.objectContaining({ name: '小艾的照護圈', patient_user_id: r.body.user.id })]);
    const members = t.db.query<{ role: string; relation: string; scopes: string }>('SELECT * FROM circle_members');
    expect(members).toHaveLength(1);
    expect(members[0]).toMatchObject({ role: 'patient', relation: '本人' });
    expect(JSON.parse(members[0]!.scopes)).toEqual(['timeline', 'meds', 'labs', 'nutrition', 'allergy', 'mood', 'wall', 'finance']);
  });

  it('非病人角色不建立照護圈，locale=en 會保留', async () => {
    const r = await new Client(t).post('/api/auth/register', { email: uniqueEmail(), password: 'password123', displayName: 'Mom', role: 'family', locale: 'en' });
    expect(r.status).toBe(201);
    expect(r.body.user).toMatchObject({ role: 'family', locale: 'en' });
    expect(t.db.query('SELECT * FROM circles')).toHaveLength(0);
  });

  it.each([
    ['Email 格式錯誤', { email: 'not-an-email', password: 'password123', displayName: 'x' }, 'Email 格式不正確'],
    ['不能用示範網域', { email: 'x@wannalive.demo', password: 'password123', displayName: 'x' }, 'Email 格式不正確'],
    ['密碼太短', { email: 'a@b.co', password: 'short', displayName: 'x' }, '密碼至少 8 個字元'],
    ['密碼太長', { email: 'a@b.co', password: 'x'.repeat(201), displayName: 'x' }, '密碼至少 8 個字元'],
    ['缺顯示名稱', { email: 'a@b.co', password: 'password123' }, '請填寫顯示名稱'],
    ['角色不正確', { email: 'a@b.co', password: 'password123', displayName: 'x', role: 'admin' }, '角色不正確'],
  ])('%s → 400', async (_name, body, message) => {
    const r = await new Client(t).post('/api/auth/register', body);
    expect(r.status).toBe(400);
    expect(r.body.error).toEqual({ code: 'bad_request', message });
    expect(t.db.query('SELECT * FROM users')).toHaveLength(0);
  });

  it('body 不是 JSON 或不是物件 → 400', async () => {
    const c = new Client(t);
    const bad = await c.req('POST', '/api/auth/register', { json: '{nope' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.message).toBe('請送出 JSON');
    const arr = await c.post('/api/auth/register', [1, 2]);
    expect(arr.status).toBe(400);
    expect(arr.body.error.message).toBe('請送出 JSON 物件');
  });

  it('Email 已存在 → 400 register_failed（不明說帳號存在）', async () => {
    const body = { email: 'dup@example.com', password: 'password123', displayName: 'x' };
    expect((await new Client(t).post('/api/auth/register', body)).status).toBe(201);
    const r = await new Client(t).post('/api/auth/register', { ...body, email: 'DUP@example.com' });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('register_failed');
    expect(t.db.query('SELECT * FROM users')).toHaveLength(1);
  });
});

describe('POST /api/auth/login', () => {
  const email = 'bob@example.com';
  beforeEach(async () => {
    await new Client(t).post('/api/auth/register', { email, password: 'password123', displayName: 'Bob' });
  });

  it('正確密碼登入成功並拿到新 session，清掉失敗紀錄', async () => {
    const c = new Client(t);
    expect((await c.post('/api/auth/login', { email, password: 'wrong-pass' })).status).toBe(401);
    expect(t.db.query('SELECT * FROM login_attempts')).toHaveLength(1);
    const r = await c.post('/api/auth/login', { email: 'BOB@example.com', password: 'password123' });
    expect(r.status).toBe(200);
    expect(r.body.user).toMatchObject({ email, displayName: 'Bob', role: 'patient' });
    expect(c.cookie).toMatch(/^wl_session=/);
    expect(t.db.query('SELECT * FROM login_attempts')).toHaveLength(0);
    expect(t.db.query('SELECT * FROM sessions')).toHaveLength(2);
    expect((await c.get('/api/auth/me')).status).toBe(200);
  });

  it('錯誤密碼與不存在帳號都回同樣的 401 並記錄失敗', async () => {
    const wrong = await new Client(t).post('/api/auth/login', { email, password: 'nope-nope' });
    const missing = await new Client(t).post('/api/auth/login', { email: 'ghost@example.com', password: 'password123' });
    for (const r of [wrong, missing]) {
      expect(r.status).toBe(401);
      expect(r.body.error).toEqual({ code: 'invalid_credentials', message: 'Email 或密碼不正確' });
    }
    expect(t.db.query('SELECT email FROM login_attempts ORDER BY email')).toEqual([{ email }, { email: 'ghost@example.com' }]);
  });

  it('缺欄位或密碼過長 → 401，不記錄失敗', async () => {
    const c = new Client(t);
    expect((await c.post('/api/auth/login', { email })).status).toBe(401);
    expect((await c.post('/api/auth/login', { password: 'password123' })).status).toBe(401);
    expect((await c.post('/api/auth/login', { email, password: 'x'.repeat(201) })).status).toBe(401);
    expect(t.db.query('SELECT * FROM login_attempts')).toHaveLength(0);
  });

  it('15 分鐘內失敗 5 次 → 429，連正確密碼也擋', async () => {
    const c = new Client(t);
    for (let i = 0; i < 5; i++) expect((await c.post('/api/auth/login', { email, password: `bad-${i}-pass` })).status).toBe(401);
    const r = await c.post('/api/auth/login', { email, password: 'password123' });
    expect(r.status).toBe(429);
    expect(r.body.error.code).toBe('too_many_attempts');
  });

  it('超過 15 分鐘的失敗不算數，登入成功時順手清掉', async () => {
    const old = new Date(Date.now() - 20 * 60_000).toISOString();
    for (let i = 0; i < 5; i++) t.db.execute('INSERT INTO login_attempts (id, email, attempted_at) VALUES (?, ?, ?)', `old-${i}`, 'other@example.com', old);
    for (let i = 0; i < 5; i++) t.db.execute('INSERT INTO login_attempts (id, email, attempted_at) VALUES (?, ?, ?)', `mine-${i}`, email, old);
    const r = await new Client(t).post('/api/auth/login', { email, password: 'password123' });
    expect(r.status).toBe(200);
    expect(t.db.query('SELECT * FROM login_attempts')).toHaveLength(0);
  });

  it('示範帳號不能用密碼登入', async () => {
    await new Client(t).post('/api/demo/login', { role: 'patient' });
    const r = await new Client(t).post('/api/auth/login', { email: 'demo-patient@wannalive.demo', password: 'password123' });
    expect(r.status).toBe(401);
  });
});

describe('GET /api/auth/me 與 POST /api/auth/logout', () => {
  it('回傳使用者與所屬照護圈', async () => {
    const p = await signUp(t, 'patient', '小盧');
    const r = await p.client.get('/api/auth/me');
    expect(r.status).toBe(200);
    expect(r.body.user).toMatchObject({ id: p.user.id, displayName: '小盧', role: 'patient' });
    expect(r.body.circles).toEqual([{ id: expect.any(String), name: '小盧的照護圈', role: 'patient', scopes: expect.arrayContaining(['finance']), patientUserId: p.user.id }]);
  });

  it('沒有 cookie、token 太長、未知 token、過期 session → 401', async () => {
    const c = new Client(t);
    expect((await c.get('/api/auth/me')).body.error.code).toBe('unauthorized');
    expect((await c.get('/api/auth/me', { headers: { Cookie: `wl_session=${'a'.repeat(101)}` } })).status).toBe(401);
    expect((await c.get('/api/auth/me', { headers: { Cookie: 'wl_session=unknown' } })).status).toBe(401);

    const p = await signUp(t, 'family');
    t.db.execute("UPDATE sessions SET expires_at = '2000-01-01T00:00:00.000Z'");
    expect((await p.client.get('/api/auth/me')).status).toBe(401);
  });

  it('使用者角色被竄改成未知值時視為未登入', async () => {
    const p = await signUp(t, 'friend');
    t.db.execute("UPDATE users SET role = 'admin'");
    expect((await p.client.get('/api/auth/me')).status).toBe(401);
  });

  it('logout 刪除 session 並清 cookie', async () => {
    const p = await signUp(t, 'patient');
    const r = await p.client.post('/api/auth/logout');
    expect(r.status).toBe(200);
    expect(r.headers.get('Set-Cookie')).toMatch(/^wl_session=;.*Max-Age=0/);
    expect(t.db.query('SELECT * FROM sessions')).toHaveLength(0);
    expect(p.client.cookie).toBeNull();
    // 沒有 cookie 也可以 logout
    expect((await new Client(t).post('/api/auth/logout')).status).toBe(200);
  });
});
