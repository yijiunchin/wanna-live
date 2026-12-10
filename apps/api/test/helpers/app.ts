// 整合測試的共用環境：假的 D1、R2、Workers AI 與 ASSETS，加上會記 cookie 的 HTTP client。
import { vi } from 'vitest';
import worker from '../../src/index';
import type { Env } from '../../src/env';
import { FakeD1 } from './d1';

export const ORIGIN = 'https://wannalive.test';

export interface StoredObject {
  body: Uint8Array;
  contentType?: string;
  customMetadata?: Record<string, string>;
}

/** Workers AI 綁定：每次 run 依序吐出 chunks 組成的 SSE。 */
export class FakeAi {
  chunks: string[] = ['你好，', '我在。'];
  error: Error | null = null;
  calls: { model: string; input: { messages: { role: string; content: string }[]; stream: boolean; max_tokens: number } }[] = [];

  run = vi.fn(async (model: string, input: FakeAi['calls'][number]['input']) => {
    this.calls.push({ model, input });
    if (this.error) throw this.error;
    return sseStream(this.chunks.map((t) => JSON.stringify({ response: t })));
  });
}

/** 把每段 data 包成 SSE 位元組串流（結尾送 [DONE]）。 */
export function sseStream(datas: string[], done = true): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  const lines = datas.map((d) => `data: ${d}\n\n`);
  if (done) lines.push('data: [DONE]\n\n');
  return new ReadableStream({
    start(ctrl) {
      for (const l of lines) ctrl.enqueue(enc.encode(l));
      ctrl.close();
    },
  });
}

export interface TestEnv {
  env: Env;
  db: FakeD1;
  uploads: Map<string, StoredObject>;
  ai: FakeAi;
  assets: { fetch: ReturnType<typeof vi.fn> };
}

export function makeEnv(overrides: Partial<Env> = {}): TestEnv {
  const db = new FakeD1();
  const uploads = new Map<string, StoredObject>();
  const ai = new FakeAi();
  const assets = { fetch: vi.fn(async (req: Request) => new Response(`asset:${new URL(req.url).pathname}`, { status: 200 })) };
  const r2 = {
    async put(key: string, value: ArrayBuffer, opts?: { httpMetadata?: { contentType?: string }; customMetadata?: Record<string, string> }) {
      uploads.set(key, { body: new Uint8Array(value), contentType: opts?.httpMetadata?.contentType, customMetadata: opts?.customMetadata });
      return { key };
    },
    async get(key: string) {
      const o = uploads.get(key);
      if (!o) return null;
      return { body: o.body, httpMetadata: o.contentType ? { contentType: o.contentType } : undefined };
    },
    /** 每頁最多 2 筆，讓分頁邏輯也被測到；cursor 是上一頁最後一個 key（和 R2 一樣不受刪除影響）。 */
    async list(opts: { prefix?: string; cursor?: string } = {}) {
      const keys = [...uploads.keys()].filter((k) => k.startsWith(opts.prefix ?? '') && (!opts.cursor || k > opts.cursor)).sort();
      const page = keys.slice(0, 2);
      const truncated = keys.length > 2;
      return { objects: page.map((key) => ({ key })), truncated, cursor: truncated ? page.at(-1) : undefined };
    },
    async delete(keys: string | string[]) {
      for (const k of Array.isArray(keys) ? keys : [keys]) uploads.delete(k);
    },
  };
  const env = {
    DB: db as unknown as D1Database,
    UPLOADS: r2 as unknown as R2Bucket,
    AI: ai as unknown as Ai,
    ASSETS: assets as unknown as Fetcher,
    ...overrides,
  } satisfies Env;
  return { env, db, uploads, ai, assets };
}

export function makeCtx() {
  const pending: Promise<unknown>[] = [];
  const ctx = {
    waitUntil: (p: Promise<unknown>) => pending.push(p),
    passThroughOnException: () => {},
    props: {},
  } as unknown as ExecutionContext;
  return { ctx, settle: () => Promise.all(pending) };
}

export interface ReqOpts {
  json?: unknown;
  body?: BodyInit;
  headers?: Record<string, string>;
}

export interface TestResponse {
  status: number;
  headers: Headers;
  text: string;
  // biome-ignore lint/suspicious/noExplicitAny: 測試裡讀 JSON 回應，型別由各測試斷言。
  body: any;
}

/** 對 worker 發請求的 client；自動帶上次拿到的 session cookie。 */
export class Client {
  cookie: string | null = null;

  constructor(readonly t: TestEnv) {}

  async raw(method: string, path: string, opts: ReqOpts = {}): Promise<Response> {
    const headers: Record<string, string> = { ...opts.headers };
    let body: BodyInit | undefined = opts.body;
    if (opts.json !== undefined) {
      body = typeof opts.json === 'string' ? opts.json : JSON.stringify(opts.json);
      headers['Content-Type'] ??= 'application/json';
    }
    if (typeof body === 'string') headers['Content-Length'] ??= String(new TextEncoder().encode(body).byteLength);
    if (this.cookie && !headers.Cookie) headers.Cookie = this.cookie;
    const { ctx } = makeCtx();
    const res = await worker.fetch(new Request(`${ORIGIN}${path}`, { method, headers, body }), this.t.env, ctx);
    for (const sc of (res.headers as unknown as { getSetCookie(): string[] }).getSetCookie()) {
      const [pair] = sc.split(';');
      const [name, value] = pair!.split('=');
      if (name !== 'wl_session') continue;
      this.cookie = value ? `wl_session=${value}` : null;
    }
    return res;
  }

  async req(method: string, path: string, opts: ReqOpts = {}): Promise<TestResponse> {
    const res = await this.raw(method, path, opts);
    const text = await res.text();
    let body: unknown = null;
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
    return { status: res.status, headers: res.headers, text, body };
  }

  get = (path: string, opts?: ReqOpts) => this.req('GET', path, opts);
  post = (path: string, json?: unknown, opts: ReqOpts = {}) => this.req('POST', path, { ...opts, json: json ?? opts.json });
  put = (path: string, json?: unknown) => this.req('PUT', path, { json });
  patch = (path: string, json?: unknown) => this.req('PATCH', path, { json });
}

let seq = 0;
export const uniqueEmail = (prefix = 'user') => `${prefix}-${++seq}@example.com`;

/** 註冊一個使用者並回傳已登入的 client 與使用者資訊。 */
export async function signUp(t: TestEnv, role = 'patient', displayName = `測試${role}`) {
  const c = new Client(t);
  const email = uniqueEmail(role);
  const r = await c.post('/api/auth/register', { email, password: 'password123', displayName, role });
  if (r.status !== 201) throw new Error(`register failed: ${r.text}`);
  const me = await c.get('/api/auth/me');
  return { client: c, email, user: r.body.user as { id: string; email: string; role: string }, circles: me.body.circles as { id: string; role: string; scopes: string[] }[] };
}

export interface SseEvent {
  event: string;
  // biome-ignore lint/suspicious/noExplicitAny: SSE 的 data 是各種 JSON。
  data: any;
}

export function parseSse(text: string): SseEvent[] {
  return text
    .split(/\r?\n\r?\n/)
    .filter((b) => b.trim())
    .map((block) => {
      let event = 'message';
      const data: string[] = [];
      for (const line of block.split(/\r?\n/)) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
      }
      return { event, data: JSON.parse(data.join('\n')) };
    });
}
