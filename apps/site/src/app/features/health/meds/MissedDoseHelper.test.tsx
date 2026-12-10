// @vitest-environment happy-dom
// 忘記吃藥小幫手：依用藥教育單「一天一次 12 小時內、一天兩次 6 小時內補吃，不要吃兩倍」的判斷路徑。
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { freezeDate, installDom } from '../../test-utils';
import type { Med } from './data';
import { MissedDoseHelper } from './MissedDoseHelper';

installDom();

const DATE = '2026-12-10';
const med = (over: Partial<Med>): Med => ({
  id: 'x', name: 'X', generic: 'x', dose: '', frequency: 'QD', times: ['09:00'], prn: false, route: 'oral', purposeZh: '', purposeEn: '', ...over,
});
const QD = med({ id: 'qd', name: 'Iclusig', frequency: 'QD', times: ['09:00'] });
const BID = med({ id: 'bid', name: 'Neoral', frequency: 'BID', times: ['09:00', '21:00'] });
const TID = med({ id: 'tid', name: 'Folic', frequency: 'TID', times: ['08:00', '13:00', '19:00'] });
const PRN = med({ id: 'prn', name: 'Primperan', frequency: 'PRN', times: [], prn: true });

function setup(props: Partial<Parameters<typeof MissedDoseHelper>[0]> = {}) {
  const onLog = vi.fn();
  const onClose = vi.fn();
  const utils = render(<MissedDoseHelper lang="zh-TW" meds={[QD, BID, TID, PRN]} date={DATE} onLog={onLog} onClose={onClose} {...props} />);
  return { ...utils, onLog, onClose };
}
const verdict = () => document.querySelector('[aria-live="polite"] h3')!.textContent;
const slider = () => screen.getByRole('slider') as HTMLInputElement;

beforeEach(() => freezeDate(new Date(2026, 11, 10, 15, 0)));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('MissedDoseHelper', () => {
  it('一天一次、09:00 該吃、現在 15:00（6 小時）：還在 12 小時內，建議現在補吃並可記錄', () => {
    const { onLog } = setup();
    // PRN 藥不列在選項裡
    expect(screen.queryByRole('radio', { name: 'Primperan' })).toBeNull();
    expect(slider().value).toBe('6');
    expect(verdict()).toBe('現在補吃這一次');
    expect(screen.getByText(/還在 12 小時內/)).toBeTruthy();
    expect(screen.getByText('不管哪一種情況，都不要一次吃兩倍。')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /我補吃了/ }));
    expect(onLog).toHaveBeenCalledWith('qd', '09:00', 'taken');
    expect(screen.getByText('已記下')).toBeTruthy();
  });

  it('一天一次超過 12 小時：這次跳過，記錄為沒吃', async () => {
    const { onLog } = setup();
    fireEvent.change(slider(), { target: { value: '13' } });
    await waitFor(() => expect(verdict()).toBe('這次跳過，不要補'));
    expect(screen.getByText(/已經超過 12 小時/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /記錄這次沒吃/ }));
    expect(onLog).toHaveBeenCalledWith('qd', '09:00', 'missed');
  });

  it('一天兩次：6 小時內補吃（剛好 6 小時也算），7 小時就跳過', async () => {
    setup({ initial: { medId: 'bid', time: '09:00' } });
    expect(screen.getByText('一天兩次')).toBeTruthy();
    expect(verdict()).toBe('現在補吃這一次');
    expect(screen.getByText(/還在 6 小時內/)).toBeTruthy();
    fireEvent.change(slider(), { target: { value: '7' } });
    await waitFor(() => expect(verdict()).toBe('這次跳過，不要補'));
    // 換到 21:00 那一次：還沒到時間，0 小時 → 補吃
    fireEvent.click(screen.getByRole('radio', { name: '21:00' }));
    expect(slider().value).toBe('0');
    await waitFor(() => expect(verdict()).toBe('現在補吃這一次'));
  });

  it('其他頻次（一天三次）沒有補吃時限：請問藥師，不提供記錄按鈕', async () => {
    setup();
    fireEvent.click(screen.getByRole('radio', { name: 'Folic' }));
    await waitFor(() => expect(verdict()).toBe('單子上沒有寫這種藥的補吃時限'));
    expect(screen.getByText(/先不要自己補吃/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /我補吃了|記錄這次沒吃/ })).toBeNull();
    expect(screen.getByRole('radio', { name: '08:00' }).getAttribute('aria-checked')).toBe('true');
  });

  it('之前也漏過：提醒告訴醫師；重新開始會清掉並回到第一顆藥', async () => {
    setup({ initial: { medId: 'tid', time: '13:00' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: '沒有' }));
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: '2 次以上' }));
    expect(screen.getByRole('alert').textContent).toMatch(/告訴醫師/);
    fireEvent.click(screen.getByRole('button', { name: /重新開始/ }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(screen.getByRole('radio', { name: 'Iclusig' }).getAttribute('aria-checked')).toBe('true');
  });

  it('關閉按鈕；沒有固定時間的藥時不顯示', () => {
    const { onClose } = setup();
    fireEvent.click(screen.getByRole('button', { name: '關閉' }));
    expect(onClose).toHaveBeenCalled();
    cleanup();
    const { container } = setup({ meds: [PRN] });
    expect(container.innerHTML).toBe('');
  });

  it('英文版', () => {
    setup({ lang: 'en', initial: { medId: 'bid', time: '09:00' } });
    expect(screen.getByText('About 6 hours ago')).toBeTruthy();
    expect(verdict()).toBe('Take this dose now');
    fireEvent.change(slider(), { target: { value: '1' } });
    expect(screen.getByText('About 1 hour ago')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: '1 before' }));
    expect(screen.getByRole('alert').textContent).toMatch(/Tell the doctor/);
  });
});
