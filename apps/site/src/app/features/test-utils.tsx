// features/** 元件測試共用的小工具：記憶體 localStorage、happy-dom 補洞、假的 /api 後端與語言 Provider。
// 每個測試檔第一行要加 `// @vitest-environment happy-dom`，並在 import 本檔後呼叫 installDom()。
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { I18nContext, translate, type Lang } from '../i18n';

/** Node 22+ 內建的 globalThis.localStorage 會蓋掉 happy-dom 的實作，換成記憶體版。 */
export class MemoryStorage implements Storage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  clear() {
    this.m.clear();
  }
  getItem(k: string) {
    return this.m.has(k) ? (this.m.get(k) as string) : null;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
}

export function installDom() {
  Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true, writable: true });
  // happy-dom 的 Element.animate 在卸載時會丟 AbortError；拿掉後 motion 改用 JS 動畫。
  delete (Element.prototype as { animate?: unknown }).animate;
  Element.prototype.scrollIntoView = () => {};
}

export interface ApiReq {
  method: string;
  /** 去掉 /api 前綴與查詢字串的路徑 */
  path: string;
  query: URLSearchParams;
  body?: unknown;
}
/** 回應：json 物件；status 預設 200；network: true 代表連線失敗（fetch 丟錯）。 */
export type ApiReply = { status?: number; json?: unknown; text?: string; network?: boolean };

/**
 * 假的同源 /api。handler 回 undefined 時當作 404。
 * 回傳 calls 方便斷言打了哪些 API、帶了什麼 body。
 */
export function fakeApi(handler: (req: ApiReq) => ApiReply | undefined = () => undefined) {
  const calls: ApiReq[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const req: ApiReq = {
      method: init?.method ?? 'GET',
      path: url.pathname.replace(/^\/api/, ''),
      query: url.searchParams,
      // 字串 body 當 JSON 解析；檔案上傳等其他 body 原樣保留
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : (init?.body ?? undefined),
    };
    calls.push(req);
    const r = handler(req);
    if (r?.network) throw new TypeError('Failed to fetch');
    if (!r) return new Response(JSON.stringify({ error: 'not_found' }), { status: 404, headers: { 'content-type': 'application/json' } });
    if (r.text !== undefined) return new Response(r.text, { status: r.status ?? 200, headers: { 'content-type': 'text/plain' } });
    return new Response(r.json === undefined ? null : JSON.stringify(r.json), { status: r.status ?? 200, headers: { 'content-type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return {
    calls,
    fetchMock,
    posts: (path?: string) => calls.filter((c) => c.method === 'POST' && (path === undefined || c.path === path)),
    gets: (path?: string) => calls.filter((c) => c.method === 'GET' && (path === undefined || c.path === path)),
  };
}

/** 後端完全連不上（所有請求都丟錯）。 */
export const offlineApi = () => fakeApi(() => ({ network: true }));

/** 用指定語言包住元件（ReferenceBadge、DocLink 讀 I18nContext）。 */
export function renderWithLang(node: ReactNode, lang: Lang = 'zh-TW') {
  const value = { lang, setLang: () => {}, t: (k: Parameters<typeof translate>[1], v?: Record<string, string | number>) => translate(lang, k, v) };
  return render(<I18nContext.Provider value={value}>{node}</I18nContext.Provider>);
}

/** 只假造 Date（不影響 setTimeout 等計時器），讓「今天」與「已經過了幾小時」可重現。 */
export function freezeDate(d: Date) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(d);
}
