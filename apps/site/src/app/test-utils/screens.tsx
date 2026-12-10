// 畫面測試共用工具：記憶體版 Storage、可程式化的假後端（取代 fetch）、Session 與 i18n 包裝。
// 只給 App、screens、components、lib 的測試使用；features 的測試有自己的工具檔。
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { DEFAULT_SCOPES, type Role, type Scope } from '@wannalive/care';
import { I18nContext, translate, type DictKey, type Lang } from '../i18n';
import { SessionContext, type Session } from '../lib/session';

/**
 * Node 內建的實驗性 localStorage 會蓋掉 happy-dom 的實作，換成記憶體版。
 * 和瀏覽器一樣把每個鍵存成自己的可列舉屬性，讓 Object.keys(localStorage) 列得出所有鍵。
 */
export class MemoryStorage implements Storage {
  [k: string]: unknown;
  private own() { return Object.keys(this).filter((k) => typeof this[k] === 'string'); }
  get length() { return this.own().length; }
  clear() { for (const k of this.own()) delete this[k]; }
  getItem(k: string) { return Object.hasOwn(this, k) && typeof this[k] === 'string' ? (this[k] as string) : null; }
  key(i: number) { return this.own()[i] ?? null; }
  removeItem(k: string) { if (typeof this[k] === 'string') delete this[k]; }
  setItem(k: string, v: string) { this[k] = String(v); }
}

export function installDom() {
  Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true, writable: true });
  Object.defineProperty(globalThis, 'sessionStorage', { value: new MemoryStorage(), configurable: true, writable: true });
  // happy-dom 的 Element.animate 在卸載時會丟 AbortError；拿掉後 motion 改用 JS 動畫。
  delete (Element.prototype as { animate?: unknown }).animate;
}

export interface Call { method: string; url: string; body?: unknown; headers: Record<string, string> }
type Reply = Response | { status?: number; json?: unknown; text?: string; contentType?: string } | undefined;
/** 路由值：函式回傳 Response 或 { status, json, text }；其他值一律當成 200 JSON 資料。 */
export type Handler = (req: { method: string; url: string; path: string; body: unknown }) => Reply | Promise<Reply>;

export const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

/**
 * 假後端：routes 的鍵為「METHOD /path」（不含 /api 前綴與查詢字串），值為資料或處理函式。
 * 沒有對應的路由回 404 JSON。所有呼叫記錄在 calls。
 */
export function fakeApi(routes: Record<string, Handler | Record<string, unknown> | unknown[]> = {}) {
  const calls: Call[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const raw = init?.body;
    let body: unknown;
    if (typeof raw === 'string') { try { body = JSON.parse(raw); } catch { body = raw; } }
    const headers: Record<string, string> = {};
    if (init?.headers) for (const [k, v] of Object.entries(init.headers as Record<string, string>)) headers[k.toLowerCase()] = v;
    calls.push({ method, url, body, headers });
    const path = url.replace(/^\/api/, '').split('?')[0] as string;
    const key = `${method} ${path}`;
    const route = key in routes ? routes[key] : undefined;
    if (route === undefined) return json(404, { error: { code: 'not_found', message: key } });
    if (typeof route !== 'function') return json(200, route);
    const out = await (route as Handler)({ method, url, path, body });
    if (out instanceof Response) return out;
    if (!out) return json(200, {});
    if (out.text !== undefined) return new Response(out.text, { status: out.status ?? 200, headers: { 'content-type': out.contentType ?? 'text/plain' } });
    return json(out.status ?? 200, out.json ?? {});
  });
  vi.stubGlobal('fetch', fetchMock);
  return {
    calls,
    fetch: fetchMock,
    find: (method: string, path: string) => calls.filter((c) => c.method === method && c.url.replace(/^\/api/, '').split('?')[0] === path),
  };
}

export const USER = { id: 'u-test', email: 'tester@example.com', displayName: '測試', role: 'family' as Role };
export const CIRCLE_ID = 'c-test';

/** 建立 Session；role 決定預設權限，可用 scopes 覆寫。 */
export function makeSession(opts: { role?: Role; scopes?: Scope[]; circle?: Session['circle'] | null; over?: Partial<Session> } = {}): Session {
  const role = opts.role ?? 'family';
  const scopes = opts.scopes ?? [...DEFAULT_SCOPES[role]];
  const circle = opts.circle === undefined ? { id: CIRCLE_ID, name: '小盧的照護圈', role, scopes } : opts.circle;
  return {
    user: { ...USER, role },
    circle,
    role,
    scopes,
    can: (s) => role === 'patient' || scopes.includes(s),
    refresh: vi.fn(),
    logout: vi.fn(),
    ...opts.over,
  };
}

export function i18nValue(lang: Lang = 'zh-TW', setLang: (l: Lang) => void = () => {}) {
  return { lang, setLang, t: (k: DictKey, v?: Record<string, string | number>) => translate(lang, k, v) };
}

/** 以 Session 與語言包好後 render。 */
export function renderScreen(node: ReactNode, opts: { session?: Session; lang?: Lang; setLang?: (l: Lang) => void } = {}) {
  const session = opts.session ?? makeSession();
  const ui = (n: ReactNode) => (
    <I18nContext.Provider value={i18nValue(opts.lang, opts.setLang)}>
      <SessionContext.Provider value={session}>{n}</SessionContext.Provider>
    </I18nContext.Provider>
  );
  const r = render(ui(node));
  return { ...r, session, rerenderWith: (n: ReactNode) => r.rerender(ui(n)) };
}

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
