// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeApi, installDom } from '../../test-utils';
import { apiGet, apiPost, apiPut, loadLocal, num, pickArray, saveLocal, todayISO } from './api';

installDom();
beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('apiGet', () => {
  it('同源 /api、帶 cookie，回傳 JSON', async () => {
    const api = fakeApi(() => ({ json: { ok: 1 } }));
    expect(await apiGet('/x?y=1')).toEqual({ ok: 1 });
    expect(api.fetchMock.mock.calls[0]![0]).toBe('/api/x?y=1');
    expect(api.fetchMock.mock.calls[0]![1]).toMatchObject({ credentials: 'include' });
  });

  it('非 2xx、非 JSON、連線失敗都回 null', async () => {
    fakeApi(() => ({ status: 500, json: { error: 1 } }));
    expect(await apiGet('/x')).toBeNull();
    fakeApi(() => ({ text: '<html>' }));
    expect(await apiGet('/x')).toBeNull();
    fakeApi(() => ({ network: true }));
    expect(await apiGet('/x')).toBeNull();
  });

  it('401 時發出 wl-unauthorized 事件，並回 null', async () => {
    const seen = vi.fn();
    window.addEventListener('wl-unauthorized', seen);
    fakeApi(() => ({ status: 401, json: {} }));
    expect(await apiGet('/x')).toBeNull();
    expect(seen).toHaveBeenCalledTimes(1);
    window.removeEventListener('wl-unauthorized', seen);
  });
});

describe('apiPost', () => {
  it('送出 JSON body；回應不是 JSON 時回空物件', async () => {
    const api = fakeApi((r) => (r.path === '/json' ? { json: { id: 'a' } } : { text: 'ok' }));
    expect(await apiPost('/json', { a: 1 })).toEqual({ id: 'a' });
    expect(api.calls[0]).toMatchObject({ method: 'POST', body: { a: 1 } });
    expect(await apiPost('/plain', {})).toEqual({});
  });

  it('失敗回 null；401 發出 wl-unauthorized', async () => {
    const seen = vi.fn();
    window.addEventListener('wl-unauthorized', seen);
    fakeApi(() => ({ status: 401, json: {} }));
    expect(await apiPost('/x', {})).toBeNull();
    expect(seen).toHaveBeenCalledTimes(1);
    fakeApi(() => ({ network: true }));
    expect(await apiPost('/x', {})).toBeNull();
    window.removeEventListener('wl-unauthorized', seen);
  });
});

describe('apiPut', () => {
  it('用 PUT 送出 JSON body；失敗回 null', async () => {
    const api = fakeApi(() => ({ json: { saved: true } }));
    expect(await apiPut('/plan', { a: 1 })).toEqual({ saved: true });
    expect(api.calls[0]).toMatchObject({ method: 'PUT', path: '/plan', body: { a: 1 } });
    fakeApi(() => ({ status: 400, json: {} }));
    expect(await apiPut('/plan', {})).toBeNull();
  });
});

describe('小工具', () => {
  it('pickArray 接受陣列或 { key: [] }', () => {
    expect(pickArray([1, 2])).toEqual([1, 2]);
    expect(pickArray({ items: [3] }, 'meds', 'items')).toEqual([3]);
    expect(pickArray({ items: 'x' }, 'items')).toBeNull();
    expect(pickArray(null, 'items')).toBeNull();
  });

  it('todayISO 用本地日期補零', () => {
    expect(todayISO(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('loadLocal／saveLocal 來回一致；壞 JSON 或寫入失敗時不丟錯', () => {
    saveLocal('k', { a: 1 });
    expect(loadLocal('k', null)).toEqual({ a: 1 });
    expect(loadLocal('missing', 'fb')).toBe('fb');
    localStorage.setItem('bad', '{');
    expect(loadLocal('bad', 'fb')).toBe('fb');
    const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => saveLocal('k', 1)).not.toThrow();
    spy.mockRestore();
  });

  it('num 只接受有限數字', () => {
    expect(num('3.5')).toBe(3.5);
    expect(num(2)).toBe(2);
    expect(num('abc')).toBeNull();
    expect(num(Number.POSITIVE_INFINITY)).toBeNull();
    expect(num(null)).toBeNull();
  });
});
