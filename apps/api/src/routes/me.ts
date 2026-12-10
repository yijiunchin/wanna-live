import { Hono } from 'hono';
import { and, asc, eq, isNull, lte } from 'drizzle-orm';
import * as s from '../db/schema';
import type { AppEnv } from '../env';
import { badRequest, notFound, readJson } from '../lib/http';
import { parsePreferences, sanitizePreferences } from '../lib/preferences';
import { db, requireUser } from '../lib/session';

export const me = new Hono<AppEnv>();
me.use('*', requireUser);

me.get('/preferences', async (c) => {
  const [p] = await db(c).select().from(s.preferences).where(eq(s.preferences.userId, c.get('user').id)).limit(1);
  return c.json({ preferences: parsePreferences(p?.json) });
});

me.put('/preferences', async (c) => {
  const b = await readJson(c);
  const prefs = sanitizePreferences(b.preferences ?? b);
  if (!prefs) throw badRequest('偏好設定格式不正確');
  const json = JSON.stringify(prefs);
  await db(c).insert(s.preferences).values({ userId: c.get('user').id, json }).onConflictDoUpdate({ target: s.preferences.userId, set: { json } });
  return c.json({ preferences: prefs });
});

/** App 輪詢用：到期（或 ?within=分鐘 內將到期）且未完成的提醒。 */
me.get('/reminders', async (c) => {
  const within = Math.min(Math.max(Number(c.req.query('within')) || 0, 0), 7 * 24 * 60);
  const until = new Date(Date.now() + within * 60_000).toISOString();
  const all = c.req.query('all') === '1';
  const uid = c.get('user').id;
  const where = all ? eq(s.reminders.targetUserId, uid) : and(eq(s.reminders.targetUserId, uid), isNull(s.reminders.doneAt), lte(s.reminders.dueAt, until));
  const rows = await db(c).select().from(s.reminders).where(where).orderBy(asc(s.reminders.dueAt)).limit(200);
  return c.json({
    reminders: rows.map((r) => {
      let payload: unknown = null;
      try {
        payload = JSON.parse(r.payloadJson ?? 'null');
      } catch {
        /* ignore */
      }
      return { id: r.id, circleId: r.circleId, kind: r.kind, dueAt: r.dueAt, doneAt: r.doneAt, payload };
    }),
  });
});

me.post('/reminders/:rid/done', async (c) => {
  const res = await db(c)
    .update(s.reminders)
    .set({ doneAt: new Date().toISOString() })
    .where(and(eq(s.reminders.id, c.req.param('rid')), eq(s.reminders.targetUserId, c.get('user').id)))
    .returning({ id: s.reminders.id });
  if (res.length === 0) throw notFound();
  return c.json({ ok: true });
});
