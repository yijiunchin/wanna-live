// @vitest-environment happy-dom
// 設定頁：帳號與登出、語言／主題／字級、飲食標籤、作息與通知、AI 語氣，儲存偏好送出的內容。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { dict } from '../i18n';
import { USER, fakeApi, installDom, json, makeSession, renderScreen } from '../test-utils/screens';
import Settings from './Settings';

installDom();

const zh = dict['zh-TW'];
const en = dict.en;

beforeEach(() => {
  localStorage.clear();
  location.hash = '#/settings';
  delete document.documentElement.dataset.theme;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const group = (label: string) => screen.getByRole('radiogroup', { name: label });
const saveBtn = () => document.querySelector<HTMLButtonElement>('.wl-save-bar button')!;

describe('Settings', () => {
  it('帶入後端偏好；調整各項後儲存送出完整內容', async () => {
    const srv = fakeApi({
      'GET /me/preferences': { preferences: { diet: { likes: ['粥'] }, tone: 'direct', wake_time: '06:30' } },
      'PUT /me/preferences': {},
    });
    const setLang = vi.fn();
    const s = makeSession({ role: 'patient' });
    const { container } = renderScreen(<Settings />, { session: s, setLang });
    expect(container.textContent).toContain(`${zh.role_patient} · ${USER.email}`);
    await screen.findByText('粥');
    expect(within(group(zh.aiTone)).getByRole('radio', { name: zh.tone_direct }).getAttribute('aria-checked')).toBe('true');
    expect(container.querySelector<HTMLInputElement>('input[type="time"]')!.value).toBe('06:30');

    // 登出
    fireEvent.click(screen.getByRole('button', { name: zh.logout }));
    expect(s.logout).toHaveBeenCalled();

    // 語言、主題、字級
    fireEvent.click(within(group(zh.language)).getByRole('radio', { name: 'English' }));
    expect(setLang).toHaveBeenCalledWith('en');
    fireEvent.click(within(group(zh.theme)).getByRole('radio', { name: zh.themeDark }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    fireEvent.click(within(group(zh.fontSize)).getByRole('radio', { name: zh.fontL }));
    expect(localStorage.getItem('wl-font')).toBe('lg');

    // 飲食標籤：Enter／逗號新增、重複不加、空白不加、組字中不加、可刪除
    const likes = screen.getByRole('textbox', { name: zh.likes });
    fireEvent.change(likes, { target: { value: '蒸蛋' } });
    fireEvent.keyDown(likes, { key: 'Enter' });
    fireEvent.change(likes, { target: { value: '粥' } });
    fireEvent.keyDown(likes, { key: ',' });
    fireEvent.change(likes, { target: { value: '   ' } });
    fireEvent.keyDown(likes, { key: 'Enter' });
    fireEvent.change(likes, { target: { value: '魚' } });
    fireEvent.keyDown(likes, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(likes, { key: 'a' });
    expect((likes as HTMLInputElement).value).toBe('魚');
    const dislikes = screen.getByRole('textbox', { name: zh.dislikes });
    fireEvent.change(dislikes, { target: { value: '生魚片' } });
    fireEvent.keyDown(dislikes, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: `${zh.close} 粥` }));
    fireEvent.click(screen.getByRole('switch', { name: zh.vegetarian }));

    // 作息、AI 語氣
    const [wake, sleep] = container.querySelectorAll<HTMLInputElement>('input[type="time"]');
    fireEvent.change(wake!, { target: { value: '07:15' } });
    fireEvent.change(sleep!, { target: { value: '23:00' } });
    fireEvent.click(within(group(zh.aiTone)).getByRole('radio', { name: zh.tone_concise }));

    fireEvent.click(saveBtn());
    await waitFor(() => expect(saveBtn().textContent).toBe(zh.saved));
    expect(srv.find('PUT', '/me/preferences')[0]!.body).toEqual({
      diet: { likes: ['蒸蛋'], dislikes: ['生魚片'], vegetarian: true },
      wakeTime: '07:15', sleepTime: '23:00', notifications: false,
      theme: 'dark', fontSize: 'lg', locale: 'zh-TW', tone: 'concise',
    });
  });

  it('偏好讀取失敗用預設值；儲存失敗顯示錯誤', async () => {
    fakeApi({ 'GET /me/preferences': () => json(500, {}), 'PUT /me/preferences': () => json(500, {}) });
    const { container } = renderScreen(<Settings />, { lang: 'en' });
    expect(container.querySelector<HTMLInputElement>('input[type="time"]')!.value).toBe('07:00');
    expect(within(group(en.aiTone)).getByRole('radio', { name: en.tone_gentle }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(saveBtn());
    expect((await screen.findByRole('alert')).textContent).toBe(en.errorGeneric);
  });

  it('開啟通知：權限未決定時先詢問；已決定或不支援時直接切換', async () => {
    const srv = fakeApi({ 'GET /me/preferences': { preferences: null }, 'PUT /me/preferences': {} });
    const requestPermission = vi.fn(async () => 'granted');
    vi.stubGlobal('Notification', { permission: 'default', requestPermission });
    renderScreen(<Settings />);
    // 先等偏好載入完成：載入結果會整個取代目前的偏好（見回報）
    await waitFor(() => expect(srv.calls).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 10));
    const sw = screen.getByRole('switch', { name: zh.notifications });
    fireEvent.click(sw);
    await waitFor(() => expect(sw.getAttribute('aria-checked')).toBe('true'));
    expect(requestPermission).toHaveBeenCalledTimes(1);
    fireEvent.click(sw);
    await waitFor(() => expect(sw.getAttribute('aria-checked')).toBe('false'));
    expect(requestPermission).toHaveBeenCalledTimes(1);

    vi.stubGlobal('Notification', { permission: 'default', requestPermission: vi.fn(async () => { throw new Error('blocked'); }) });
    fireEvent.click(sw);
    await waitFor(() => expect(sw.getAttribute('aria-checked')).toBe('true'));

    vi.stubGlobal('Notification', undefined);
    fireEvent.click(sw);
    await waitFor(() => expect(sw.getAttribute('aria-checked')).toBe('false'));
    fireEvent.click(sw);
    await waitFor(() => expect(sw.getAttribute('aria-checked')).toBe('true'));
    fireEvent.click(saveBtn());
    await waitFor(() => expect(srv.find('PUT', '/me/preferences')[0]?.body).toMatchObject({ notifications: true }));
  });
});
