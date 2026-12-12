// @vitest-environment happy-dom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeApi, installDom } from '../features/test-utils';
import { useReminderNotifications } from './useReminderNotifications';

installDom();

class FakeNotification {
  static permission: NotificationPermission = 'granted';
  static shown: FakeNotification[] = [];
  onclick: (() => void) | null = null;
  closed = false;
  constructor(
    readonly title: string,
    readonly options: { body?: string; tag?: string },
  ) {
    FakeNotification.shown.push(this);
  }
  close() {
    this.closed = true;
  }
}

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const reminders = () => [
  { id: 'm1', circleId: 'c1', kind: 'med', dueAt: minutesAgo(1), doneAt: null, payload: { title: 'Iclusig', time: '09:00' } },
  { id: 'old', circleId: 'c1', kind: 'med', dueAt: minutesAgo(120), doneAt: null, payload: { title: 'Baktar', time: '07:00' } },
];

beforeEach(() => {
  localStorage.clear();
  location.hash = '';
  FakeNotification.permission = 'granted';
  FakeNotification.shown = [];
  vi.stubGlobal('Notification', FakeNotification);
});
afterEach(() => vi.unstubAllGlobals());

const serve = (notifications: boolean) =>
  fakeApi((r) => {
    if (r.path === '/me/preferences') return { json: { preferences: { notifications } } };
    if (r.path === '/me/reminders') return { json: { reminders: reminders() } };
    return undefined;
  });

describe('useReminderNotifications', () => {
  it('開了提醒通知：跳出剛到期的提醒（太舊的不跳），點了切到用藥頁；同一則不重複', async () => {
    const api = serve(true);
    const { unmount } = renderHook(() => useReminderNotifications('zh-TW'));
    await waitFor(() => expect(FakeNotification.shown).toHaveLength(1));
    const n = FakeNotification.shown[0]!;
    expect(n.title).toBe('該吃藥了');
    expect(n.options).toEqual({ body: '09:00 Iclusig', tag: 'm1' });
    n.onclick!();
    expect(location.hash).toBe('#/meds');
    expect(n.closed).toBe(true);
    unmount();

    // 重新掛載（例如重新整理）：已通知過的不再跳
    renderHook(() => useReminderNotifications('zh-TW'));
    await waitFor(() => expect(api.calls.filter((c) => c.path === '/me/reminders')).toHaveLength(2));
    expect(FakeNotification.shown).toHaveLength(1);
  });

  it('帳號沒開通知：不讀提醒；設定頁存檔打開後才開始', async () => {
    const api = serve(false);
    renderHook(() => useReminderNotifications('en'));
    await waitFor(() => expect(api.calls.some((c) => c.path === '/me/preferences')).toBe(true));
    await new Promise((r) => setTimeout(r, 20));
    expect(api.calls.some((c) => c.path === '/me/reminders')).toBe(false);
    act(() => {
      window.dispatchEvent(new CustomEvent('wl-preferences-saved', { detail: { notifications: true } }));
    });
    await waitFor(() => expect(FakeNotification.shown).toHaveLength(1));
    expect(FakeNotification.shown[0]!.title).toBe('Time for your medicine');
  });

  it('瀏覽器沒允許通知：不讀提醒', async () => {
    FakeNotification.permission = 'denied';
    const api = serve(true);
    renderHook(() => useReminderNotifications('zh-TW'));
    await waitFor(() => expect(api.calls.some((c) => c.path === '/me/preferences')).toBe(true));
    await new Promise((r) => setTimeout(r, 20));
    expect(api.calls.some((c) => c.path === '/me/reminders')).toBe(false);
  });

  it('示範模式：什麼都不做', async () => {
    localStorage.setItem('wl-demo-role', 'family');
    const api = serve(true);
    renderHook(() => useReminderNotifications('zh-TW'));
    await new Promise((r) => setTimeout(r, 20));
    expect(api.calls).toHaveLength(0);
  });

  it('每分鐘再讀一次', async () => {
    const real = globalThis.setInterval;
    let tick: (() => void) | null = null;
    const spy = vi.spyOn(globalThis, 'setInterval').mockImplementation(((fn: () => void, ms?: number) => {
      if (ms === 60_000) {
        tick = fn;
        return 0 as unknown as ReturnType<typeof setInterval>;
      }
      return real(fn, ms);
    }) as typeof setInterval);
    const api = serve(true);
    renderHook(() => useReminderNotifications('zh-TW'));
    await waitFor(() => expect(api.calls.filter((c) => c.path === '/me/reminders')).toHaveLength(1));
    expect(tick).not.toBeNull();
    await act(async () => {
      tick!();
    });
    await waitFor(() => expect(api.calls.filter((c) => c.path === '/me/reminders')).toHaveLength(2));
    spy.mockRestore();
  });
});
