// @vitest-environment happy-dom
// lib/prefs.ts（主題、字級）與 lib/session.ts（useSession、useAsync）的單元測試。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook, waitFor } from '@testing-library/react';
import { installDom } from '../test-utils/screens';
import { applyFont, applyTheme, FONT_PX, initialFont, initialTheme } from './prefs';
import { SessionContext, useAsync, useSession } from './session';

installDom();

function Probe({ load }: { load: () => Promise<number> }) {
  const r = useAsync(load, []);
  return <span>{String(r.data)}</span>;
}

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  document.documentElement.style.fontSize = '';
});
afterEach(() => cleanup());

describe('prefs 主題', () => {
  it('沒存過或存了不認得的值：跟隨系統', () => {
    expect(initialTheme()).toBe('system');
    localStorage.setItem('wl-theme', 'neon');
    expect(initialTheme()).toBe('system');
  });

  it('applyTheme 設定 data-theme 並記住；system 會清掉', () => {
    applyTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('wl-theme')).toBe('dark');
    expect(initialTheme()).toBe('dark');
    applyTheme('light');
    expect(initialTheme()).toBe('light');
    applyTheme('system');
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem('wl-theme')).toBeNull();
  });

  it('localStorage 丟錯時不會壞掉', () => {
    const spy = vi.spyOn(localStorage, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    const spySet = vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    expect(initialTheme()).toBe('system');
    expect(initialFont()).toBe('md');
    expect(() => applyTheme('dark')).not.toThrow();
    spy.mockRestore();
    spySet.mockRestore();
  });
});

describe('prefs 字級', () => {
  it('預設 md；只接受 sm／lg／xl', () => {
    expect(initialFont()).toBe('md');
    for (const f of ['sm', 'lg', 'xl'] as const) {
      localStorage.setItem('wl-font', f);
      expect(initialFont()).toBe(f);
    }
    localStorage.setItem('wl-font', 'huge');
    expect(initialFont()).toBe('md');
  });

  it('applyFont 設定根元素字級並記住', () => {
    applyFont('xl');
    expect(document.documentElement.style.fontSize).toBe(`${FONT_PX.xl}px`);
    expect(localStorage.getItem('wl-font')).toBe('xl');
  });
});

describe('session', () => {
  it('useSession 在沒有 Provider 時丟錯', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useSession())).toThrow('SessionContext missing');
    err.mockRestore();
  });

  it('useSession 回傳 Provider 的值', () => {
    const value = { role: 'patient' } as never;
    const { result } = renderHook(() => useSession(), {
      wrapper: ({ children }) => <SessionContext.Provider value={value}>{children}</SessionContext.Provider>,
    });
    expect(result.current).toBe(value);
  });

  it('useAsync：載入中 → 資料；reload 重跑；setData 直接換資料', async () => {
    let n = 0;
    const fn = vi.fn(async () => ++n);
    const { result } = renderHook(() => useAsync(fn, []));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.data).toBe(1));
    expect(result.current.loading).toBe(false);
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.data).toBe(2));
    act(() => result.current.setData(42));
    expect(result.current.data).toBe(42);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('useAsync：失敗時帶 error', async () => {
    const { result } = renderHook(() => useAsync(() => Promise.reject(new Error('x')), []));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.data).toBeUndefined();
  });

  it('useAsync：卸載後才回來的結果不會更新狀態', async () => {
    let resolve!: (v: number) => void;
    const p = new Promise<number>((r) => { resolve = r; });
    const { unmount, container } = render(<Probe load={() => p} />);
    unmount();
    resolve(1);
    await p;
    expect(container.innerHTML).toBe('');
  });
});
