// 資安回歸測試：邀請與加人不能擴權、各種用量限制、請求大小上限、示範資料清理。
import { beforeEach, describe, expect, it } from 'vitest';
import { runCron } from '../../src/cron';
import { DEMO_CIRCLE_ID } from '../../src/demo/seed';
import { Client, makeEnv, signUp, type TestEnv } from '../helpers/app';

let t: TestEnv;
const ip = (n: number) => ({ 'CF-Connecting-IP': `198.51.100.${n}` });

beforeEach(() => {
  t = makeEnv();
});

/** 病人建圈，家屬與個管師用病人發的邀請碼加入。 */
async function circle() {
  const patient = await signUp(t, 'patient');
  const cid = patient.circles[0]!.id;
  const base = `/api/circles/${cid}`;
  const join = async (role: string, inviter = patient) => {
    const u = await signUp(t, role);
    const inv = await inviter.client.post(`${base}/invites`, { role });
    const acc = await u.client.post(`/api/invites/${inv.body.code}/accept`);
    return { ...u, acc };
  };
  return { patient, cid, base, join };
}

describe('邀請與加人不能超過邀請人自己的範圍', () => {
  it('病人收回家屬的財務權限後，家屬邀請的新帳號（不論角色）也看不到財務', async () => {
    const { patient, base, join } = await circle();
    const family = await join('family');
    expect(family.acc.body.scopes).toContain('finance');
    await patient.client.patch(`${base}/members/${family.user.id}`, { scopes: ['timeline', 'wall'] });

    const alt = await join('family', family);
    expect(alt.acc.status).toBe(200);
    expect(alt.acc.body.scopes).toEqual(['timeline', 'wall']);
    const cm = await join('case_manager', family);
    expect(cm.acc.body.scopes).toEqual(['timeline', 'wall']);
    expect((await cm.client.get(`${base}/labs`)).status).toBe(403);
  });

  it('範圍以接受當下邀請人的權限計算；邀請人已離開圈子，邀請失效', async () => {
    const { patient, cid, base, join } = await circle();
    const family = await join('family');
    const inv = await family.client.post(`${base}/invites`, { role: 'friend' });
    await patient.client.patch(`${base}/members/${family.user.id}`, { scopes: ['wall'] });
    const u = await signUp(t, 'friend');
    expect((await u.client.post(`/api/invites/${inv.body.code}/accept`)).body.scopes).toEqual(['wall']);

    const inv2 = await family.client.post(`${base}/invites`, { role: 'friend' });
    t.db.execute('DELETE FROM circle_members WHERE circle_id = ? AND user_id = ?', cid, family.user.id);
    const v = await signUp(t, 'friend');
    expect((await v.client.post(`/api/invites/${inv2.body.code}/accept`)).status).toBe(404);
  });

  it('病人邀請或加入的成員拿到該角色完整的預設範圍', async () => {
    const { patient, base, join } = await circle();
    expect((await join('family')).acc.body.scopes).toContain('finance');
    const other = await signUp(t, 'doctor');
    const r = await patient.client.post(`${base}/members`, { email: other.email, role: 'doctor' });
    expect(r.body.member.scopes).toEqual(['timeline', 'meds', 'labs', 'allergy']);
  });
});

describe('用量限制', () => {
  it('邀請碼猜錯 10 次後，一小時內連正確的碼也先擋下', async () => {
    const { patient, base } = await circle();
    const u = await signUp(t, 'friend');
    for (let i = 0; i < 10; i++) expect((await u.client.post(`/api/invites/WRONG${i}AA/accept`)).status).toBe(404);
    const inv = await patient.client.post(`${base}/invites`, { role: 'friend' });
    const r = await u.client.post(`/api/invites/${inv.body.code}/accept`);
    expect(r.status).toBe(429);
    expect(r.body.error.code).toBe('rate_limited');
  });

  it('以 Email 加人：每小時 20 次（避免拿來查 Email 是否註冊）', async () => {
    const { patient, base } = await circle();
    for (let i = 0; i < 20; i++) expect((await patient.client.post(`${base}/members`, { email: `ghost${i}@example.com`, role: 'friend' })).status).toBe(404);
    expect((await patient.client.post(`${base}/members`, { email: 'ghost@example.com', role: 'friend' })).status).toBe(429);
  });

  it('照片上傳：每小時 30 張', async () => {
    const { patient, base } = await circle();
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const up = () => patient.client.req('POST', `${base}/uploads`, { body: png, headers: { 'Content-Type': 'image/png', 'Content-Length': '4' } });
    for (let i = 0; i < 30; i++) expect((await up()).status).toBe(201);
    expect((await up()).status).toBe(429);
  });

  it('註冊：同一 IP 每小時 10 個帳號', async () => {
    const reg = (i: number, h = ip(1)) =>
      new Client(t).req('POST', '/api/auth/register', { json: { email: `r${i}@example.com`, password: 'password123', displayName: 'r', role: 'friend' }, headers: h });
    for (let i = 0; i < 10; i++) expect((await reg(i)).status).toBe(201);
    expect((await reg(10)).status).toBe(429);
    expect((await reg(11, ip(2))).status).toBe(201);
  });

  it('登入：同一 IP 15 分鐘 30 次，不論換哪個帳號', async () => {
    const login = (i: number, h = ip(3)) => new Client(t).req('POST', '/api/auth/login', { json: { email: `x${i}@example.com`, password: 'wrong-password' }, headers: h });
    for (let i = 0; i < 30; i++) expect((await login(i)).status).toBe(401);
    expect((await login(30)).status).toBe(429);
    expect((await login(31, ip(4))).status).toBe(401);
  });

  it('示範登入：同一 IP 每小時 60 次', async () => {
    const demo = () => new Client(t).req('POST', '/api/demo/login', { json: { role: 'friend' }, headers: ip(5) });
    for (let i = 0; i < 60; i++) expect((await demo()).status).toBe(200);
    expect((await demo()).status).toBe(429);
  });

  it('cron 清掉一天前的限流與登入失敗紀錄', async () => {
    t.db.execute("INSERT INTO login_attempts (id, email, attempted_at) VALUES ('old', 'ip:login:1', '2000-01-01T00:00:00Z'), ('new', 'ip:login:1', ?)", new Date().toISOString());
    await runCron(t.env);
    expect(t.db.query<{ id: string }>('SELECT id FROM login_attempts').map((r) => r.id)).toEqual(['new']);
  });
});

describe('請求大小上限', () => {
  it('JSON 超過 256 KB → 413；照片路徑允許到 5 MB', async () => {
    const { patient, base } = await circle();
    const big = JSON.stringify({ title: 'x'.repeat(300 * 1024), date: '2026-03-10' });
    const r = await patient.client.req('POST', `${base}/timeline`, { json: big });
    expect(r.status).toBe(413);
    expect(r.body.error.code).toBe('too_large');

    const img = new Uint8Array(1024 * 1024);
    const up = await patient.client.req('POST', `${base}/uploads`, { body: img, headers: { 'Content-Type': 'image/jpeg', 'Content-Length': String(img.byteLength) } });
    expect(up.status).toBe(201);
  });
});

describe('示範資料重設', () => {
  it('重設時清掉示範圈子在 R2 的照片，其他圈子的照片保留', async () => {
    await new Client(t).post('/api/demo/login', { role: 'patient' });
    for (let i = 0; i < 5; i++) t.uploads.set(`${DEMO_CIRCLE_ID}/p${i}.png`, { body: new Uint8Array(1) });
    t.uploads.set('other-circle/keep.png', { body: new Uint8Array(1) });
    t.db.execute("UPDATE circles SET created_at = '2000-01-01T00:00:00Z' WHERE id = ?", DEMO_CIRCLE_ID);
    expect((await new Client(t).post('/api/demo/reset')).status).toBe(200);
    expect([...t.uploads.keys()]).toEqual(['other-circle/keep.png']);
  });
});
