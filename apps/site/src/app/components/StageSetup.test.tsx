// @vitest-environment happy-dom
// 註冊後引導流程的元件測試：Welcome 註冊 → 待辦旗標 → StageOnboarding → 本機儲存與時間軸事件 → 今天頁卡片 → 設定頁。
// fetch 以記憶體中的假後端取代；斷言盡量用結構（value、id、role）而非文案，避免文案修改時誤報。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { Scope } from '@wannalive/care';
import { dict } from '../i18n';
import { SessionContext, type Session } from '../lib/session';
import { loadStage, markStagePending, needsStageOnboarding, saveStageLocal, stagePending } from '../lib/stage';
import Welcome from '../screens/Welcome';
import { StageNextCard, StageOnboarding, StageSettingsCard } from './StageSetup';

// Node 22+ 內建的實驗性 globalThis.localStorage（未指定檔案時為 undefined）會蓋掉 happy-dom 的實作，
// 這裡換成記憶體版的 Storage，讓 lib/stage.ts 與 lib/api.ts 的 localStorage 讀寫照常運作。
class MemoryStorage implements Storage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
}
Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true, writable: true });
// happy-dom 的 Element.animate 在卸載時會丟 AbortError；拿掉後 motion 改用 JS 動畫，不影響測試內容。
delete (Element.prototype as { animate?: unknown }).animate;

const USER = { id: 'u-test', email: 'e2e@example.com', displayName: '測試', role: 'family' as const };
const CIRCLE = 'c-test';

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

interface Call { method: string; url: string; body?: unknown }
/** 假後端：GET /timeline 回傳目前已寫入的事件，POST 追加；failPost 時 POST 回 500。 */
function fakeServer(opts: { failPost?: boolean } = {}) {
  const calls: Call[] = [];
  const events: { id: string; date: string; phase: string; title: string }[] = [];
  const json = (status: number, data: unknown) =>
    new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url, body });
    if (url === '/api/auth/register' && method === 'POST') return json(201, { user: USER });
    if (url === `/api/circles/${CIRCLE}/timeline` && method === 'GET') return json(200, { events });
    if (url === `/api/circles/${CIRCLE}/timeline` && method === 'POST') {
      if (opts.failPost) return json(500, { error: { code: 'boom', message: 'boom' } });
      events.push({ id: `e${events.length}`, ...body });
      return json(201, { ok: true });
    }
    return json(404, { error: { code: 'not_found', message: url } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, events, posts: () => calls.filter((c) => c.method === 'POST' && c.url.endsWith('/timeline')) };
}

function session(over: Partial<Session> = {}): Session {
  const scopes: Scope[] = ['timeline'];
  return {
    user: USER,
    circle: { id: CIRCLE, name: '小盧的照護圈', role: 'family', scopes },
    role: 'family',
    scopes,
    can: (s) => scopes.includes(s),
    refresh: vi.fn(),
    logout: vi.fn(),
    ...over,
  };
}

const wrap = (s: Session, node: ReactNode) => render(<SessionContext.Provider value={s}>{node}</SessionContext.Provider>);

const form = (c: HTMLElement) => c.querySelector('form') as HTMLFormElement;
function fillStage(c: HTMLElement, stage: string, diagnosedOn?: string, transplantOn?: string) {
  fireEvent.click(c.querySelector(`input[name="wl-stage"][value="${stage}"]`)!);
  const [dx, tx] = c.querySelectorAll<HTMLInputElement>('input[type="date"]');
  if (diagnosedOn !== undefined) fireEvent.change(dx, { target: { value: diagnosedOn } });
  if (transplantOn !== undefined) fireEvent.change(tx, { target: { value: transplantOn } });
}

beforeEach(() => {
  localStorage.clear();
  location.hash = '#/today';
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Welcome 註冊', () => {
  it('註冊成功後設下待辦旗標，路由判斷改為顯示階段引導', async () => {
    const srv = fakeServer();
    const onAuthed = vi.fn();
    const { container } = render(<Welcome onAuthed={onAuthed} />);
    fireEvent.click(screen.getByRole('radio', { name: dict['zh-TW'].registerTab }));
    fireEvent.change(container.querySelector('input[autocomplete="nickname"]')!, { target: { value: '測試' } });
    fireEvent.change(container.querySelector('input[type="email"]')!, { target: { value: USER.email } });
    fireEvent.change(container.querySelector('input[type="password"]')!, { target: { value: 'password123' } });
    fireEvent.submit(container.querySelector('form')!);

    await waitFor(() => expect(onAuthed).toHaveBeenCalled());
    expect(srv.calls.find((c) => c.url === '/api/auth/register')?.body).toMatchObject({ email: USER.email, locale: 'zh-TW' });
    expect(stagePending()).toBe(true);
    expect(needsStageOnboarding({ demo: false, pending: stagePending(), seg: 'today' })).toBe(true);
  });
});

describe('StageOnboarding', () => {
  it('選維持治療＋確診日＋移植日：存到本機、寫三筆時間軸事件、清旗標並回到今天', async () => {
    const srv = fakeServer();
    markStagePending();
    const s = session();
    const { container } = wrap(s, <StageOnboarding />);
    fillStage(container, 'maintenance', '2025-08-27', '2026-03-11');
    fireEvent.submit(form(container));

    await waitFor(() => expect(location.hash).toBe('#/today'));
    await waitFor(() => expect(s.refresh).toHaveBeenCalled());
    expect(loadStage(USER.id)).toMatchObject({ stage: 'maintenance', diagnosedOn: '2025-08-27', transplantOn: '2026-03-11' });
    expect(stagePending()).toBe(false);
    expect(srv.posts().map((c) => c.body)).toEqual([
      { date: '2025-08-27', phase: 'diagnosis', title: expect.any(String) },
      { date: '2026-03-11', phase: 'transplant', title: expect.any(String) },
      { date: todayISO(), phase: 'maintenance', title: expect.any(String) },
    ]);
  });

  it('只填確診日也可以：沒有移植事件', async () => {
    const srv = fakeServer();
    const s = session();
    const { container } = wrap(s, <StageOnboarding />);
    fillStage(container, 'induction', '2026-11-20');
    fireEvent.submit(form(container));
    await waitFor(() => expect(s.refresh).toHaveBeenCalled());
    expect(loadStage(USER.id)).toMatchObject({ stage: 'induction', diagnosedOn: '2026-11-20' });
    expect(loadStage(USER.id)?.transplantOn).toBeUndefined();
    expect(srv.posts().map((c) => (c.body as { phase: string }).phase)).toEqual(['diagnosis', 'induction']);
  });

  it('按「跳過」：不存階段、不打任何 API，清旗標並回到今天', async () => {
    const srv = fakeServer();
    markStagePending();
    location.hash = '#/journey';
    const s = session();
    const { container } = wrap(s, <StageOnboarding />);
    fillStage(container, 'maintenance', '2025-08-27');
    const skip = container.querySelector<HTMLButtonElement>('form button[type="button"]')!;
    fireEvent.click(skip);
    expect(location.hash).toBe('#/today');
    expect(s.refresh).toHaveBeenCalled();
    expect(stagePending()).toBe(false);
    expect(loadStage(USER.id)).toBeNull();
    expect(srv.calls).toHaveLength(0);
  });

  it('時間軸 POST 失敗：本機仍存好，引導照樣結束', async () => {
    const srv = fakeServer({ failPost: true });
    markStagePending();
    const s = session();
    const { container } = wrap(s, <StageOnboarding />);
    fillStage(container, 'maintenance', '2025-08-27', '2026-03-11');
    fireEvent.submit(form(container));
    await waitFor(() => expect(s.refresh).toHaveBeenCalled());
    expect(srv.posts().length).toBeGreaterThan(0);
    expect(loadStage(USER.id)?.stage).toBe('maintenance');
    expect(stagePending()).toBe(false);
  });

  it('沒有照護圈或沒有時間軸權限：只存本機，不打時間軸 API', async () => {
    for (const s of [session({ circle: null }), session({ can: () => false })]) {
      localStorage.clear();
      const srv = fakeServer();
      const { container, unmount } = wrap(s, <StageOnboarding />);
      fillStage(container, 'newly', '2026-12-01');
      fireEvent.submit(form(container));
      await waitFor(() => expect(s.refresh).toHaveBeenCalled());
      expect(loadStage(USER.id)?.stage).toBe('newly');
      expect(srv.calls).toHaveLength(0);
      unmount();
      vi.unstubAllGlobals();
    }
  });
});

describe('StageSettingsCard', () => {
  it('帶出已存的階段；同樣內容再存一次不產生重複事件', async () => {
    const srv = fakeServer();
    // 第一次：引導流程
    const s = session();
    const first = wrap(s, <StageOnboarding />);
    fillStage(first.container, 'maintenance', '2025-08-27', '2026-03-11');
    fireEvent.submit(form(first.container));
    await waitFor(() => expect(s.refresh).toHaveBeenCalled());
    expect(srv.posts()).toHaveLength(3);
    first.unmount();

    // 第二次：設定頁，欄位應預先帶入
    const { container } = wrap(session(), <StageSettingsCard />);
    expect(container.querySelector<HTMLInputElement>('input[value="maintenance"]')!.checked).toBe(true);
    const [dx, tx] = container.querySelectorAll<HTMLInputElement>('input[type="date"]');
    expect(dx.value).toBe('2025-08-27');
    expect(tx.value).toBe('2026-03-11');
    fireEvent.submit(form(container));
    await screen.findByRole('status');
    expect(srv.posts()).toHaveLength(3);
    expect(srv.events).toHaveLength(3);
  });

  it('設定頁 POST 失敗時顯示錯誤提示，但本機已更新', async () => {
    fakeServer({ failPost: true });
    const { container } = wrap(session(), <StageSettingsCard />);
    fillStage(container, 'posttransplant', '2026-01-05', '2026-09-01');
    fireEvent.submit(form(container));
    await screen.findByRole('alert');
    expect(loadStage(USER.id)?.stage).toBe('posttransplant');
  });

  it('示範模式不顯示', () => {
    localStorage.setItem('wl-demo-role', 'family');
    const { container } = wrap(session(), <StageSettingsCard />);
    expect(container.innerHTML).toBe('');
  });
});

describe('StageNextCard（今天頁）', () => {
  it('還沒設定階段：顯示前往設定的按鈕', () => {
    const { container } = wrap(session(), <StageNextCard />);
    expect(container.querySelector('#stage-next-h')).not.toBeNull();
    expect(container.querySelector('a[href="#/settings"]')).not.toBeNull();
    expect(container.querySelector('ul')).toBeNull();
  });

  it('已設定維持治療：顯示「接下來可能會發生什麼」清單與對應頁面連結', () => {
    saveStageLocal(USER.id, { stage: 'maintenance', diagnosedOn: '2025-08-27', transplantOn: '2026-03-11', savedAt: '' });
    const { container } = wrap(session(), <StageNextCard />);
    const card = container.querySelector('section, div')! as HTMLElement;
    expect(within(card).getAllByRole('listitem').length).toBeGreaterThan(0);
    const links = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(expect.arrayContaining(['#/meds', '#/labs', '#/finance', '#/settings']));
  });

  it('示範模式不顯示', () => {
    localStorage.setItem('wl-demo-role', 'family');
    saveStageLocal(USER.id, { stage: 'maintenance', savedAt: '' });
    const { container } = wrap(session(), <StageNextCard />);
    expect(container.innerHTML).toBe('');
  });
});

describe('本機儲存', () => {
  it('saveStageLocal／loadStage 來回一致；每個帳號分開；壞資料回 null', () => {
    const info = { stage: 'maintenance' as const, diagnosedOn: '2025-08-27', transplantOn: '2026-03-11', savedAt: '2026-12-10T00:00:00Z' };
    saveStageLocal(USER.id, info);
    expect(loadStage(USER.id)).toEqual(info);
    expect(localStorage.getItem(`wl-stage:${USER.id}`)).not.toBeNull();
    expect(loadStage('someone-else')).toBeNull();
    localStorage.setItem('wl-stage:bad', '{"stage":"nope"}');
    expect(loadStage('bad')).toBeNull();
    localStorage.setItem('wl-stage:broken', '{');
    expect(loadStage('broken')).toBeNull();
  });
});

