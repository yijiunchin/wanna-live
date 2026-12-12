// 健康與費用頁面共用的小型 fetch 工具：同源 /api、帶 cookie，失敗時回傳 null，由呼叫端退回種子資料。
import xiaolu from '@wannalive/care/seed/xiaolu.json';

export type Lang = 'zh-TW' | 'en';
export type Seed = typeof xiaolu;
export const seed: Seed = xiaolu;

const TIMEOUT_MS = 4000;

/** 登入已失效（例如在別的視窗登出）：通知 App 回到登入頁，不要默默改顯示種子資料。 */
function signedOut() { window.dispatchEvent(new CustomEvent('wl-unauthorized')); }

export async function apiGet<T = unknown>(path: string): Promise<T | null> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    const res = await fetch(`/api${path}`, { credentials: 'include', headers: { Accept: 'application/json' }, signal: ctrl.signal });
    clearTimeout(timer);
    if (res.status === 401) signedOut();
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (!type.includes('json')) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function send<T>(method: 'POST' | 'PUT', path: string, body: unknown): Promise<T | null> {
  try {
    const res = await fetch(`/api${path}`, {
      method,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.status === 401) signedOut();
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    return type.includes('json') ? ((await res.json()) as T) : ({} as T);
  } catch {
    return null;
  }
}

export const apiPost = <T = unknown>(path: string, body: unknown) => send<T>('POST', path, body);
export const apiPut = <T = unknown>(path: string, body: unknown) => send<T>('PUT', path, body);

/** 上傳一個檔案（原始位元組，Content-Type 用檔案本身的型別）；失敗回 null。 */
export async function apiUpload<T = unknown>(path: string, file: Blob): Promise<T | null> {
  try {
    const res = await fetch(`/api${path}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': file.type, Accept: 'application/json' }, body: file });
    if (res.status === 401) signedOut();
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** API 可能回傳陣列，或 `{ key: [...] }`；兩種都接受。 */
export function pickArray<T = Record<string, unknown>>(json: unknown, ...keys: string[]): T[] | null {
  if (Array.isArray(json)) return json as T[];
  if (json && typeof json === 'object') {
    for (const k of keys) {
      const v = (json as Record<string, unknown>)[k];
      if (Array.isArray(v)) return v as T[];
    }
  }
  return null;
}

export function todayISO(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 本機暫存（localStorage），讓離線示範也能保留操作。 */
export function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function saveLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 私密模式等情況，忽略 */
  }
}

export function num(v: unknown): number | null {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}
