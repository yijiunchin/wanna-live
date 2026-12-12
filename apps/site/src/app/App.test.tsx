// @vitest-environment happy-dom
// App 殼層：開機畫面、登入判斷（/auth/me）、登入失效事件與切回視窗時重新確認、
// 依權限過濾導覽、路由與權限守門、示範模式橫幅與離線提示、病人稱呼替換、語言切換。
// api.ts 有模組層級的離線旗標，每個測試重新載入模組。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Role, Scope } from '@wannalive/care';
import { dict } from './i18n';
import { fakeApi, installDom, json } from './test-utils/screens';

installDom();

const zh = dict['zh-TW'];
const en = dict.en;
type AppT = typeof import('./App').default;
let App: AppT;

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  location.hash = '#/today';
  Element.prototype.scrollIntoView = vi.fn();
  vi.resetModules();
  App = (await import('./App')).default;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const me = (role: Role, scopes: Scope[] | null, circle: { id: string; name: string } | null = { id: 'c1', name: '小美的照護圈' }) => ({
  user: { id: 'u1', email: 'u@x.y', displayName: 'U', role },
  circles: circle ? [{ ...circle, role, scopes: scopes ?? undefined }] : [],
});
const railNav = () => document.querySelector<HTMLElement>('nav.wl-rail')!;
const rail = () => [...railNav().querySelectorAll('a.wl-nav-rail')].map((a) => a.getAttribute('href'));
const go = (hash: string) => act(() => { location.hash = hash; window.dispatchEvent(new HashChangeEvent('hashchange')); });

describe('登入判斷', () => {
  it('先顯示開機畫面；/auth/me 失敗回到歡迎頁', async () => {
    let release!: () => void;
    fakeApi({ 'GET /auth/me': () => new Promise<Response>((r) => { release = () => r(json(401, {})); }) });
    const { container } = render(<App />);
    expect(container.querySelector('.wl-boot')).not.toBeNull();
    release();
    await waitFor(() => expect(container.querySelector('.wl-welcome')).not.toBeNull());
    expect(document.documentElement.style.fontSize).toBe('17px');
  });

  it('登入後顯示殼層；收到 wl-unauthorized 回到歡迎頁並導回今天', async () => {
    fakeApi({ 'GET /auth/me': me('family', ['timeline', 'wall']) });
    location.hash = '#/wall';
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelector('.wl-shell')).not.toBeNull());
    act(() => { window.dispatchEvent(new CustomEvent('wl-unauthorized')); });
    await waitFor(() => expect(container.querySelector('.wl-welcome')).not.toBeNull());
    expect(location.hash).toBe('#/today');
  });

  it('切回視窗時重新確認登入：仍有效就留著，失效就登出；隱藏時不檢查', async () => {
    let ok = true;
    const srv = fakeApi({ 'GET /auth/me': () => (ok ? json(200, me('patient', null)) : json(401, {})) });
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelector('.wl-shell')).not.toBeNull());
    act(() => { window.dispatchEvent(new Event('focus')); });
    await waitFor(() => expect(srv.find('GET', '/auth/me')).toHaveLength(2));
    expect(container.querySelector('.wl-shell')).not.toBeNull();
    const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(srv.find('GET', '/auth/me')).toHaveLength(2);
    vis.mockReturnValue('visible');
    ok = false;
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await waitFor(() => expect(container.querySelector('.wl-welcome')).not.toBeNull());
    vis.mockRestore();
  });

  it('歡迎頁示範登入後重新載入 /auth/me 進入殼層', async () => {
    let authed = false;
    fakeApi({
      'GET /auth/me': () => (authed ? json(200, me('doctor', ['labs'], { id: 'demo-xiaolu', name: '小盧的照護圈' })) : json(401, {})),
      'POST /demo/login': () => { authed = true; return { json: { user: { id: 'demo-doctor' } } }; },
    });
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelector('.wl-welcome')).not.toBeNull());
    fireEvent.click(screen.getByRole('button', { name: `${zh.demoEnter}：${zh.role_doctor}` }));
    await waitFor(() => expect(container.querySelector('.wl-shell')).not.toBeNull());
  });
});

describe('殼層', () => {
  it('依權限過濾導覽；病人看到全部；目前頁面標示（更多底下的頁面標在「更多」）', async () => {
    fakeApi({ 'GET /auth/me': me('friend', ['wall']) });
    location.hash = '#/wall';
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelector('.wl-shell')).not.toBeNull());
    expect(rail()).toEqual(['#/today', '#/ai', '#/circle', '#/more']);
    expect(railNav().querySelector('a[href="#/more"]')!.getAttribute('aria-current')).toBe('page');
    expect(container.querySelectorAll('nav.wl-tabbar a')).toHaveLength(4);
    expect(container.querySelector('.wl-demobar')).toBeNull();
  });

  it('病人（scopes 缺少）：所有導覽；沒有照護圈時只剩今天與更多，頁面顯示加入說明', async () => {
    fakeApi({ 'GET /auth/me': me('patient', null) });
    const r = render(<App />);
    await waitFor(() => expect(r.container.querySelector('.wl-shell')).not.toBeNull());
    expect(rail()).toEqual(['#/today', '#/journey', '#/meds', '#/nutrition', '#/ai', '#/circle', '#/more']);
    r.unmount();
    vi.resetModules();
    App = (await import('./App')).default;
    fakeApi({ 'GET /auth/me': me('family', null, null) });
    location.hash = '#/invite/CODE1';
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelector('.wl-shell')).not.toBeNull());
    expect(rail()).toEqual(['#/today', '#/more']);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(zh.noCircleTitle);
    expect((screen.getByLabelText(zh.acceptPlaceholder) as HTMLInputElement).value).toBe('CODE1');
    go('#/more');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(zh.moreTitle));
    go('#/settings');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(zh.settingsTitle));
  });

  it('真實照護圈把介面文案裡的「小盧／Lu」換成病人稱呼；切換語言同步更新', async () => {
    fakeApi({ 'GET /auth/me': me('family', ['timeline', 'wall']), 'GET /circles/c1/members': [] });
    location.hash = '#/circle';
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelector('.wl-shell')).not.toBeNull());
    expect(container.querySelector('.wl-lead')!.textContent).toBe(zh.circleLead.replace('小盧', '小美'));
    fireEvent.click(within(container.querySelector('.wl-topbar')!).getByRole('button', { name: zh.langLabel }));
    await waitFor(() => expect(document.documentElement.lang).toBe('en'));
    expect(localStorage.getItem('wl-lang')).toBe('en');
    expect(container.querySelector('.wl-lead')!.textContent).toBe(en.circleLead.replace(/\bLu\b/, '小美'));
  });

  it('跳到主要內容：聚焦主區塊', async () => {
    fakeApi({ 'GET /auth/me': me('patient', null) });
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelector('.wl-shell')).not.toBeNull());
    fireEvent.click(screen.getByText(zh.skipToMain));
    expect(document.activeElement?.id).toBe('wl-main');
  });

  it('示範模式：顯示示範橫幅；後端不在時顯示離線提示；退出示範回到歡迎頁', async () => {
    localStorage.setItem('wl-demo-role', 'caregiver');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelector('.wl-shell')).not.toBeNull());
    const bar = container.querySelector<HTMLElement>('.wl-demobar')!;
    expect(bar.textContent).toContain(zh.role_caregiver);
    expect(container.querySelector('.wl-offline')).not.toBeNull();
    fireEvent.click(within(bar).getByRole('button'));
    await waitFor(() => expect(container.querySelector('.wl-welcome')).not.toBeNull());
    expect(localStorage.getItem('wl-demo-role')).toBeNull();
  });

  it('剛註冊（有待辦旗標）先顯示治療階段引導；設定頁不擋', async () => {
    localStorage.setItem('wl-stage-pending', '1');
    fakeApi({ 'GET /auth/me': me('patient', null) });
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelector('.wl-shell')).not.toBeNull());
    expect(container.querySelector('input[name="wl-stage"]')).not.toBeNull();
    go('#/settings');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(zh.settingsTitle));
  });
});

describe('路由', () => {
  const pages: [string, string][] = [
    ['#/journey', '.wl-journey, .wl-loading, .wl-error'],
    ['#/meds', '.wl-feature'],
    ['#/nutrition', '.wl-feature'],
    ['#/permissions', '.wl-perm, .wl-loading, .wl-error'],
    ['#/data', '.wl-transfer'],
    ['#/handoff', '.wl-handoff, .wl-error'],
    ['#/history', '.wl-history'],
    ['#/labs', '.wl-feature'],
    ['#/allergy', '.wl-feature'],
    ['#/finance', '.wl-feature'],
    ['#/wall', '.wl-wall'],
    ['#/ai', '.wl-chat'],
    ['#/circle', '.wl-circle'],
    ['#/invite/ABCD', '.wl-accept.hl'],
    ['#/more', '.wl-more'],
    ['#/settings', '.wl-settings'],
    ['#/nowhere', '.wl-today'],
  ];

  it('病人可以進每一頁', async () => {
    fakeApi({ 'GET /auth/me': me('patient', null) });
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelector('.wl-shell')).not.toBeNull());
    for (const [hash, sel] of pages) {
      go(hash);
      await waitFor(() => expect(container.querySelector(`#wl-main ${sel.split(', ').join(', #wl-main ')}`), hash).not.toBeNull());
    }
  });

  it('沒有權限的頁面顯示 NoAccess', async () => {
    fakeApi({ 'GET /auth/me': me('friend', ['wall']) });
    const { container } = render(<App />);
    await waitFor(() => expect(container.querySelector('.wl-shell')).not.toBeNull());
    for (const hash of ['#/journey', '#/meds', '#/nutrition', '#/history', '#/labs', '#/allergy', '#/finance']) {
      go(hash);
      await waitFor(() => expect(container.querySelector('#wl-main .wl-noaccess'), hash).not.toBeNull());
      expect(container.querySelector('.wl-noaccess p')!.textContent).toBe(zh.noAccess.replace('小盧', '小美'));
    }
  });
});
