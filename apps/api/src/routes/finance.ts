import { Hono, type Context } from 'hono';
import { estimateCareCost, type CareCostInput } from '@wannalive/finance';
import type { AppEnv } from '../env';
import { ApiError, badRequest } from '../lib/http';
import { requireUser } from '../lib/session';

export const finance = new Hono<AppEnv>();
finance.use('*', requireUser);

function num(v: unknown, name: string, min: number, max: number, def?: number): number {
  if (v === undefined || v === null || v === '') {
    if (def !== undefined) return def;
    throw badRequest(`缺少 ${name}`);
  }
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw badRequest(`${name} 需介於 ${min}–${max}`);
  return n;
}

export function parseCareCostInput(q: Record<string, unknown>): CareCostInput {
  let events: CareCostInput['events'] = [];
  const raw = q.events;
  if (raw !== undefined && raw !== '') {
    let arr: unknown = raw;
    if (typeof raw === 'string') {
      try {
        arr = JSON.parse(raw);
      } catch {
        throw badRequest('events 需為 JSON 陣列');
      }
    }
    if (!Array.isArray(arr) || arr.length > 200) throw badRequest('events 需為 JSON 陣列');
    events = arr.map((e) => {
      const o = (e ?? {}) as Record<string, unknown>;
      return { day: num(o.day, 'events.day', 0, 3650), amount: num(o.amount, 'events.amount', -1e9, 1e9), label: typeof o.label === 'string' ? o.label.slice(0, 100) : '' };
    });
  }
  return {
    days: Math.round(num(q.days, 'days', 1, 3650, 365)),
    startingCash: num(q.startingCash, 'startingCash', -1e10, 1e10, 0),
    dailyDrugCost: num(q.dailyDrugCost, 'dailyDrugCost', 0, 1e7, 0),
    monthlyIncome: num(q.monthlyIncome, 'monthlyIncome', 0, 1e9, 0),
    monthlyLiving: num(q.monthlyLiving, 'monthlyLiving', 0, 1e9, 0),
    reserveFloor: num(q.reserveFloor, 'reserveFloor', -1e10, 1e10, 0),
    events,
  };
}

function run(c: Context<AppEnv>, input: CareCostInput) {
  try {
    return c.json({ input, result: estimateCareCost(input) });
  } catch (e) {
    if (e instanceof Error && /not implemented/i.test(e.message)) throw new ApiError(501, 'not_implemented', '費用估算模型尚未完成');
    throw e;
  }
}

finance.get('/estimate', (c) => run(c, parseCareCostInput(c.req.query())));
finance.post('/estimate', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw badRequest('請送出 JSON');
  }
  return run(c, parseCareCostInput((body ?? {}) as Record<string, unknown>));
});
