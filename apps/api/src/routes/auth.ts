import { Hono } from 'hono';
import { and, eq, gt, lt } from 'drizzle-orm';
import * as s from '../db/schema';
import type { AppEnv, SessionUser } from '../env';
import { hashPassword, newId, verifyPassword } from '../lib/crypto';
import { ApiError, badRequest, readJson, str, unauthorized } from '../lib/http';
import { clientIp, HOUR, limit, MINUTE } from '../lib/ratelimit';
import { createSession, db, destroySession, loadUser, type DB } from '../lib/session';
import { defaultScopes, isRole, parseScopes } from '../lib/scopes';

export const auth = new Hono<AppEnv>();

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const MAX_FAILS = 5;
const WINDOW_MS = 15 * 60_000;
/** 讓「帳號不存在」也花一樣的時間，避免用回應時間探測帳號。 */
const DUMMY_HASH = 'pbkdf2-sha256$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';

export function publicUser(u: SessionUser | typeof s.users.$inferSelect) {
  return { id: u.id, email: u.email, displayName: u.displayName, role: u.role, locale: u.locale };
}

export async function circlesOf(d: DB, userId: string) {
  const rows = await d
    .select({ id: s.circles.id, name: s.circles.name, role: s.circleMembers.role, scopes: s.circleMembers.scopes, patientUserId: s.circles.patientUserId })
    .from(s.circleMembers)
    .innerJoin(s.circles, eq(s.circles.id, s.circleMembers.circleId))
    .where(eq(s.circleMembers.userId, userId));
  return rows.map((r) => ({ id: r.id, name: r.name, role: r.role, scopes: parseScopes(r.scopes), patientUserId: r.patientUserId }));
}

auth.post('/register', async (c) => {
  const b = await readJson(c);
  const email = str(b.email, 254)?.toLowerCase();
  const password = typeof b.password === 'string' ? b.password : '';
  const displayName = str(b.displayName, 60);
  const role = b.role ?? 'patient';
  const locale = b.locale === 'en' ? 'en' : 'zh-TW';
  if (!email || !EMAIL_RE.test(email)) throw badRequest('Email 格式不正確');
  if (email.endsWith('@wannalive.demo')) throw badRequest('Email 格式不正確');
  if (password.length < 8 || password.length > 200) throw badRequest('密碼至少 8 個字元');
  if (!displayName) throw badRequest('請填寫顯示名稱');
  if (!isRole(role)) throw badRequest('角色不正確');
  const d = db(c);
  const ip = clientIp(c);
  if (ip) await limit(d, `ip:register:${ip}`, 10, HOUR);
  const exists = await d.select({ id: s.users.id }).from(s.users).where(eq(s.users.email, email)).limit(1);
  // 不明說帳號已存在，避免列舉帳號。
  if (exists.length > 0) throw new ApiError(400, 'register_failed', '無法用這組資料註冊，請改用登入或換一個 Email');
  const now = new Date().toISOString();
  const user = { id: newId(), email, passwordHash: await hashPassword(password), displayName, role, locale, createdAt: now };
  await d.insert(s.users).values(user);
  if (role === 'patient') {
    const circleId = newId();
    await d.batch([
      d.insert(s.circles).values({ id: circleId, patientUserId: user.id, name: `${displayName}的照護圈`, createdAt: now }),
      d.insert(s.circleMembers).values({ circleId, userId: user.id, role, scopes: JSON.stringify(defaultScopes('patient')), relation: '本人', invitedAt: now }),
    ]);
  }
  await createSession(c, user.id);
  return c.json({ user: publicUser(user) }, 201);
});

auth.post('/login', async (c) => {
  const b = await readJson(c);
  const email = str(b.email, 254)?.toLowerCase();
  const password = typeof b.password === 'string' ? b.password : '';
  if (!email || !password || password.length > 200) throw unauthorized_login();
  const d = db(c);
  // 同一個 IP 換不同帳號嘗試（撞庫）也要擋；每個帳號另有 5 次失敗上限。
  const ip = clientIp(c);
  if (ip) await limit(d, `ip:login:${ip}`, 30, 15 * MINUTE);
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const fails = await d
    .select({ id: s.loginAttempts.id })
    .from(s.loginAttempts)
    .where(and(eq(s.loginAttempts.email, email), gt(s.loginAttempts.attemptedAt, since)));
  if (fails.length >= MAX_FAILS) throw new ApiError(429, 'too_many_attempts', '嘗試次數太多，請 15 分鐘後再試');
  const [u] = await d.select().from(s.users).where(eq(s.users.email, email)).limit(1);
  const ok = await verifyPassword(password, u?.passwordHash ?? DUMMY_HASH);
  if (!u || !ok || u.email.endsWith('@wannalive.demo')) {
    await d.insert(s.loginAttempts).values({ id: newId(), email, attemptedAt: new Date().toISOString() });
    throw unauthorized_login();
  }
  await d.delete(s.loginAttempts).where(eq(s.loginAttempts.email, email));
  // 順手清掉過期資料
  await d.delete(s.loginAttempts).where(lt(s.loginAttempts.attemptedAt, since));
  await createSession(c, u.id);
  return c.json({ user: publicUser(u) });
});

function unauthorized_login() {
  return new ApiError(401, 'invalid_credentials', 'Email 或密碼不正確');
}

auth.post('/logout', async (c) => {
  await destroySession(c);
  return c.json({ ok: true });
});

auth.get('/me', async (c) => {
  const u = await loadUser(c);
  if (!u) throw unauthorized();
  return c.json({ user: publicUser(u), circles: await circlesOf(db(c), u.id) });
});
