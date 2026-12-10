import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import * as s from '../db/schema';
import { DEMO_CIRCLE_ID, DEMO_USERS, demoIsFresh, reseedDemo } from '../demo/seed';
import type { AppEnv } from '../env';
import { materializeReminders } from '../lib/circle-data';
import { badRequest, readJson } from '../lib/http';
import { isRole } from '../lib/scopes';
import { createSession, db, type DB } from '../lib/session';
import { addDays, taipeiDate } from '../lib/time';
import { circlesOf, publicUser } from './auth';

export const demo = new Hono<AppEnv>();

async function reseed(d: DB) {
  await reseedDemo(d);
  const today = taipeiDate();
  await materializeReminders(d, DEMO_CIRCLE_ID, today);
  await materializeReminders(d, DEMO_CIRCLE_ID, addDays(today, 1));
}

demo.post('/login', async (c) => {
  const b = await readJson(c);
  if (!isRole(b.role)) throw badRequest('role 必須是 patient、family、case_manager、doctor、caregiver 或 friend');
  const d = db(c);
  if (!(await demoIsFresh(d))) await reseed(d);
  const id = DEMO_USERS[b.role].id;
  const [u] = await d.select().from(s.users).where(eq(s.users.id, id)).limit(1);
  if (!u) throw new Error('demo user missing after seed');
  await createSession(c, u.id);
  return c.json({ user: publicUser(u), circles: await circlesOf(d, u.id), demo: true });
});

demo.post('/reset', async (c) => {
  const d = db(c);
  // 防止被連續呼叫：一分鐘內剛重設過就直接回成功。
  const [row] = await d.select({ createdAt: s.circles.createdAt }).from(s.circles).where(eq(s.circles.id, DEMO_CIRCLE_ID)).limit(1);
  if (!row || Date.now() - Date.parse(row.createdAt) > 60_000) await reseed(d);
  return c.json({ ok: true, circleId: DEMO_CIRCLE_ID });
});
