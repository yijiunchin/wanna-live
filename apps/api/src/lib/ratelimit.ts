import type { Context } from 'hono';
import { and, count, eq, gt } from 'drizzle-orm';
import * as s from '../db/schema';
import type { AppEnv, SessionUser } from '../env';
import { newId } from './crypto';
import { ApiError } from './http';
import type { DB } from './session';

/**
 * 以 D1 計數的固定視窗限流。共用 login_attempts 表：email 欄位存限流的 key
 * （例如 `ip:register:1.2.3.4`、`user:ai:<id>`），一般 Email 不會以這些前綴開頭。
 * 舊紀錄由 cron 每天清掉。
 */

export const tooMany = () => new ApiError(429, 'rate_limited', '操作太頻繁，請稍後再試');

/** 視窗內已記錄的次數。 */
export async function hits(d: DB, key: string, windowMs: number): Promise<number> {
  const since = new Date(Date.now() - windowMs).toISOString();
  const [row] = await d
    .select({ n: count() })
    .from(s.loginAttempts)
    .where(and(eq(s.loginAttempts.email, key), gt(s.loginAttempts.attemptedAt, since)));
  return row?.n ?? 0;
}

/** 記一次。 */
export async function record(d: DB, key: string): Promise<void> {
  await d.insert(s.loginAttempts).values({ id: newId(), email: key, attemptedAt: new Date().toISOString() });
}

/** 視窗內已達上限就丟 429，否則記一次。 */
export async function limit(d: DB, key: string, max: number, windowMs: number): Promise<void> {
  if ((await hits(d, key, windowMs)) >= max) throw tooMany();
  await record(d, key);
}

/** Cloudflare 填入的來源 IP；本機開發與測試沒有這個標頭，回傳 null 時略過以 IP 計的限流。 */
export const clientIp = (c: Context<AppEnv>) => c.req.header('CF-Connecting-IP') ?? null;

export const isDemoUser = (u: Pick<SessionUser, 'email'>) => u.email.endsWith('@wannalive.demo');

/**
 * 以「誰」計數：一般使用者用帳號；示範帳號所有訪客共用，改用 IP，
 * 才不會一位訪客用完額度擋住其他人。
 */
export function actorKey(c: Context<AppEnv>, u: SessionUser): string {
  const ip = clientIp(c);
  return isDemoUser(u) && ip ? `ip:${ip}` : `user:${u.id}`;
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
