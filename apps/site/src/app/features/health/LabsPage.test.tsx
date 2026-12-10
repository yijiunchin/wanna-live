// @vitest-environment happy-dom
// 血球頁：離線用移植血球紀錄、後端資料與空狀態、曲線開關、逐日拖拉、手動新增檢驗（k/µL 換算）、長期趨勢。
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeApi, freezeDate, installDom, offlineApi, renderWithLang } from '../test-utils';
import LabsPage, { rangeStatus } from './LabsPage';
import LongTermChart from './labs/LongTermChart';

installDom();

const C = 'c1';
const chartCard = () => screen.getByRole('region', { name: '移植前後 20 天' });
const slider = () => within(chartCard()).getByRole('slider') as HTMLInputElement;
/** 目前選到那一天的卡片：dt → 數值、dd[data-vs] → 與正常範圍比較 */
function dayCard() {
  const dl = chartCard().querySelector('dl')!;
  const out: Record<string, { value: string; vs: string | null }> = {};
  for (const div of dl.querySelectorAll(':scope > div')) {
    const [val, vs] = div.querySelectorAll('dd');
    out[div.querySelector('dt')!.textContent!] = { value: val!.textContent!.replace(/\s+/g, ' ').trim(), vs: vs?.getAttribute('data-vs') ?? null };
  }
  return { head: dl.previousElementSibling as HTMLElement, vals: out };
}

beforeEach(() => {
  localStorage.clear();
  freezeDate(new Date(2026, 11, 10, 15, 0));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('rangeStatus', () => {
  it('依成人正常值判斷偏低／偏高／正常', () => {
    expect(rangeStatus('wbc', 3249)).toBe('low');
    expect(rangeStatus('wbc', 3250)).toBe('ok');
    expect(rangeStatus('plt', 400000)).toBe('high');
    expect(rangeStatus('hb', null)).toBeNull();
  });
});

describe('LabsPage 離線', () => {
  it('用小盧的移植血球紀錄：預設停在 D+12，白血球回到正常範圍、血紅素與血小板偏低', async () => {
    offlineApi();
    renderWithLang(<LabsPage circleId={C} lang="zh-TW" />);
    await screen.findByText('目前用示範資料顯示，離線也能看');
    expect(slider().value).toBe('9');
    const { head, vals } = dayCard();
    expect(head.querySelector('strong')!.textContent).toBe('D+12');
    expect(within(head).getByLabelText('正在回升')).toBeTruthy();
    expect(vals.白血球).toEqual({ value: '5,100 /µL', vs: 'ok' });
    expect(vals.血紅素).toEqual({ value: '7.9 g/dL', vs: 'low' });
    expect(vals.血小板).toEqual({ value: '44,000 /µL', vs: 'low' });
    // 三次血小板輸血
    expect(screen.getByText('次血小板輸血').previousElementSibling!.textContent).toBe('3');
    // 預防：生食禁忌與立即就醫清單來自種子資料
    expect(screen.getByText(/^避免生食/)).toBeTruthy();
  });

  it('拖到 D+10：有輸血標籤、白血球比前一天高；拖到 D+8：持平', async () => {
    offlineApi();
    renderWithLang(<LabsPage circleId={C} lang="zh-TW" />);
    await screen.findByText('目前用示範資料顯示，離線也能看');
    fireEvent.change(slider(), { target: { value: '7' } });
    expect(dayCard().head.querySelector('strong')!.textContent).toBe('D+10');
    expect(within(dayCard().head).getByText('輸血小板')).toBeTruthy();
    fireEvent.change(slider(), { target: { value: '5' } });
    expect(dayCard().head.querySelector('strong')!.textContent).toBe('D+8');
    expect(within(dayCard().head).queryByLabelText('正在回升')).toBeNull();
    fireEvent.change(slider(), { target: { value: '2' } });
    expect(dayCard().head.querySelector('strong')!.textContent).toBe('D0 移植日');
    fireEvent.change(slider(), { target: { value: '0' } });
    expect(dayCard().head.querySelector('strong')!.textContent).toBe('D-8');
  });

  it('曲線開關：血紅素預設關，可打開；白血球可關閉；重播不會改變選取', () => {
    offlineApi();
    renderWithLang(<LabsPage circleId={C} lang="zh-TW" />);
    const chip = (n: string) => within(chartCard()).getByRole('button', { name: n });
    expect(chip('血紅素').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(chip('血紅素'));
    expect(chip('血紅素').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(chip('白血球'));
    expect(chip('白血球').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(chip('血小板'));
    expect(chip('血小板').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(within(chartCard()).getByRole('button', { name: '重播' }));
    expect(slider().value).toBe('9');
  });
});

describe('LabsPage 後端資料', () => {
  it('用後端的檢驗紀錄（日期或天數皆可），並併入本機補的紀錄', async () => {
    localStorage.setItem(`wl-labs-${C}`, JSON.stringify([{ day: 14, date: '2026-03-25', wbc: 6000, hb: 9, plt: 60000 }, { day: 3, wbc: 1, hb: 1, plt: 1 }]));
    fakeApi((r) =>
      r.path === `/circles/${C}/labs`
        ? {
            json: {
              labs: [
                { dayOffset: 3, wbc: 50, hb: '9.5', plt: 30000 },
                { date: '2026-03-15', wbc: 20, hb: 9.1, plt: 15000 },
                { day_offset: 'x' },
              ],
            },
          }
        : undefined,
    );
    renderWithLang(<LabsPage circleId={C} lang="zh-TW" />);
    // D+3、D+4（由日期換算，輸血沿用種子）、D+14（本機）；沒有 D+12 時選最後一天
    await waitFor(() => expect(slider().max).toBe('2'));
    expect(dayCard().head.querySelector('strong')!.textContent).toBe('D+14');
    expect(screen.queryByText('目前用示範資料顯示，離線也能看')).toBeNull();
    fireEvent.change(slider(), { target: { value: '0' } });
    expect(dayCard().vals.白血球!.value).toBe('50 /µL');
    fireEvent.change(slider(), { target: { value: '1' } });
    expect(within(dayCard().head).getByText('輸血小板')).toBeTruthy();
  });

  it('後端在線但沒有資料：示範曲線＋明確的空狀態說明與參考資料標示', async () => {
    fakeApi((r) => (r.path === `/circles/${C}/labs` ? { json: { labs: [] } } : undefined));
    renderWithLang(<LabsPage circleId={C} lang="zh-TW" />);
    expect(await screen.findByText(/照護圈還沒有檢驗紀錄/)).toBeTruthy();
    expect(screen.queryByText('目前用示範資料顯示，離線也能看')).toBeNull();
  });
});

describe('新增一筆檢驗', () => {
  const form = () => screen.getByRole('region', { name: '新增一筆檢驗' });
  const inputs = () => {
    const f = form();
    return { date: f.querySelector<HTMLInputElement>('input[type="date"]')!, nums: [...f.querySelectorAll<HTMLInputElement>('input[type="number"]')] };
  };

  it('預設今天；檢驗單寫 k/µL 的小數會乘 1,000；加進曲線、存本機並 POST', async () => {
    const api = offlineApi();
    renderWithLang(<LabsPage circleId={C} lang="zh-TW" />);
    await screen.findByText('目前用示範資料顯示，離線也能看');
    expect(inputs().date.value).toBe('2026-12-10');
    expect(within(form()).getByText('(D+274)')).toBeTruthy();

    // 空白送出不做事
    fireEvent.submit(form().querySelector('form')!);
    expect(api.posts()).toHaveLength(0);

    fireEvent.change(inputs().date, { target: { value: '2026-03-16' } });
    const [wbc, hb, plt] = inputs().nums;
    fireEvent.change(wbc!, { target: { value: '0.15' } });
    fireEvent.change(hb!, { target: { value: '9' } });
    fireEvent.change(plt!, { target: { value: '18000' } });
    fireEvent.submit(form().querySelector('form')!);

    expect(within(form()).getByRole('button', { name: /已加入/ })).toBeTruthy();
    expect(dayCard().head.querySelector('strong')!.textContent).toBe('D+5');
    expect(dayCard().vals.白血球!.value).toBe('150 /µL');
    const saved = { day: 5, date: '2026-03-16', wbc: 150, hb: 9, plt: 18000 };
    expect(JSON.parse(localStorage.getItem(`wl-labs-${C}`)!)).toEqual([saved]);
    await waitFor(() => expect(api.posts(`/circles/${C}/labs`)[0]!.body).toEqual({ date: '2026-03-16', dayOffset: 5, wbc: 150, hb: 9, plt: 18000 }));
    expect(inputs().nums.map((i) => i.value)).toEqual(['', '', '']);
  });

  it('初次載入還沒回來就新增紀錄：載入完成後，新增的那筆仍在而且維持選取', async () => {
    let answer: (r: Response) => void = () => {};
    const api = fakeApi();
    api.fetchMock.mockImplementationOnce(() => new Promise<Response>((r) => { answer = r; }));
    renderWithLang(<LabsPage circleId={C} lang="zh-TW" />);
    fireEvent.change(inputs().date, { target: { value: '2026-03-16' } });
    fireEvent.change(inputs().nums[0]!, { target: { value: '0.15' } });
    fireEvent.submit(form().querySelector('form')!);
    expect(dayCard().head.querySelector('strong')!.textContent).toBe('D+5');

    // 後端這時才回應：沒有任何紀錄
    answer(new Response(JSON.stringify([]), { status: 200, headers: { 'content-type': 'application/json' } }));
    expect(await screen.findByText(/照護圈還沒有檢驗紀錄/)).toBeTruthy();
    expect(dayCard().head.querySelector('strong')!.textContent).toBe('D+5');
    expect(dayCard().vals.白血球!.value).toBe('150 /µL');
  });

  it('移植第 20 天以後的紀錄：畫在長期趨勢圖，並顯示說明', async () => {
    offlineApi();
    renderWithLang(<LabsPage circleId={C} lang="zh-TW" />);
    await screen.findByText('目前用示範資料顯示，離線也能看');
    const [wbc, , plt] = inputs().nums;
    fireEvent.change(wbc!, { target: { value: '4200' } });
    fireEvent.change(plt!, { target: { value: '1.5' } });
    fireEvent.submit(form().querySelector('form')!);
    expect(await screen.findByText(/有 1 筆紀錄在移植第 20 天之後/)).toBeTruthy();
    const lt = screen.getByRole('region', { name: '從確診到今天' });
    expect(within(lt).getByText('4,200')).toBeTruthy();
    expect(within(lt).getByText('2026-12-10 · /µL')).toBeTruthy();
  });
});

describe('LongTermChart', () => {
  it('從確診白血球到最近一次，列出基因檢測結果', () => {
    renderWithLang(<LongTermChart lang="zh-TW" />);
    const lt = screen.getByRole('region', { name: '從確診到今天' });
    expect(within(lt).getByText('143,460')).toBeTruthy();
    expect(within(lt).getByText('2026-11-30 · /µL')).toBeTruthy();
    expect(within(lt).getByText('2026-02')).toBeTruthy();
    expect(lt.querySelectorAll('li[data-result="not-detected"]').length).toBe(5);
    expect(within(lt).getAllByText('和捐贈者一致')).toHaveLength(3);
  });

  it('同一天以使用者的紀錄為準；沒有白血球時沿用前一筆', () => {
    renderWithLang(<LongTermChart lang="en" extra={[{ date: '2026-11-30', wbc: 3333, hb: null, plt: null }, { date: '2026-12-05', wbc: null, hb: 10, plt: 1 }, { wbc: 1, hb: 1, plt: 1 }]} />, 'en');
    const lt = screen.getByRole('region', { name: 'From diagnosis to today' });
    expect(within(lt).getByText('3,333')).toBeTruthy();
    expect(within(lt).getByText('2026-11-30 · /µL')).toBeTruthy();
    expect(within(lt).getAllByText('Matches donor')).toHaveLength(3);
  });
});

describe('LabsPage 英文', () => {
  it('英文文案與比較標籤', async () => {
    offlineApi();
    renderWithLang(<LabsPage circleId={C} lang="en" />, 'en');
    await screen.findByText('Showing demo data (works offline)');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('The rebirth curve');
    const card = screen.getByRole('region', { name: '20 days around the transplant' });
    expect(within(card).getByText('Normal range')).toBeTruthy();
    expect(within(card).getAllByText('Below normal')).toHaveLength(2);
    expect(screen.getByText(/^Avoid raw/)).toBeTruthy();
  });
});
