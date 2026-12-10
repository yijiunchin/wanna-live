// @vitest-environment happy-dom
// 共用元件：ui.tsx（Sheet、Switch、Segmented、ErrorNote、AiBadge…）、HeaderControls、ReferenceBadge、AiProvider 設定。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import type { Role } from '@wannalive/care';
import { dict } from '../i18n';
import { fakeApi, i18nValue, installDom, json, renderScreen } from '../test-utils/screens';
import { I18nContext } from '../i18n';
import { AiBadge, Card, ErrorNote, Loading, Logo, Page, PageHeader, RoleAvatar, Segmented, Sheet, Switch } from './ui';
import HeaderControls, { setThemeEverywhere } from './HeaderControls';
import ReferenceBadge from './ReferenceBadge';
import AiProviderSettings from './AiProvider';

installDom();

const DOCTOR: Role = 'doctor';

function Seg() {
  const [v, setV] = useState<'a' | 'b'>('a');
  return <Segmented value={v} onChange={setV} label="seg" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} />;
}

beforeEach(() => {
  localStorage.clear();
  location.hash = '#/today';
  delete document.documentElement.dataset.theme;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('ui', () => {
  it('Logo 每個實例有自己的漸層 id；RoleAvatar 依角色上色', () => {
    const { container } = render(<><Logo /><Logo size={20} /><RoleAvatar role={DOCTOR} size={30} /></>);
    const ids = [...container.querySelectorAll('linearGradient')].map((g) => g.id);
    expect(new Set(ids).size).toBe(2);
    const av = container.querySelector<HTMLElement>('.wl-avatar')!;
    expect(av.style.width).toBe('30px');
  });

  it('Page、PageHeader、Card：標題、引言、眉標、動作與文件連結', () => {
    const { container } = render(
      <Page className="x">
        <PageHeader title="T" lead="L" eyebrow="E" action={<button type="button">A</button>} />
        <Card as="article" tone="red" aria-labelledby="h"><h2 id="h">C</h2></Card>
        <Card><p>plain</p></Card>
      </Page>,
    );
    expect(container.querySelector('.wl-page.x')).not.toBeNull();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('T');
    expect(container.querySelector('.wl-lead')!.textContent).toBe('L');
    expect(container.querySelector('.wl-eyebrow')!.textContent).toBe('E');
    expect(container.querySelector('a.wl-doc-link')!.getAttribute('href')).toBe('/docs/user/quick-start/');
    const art = container.querySelector<HTMLElement>('article.wl-card')!;
    expect(art.getAttribute('aria-labelledby')).toBe('h');
    expect(art.style.getPropertyValue('--tone')).toBe('red');
  });

  it('Sheet：開啟時聚焦對話框，Esc、背景、關閉鈕都會關；點內容不會關', async () => {
    const onClose = vi.fn();
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    const { rerender } = render(<Sheet open onClose={onClose} title="S" tone="blue"><p>body</p></Sheet>);
    const dlg = screen.getByRole('dialog', { name: 'S' });
    expect(document.activeElement).toBe(dlg);
    fireEvent.click(screen.getByText('body'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'a' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: dict['zh-TW'].close }));
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.click(dlg.parentElement!);
    expect(onClose).toHaveBeenCalledTimes(3);
    rerender(<Sheet open={false} onClose={onClose} title="S"><p>body</p></Sheet>);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it('Switch 切換、停用；Segmented 選取', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Switch checked={false} onChange={onChange} label="sw" />);
    fireEvent.click(screen.getByRole('switch', { name: 'sw' }));
    expect(onChange).toHaveBeenCalledWith(true);
    rerender(<Switch checked onChange={onChange} label="sw" disabled />);
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
    expect((screen.getByRole('switch') as HTMLButtonElement).disabled).toBe(true);

    render(<Seg />);
    fireEvent.click(screen.getByRole('radio', { name: 'B' }));
    expect(screen.getByRole('radio', { name: 'B' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: 'A' }).getAttribute('aria-checked')).toBe('false');
  });

  it('Loading、ErrorNote（有無重試）、AiBadge（有無離線）', () => {
    const retry = vi.fn();
    const { container, rerender } = render(<><Loading /><ErrorNote onRetry={retry} /><AiBadge offline /></>);
    expect(screen.getByRole('status')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: dict['zh-TW'].retry }));
    expect(retry).toHaveBeenCalled();
    expect(container.querySelector('.wl-ai-offline')).not.toBeNull();
    rerender(<><ErrorNote /><AiBadge /></>);
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.querySelector('.wl-ai-offline')).toBeNull();
  });
});

describe('HeaderControls', () => {
  it('切換語言、主題循環（系統→淺→深→系統）、設定連結與目前頁標示', () => {
    const setLang = vi.fn();
    location.hash = '#/settings';
    const { container } = renderScreen(<HeaderControls showSettings />, { setLang });
    const guide = container.querySelector('a[target="_blank"]')!;
    expect(guide.getAttribute('href')).toBe('/docs/user/quick-start/');
    fireEvent.click(screen.getByRole('button', { name: dict['zh-TW'].langLabel }));
    expect(setLang).toHaveBeenCalledWith('en');
    const themeBtn = () => screen.getByRole('button', { name: new RegExp(dict['zh-TW'].themeLabel) });
    expect(themeBtn().getAttribute('aria-label')).toContain(dict['zh-TW'].themeSystem);
    fireEvent.click(themeBtn());
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(themeBtn().getAttribute('aria-label')).toContain(dict['zh-TW'].themeLight);
    fireEvent.click(themeBtn());
    expect(document.documentElement.dataset.theme).toBe('dark');
    fireEvent.click(themeBtn());
    expect(document.documentElement.dataset.theme).toBeUndefined();
    const settings = container.querySelector('a[href="#/settings"]')!;
    expect(settings.getAttribute('aria-current')).toBe('page');
  });

  it('英文：切回中文、文件連結換英文版；可隱藏使用說明', () => {
    const setLang = vi.fn();
    const { container, rerenderWith } = renderScreen(<HeaderControls />, { lang: 'en', setLang });
    expect(container.querySelector('a[target="_blank"]')!.getAttribute('href')).toBe('/docs/en/user/quick-start/');
    expect(container.querySelector('a[href="#/settings"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: dict.en.langLabel }));
    expect(setLang).toHaveBeenCalledWith('zh-TW');
    rerenderWith(<HeaderControls showGuide={false} />);
    expect(container.querySelector('a[target="_blank"]')).toBeNull();
  });

  it('別處改主題時同步更新', () => {
    renderScreen(<HeaderControls />);
    act(() => setThemeEverywhere('dark'));
    expect(screen.getByRole('button', { name: new RegExp(dict['zh-TW'].themeDark) })).toBeTruthy();
  });
});

describe('ReferenceBadge', () => {
  it('一般帳號顯示中英文；show=false 或示範模式不顯示', () => {
    const { container, rerender } = render(<ReferenceBadge />);
    expect(screen.getByRole('note').textContent).toContain('小盧');
    rerender(<I18nContext.Provider value={i18nValue('en')}><ReferenceBadge /></I18nContext.Provider>);
    expect(screen.getByRole('note').textContent).toContain('Lu’s');
    rerender(<ReferenceBadge show={false} />);
    expect(container.innerHTML).toBe('');
    localStorage.setItem('wl-demo-role', 'patient');
    rerender(<ReferenceBadge />);
    expect(container.innerHTML).toBe('');
  });
});

describe('AiProviderSettings', () => {
  const sel = (c: HTMLElement) => c.querySelector('select')!;
  const modelInput = (c: HTMLElement) => c.querySelector<HTMLInputElement>('input[list]')!;
  const keyInput = (c: HTMLElement) => c.querySelector<HTMLInputElement>('input[type="password"]');
  const zh = dict['zh-TW'];

  it('預設 Workers AI：不需金鑰，datalist 列建議模型；載入模型成功後可點選', async () => {
    const srv = fakeApi({ 'GET /ai/models': { models: [{ id: 'm-a', name: 'Model A' }, { id: 'm-b' }] } });
    const { container } = renderScreen(<AiProviderSettings />);
    expect(sel(container).value).toBe('workers-ai');
    expect(keyInput(container)).toBeNull();
    expect(container.querySelectorAll('datalist option').length).toBeGreaterThan(0);
    expect(container.querySelector('a.wl-ai-help')!.getAttribute('href')).toBe('/docs/user/ai-api-key/');
    fireEvent.click(screen.getByRole('button', { name: zh.aiLoadModels }));
    await screen.findByRole('button', { name: 'm-a', pressed: false });
    expect(srv.calls[0]!.url).toBe('/api/ai/models?provider=workers-ai');
    expect(screen.getByRole('status').className).toContain('wl-ok');
    expect([...container.querySelectorAll('datalist option')].map((o) => o.getAttribute('value'))).toEqual(['m-a', 'm-b']);
    fireEvent.click(container.querySelector<HTMLButtonElement>('.wl-model-chip')!);
    expect(modelInput(container).value).toBe('m-a');
    expect(container.querySelector('.wl-model-chip.on')!.textContent).toBe('m-a');
    expect(screen.getByRole('button', { name: 'm-a', pressed: true })).toBeTruthy();
  });

  it('需要金鑰的供應商沒填金鑰：直接提示，不打 API', () => {
    const srv = fakeApi();
    const { container } = renderScreen(<AiProviderSettings />);
    fireEvent.change(sel(container), { target: { value: 'anthropic' } });
    expect(keyInput(container)).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: zh.aiLoadModels }));
    expect(screen.getByRole('status').textContent).toBe(zh.aiNeedKey);
    expect(srv.calls).toHaveLength(0);
  });

  it('金鑰錯誤（401）顯示 key 提示；網路錯誤顯示 network', async () => {
    fakeApi({ 'GET /ai/models': () => json(401, { error: { status: 401, message: 'bad' } }) });
    const { container } = renderScreen(<AiProviderSettings />, { lang: 'en' });
    expect(container.querySelector('a.wl-ai-help')!.getAttribute('href')).toBe('/docs/en/user/ai-api-key/');
    fireEvent.change(sel(container), { target: { value: 'openai' } });
    fireEvent.change(keyInput(container)!, { target: { value: ' sk-1 ' } });
    fireEvent.click(screen.getByRole('button', { name: dict.en.aiLoadModels }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('401 · key'));
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('down'); }));
    fireEvent.click(screen.getByRole('button', { name: dict.en.aiLoadModels }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('network'));
    expect(screen.getByRole('status').className).toContain('wl-form-err');
  });

  it('伺服器 500 顯示狀態碼；載入中按鈕停用', async () => {
    let release!: () => void;
    fakeApi({ 'GET /ai/models': () => new Promise<Response>((r) => { release = () => r(json(500, {})); }) });
    renderScreen(<AiProviderSettings />);
    fireEvent.click(screen.getByRole('button', { name: zh.aiLoadModels }));
    const busy = await screen.findByRole('button', { name: zh.aiTesting });
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    release();
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('500'));
    expect(screen.getByRole('status').textContent).not.toContain('key');
  });

  it('儲存：Workers AI 不存金鑰；其他供應商存金鑰與模型；按鈕短暫顯示已儲存並回呼', async () => {
    vi.useFakeTimers();
    const onSaved = vi.fn();
    const { container } = renderScreen(<AiProviderSettings onSaved={onSaved} />);
    fireEvent.change(modelInput(container), { target: { value: '@cf/x' } });
    fireEvent.click(screen.getByRole('button', { name: zh.save }));
    expect(localStorage.getItem('wl-ai-provider')).toBe('workers-ai');
    expect(localStorage.getItem('wl-ai-key')).toBeNull();
    expect(localStorage.getItem('wl-ai-model:workers-ai')).toBe('@cf/x');
    expect(onSaved).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: zh.saved })).toBeTruthy();
    act(() => { vi.advanceTimersByTime(2000); });
    expect(screen.getByRole('button', { name: zh.save })).toBeTruthy();

    fireEvent.change(sel(container), { target: { value: 'gemini' } });
    expect(modelInput(container).value).toBe('');
    fireEvent.change(keyInput(container)!, { target: { value: 'g-key ' } });
    fireEvent.change(modelInput(container), { target: { value: 'gemini-2.5-pro' } });
    fireEvent.click(screen.getByRole('button', { name: zh.save }));
    expect(localStorage.getItem('wl-ai-provider')).toBe('gemini');
    expect(localStorage.getItem('wl-ai-key')).toBe('g-key');
    expect(localStorage.getItem('wl-ai-model:gemini')).toBe('gemini-2.5-pro');
  });

  it('從已存的設定帶入；切換供應商時帶入該供應商記住的模型', () => {
    localStorage.setItem('wl-ai-provider', 'openrouter');
    localStorage.setItem('wl-ai-key', 'or-key');
    localStorage.setItem('wl-ai-model:openrouter', 'openrouter/auto');
    localStorage.setItem('wl-ai-model:openai', 'gpt-4o');
    const { container } = renderScreen(<AiProviderSettings />);
    expect(sel(container).value).toBe('openrouter');
    expect(keyInput(container)!.value).toBe('or-key');
    expect(modelInput(container).value).toBe('openrouter/auto');
    fireEvent.change(sel(container), { target: { value: 'openai' } });
    expect(modelInput(container).value).toBe('gpt-4o');
  });
});
