// @vitest-environment happy-dom
// 用藥頁：離線退回種子藥單、後端藥單與 schedule、打勾／取消、連續天數、需要時用藥、忘記吃藥小幫手、今日處方同步。
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type ApiReq, type ApiReply, fakeApi, freezeDate, installDom, offlineApi, renderWithLang } from '../test-utils';
import MedsPage from './MedsPage';

installDom();

const C = 'c1';
const DATE = '2026-12-10';
const doseBtn = (name: string, time: string) => screen.getByRole('button', { name: new RegExp(`^${name} ${time} — `) });

beforeEach(() => {
  localStorage.clear();
  freezeDate(new Date(2026, 11, 10, 15, 0));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** 後端：一顆 QD 的 Iclusig（schedule 說 08:00 已吃）、一顆 BID 新藥、一顆需要時用的止吐藥。 */
function server(opts: { meds?: unknown; failPost?: boolean } = {}) {
  let medsCalls = 0;
  const handler = (r: ApiReq): ApiReply | undefined => {
    if (r.path === `/circles/${C}/medications` && r.method === 'GET') {
      medsCalls++;
      return {
        json: opts.meds ?? {
          medications: [
            { id: 'ponatinib', generic: 'Ponatinib' },
            { id: 'neo', name: 'Neoral', generic: 'Cyclosporine', dose: '25mg', frequency: 'BID', route: 'oral' },
            { id: 'prn1', name: 'Primperan', generic: 'Metoclopramide', frequency: 'PRN', route: 'oral-dispersible', notes: '止吐' },
          ],
        },
      };
    }
    if (r.path === `/circles/${C}/schedule`) {
      return {
        json: {
          items: [
            { kind: 'med', medicationId: 'ponatinib', time: '08:00', status: 'taken' },
            { kind: 'med', medicationId: 'neo', time: '09:00', status: null },
            { kind: 'med', medicationId: 'neo', time: '21:00' },
            { kind: 'meal', time: '12:00' },
          ],
        },
      };
    }
    if (r.method === 'POST') return opts.failPost ? { status: 500, json: {} } : { status: 201, json: { ok: true } };
    return undefined;
  };
  const api = fakeApi(handler);
  return { ...api, medsCalls: () => medsCalls };
}

describe('MedsPage 離線（退回種子藥單）', () => {
  it('顯示小盧的三顆藥、離線提示與參考資料標示；不顯示同步按鈕', async () => {
    offlineApi();
    renderWithLang(<MedsPage circleId={C} lang="zh-TW" />);
    await screen.findByText('目前用示範資料顯示，離線也能看');
    for (const n of ['Iclusig', 'Baktar', 'Valtrex']) expect(doseBtn(n, '09:00')).toBeTruthy();
    expect(screen.getAllByRole('note').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /同步到用藥清單/ })).toBeNull();
    expect(screen.getByText('0 / 3 已完成')).toBeTruthy();
    expect(screen.getByText('今天吃完，就是連續第 1 天')).toBeTruthy();
  });

  it('打勾：存到本機、POST 服藥紀錄（台北時間）；全部吃完顯示完成並記下連續天數；可取消', async () => {
    const api = offlineApi();
    renderWithLang(<MedsPage circleId={C} lang="zh-TW" />);
    await screen.findByText('目前用示範資料顯示，離線也能看');
    fireEvent.click(doseBtn('Iclusig', '09:00'));
    expect(doseBtn('Iclusig', '09:00').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('15:00 吃了')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(`wl-meds-${C}-${DATE}`)!)).toEqual({ 'ponatinib@09:00': { status: 'taken', at: '15:00' } });
    expect(api.posts('/medications/ponatinib/doses')[0]!.body).toEqual({ scheduledAt: '2026-12-10T01:00:00.000Z', status: 'taken' });

    fireEvent.click(doseBtn('Baktar', '09:00'));
    fireEvent.click(doseBtn('Valtrex', '09:00'));
    expect(await screen.findByText('今天的藥都吃完了，辛苦了！')).toBeTruthy();
    expect(screen.getByText('3 / 3 已完成')).toBeTruthy();
    expect(screen.getByText('100%')).toBeTruthy();
    await waitFor(() => expect(JSON.parse(localStorage.getItem(`wl-meds-streak-${C}`)!)).toEqual([DATE]));
    expect(screen.getByText('連續 1 天按時吃完')).toBeTruthy();

    // 取消：移除本機紀錄，不另外 POST
    const before = api.posts().length;
    fireEvent.click(doseBtn('Valtrex', '09:00'));
    expect(doseBtn('Valtrex', '09:00').getAttribute('aria-pressed')).toBe('false');
    expect(api.posts().length).toBe(before);
    expect(JSON.parse(localStorage.getItem(`wl-meds-${C}-${DATE}`)!)['valtrex@09:00']).toBeUndefined();
  });

  it('連續天數：從本機紀錄往回數到斷掉的那天', async () => {
    localStorage.setItem(`wl-meds-streak-${C}`, JSON.stringify(['2026-12-09', '2026-12-08', '2026-12-06']));
    offlineApi();
    renderWithLang(<MedsPage circleId={C} lang="zh-TW" />);
    expect(await screen.findByText('連續 2 天按時吃完')).toBeTruthy();
  });

  it('列上的「這次略過」：POST skipped、顯示略過說明、隱藏兩個按鈕；再點勾選鈕取消', async () => {
    const api = offlineApi();
    renderWithLang(<MedsPage circleId={C} lang="zh-TW" />);
    await screen.findByText('目前用示範資料顯示，離線也能看');
    const row = doseBtn('Valtrex', '09:00').closest('li') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: /^這次略過 /}));
    expect(api.posts('/medications/valtrex/doses')[0]!.body).toEqual({ scheduledAt: '2026-12-10T01:00:00.000Z', status: 'skipped' });
    expect(within(row).getByText(/這次略過了/)).toBeTruthy();
    expect(within(row).queryByRole('button', { name: /^這次略過 /})).toBeNull();
    expect(within(row).queryByRole('button', { name: '我忘了吃' })).toBeNull();
    expect(screen.getByText('0 / 3 已完成')).toBeTruthy();
    fireEvent.click(doseBtn('Valtrex', '09:00'));
    expect(within(row).getByRole('button', { name: /^這次略過 /})).toBeTruthy();
  });

  it('列上的「我忘了吃」打開小幫手並帶入那一次；小幫手記錄沒吃後該列顯示「這次沒吃」', async () => {
    const api = offlineApi();
    renderWithLang(<MedsPage circleId={C} lang="zh-TW" />);
    await screen.findByText('目前用示範資料顯示，離線也能看');
    const row = doseBtn('Baktar', '09:00').closest('li') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: '我忘了吃' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('radio', { name: 'Baktar' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.change(within(dialog).getByRole('slider'), { target: { value: '20' } });
    fireEvent.click(await within(dialog).findByRole('button', { name: /記錄這次沒吃/ }));
    expect(api.posts('/medications/baktar/doses')[0]!.body).toMatchObject({ status: 'missed' });
    expect(within(row).getByText('這次沒吃')).toBeTruthy();
    expect(doseBtn('Baktar', '09:00').getAttribute('aria-pressed')).toBe('true');

    // 底部的「我忘了吃」切換開關
    const bar = screen.getAllByRole('button', { name: /我忘了吃/ }).find((b) => b.hasAttribute('aria-expanded'))!;
    expect(bar.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(bar);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(bar);
    expect(await screen.findByRole('dialog')).toBeTruthy();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '關閉' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('MedsPage 後端在線', () => {
  it('以後端藥單為準：時間取自 schedule、已吃狀態取自後端；不顯示參考資料標示', async () => {
    server();
    renderWithLang(<MedsPage circleId={C} lang="zh-TW" />);
    await waitFor(() => expect(doseBtn('Iclusig', '08:00')).toBeTruthy());
    expect(doseBtn('Iclusig', '08:00').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('已吃')).toBeTruthy();
    expect(doseBtn('Neoral', '09:00').getAttribute('aria-pressed')).toBe('false');
    expect(doseBtn('Neoral', '21:00')).toBeTruthy();
    expect(screen.queryByText('目前用示範資料顯示，離線也能看')).toBeNull();
    expect(screen.getByText('1 / 3 已完成')).toBeTruthy();
    // 時段分組：早上、晚上
    expect(screen.getByRole('region', { name: '早上' })).toBeTruthy();
    expect(screen.getByRole('region', { name: '晚上' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: '中午' })).toBeNull();
    // 規則卡：Cyclosporine 的固定時間規則
    expect(screen.getByText('時間提醒')).toBeTruthy();
    // 今日處方：清單裡的 Neoral 不在處方內，提醒不要自己停藥
    expect(screen.getByText(/清單裡的 Neoral 不在今天的處方裡/)).toBeTruthy();
  });

  it('本機已記的時間保留在後端狀態上', async () => {
    localStorage.setItem(`wl-meds-${C}-${DATE}`, JSON.stringify({ 'ponatinib@08:00': { status: 'taken', at: '08:05' }, 'gone@09:00': { status: 'taken', at: '09:01' } }));
    server();
    renderWithLang(<MedsPage circleId={C} lang="zh-TW" />);
    expect(await screen.findByText('08:05 吃了')).toBeTruthy();
  });

  it('需要時用藥：按「現在用一次」記到本機並 POST', async () => {
    const api = server();
    renderWithLang(<MedsPage circleId={C} lang="zh-TW" />);
    const prn = await screen.findByRole('region', { name: '需要時才用' });
    expect(within(prn).getByText(/止吐 · 今天還沒用/)).toBeTruthy();
    fireEvent.click(within(prn).getByRole('button', { name: '現在用一次' }));
    expect(within(prn).getByText(/今天用了 1 次/)).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(`wl-meds-prn-${C}-${DATE}`)!)).toEqual({ prn1: ['15:00'] });
    expect(api.posts('/medications/prn1/doses')[0]!.body).toMatchObject({ status: 'taken' });
  });

  it('同步今日處方：補上缺的兩種藥後重新載入藥單', async () => {
    const api = server();
    renderWithLang(<MedsPage circleId={C} lang="zh-TW" />);
    const btn = await screen.findByRole('button', { name: /同步到用藥清單/ });
    fireEvent.click(btn);
    expect(await screen.findByText('已加入 2 種藥。')).toBeTruthy();
    const posted = api.posts(`/circles/${C}/medications`).map((c) => c.body as { name: string; frequency: string; startDate: string });
    expect(posted.map((p) => p.name)).toEqual(['Baktar', 'Valtrex']);
    expect(posted.every((p) => p.frequency === 'QD' && p.startDate === DATE)).toBe(true);
    await waitFor(() => expect(api.medsCalls()).toBe(2));
  });

  it('同步失敗時顯示錯誤，不重新載入', async () => {
    const api = server({ failPost: true });
    renderWithLang(<MedsPage circleId={C} lang="zh-TW" />);
    fireEvent.click(await screen.findByRole('button', { name: /同步到用藥清單/ }));
    expect(await screen.findByText('同步失敗，請稍後再試。')).toBeTruthy();
    expect(api.medsCalls()).toBe(1);
  });

  it('後端在線但照護圈還沒有藥：顯示空狀態，沒有「我忘了吃」', async () => {
    server({ meds: { medications: [] } });
    renderWithLang(<MedsPage circleId={C} lang="zh-TW" />);
    expect(await screen.findByText(/照護圈裡還沒有用藥/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /我忘了吃/ })).toBeNull();
    expect(screen.getByText('0 / 0 已完成')).toBeTruthy();
  });
});

describe('MedsPage 英文', () => {
  it('英文文案、需要時用藥次數與空狀態', async () => {
    server();
    renderWithLang(<MedsPage circleId={C} lang="en" />, 'en');
    expect(await screen.findByRole('region', { name: 'Only when needed' })).toBeTruthy();
    expect(screen.getByText('Finish today to start a streak')).toBeTruthy();
    expect(screen.getByText('Melts on the tongue')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Use one now' }));
    expect(screen.getByText(/Used 1 time today/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Use one now' }));
    expect(screen.getByText(/Used 2 times today/)).toBeTruthy();
    fireEvent.click(doseBtn('Neoral', '09:00'));
    expect(screen.getByText('Taken at 15:00')).toBeTruthy();
    cleanup();
    server({ meds: [] });
    renderWithLang(<MedsPage circleId={C} lang="en" />, 'en');
    expect(await screen.findByText(/No medicines in this circle yet/)).toBeTruthy();
  });
});
