// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useThemeColors } from './useThemeColors';

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('style');
  document.documentElement.removeAttribute('data-theme');
});

describe('useThemeColors', () => {
  it('讀出 --wl-* 色碼，沒設定的用 currentColor；主題屬性改變時重新讀取', async () => {
    document.documentElement.style.setProperty('--wl-leaf', ' #3a7 ');
    const { result } = renderHook(() => useThemeColors());
    expect(result.current['--wl-leaf']).toBe('#3a7');
    expect(result.current['--wl-rose']).toBe('currentColor');

    await act(async () => {
      document.documentElement.style.setProperty('--wl-leaf', '#000');
      document.documentElement.setAttribute('data-theme', 'dark');
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(result.current['--wl-leaf']).toBe('#000');
  });
});
