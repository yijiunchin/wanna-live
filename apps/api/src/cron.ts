import { lt } from 'drizzle-orm';
import * as s from './db/schema';
import type { Env } from './env';
import { materializeReminders } from './lib/circle-data';
import { dbOf } from './lib/session';
import { addDays, taipeiDate } from './lib/time';

/**
 * 每 15 分鐘：為每個圈子補齊今天與明天的提醒（決定式 id，重跑不重複），
 * 並清掉過期 session、一天前的限流紀錄與 30 天前已完成的提醒。
 */
export async function runCron(env: Env, now = new Date()): Promise<{ circles: number; reminders: number }> {
  const d = dbOf(env.DB);
  const today = taipeiDate(now);
  const all = await d.select({ id: s.circles.id }).from(s.circles);
  let count = 0;
  for (const c of all) {
    try {
      count += await materializeReminders(d, c.id, today);
      count += await materializeReminders(d, c.id, addDays(today, 1));
    } catch (e) {
      console.error('cron circle failed', c.id, e instanceof Error ? e.message : String(e));
    }
  }
  await d.delete(s.sessions).where(lt(s.sessions.expiresAt, now.toISOString()));
  // 登入失敗與限流紀錄只看最近一小時，留一天就夠
  await d.delete(s.loginAttempts).where(lt(s.loginAttempts.attemptedAt, new Date(now.getTime() - 86_400_000).toISOString()));
  await d.delete(s.reminders).where(lt(s.reminders.doneAt, new Date(now.getTime() - 30 * 86_400_000).toISOString()));
  return { circles: all.length, reminders: count };
}
