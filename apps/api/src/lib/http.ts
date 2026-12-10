import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export class ApiError extends Error {
  constructor(
    public status: ContentfulStatusCode,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export function err(c: Context, status: ContentfulStatusCode, code: string, message: string) {
  return c.json({ error: { code, message } }, status);
}

export const badRequest = (message = '輸入格式不正確') => new ApiError(400, 'bad_request', message);
export const unauthorized = () => new ApiError(401, 'unauthorized', '請先登入');
export const forbidden = (message = '沒有權限') => new ApiError(403, 'forbidden', message);
export const notFound = (message = '找不到資料') => new ApiError(404, 'not_found', message);

/** 讀 JSON body；不是物件就丟 400。 */
export async function readJson(c: Context): Promise<Record<string, unknown>> {
  let v: unknown;
  try {
    v = await c.req.json();
  } catch {
    throw badRequest('請送出 JSON');
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw badRequest('請送出 JSON 物件');
  return v as Record<string, unknown>;
}

export function str(v: unknown, max = 2000, min = 1): string | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.trim();
  return s.length >= min && s.length <= max ? s : undefined;
}

export function reqStr(v: unknown, field: string, max = 2000): string {
  const s = str(v, max);
  if (s === undefined) throw badRequest(`欄位 ${field} 必填，長度 1–${max}`);
  return s;
}

export function optNum(v: unknown, min: number, max: number): number | null {
  if (v === undefined || v === null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw badRequest(`數值需介於 ${min}–${max}`);
  return n;
}
