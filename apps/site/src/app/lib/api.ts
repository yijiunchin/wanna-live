// 依 CONTRACT.md 的型別化 API client。
// 示範模式下，/api 連不上或回 404／5xx 時，改由瀏覽器內的離線資料（xiaolu.json）回應，確保展示不中斷。
import { DEFAULT_SCOPES, seed, type Role, type Scope } from '@wannalive/care';
import { offlineHandle, offlineChat } from './offline';
import type { Reminder } from './reminders';

export type Locale = 'zh-TW' | 'en';

export interface User { id: string; email: string; displayName: string; role: Role; locale?: Locale }
export interface CircleRef { id: string; name: string; role: Role; scopes: Scope[] }
export interface Me { user: User; circles: CircleRef[] }

export interface TimelineEvent {
  id: string; date: string; phase: string;
  title: string; detail?: string;
  titleZh?: string; titleEn?: string; detailZh?: string; detailEn?: string;
}
export type ScheduleKind = 'med' | 'meal' | 'appointment';
export interface ScheduleItem {
  id: string; time: string; kind: ScheduleKind; title: string; detail?: string;
  medicationId?: string; scheduledAt?: string; status?: 'taken' | 'missed' | 'skipped' | null;
}
export interface Schedule { date: string; items: ScheduleItem[] }
export interface SymptomLog { id: string; loggedAt: string; kind: string; severity: number; note?: string }
export type WallKind = 'cheer' | 'diary' | 'milestone';
export interface WallPost {
  id: string; authorUserId: string; authorName?: string; authorRole?: Role;
  body: string; kind: WallKind; deliverOn?: string | null; createdAt: string;
}
export interface Member { userId: string; displayName: string; role: Role; scopes: Scope[]; relation?: string }
export interface LabPoint { date?: string; dayOffset?: number; wbc: number; hb: number; plt: number }
export interface Overview {
  patient: { alias: string; aliasEn?: string; diagnosis?: string; status?: string; diagnosedOn?: string };
  today: { meds: ScheduleItem[]; meals: ScheduleItem[]; appointments: ScheduleItem[] };
  latestLabs?: LabPoint | null;
  moodTrend: { date: string; severity: number }[];
  wallHighlights: WallPost[];
  nudges: { kind: string; text: string }[];
}
export interface Preferences {
  lang?: Locale; theme?: 'light' | 'dark' | 'system'; fontSize?: 'sm' | 'md' | 'lg' | 'xl';
  diet?: { likes: string[]; dislikes: string[]; vegetarian: boolean };
  wakeTime?: string; sleepTime?: string; aiTone?: 'gentle' | 'direct' | 'concise';
  notifications?: boolean; aiProvider?: string;
}
export interface ChatMessage { role: 'user' | 'assistant'; content: string }

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

// ---- 示範模式與離線狀態 ----
const DEMO_KEY = 'wl-demo-role';
let offline = false;
const listeners = new Set<(v: boolean) => void>();

export const isDemo = () => { try { return !!localStorage.getItem(DEMO_KEY); } catch { return false; } };
export const demoRole = (): Role | null => { try { return localStorage.getItem(DEMO_KEY) as Role | null; } catch { return null; } };
export const isOffline = () => offline;
export function onOfflineChange(fn: (v: boolean) => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
function setOffline(v: boolean) { if (offline !== v) { offline = v; listeners.forEach((f) => f(v)); } }

// ---- 正規化：後端可能回 snake_case 或 camelCase ----
const camel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
export function normalize<T>(v: unknown): T {
  if (Array.isArray(v)) return v.map((x) => normalize(x)) as T;
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v)) out[camel(k)] = normalize(val);
    return out as T;
  }
  return v as T;
}

async function request<T>(method: string, path: string, body?: unknown, demoOverride?: boolean): Promise<T> {
  const demo = demoOverride ?? isDemo();
  if (demo && offline) return normalize<T>(await offlineHandle(method, path, body));
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    if (demo) { setOffline(true); return normalize<T>(await offlineHandle(method, path, body)); }
    throw new ApiError(0, 'network', String(e));
  }
  const ct = res.headers.get('content-type') ?? '';
  // 靜態主機（沒有 Worker）可能對 /api 回 HTML，也視為後端不存在。
  const looksMissing = res.status === 404 && !ct.includes('json');
  if (demo && (looksMissing || res.status >= 500 || (res.ok && !ct.includes('json') && res.status !== 204))) {
    setOffline(true);
    return normalize<T>(await offlineHandle(method, path, body));
  }
  if (res.status === 204) return undefined as T;
  const data: unknown = ct.includes('json') ? await res.json() : await res.text();
  if (!res.ok) {
    if (demo && res.status === 404) { setOffline(true); return normalize<T>(await offlineHandle(method, path, body)); }
    const err = (data as { error?: { code?: string; message?: string } })?.error;
    // 登入已失效（例如在別的視窗登出）：通知 App 回到登入頁。登入、註冊本身的 401 不算。
    if (res.status === 401 && !path.startsWith('/auth/') && path !== '/me') window.dispatchEvent(new CustomEvent('wl-unauthorized'));
    throw new ApiError(res.status, err?.code ?? 'http', err?.message ?? res.statusText);
  }
  return normalize<T>(data);
}

const unwrap = <T>(key: string) => (d: unknown): T =>
  (d && typeof d === 'object' && !Array.isArray(d) && key in (d as object) ? (d as Record<string, unknown>)[key] : d) as T;

// ---- 端點 ----
export const api = {
  register: (b: { email: string; password: string; displayName: string; role: Role; locale: Locale }) =>
    request<{ user: User }>('POST', '/auth/register', b, false),
  login: (b: { email: string; password: string }) => request<{ user: User }>('POST', '/auth/login', b, false),
  async logout() {
    try { if (!offline) await request('POST', '/auth/logout'); } catch {}
    try { localStorage.removeItem(DEMO_KEY); } catch {}
    setOffline(false);
  },
  async me(): Promise<Me> {
    const d = await request<Me>('GET', '/auth/me');
    return { user: d.user, circles: (d.circles ?? []).map((c) => ({ ...c, scopes: parseScopes(c.scopes, c.role) })) };
  },
  async demoLogin(role: Role) {
    try { localStorage.setItem(DEMO_KEY, role); } catch {}
    setOffline(false);
    return request<{ user: User }>('POST', '/demo/login', { role }, true);
  },
  overview: (cid: string) => request<RawOverview>('GET', `/circles/${cid}/overview`).then(adaptOverview),
  timeline: (cid: string) => request<unknown>('GET', `/circles/${cid}/timeline`).then(unwrap<TimelineEvent[]>('events')).then(unwrap<TimelineEvent[]>('timeline'))
    .then((evs) => evs.map(withSeedTimelineEn)),
  addTimelineEvent: (cid: string, b: { date: string; phase: string; title: string; detail?: string }) =>
    request<unknown>('POST', `/circles/${cid}/timeline`, b),
  schedule: (cid: string, date: string) =>
    request<unknown>('GET', `/circles/${cid}/schedule?date=${date}`).then((d) => {
      const sc = Array.isArray(d) ? { date, items: d as ScheduleItem[] } : (d as Schedule);
      return { ...sc, items: (sc.items ?? []).map(withSeedMedEn) };
    }),
  logDose: (medId: string, b: { scheduledAt: string; status: 'taken' | 'missed' | 'skipped' }) =>
    request<unknown>('POST', `/medications/${medId}/doses`, b),
  symptoms: (cid: string) => request<unknown>('GET', `/circles/${cid}/symptoms`).then(unwrap<SymptomLog[]>('symptoms')),
  logSymptom: (cid: string, b: { kind: string; severity: number; note?: string }) =>
    request<unknown>('POST', `/circles/${cid}/symptoms`, b),
  wall: (cid: string) => request<unknown>('GET', `/circles/${cid}/wall`).then(unwrap<WallPost[]>('posts')),
  postWall: (cid: string, b: { body: string; kind: WallKind; deliverOn?: string | null }) =>
    request<unknown>('POST', `/circles/${cid}/wall`, b),
  members: (cid: string) =>
    request<unknown>('GET', `/circles/${cid}/members`).then(unwrap<Member[]>('members'))
      .then((ms) => ms.map((m) => ({ ...m, scopes: parseScopes(m.scopes, m.role) }))),
  invite: (cid: string, role: Role) => request<{ code: string }>('POST', `/circles/${cid}/invites`, { role }),
  acceptInvite: (code: string, relation?: string) =>
    request<unknown>('POST', `/invites/${encodeURIComponent(code)}/accept`, relation?.trim() ? { relation: relation.trim() } : undefined),
  setScopes: (cid: string, userId: string, scopes: Scope[]) =>
    request<unknown>('PATCH', `/circles/${cid}/members/${userId}`, { scopes }),
  // 後端欄位：locale、tone（見 apps/api/src/lib/preferences.ts）；畫面用 lang、aiTone。
  preferences: () => request<unknown>('GET', '/me/preferences').then((d) => {
    const raw = (unwrap<Record<string, unknown>>('preferences')(d) ?? {}) as Preferences & { locale?: Locale; tone?: Preferences['aiTone'] };
    const { locale, tone, ...rest } = raw;
    return { ...rest, lang: raw.lang ?? locale, aiTone: raw.aiTone ?? tone } as Preferences;
  }),
  savePreferences: (p: Preferences) => {
    const { lang, aiTone, ...rest } = p;
    return request<unknown>('PUT', '/me/preferences', { ...rest, locale: lang, tone: aiTone });
  },
  labs: (cid: string) => request<unknown>('GET', `/circles/${cid}/labs`).then(unwrap<LabPoint[]>('labs')),
  reminders: () => request<unknown>('GET', '/me/reminders').then((d) => { const v = unwrap<unknown>('reminders')(d); return Array.isArray(v) ? (v as Reminder[]) : []; }),
};

// 後端的示範資料只有中文；英文介面時，用種子檔（xiaolu.json）裡的英文對照補上，避免中文混進英文畫面。
const curLang = () => { try { return localStorage.getItem('wl-lang') === 'en' ? 'en' : 'zh-TW'; } catch { return 'zh-TW'; } };
function withSeedTimelineEn(e: TimelineEvent): TimelineEvent {
  const m = seed.timeline.find((x) => x.date === e.date && x.titleZh === e.title);
  return m ? { ...e, titleZh: m.titleZh, titleEn: m.titleEn, detailZh: m.detailZh, detailEn: m.detailEn } : e;
}
function withSeedMedEn(i: ScheduleItem): ScheduleItem {
  if (i.kind !== 'med' || curLang() !== 'en') return i;
  const m = seed.medications.find((x) => i.title.startsWith(x.name) && i.detail?.startsWith(x.purposeZh));
  return m ? { ...i, detail: [m.purposeEn, m.notesEn].filter(Boolean).join('. ') } : i;
}

// 後端 overview 的實際形狀（apps/api/src/routes/circles.ts）與畫面用的 Overview 不同，在這裡轉換。
interface RawOverview {
  patient?: { id?: string; displayName?: string; alias?: string; aliasEn?: string; diagnosedOn?: string | null; phase?: string | null; diagnosis?: string; status?: string } | null;
  today?: { meds?: ScheduleItem[]; meals?: ScheduleItem[]; appointments?: (ScheduleItem | { id: string; date: string; time?: string; dept?: string; note?: string })[] };
  latestLabs?: LabPoint | null;
  moodTrend?: { date?: string; loggedAt?: string; severity: number | null }[];
  wallHighlights?: WallPost[];
  nudges?: { kind?: string; key?: string; text?: string; zh?: string; en?: string }[];
}
const stripDemo = (n: string) => n.replace(/（示範）$/, '').replace(/ \(demo\)$/i, '');
function adaptOverview(o: RawOverview): Overview {
  const lang = (() => { try { return localStorage.getItem('wl-lang') === 'en' ? 'en' : 'zh-TW'; } catch { return 'zh-TW'; } })();
  const name = o.patient?.displayName ? stripDemo(o.patient.displayName) : undefined;
  const demo = o.patient?.id === 'demo-patient';
  return {
    patient: {
      alias: o.patient?.alias ?? name ?? '',
      aliasEn: o.patient?.aliasEn ?? (demo ? 'Lu' : name),
      diagnosedOn: o.patient?.diagnosedOn ?? undefined,
      diagnosis: o.patient?.diagnosis ?? (demo ? 'Ph+ ALL' : undefined),
      // status 為階段代碼（maintenance 等），由畫面翻譯。
      status: o.patient?.status ?? o.patient?.phase ?? undefined,
    },
    today: {
      meds: (o.today?.meds ?? []).map(withSeedMedEn),
      meals: o.today?.meals ?? [],
      appointments: (o.today?.appointments ?? []).map((a) => ('kind' in a ? a : {
        id: a.id, time: a.time ?? '09:00', kind: 'appointment' as const,
        title: [a.date, a.dept].filter(Boolean).join(' '), detail: a.note,
      })),
    },
    latestLabs: o.latestLabs ?? null,
    moodTrend: (o.moodTrend ?? []).filter((p) => p.severity != null).map((p) => ({ date: p.date ?? p.loggedAt ?? '', severity: p.severity as number })),
    wallHighlights: o.wallHighlights ?? [],
    nudges: (o.nudges ?? []).map((n) => ({ kind: n.kind ?? n.key ?? 'nudge', text: n.text ?? (lang === 'en' ? n.en : n.zh) ?? '' })),
  };
}

function parseScopes(s: unknown, role: Role): Scope[] {
  if (Array.isArray(s)) return s as Scope[];
  if (typeof s === 'string') { try { return JSON.parse(s) as Scope[]; } catch {} }
  return DEFAULT_SCOPES[role] ?? [];
}

// ---- AI 串流 ----
export type Provider = 'workers-ai' | 'openrouter' | 'anthropic' | 'openai' | 'gemini';
export const PROVIDERS: Provider[] = ['workers-ai', 'openrouter', 'anthropic', 'openai', 'gemini'];
/** 各供應商建議的模型（使用者也可以按「載入可用模型」拿到自己帳號實際能用的清單，或自行輸入）。 */
export const SUGGESTED_MODELS: Record<Provider, string[]> = {
  'workers-ai': ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/mistralai/mistral-small-3.1-24b-instruct'],
  openrouter: ['openrouter/auto', 'anthropic/claude-haiku-5-5', 'anthropic/claude-sonnet-5-5', 'google/gemini-2.5-flash', 'openai/gpt-4o-mini'],
  anthropic: ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'],
  openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
  gemini: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
};
const modelKey = (p: Provider) => `wl-ai-model:${p}`;
export function aiModelFor(p: Provider): string { try { return localStorage.getItem(modelKey(p)) ?? ''; } catch { return ''; } }
export function aiSettings(): { provider: Provider; key: string; model: string } {
  try {
    const provider = (localStorage.getItem('wl-ai-provider') as Provider) || 'workers-ai';
    return { provider, key: localStorage.getItem('wl-ai-key') ?? '', model: aiModelFor(provider) };
  } catch { return { provider: 'workers-ai', key: '', model: '' }; }
}
export function saveAiSettings(provider: Provider, key: string, model = '') {
  try {
    localStorage.setItem('wl-ai-provider', provider);
    if (key) localStorage.setItem('wl-ai-key', key); else localStorage.removeItem('wl-ai-key');
    if (model.trim()) localStorage.setItem(modelKey(provider), model.trim()); else localStorage.removeItem(modelKey(provider));
  } catch {}
}
export interface ModelInfo { id: string; name?: string }
/** 用目前填的金鑰向後端要可用模型清單；同時當作「測試連線」。 */
export async function fetchAiModels(provider: Provider, key: string): Promise<ModelInfo[]> {
  const headers: Record<string, string> = { 'X-WL-Provider': provider };
  if (key) headers['X-WL-Key'] = key;
  const res = await fetch(`/api/ai/models?provider=${provider}`, { credentials: 'same-origin', headers });
  const j = (await res.json().catch(() => ({}))) as { models?: ModelInfo[]; error?: { status?: number; message?: string } };
  if (!res.ok || !j.models) throw new ApiError(j.error?.status ?? res.status, 'provider', j.error?.message ?? res.statusText);
  return j.models;
}

/** 從 SSE 的單一 data 行抽出文字，相容 Workers AI、OpenAI 與自訂格式。 */
function extractDelta(data: string): string {
  try {
    const j = JSON.parse(data) as Record<string, unknown>;
    if (typeof j === 'string') return j;
    for (const k of ['delta', 'text', 'response', 'content', 'token']) if (typeof j[k] === 'string') return j[k] as string;
    const ch = (j.choices as { delta?: { content?: string } }[] | undefined)?.[0]?.delta?.content;
    if (typeof ch === 'string') return ch;
    const d = j.delta as { text?: string } | undefined;
    if (d && typeof d.text === 'string') return d.text;
    return '';
  } catch { return data; }
}

export interface ChatStreamResult { offline: boolean }

export async function streamChat(
  b: { circleId: string; messages: ChatMessage[]; mode: 'patient' | 'assist-manager'; lang: Locale },
  onDelta: (text: string) => void,
  signal?: AbortSignal,
): Promise<ChatStreamResult> {
  const runOffline = async () => { setOffline(true); await offlineChat(b, onDelta, signal); return { offline: true }; };
  if (isDemo() && offline) return runOffline();
  const { provider, key, model } = aiSettings();
  const headers: Record<string, string> = { 'content-type': 'application/json', accept: 'text/event-stream' };
  if (provider !== 'workers-ai' && key) { headers['X-WL-Provider'] = provider; headers['X-WL-Key'] = key; }
  if (model && (provider === 'workers-ai' || key)) headers['X-WL-Model'] = model;
  let res: Response;
  try {
    res = await fetch('/api/ai/chat', {
      method: 'POST', credentials: 'same-origin', headers, signal,
      body: JSON.stringify({ circleId: b.circleId, messages: b.messages, mode: b.mode }),
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') return { offline: false };
    if (isDemo()) return runOffline();
    throw e;
  }
  const ct = res.headers.get('content-type') ?? '';
  if (!res.ok || !res.body || !(ct.includes('event-stream') || ct.includes('text/plain'))) {
    if (isDemo() && (res.status === 404 || res.status >= 500 || res.ok)) return runOffline();
    let msg = res.statusText;
    try { msg = ((await res.json()) as { error?: { message?: string } }).error?.message ?? msg; } catch {}
    throw new ApiError(res.status, 'ai', msg);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  const isSse = ct.includes('event-stream');
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = dec.decode(value, { stream: true });
    if (!isSse) { onDelta(chunk); continue; }
    buf += chunk;
    for (let idx = buf.indexOf('\n'); idx >= 0; idx = buf.indexOf('\n')) {
      const line = buf.slice(0, idx).replace(/\r$/, '');
      buf = buf.slice(idx + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trimStart();
      if (data === '[DONE]') return { offline: false };
      const d = extractDelta(data);
      if (d) onDelta(d);
    }
  }
  return { offline: false };
}
