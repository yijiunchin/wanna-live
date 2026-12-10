// @vitest-environment happy-dom
// 歡迎頁：一鍵示範登入、Email 登入與註冊、各種失敗訊息。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { ROLES } from '@wannalive/care';
import { dict } from '../i18n';
import { stagePending } from '../lib/stage';
import { fakeApi, installDom, json, renderScreen } from '../test-utils/screens';
import Welcome from './Welcome';

installDom();

const zh = dict['zh-TW'];
const en = dict.en;

beforeEach(() => {
  localStorage.clear();
  location.hash = '#/today';
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function fill(c: HTMLElement, email: string, password: string) {
  fireEvent.change(c.querySelector('input[type="email"]')!, { target: { value: email } });
  fireEvent.change(c.querySelector('input[type="password"]')!, { target: { value: password } });
}

describe('Welcome', () => {
  it('每個角色都有示範入口；點了以示範身分登入', async () => {
    const srv = fakeApi({ 'POST /demo/login': { user: { id: 'demo-doctor', role: 'doctor' } } });
    const onAuthed = vi.fn();
    const { container } = renderScreen(<Welcome onAuthed={onAuthed} />);
    const cards = container.querySelectorAll<HTMLButtonElement>('.wl-role-card');
    expect(cards).toHaveLength(ROLES.length);
    expect(container.querySelector('a.wl-back-home')!.getAttribute('href')).toBe('/');
    fireEvent.click(screen.getByRole('button', { name: `${zh.demoEnter}：${zh.role_doctor}` }));
    expect([...cards].every((b) => b.disabled)).toBe(true);
    await waitFor(() => expect(onAuthed).toHaveBeenCalled());
    expect(srv.find('POST', '/demo/login')[0]!.body).toEqual({ role: 'doctor' });
    expect(localStorage.getItem('wl-demo-role')).toBe('doctor');
  });

  it('示範登入失敗：顯示連不上並恢復按鈕', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(400, {})));
    const onAuthed = vi.fn();
    const { container } = renderScreen(<Welcome onAuthed={onAuthed} />, { lang: 'en' });
    expect(container.querySelector('a.wl-back-home')!.getAttribute('href')).toBe('/en/');
    fireEvent.click(container.querySelector<HTMLButtonElement>('.wl-role-card')!);
    expect((await screen.findByRole('alert')).textContent).toBe(en.backendDown);
    expect(container.querySelector<HTMLButtonElement>('.wl-role-card')!.disabled).toBe(false);
    expect(onAuthed).not.toHaveBeenCalled();
  });

  it('Email 登入成功', async () => {
    const srv = fakeApi({ 'POST /auth/login': { user: { id: 'u' } } });
    const onAuthed = vi.fn();
    const { container } = renderScreen(<Welcome onAuthed={onAuthed} />);
    expect(container.querySelector('input[autocomplete="current-password"]')).not.toBeNull();
    fill(container, 'a@b.c', 'password1');
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(onAuthed).toHaveBeenCalled());
    expect(srv.find('POST', '/auth/login')[0]!.body).toEqual({ email: 'a@b.c', password: 'password1' });
    expect(stagePending()).toBe(false);
  });

  it('登入失敗（401）顯示帳密錯誤；伺服器錯誤顯示連不上', async () => {
    let status = 401;
    fakeApi({ 'POST /auth/login': () => json(status, { error: { code: 'x' } }) });
    const { container } = renderScreen(<Welcome onAuthed={vi.fn()} />);
    fill(container, 'a@b.c', 'password1');
    fireEvent.submit(container.querySelector('form')!);
    expect((await screen.findByRole('alert')).textContent).toBe(zh.authFailed);
    status = 503;
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(zh.backendDown));
  });

  it('註冊：選角色、送出英文語系；失敗時顯示註冊失敗；切換分頁清掉錯誤', async () => {
    let ok = false;
    const srv = fakeApi({ 'POST /auth/register': () => (ok ? json(201, { user: { id: 'n' } }) : json(409, {})) });
    const onAuthed = vi.fn();
    const { container } = renderScreen(<Welcome onAuthed={onAuthed} />, { lang: 'en' });
    fireEvent.click(screen.getByRole('radio', { name: en.registerTab }));
    expect(container.querySelector('input[autocomplete="new-password"]')).not.toBeNull();
    fireEvent.change(container.querySelector('input[autocomplete="nickname"]')!, { target: { value: 'Amy' } });
    fill(container, 'amy@x.y', 'password1');
    fireEvent.click(container.querySelector('input[name="role"][value="caregiver"]')!);
    fireEvent.submit(container.querySelector('form')!);
    expect((await screen.findByRole('alert')).textContent).toBe(en.registerFailed);
    expect(srv.find('POST', '/auth/register')[0]!.body).toEqual({ email: 'amy@x.y', password: 'password1', displayName: 'Amy', role: 'caregiver', locale: 'en' });
    fireEvent.click(screen.getByRole('radio', { name: en.loginTab }));
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: en.registerTab }));
    ok = true;
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(onAuthed).toHaveBeenCalled());
    expect(stagePending()).toBe(true);
  });

  it('網路斷線視為連不上伺服器', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    const { container } = renderScreen(<Welcome onAuthed={vi.fn()} />);
    fill(container, 'a@b.c', 'password1');
    fireEvent.submit(container.querySelector('form')!);
    expect((await screen.findByRole('alert')).textContent).toBe(zh.backendDown);
  });
});
