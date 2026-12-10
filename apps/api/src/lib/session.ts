import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { and, eq, gt } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import * as schema from '../db/schema';
import type { Scope } from '@wannalive/care';
import type { AppEnv, SessionUser } from '../env';
import { randomToken, sha256Hex } from './crypto';
import { forbidden, notFound, unauthorized } from './http';
import { isRole, parseScopes } from './scopes';

export const COOKIE = 'wl_session';
export const SESSION_DAYS = 30;

export const db = (c: Context<AppEnv>) => drizzle(c.env.DB, { schema });
export type DB = ReturnType<typeof db>;
export const dbOf = (d1: D1Database) => drizzle(d1, { schema });

export async function createSession(c: Context<AppEnv>, userId: string): Promise<void> {
  const token = randomToken(32);
  const id = await sha256Hex(token);
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db(c).insert(schema.sessions).values({ id, userId, expiresAt: expires.toISOString() });
  setCookie(c, COOKIE, token, { httpOnly: true, secure: true, sameSite: 'Lax', path: '/', expires, maxAge: SESSION_DAYS * 86_400 });
}

export async function destroySession(c: Context<AppEnv>): Promise<void> {
  const token = getCookie(c, COOKIE);
  if (token) await db(c).delete(schema.sessions).where(eq(schema.sessions.id, await sha256Hex(token)));
  deleteCookie(c, COOKIE, { path: '/', secure: true });
}

export async function loadUser(c: Context<AppEnv>): Promise<SessionUser | null> {
  const token = getCookie(c, COOKIE);
  if (!token || token.length > 100) return null;
  const id = await sha256Hex(token);
  const rows = await db(c)
    .select({ u: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, id), gt(schema.sessions.expiresAt, new Date().toISOString())))
    .limit(1);
  const u = rows[0]?.u;
  if (!u || !isRole(u.role)) return null;
  return { id: u.id, email: u.email, displayName: u.displayName, role: u.role, locale: u.locale };
}

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const u = await loadUser(c);
  if (!u) throw unauthorized();
  c.set('user', u);
  await next();
};

/** 需要 :id 圈子的成員身分；把成員資訊放進 c.var.member。 */
export const requireMember: MiddlewareHandler<AppEnv> = async (c, next) => {
  const u = c.get('user') ?? (await loadUser(c));
  if (!u) throw unauthorized();
  c.set('user', u);
  const circleId = c.req.param('id');
  if (!circleId) throw notFound();
  const rows = await db(c)
    .select({ m: schema.circleMembers, patientUserId: schema.circles.patientUserId })
    .from(schema.circleMembers)
    .innerJoin(schema.circles, eq(schema.circles.id, schema.circleMembers.circleId))
    .where(and(eq(schema.circleMembers.circleId, circleId), eq(schema.circleMembers.userId, u.id)))
    .limit(1);
  const r = rows[0];
  // 不是成員時回 404，避免洩漏圈子是否存在。
  if (!r || !isRole(r.m.role)) throw notFound('找不到這個照護圈');
  c.set('member', { circleId, role: r.m.role, scopes: parseScopes(r.m.scopes), patientUserId: r.patientUserId });
  await next();
};

export function needScope(c: Context<AppEnv>, scope: Scope) {
  const m = c.get('member');
  if (!m.scopes.includes(scope)) throw forbidden(`沒有「${scope}」的檢視權限`);
}
