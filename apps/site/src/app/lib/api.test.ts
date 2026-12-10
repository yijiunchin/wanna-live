// @vitest-environment happy-dom
// lib/api.ts：request 的錯誤處理與示範模式的離線退路、各端點的路徑與資料轉換、AI 設定與串流。
// api.ts 有模組層級的離線旗標，每個測試重新載入模組，彼此不互相影響。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SCOPES, seed } from '@wannalive/care';
import { fakeApi, installDom, json } from '../test-utils/screens';

installDom();

type Api = typeof import('./api');
let A: Api;

beforeEach(async () => {
  localStorage.clear();
  vi.resetModules();
  A = await import('./api');
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const html = (status: number) => new Response('<html></html>', { status, headers: { 'content-type': 'text/html' } });
function sse(chunks: string[], type = 'text/event-stream') {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(c) { for (const x of chunks) c.enqueue(enc.encode(x)); c.close(); },
  });
  return new Response(body, { status: 200, headers: { 'content-type': type } });
}

describe('normalize', () => {
  it('把 snake_case 鍵轉成 camelCase，包含巢狀陣列與物件', () => {
    expect(A.normalize({ user_id: 1, nested_obj: { deep_key: [{ a_b: 2 }] }, list: [1, null] })).toEqual({
      userId: 1, nestedObj: { deepKey: [{ aB: 2 }] }, list: [1, null],
    });
    expect(A.normalize('x')).toBe('x');
  });
});

describe('request（一般帳號）', () => {
  it('成功時正規化 JSON；送出 JSON 本文與 content-type', async () => {
    const srv = fakeApi({ 'POST /auth/login': { user: { id: 'u1', display_name: 'A' } } });
    const r = await A.api.login({ email: 'a@b.c', password: 'x' });
    expect(r.user).toEqual({ id: 'u1', displayName: 'A' });
    expect(srv.calls[0]).toMatchObject({ method: 'POST', url: '/api/auth/login', body: { email: 'a@b.c', password: 'x' }, headers: { 'content-type': 'application/json' } });
  });

  it('204 回 undefined；非 JSON 回應回文字', async () => {
    fakeApi({
      'POST /circles/c1/timeline': () => new Response(null, { status: 204 }),
      'POST /invites/AB%20C/accept': () => ({ text: 'ok' }),
    });
    expect(await A.api.addTimelineEvent('c1', { date: '2026-01-01', phase: 'event', title: 'x' })).toBeUndefined();
    expect(await A.api.acceptInvite('AB C')).toBe('ok');
  });

  it('HTTP 錯誤丟 ApiError，帶後端的 code 與 message；沒有就用 http 與 statusText', async () => {
    fakeApi({
      'GET /circles/c1/symptoms': () => json(403, { error: { code: 'forbidden', message: 'no' } }),
      'GET /circles/c1/wall': () => new Response('boom', { status: 400, statusText: 'Bad', headers: { 'content-type': 'text/plain' } }),
    });
    await expect(A.api.symptoms('c1')).rejects.toMatchObject({ status: 403, code: 'forbidden', message: 'no' });
    const e = await A.api.wall('c1').catch((x: unknown) => x);
    expect(e).toBeInstanceOf(A.ApiError);
    expect(e).toMatchObject({ status: 400, code: 'http' });
  });

  it('401 通知 App 登入失效；/auth/* 的 401 不通知', async () => {
    const seen = vi.fn();
    window.addEventListener('wl-unauthorized', seen);
    fakeApi({
      'GET /circles/c1/labs': () => json(401, { error: { code: 'unauthorized' } }),
      'GET /auth/me': () => json(401, {}),
    });
    await expect(A.api.labs('c1')).rejects.toMatchObject({ status: 401 });
    expect(seen).toHaveBeenCalledTimes(1);
    await expect(A.api.me()).rejects.toMatchObject({ status: 401 });
    expect(seen).toHaveBeenCalledTimes(1);
    window.removeEventListener('wl-unauthorized', seen);
  });

  it('連不上伺服器：丟 network 錯誤，不進離線模式', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(A.api.overview('c1')).rejects.toMatchObject({ status: 0, code: 'network' });
    expect(A.isOffline()).toBe(false);
  });
});

describe('request（示範模式的離線退路）', () => {
  beforeEach(() => localStorage.setItem('wl-demo-role', 'patient'));

  it('isDemo／demoRole 讀 localStorage', () => {
    expect(A.isDemo()).toBe(true);
    expect(A.demoRole()).toBe('patient');
    localStorage.clear();
    expect(A.isDemo()).toBe(false);
    expect(A.demoRole()).toBeNull();
  });

  it('連不上：切到離線並通知；之後的請求不再打網路', async () => {
    const f = vi.fn(async () => { throw new TypeError('offline'); });
    vi.stubGlobal('fetch', f);
    const seen: boolean[] = [];
    const off = A.onOfflineChange((v) => seen.push(v));
    const ms = await A.api.members('demo-xiaolu');
    expect(ms).toHaveLength(6);
    expect(A.isOffline()).toBe(true);
    expect(seen).toEqual([true]);
    await A.api.wall('demo-xiaolu');
    expect(f).toHaveBeenCalledTimes(1);
    off();
    // 離線時登出不打網路，並清掉示範身分與離線狀態
    await A.api.logout();
    expect(f).toHaveBeenCalledTimes(1);
    expect(A.isDemo()).toBe(false);
    expect(A.isOffline()).toBe(false);
    expect(seen).toEqual([true]);
  });

  it.each([
    ['靜態主機回 HTML 404', () => html(404)],
    ['伺服器 5xx', () => json(502, {})],
    ['200 但不是 JSON', () => html(200)],
    ['JSON 404', () => json(404, { error: { code: 'not_found' } })],
  ])('%s：改用離線資料', async (_n, reply) => {
    vi.stubGlobal('fetch', vi.fn(async () => reply()));
    const tl = await A.api.timeline('demo-xiaolu');
    expect(tl).toHaveLength(seed.timeline.length);
    expect(A.isOffline()).toBe(true);
  });

  it('demoLogin 記下身分並以示範模式送出，即使後端不在也能登入', async () => {
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn(async () => html(404)));
    const r = await A.api.demoLogin('caregiver');
    expect(r.user).toMatchObject({ role: 'caregiver', id: 'demo-caregiver' });
    expect(localStorage.getItem('wl-demo-role')).toBe('caregiver');
  });

  it('登入、註冊不走示範退路', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => html(404)));
    await expect(A.api.register({ email: 'a', password: 'b', displayName: 'c', role: 'family', locale: 'zh-TW' })).rejects.toMatchObject({ status: 404 });
    expect(A.isOffline()).toBe(false);
  });
});

describe('端點', () => {
  it('logout：線上時打 /auth/logout，失敗也照樣清除', async () => {
    const srv = fakeApi({ 'POST /auth/logout': () => json(500, {}) });
    localStorage.setItem('wl-demo-role', 'family');
    localStorage.removeItem('wl-demo-role');
    await A.api.logout();
    expect(srv.find('POST', '/auth/logout')).toHaveLength(1);
  });

  it('me：解析各種 scopes 格式，缺少時依角色預設', async () => {
    fakeApi({
      'GET /auth/me': {
        user: { id: 'u', email: 'e', display_name: 'D', role: 'family' },
        circles: [
          { id: 'a', name: 'A', role: 'family', scopes: '["wall","mood"]' },
          { id: 'b', name: 'B', role: 'doctor', scopes: ['labs'] },
          { id: 'c', name: 'C', role: 'friend', scopes: 'not json' },
          { id: 'd', name: 'D', role: 'friend' },
        ],
      },
    });
    const me = await A.api.me();
    expect(me.user.displayName).toBe('D');
    expect(me.circles.map((c) => c.scopes)).toEqual([['wall', 'mood'], ['labs'], DEFAULT_SCOPES.friend, DEFAULT_SCOPES.friend]);
  });

  it('me：沒有 circles 欄位時回空陣列', async () => {
    fakeApi({ 'GET /auth/me': { user: { id: 'u' } } });
    expect((await A.api.me()).circles).toEqual([]);
  });

  it('overview：把後端形狀轉成畫面用的形狀（示範病人）', async () => {
    fakeApi({
      'GET /circles/c1/overview': {
        patient: { id: 'demo-patient', display_name: '小盧（示範）', diagnosed_on: '2025-08-27', phase: 'maintenance' },
        today: {
          meds: [{ id: 'm', time: '09:00', kind: 'med', title: 'X' }],
          appointments: [{ id: 'a1', date: '2026-04-07', dept: '血液科', note: '抽血' }, { id: 'a2', date: '2026-04-08' }, { id: 'a3', time: '10:00', kind: 'appointment', title: 'T' }],
        },
        mood_trend: [{ logged_at: '2026-04-01', severity: 2 }, { date: '2026-04-02', severity: null }, { severity: 1 }],
        nudges: [{ key: 'k', zh: '中文', en: 'English' }, { kind: 'x', text: 't' }, {}],
      },
    });
    const o = await A.api.overview('c1');
    expect(o.patient).toEqual({ alias: '小盧', aliasEn: 'Lu', diagnosedOn: '2025-08-27', diagnosis: 'Ph+ ALL', status: 'maintenance' });
    expect(o.today.meals).toEqual([]);
    expect(o.today.appointments).toEqual([
      { id: 'a1', time: '09:00', kind: 'appointment', title: '2026-04-07 血液科', detail: '抽血' },
      { id: 'a2', time: '09:00', kind: 'appointment', title: '2026-04-08', detail: undefined },
      { id: 'a3', time: '10:00', kind: 'appointment', title: 'T' },
    ]);
    expect(o.latestLabs).toBeNull();
    expect(o.moodTrend).toEqual([{ date: '2026-04-01', severity: 2 }, { date: '', severity: 1 }]);
    expect(o.wallHighlights).toEqual([]);
    expect(o.nudges).toEqual([{ kind: 'k', text: '中文' }, { kind: 'x', text: 't' }, { kind: 'nudge', text: '' }]);
  });

  it('overview：一般病人、英文介面、空資料', async () => {
    localStorage.setItem('wl-lang', 'en');
    fakeApi({
      'GET /circles/c1/overview': { patient: { id: 'p1', display_name: 'Amy (demo)' }, nudges: [{ key: 'k', zh: '中', en: 'EN' }] },
      'GET /circles/c2/overview': {},
    });
    const o = await A.api.overview('c1');
    expect(o.patient).toMatchObject({ alias: 'Amy', aliasEn: 'Amy', diagnosis: undefined });
    expect(o.nudges[0]!.text).toBe('EN');
    const e = await A.api.overview('c2');
    expect(e.patient.alias).toBe('');
    expect(e.today).toEqual({ meds: [], meals: [], appointments: [] });
  });

  it('timeline：接受 {events}、{timeline} 或陣列；種子事件補上中英對照', async () => {
    const s0 = seed.timeline[0]!;
    fakeApi({
      'GET /circles/a/timeline': { events: [{ id: '1', date: s0.date, phase: 'diagnosis', title: s0.titleZh }, { id: '2', date: '2026-01-01', phase: 'event', title: '別的' }] },
      'GET /circles/b/timeline': { timeline: [] },
      'GET /circles/c/timeline': [],
    });
    const a = await A.api.timeline('a');
    expect(a[0]).toMatchObject({ titleEn: s0.titleEn, detailZh: s0.detailZh });
    expect(a[1]!.titleEn).toBeUndefined();
    expect(await A.api.timeline('b')).toEqual([]);
    expect(await A.api.timeline('c')).toEqual([]);
  });

  it('schedule：陣列或物件都接受；英文介面時藥物說明換成種子檔英文', async () => {
    const med = seed.medications[0]!;
    const item = { id: 'i', time: '09:00', kind: 'med', title: `${med.name} 15mg`, detail: med.purposeZh };
    const srv = fakeApi({ 'GET /circles/c1/schedule': [item, { id: 'j', time: '10:00', kind: 'meal', title: 'm' }] });
    const zh = await A.api.schedule('c1', '2026-04-07');
    expect(zh).toEqual({ date: '2026-04-07', items: [item, expect.objectContaining({ id: 'j' })] });
    expect(srv.calls[0]!.url).toBe('/api/circles/c1/schedule?date=2026-04-07');
    localStorage.setItem('wl-lang', 'en');
    const en = await A.api.schedule('c1', '2026-04-07');
    expect(en.items[0]!.detail).toBe([med.purposeEn, med.notesEn].filter(Boolean).join('. '));
    fakeApi({ 'GET /circles/c1/schedule': { date: 'd', items: [{ id: 'k', time: '1', kind: 'med', title: 'Unknown' }] } });
    expect((await A.api.schedule('c1', 'd')).items[0]!.title).toBe('Unknown');
    fakeApi({ 'GET /circles/c1/schedule': { date: 'd' } });
    expect((await A.api.schedule('c1', 'd')).items).toEqual([]);
  });

  it('寫入類端點的路徑與本文', async () => {
    const srv = fakeApi({
      'POST /medications/m1/doses': {}, 'POST /circles/c1/symptoms': {}, 'POST /circles/c1/wall': {},
      'POST /circles/c1/invites': { code: 'ABC' }, 'PATCH /circles/c1/members/u2': {},
    });
    await A.api.logDose('m1', { scheduledAt: 't', status: 'taken' });
    await A.api.logSymptom('c1', { kind: 'mood', severity: 1 });
    await A.api.postWall('c1', { body: 'b', kind: 'cheer', deliverOn: null });
    expect(await A.api.invite('c1', 'family')).toEqual({ code: 'ABC' });
    await A.api.setScopes('c1', 'u2', ['wall']);
    expect(srv.calls.map((c) => [c.method, c.url, c.body])).toEqual([
      ['POST', '/api/medications/m1/doses', { scheduledAt: 't', status: 'taken' }],
      ['POST', '/api/circles/c1/symptoms', { kind: 'mood', severity: 1 }],
      ['POST', '/api/circles/c1/wall', { body: 'b', kind: 'cheer', deliverOn: null }],
      ['POST', '/api/circles/c1/invites', { role: 'family' }],
      ['PATCH', '/api/circles/c1/members/u2', { scopes: ['wall'] }],
    ]);
  });

  it('讀取類端點會拆掉外層鍵；成員補上權限', async () => {
    fakeApi({
      'GET /circles/c1/symptoms': { symptoms: [{ id: 's' }] },
      'GET /circles/c1/wall': { posts: [{ id: 'p' }] },
      'GET /circles/c1/labs': { labs: [{ wbc: 1 }] },
      'GET /circles/c1/members': { members: [{ user_id: 'u', role: 'doctor', scopes: null }] },
    });
    expect(await A.api.symptoms('c1')).toEqual([{ id: 's' }]);
    expect(await A.api.wall('c1')).toEqual([{ id: 'p' }]);
    expect(await A.api.labs('c1')).toEqual([{ wbc: 1 }]);
    expect(await A.api.members('c1')).toEqual([{ userId: 'u', role: 'doctor', scopes: DEFAULT_SCOPES.doctor }]);
  });

  it('偏好：後端的 locale／tone 對應畫面的 lang／aiTone，存回時反向轉換', async () => {
    const srv = fakeApi({
      'GET /me/preferences': { preferences: { locale: 'en', tone: 'direct', theme: 'dark' } },
      'PUT /me/preferences': {},
    });
    expect(await A.api.preferences()).toEqual({ theme: 'dark', lang: 'en', aiTone: 'direct' });
    await A.api.savePreferences({ lang: 'zh-TW', aiTone: 'gentle', fontSize: 'lg' });
    expect(srv.find('PUT', '/me/preferences')[0]!.body).toEqual({ fontSize: 'lg', locale: 'zh-TW', tone: 'gentle' });
    fakeApi({ 'GET /me/preferences': { lang: 'zh-TW', aiTone: 'concise' } });
    expect(await A.api.preferences()).toEqual({ lang: 'zh-TW', aiTone: 'concise' });
    fakeApi({ 'GET /me/preferences': { preferences: null } });
    expect(await A.api.preferences()).toEqual({ lang: undefined, aiTone: undefined });
  });
});

describe('AI 設定', () => {
  it('預設 Workers AI；存取供應商、金鑰與各供應商的模型', () => {
    expect(A.aiSettings()).toEqual({ provider: 'workers-ai', key: '', model: '' });
    A.saveAiSettings('anthropic', 'sk-1', ' claude-x ');
    expect(A.aiSettings()).toEqual({ provider: 'anthropic', key: 'sk-1', model: 'claude-x' });
    expect(A.aiModelFor('openai')).toBe('');
    A.saveAiSettings('anthropic', '', '');
    expect(A.aiSettings()).toEqual({ provider: 'anthropic', key: '', model: '' });
    expect(A.PROVIDERS.every((p) => A.SUGGESTED_MODELS[p].length > 0)).toBe(true);
  });

  it('localStorage 丟錯時用預設值', () => {
    const g = vi.spyOn(localStorage, 'getItem').mockImplementation(() => { throw new Error('x'); });
    const s = vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('x'); });
    expect(A.aiSettings()).toEqual({ provider: 'workers-ai', key: '', model: '' });
    expect(A.aiModelFor('openai')).toBe('');
    expect(A.isDemo()).toBe(false);
    expect(A.demoRole()).toBeNull();
    expect(() => A.saveAiSettings('openai', 'k')).not.toThrow();
    g.mockRestore();
    s.mockRestore();
  });

  it('fetchAiModels：帶供應商與金鑰標頭；失敗時丟供應商的錯誤狀態', async () => {
    const srv = fakeApi({ 'GET /ai/models': { models: [{ id: 'm1' }] } });
    expect(await A.fetchAiModels('openai', 'k')).toEqual([{ id: 'm1' }]);
    expect(srv.calls[0]).toMatchObject({ url: '/api/ai/models?provider=openai', headers: { 'x-wl-provider': 'openai', 'x-wl-key': 'k' } });
    fakeApi({ 'GET /ai/models': () => json(502, { error: { status: 401, message: 'bad key' } }) });
    await expect(A.fetchAiModels('openai', '')).rejects.toMatchObject({ status: 401, code: 'provider', message: 'bad key' });
    fakeApi({ 'GET /ai/models': () => new Response('x', { status: 500, statusText: 'ISE' }) });
    await expect(A.fetchAiModels('workers-ai', '')).rejects.toMatchObject({ status: 500 });
  });
});

describe('streamChat', () => {
  const body = { circleId: 'c1', messages: [{ role: 'user' as const, content: 'hi' }], mode: 'patient' as const, lang: 'zh-TW' as const };

  it('解析 SSE：各家格式、跨 chunk 斷行、[DONE] 結束', async () => {
    const srv = fakeApi({
      'POST /ai/chat': () => sse([
        'data: {"response":"A"}\n',
        'data: {"choices":[{"delta":{"content":"B"}}]}\r\n',
        ': comment\n',
        'data: {"delta":{"text":"C"}}\ndata: "D"\n',
        'data: {"tex',
        't":"E"}\ndata: not-json\ndata: {"other":1}\n',
        'data: [DONE]\n',
        'data: {"text":"never"}\n',
      ]),
    });
    let out = '';
    const r = await A.streamChat(body, (d) => { out += d; });
    expect(r).toEqual({ offline: false });
    expect(out).toBe('ABCDEnot-json');
    expect(srv.calls[0]!.body).toEqual({ circleId: 'c1', messages: body.messages, mode: 'patient' });
    expect(srv.calls[0]!.headers).not.toHaveProperty('x-wl-provider');
  });

  it('純文字串流照原樣輸出；沒有 [DONE] 也會結束', async () => {
    fakeApi({ 'POST /ai/chat': () => sse(['Hel', 'lo'], 'text/plain; charset=utf-8') });
    let out = '';
    expect(await A.streamChat(body, (d) => { out += d; })).toEqual({ offline: false });
    expect(out).toBe('Hello');
    fakeApi({ 'POST /ai/chat': () => sse(['data: {"token":"x"}\n']) });
    out = '';
    await A.streamChat(body, (d) => { out += d; });
    expect(out).toBe('x');
  });

  it('自備金鑰時帶供應商、金鑰與模型標頭；Workers AI 只帶模型', async () => {
    const srv = fakeApi({ 'POST /ai/chat': () => sse(['data: [DONE]\n']) });
    A.saveAiSettings('openai', 'sk', 'gpt-x');
    await A.streamChat(body, () => {});
    expect(srv.calls[0]!.headers).toMatchObject({ 'x-wl-provider': 'openai', 'x-wl-key': 'sk', 'x-wl-model': 'gpt-x' });
    A.saveAiSettings('workers-ai', '', '@cf/m');
    await A.streamChat(body, () => {});
    expect(srv.calls[1]!.headers).toMatchObject({ 'x-wl-model': '@cf/m' });
    expect(srv.calls[1]!.headers).not.toHaveProperty('x-wl-provider');
    A.saveAiSettings('openai', '', 'gpt-x');
    await A.streamChat(body, () => {});
    expect(srv.calls[2]!.headers).not.toHaveProperty('x-wl-model');
  });

  it('一般帳號：錯誤回應丟 ApiError，訊息取自後端；網路錯誤原樣丟出；取消回 offline:false', async () => {
    fakeApi({ 'POST /ai/chat': () => json(429, { error: { message: 'slow down' } }) });
    await expect(A.streamChat(body, () => {})).rejects.toMatchObject({ status: 429, code: 'ai', message: 'slow down' });
    fakeApi({ 'POST /ai/chat': () => new Response('nope', { status: 500, statusText: 'ISE' }) });
    await expect(A.streamChat(body, () => {})).rejects.toMatchObject({ status: 500, message: 'ISE' });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('down'); }));
    await expect(A.streamChat(body, () => {})).rejects.toThrow('down');
    vi.stubGlobal('fetch', vi.fn(async () => { throw Object.assign(new Error('aborted'), { name: 'AbortError' }); }));
    expect(await A.streamChat(body, () => {})).toEqual({ offline: false });
  });

  it('示範模式：後端不在或不是串流時改用離線回覆；之後直接離線', async () => {
    localStorage.setItem('wl-demo-role', 'patient');
    const f = vi.fn(async () => json(200, { not: 'stream' }));
    vi.stubGlobal('fetch', f);
    let out = '';
    expect(await A.streamChat(body, (d) => { out += d; })).toEqual({ offline: true });
    expect(out.length).toBeGreaterThan(0);
    expect(A.isOffline()).toBe(true);
    await A.streamChat(body, () => {});
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('示範模式：網路錯誤改用離線回覆；4xx 仍然丟錯', async () => {
    localStorage.setItem('wl-demo-role', 'patient');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('down'); }));
    expect(await A.streamChat(body, () => {})).toEqual({ offline: true });
    vi.resetModules();
    A = await import('./api');
    fakeApi({ 'POST /ai/chat': () => json(403, {}) });
    await expect(A.streamChat(body, () => {})).rejects.toMatchObject({ status: 403 });
  });
});
