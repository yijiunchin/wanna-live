// @vitest-environment happy-dom
// 首年準備金與依療程回推：畫面上的數字對照手算答案。
// 合成案例第 176 天：住院 110,000 元＋本人高鐵 1,350 元，補前 -74,400 元
//   → 守住 20,000 元要補 94,400 元；只求付清補 74,400 元。
// 家長示範案例：期初 80,000，第 210 天付 30,000，第 217 天付 10,000＋臨時支出。
//   臨時支出 45,000 → 第 217 天餘額 -5,000，守住 20,000 補 25,000；只求付清補 5,000。
// 療程 2 年（730 天）：第 1 天付 10,000、每 30 天付 8,000 共 24 次、第 45 天理賠 5,000
//   → 最大淨流出 197,000＋保留 2,000＝199,000；第 30 天餘額 -3,000，補 5,000 回到 2,000。
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeApi, installDom, renderWithLang } from '../../test-utils';
import FinancePage from '../FinancePage';

installDom();
beforeEach(() => {
  localStorage.clear();
  fakeApi();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const openYear = (lang: 'zh-TW' | 'en' = 'zh-TW') => {
  const view = renderWithLang(<FinancePage circleId="c1" lang={lang} />, lang);
  fireEvent.click(screen.getByRole('radio', { name: lang === 'en' ? 'First-year reserve' : '首年準備金' }));
  return view;
};
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const result = () => screen.getByLabelText(/首次需補|First top-up/);

describe('首年準備金', () => {
  it('預設 320,000 元、守住 20,000 元：第 176 天要補 94,400 元', () => {
    openYear();
    const r = result();
    expect(within(r).getByText('第 176 天（約 5.8 個月）')).toBeTruthy();
    expect(within(r).getByText('94,400 元')).toBeTruthy();
    expect(within(r).getByText('補前餘額 -74,400 元，補後達到 20,000 元的門檻。')).toBeTruthy();
  });

  it('切到只求付清：同一天只補 74,400 元', () => {
    openYear();
    fireEvent.click(screen.getByRole('radio', { name: '只求付清' }));
    expect(within(result()).getByText('74,400 元')).toBeTruthy();
    expect(within(result()).getByText(/只求付清 · 首次需補/)).toBeTruthy();
  });

  it('查看依據：列出當天的交易與補款', () => {
    openYear();
    fireEvent.click(screen.getByRole('button', { name: '查看這筆的依據' }));
    const ev = screen.getByRole('region', { name: /第 176 天.*的交易依據/ });
    expect(within(ev).getByText('住院醫療與退款')).toBeTruthy();
    expect(within(ev).getByText('流出 110,000 元')).toBeTruthy();
    expect(within(ev).getByText('流出 1,350 元')).toBeTruthy();
    expect(within(ev).getByText('94,400 元')).toBeTruthy();
    fireEvent.click(within(ev).getByRole('button', { name: '關閉' }));
    expect(screen.queryByRole('region', { name: /交易依據/ })).toBeNull();
  });

  it('快速試算：剛好備足就全年不用補，少 1 元就要補；期初不足在開始前就要補', () => {
    openYear();
    fireEvent.click(screen.getByText('快速試算'));
    fireEvent.click(screen.getByRole('button', { name: /剛好備足全年/ }));
    expect(within(result()).getByText('全年足夠')).toBeTruthy();
    expect(within(result()).getByText('0 元')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /比全年所需少 1 元/ }));
    expect(within(result()).getByText('1 元')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /期初不足/ }));
    expect((screen.getByLabelText('我目前可動用') as HTMLInputElement).value).toBe('19000');
    expect(within(result()).getByText('開始前')).toBeTruthy();
    expect(within(result()).getByText('1,000 元')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /回到預設金額/ }));
    expect(within(result()).getByText('94,400 元')).toBeTruthy();
  });

  it('金額可含千分位；不合格的金額顯示提示', () => {
    openYear();
    fireEvent.change(screen.getByLabelText('我目前可動用'), { target: { value: '320,000' } });
    expect(within(result()).getByText('94,400 元')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('我目前可動用'), { target: { value: '32,00' } });
    expect(screen.getByRole('alert').textContent).toMatch(/請輸入有效的整數金額/);
  });

  it('兩種策略比較與全年曲線', () => {
    openYear();
    fireEvent.click(screen.getByText('比較兩種策略的全年準備金'));
    expect(screen.getByText(/兩種策略各自從期初重算/)).toBeTruthy();
    tab('全年曲線');
    expect(screen.getByRole('img', { name: /治療首年的家庭現金餘額.*第 176 天.*需補 94,400 元/ })).toBeTruthy();
    const zoom = screen.getByRole('button', { name: '放大首次補款前後' });
    fireEvent.click(zoom);
    expect(screen.getByRole('button', { name: '返回全年' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('補款清單：第一筆在第 176 天，可翻頁、可查交易', () => {
    openYear();
    tab('補款清單');
    const table = screen.getByRole('table');
    const rows = within(table).getAllByRole('row');
    expect(rows[1]!.textContent).toContain('第 176 天');
    expect(rows[1]!.textContent).toContain('94,400');
    expect(screen.getByText(/逐筆補入後，365 天的日終餘額都至少有 20,000 元/)).toBeTruthy();
    const pager = screen.queryByText(/第 1 \/ \d+ 頁/);
    if (pager) {
      fireEvent.click(screen.getByRole('button', { name: '下一頁' }));
      expect(screen.getByText(/第 2 \/ \d+ 頁/)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: '上一頁' }));
    }
    fireEvent.click(within(rows[1]!).getByRole('button', { name: '查交易' }));
    expect(screen.getByRole('region', { name: /第 176 天.*的交易依據/ })).toBeTruthy();
  });

  it('臨時支出：家長示範案例，多付 45,000 元', () => {
    openYear();
    tab('臨時支出');
    expect(screen.getByText(/守住保留餘額：第 217 天（約 7.1 個月）補 10,000 元；只求付清：全年免補/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('第 217 天臨時多付多少錢（元）'), { target: { value: '45000' } });
    expect(
      screen.getByText('第 217 天（約 7.1 個月）補款前餘額 -5,000 元。守住保留餘額：第 217 天（約 7.1 個月）補 25,000 元；只求付清：第 217 天（約 7.1 個月）補 5,000 元。'),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText('第 217 天臨時多付多少錢（元）'), { target: { value: '-1' } });
    expect(screen.getByText(/請輸入 0 至 999,999,999 的整數金額/)).toBeTruthy();
  });

  it('多情境：權重合計不是 100 就提示；調整支出條件會改變總覽', () => {
    openYear();
    tab('臨時支出');
    expect(screen.getByText(/有權重的 3 種情境中，\d 種曾低於所選門檻/)).toBeTruthy();
    const weights = screen.getAllByLabelText('權重（%）');
    fireEvent.change(weights[0]!, { target: { value: '50' } });
    expect(screen.getByText(/請確認權重合計 100%/)).toBeTruthy();
    fireEvent.change(weights[0]!, { target: { value: '60' } });

    fireEvent.click(screen.getByLabelText('跨縣市搭高鐵'));
    fireEvent.change(screen.getByLabelText('額外支出（元）'), { target: { value: '1000' } });
    fireEvent.change(screen.getByLabelText('自訂額外費用發生日（第幾天）'), { target: { value: '400' } });
    expect(screen.getAllByRole('alert')[0]!.textContent).toMatch(/1–365 天/);
    fireEvent.change(screen.getByLabelText('自訂額外費用發生日（第幾天）'), { target: { value: '176' } });
    tab('試算總覽');
    // 拿掉本人高鐵（含第 176 天的 1,350 元）、加上 1,000 元：首次補款少於 94,400 元
    const need = Number(within(result()).getAllByText(/^\d[\d,]* 元$/)[0]!.textContent!.replace(/[^\d]/g, ''));
    expect(need).toBeLessThan(94400);
  });

  it('資料與工具：下載合成案例 CSV；壞掉的 Excel 不會載入', async () => {
    const create = vi.fn(() => 'blob:x');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    openYear();
    tab('資料與工具');
    expect((screen.getByRole('button', { name: /另存新版 Excel/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /下載合成案例資料/ }));
    expect(create).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);

    const input = screen.getByLabelText('選取原 Excel 活頁簿');
    fireEvent.change(input, { target: { files: [new File([new Uint8Array([1, 2, 3])], 'bad.xlsx')] } });
    await waitFor(() => expect(screen.getByText(/^未載入。/)).toBeTruthy());
  });

  it('首次使用測試紀錄：計時、記下操作並下載', () => {
    let saved: Blob | undefined;
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: (b: Blob) => {
          saved = b;
          return 'blob:x';
        },
        revokeObjectURL: vi.fn(),
      }),
    );
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    openYear();
    tab('資料與工具');
    fireEvent.click(screen.getByRole('button', { name: '開始計時' }));
    expect(screen.getByText('測試計時中。')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '完成任務' }));
    expect(screen.getByText(/已記錄操作，耗時 \d+ 秒/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('測試觀察'), { target: { value: '找不到查交易' } });
    fireEvent.click(screen.getByRole('button', { name: /下載測試紀錄/ }));
    expect(saved).toBeInstanceOf(Blob);
  });

  it('English', () => {
    openYear('en');
    expect(within(result()).getByText('Day 176 (about 5.8 months)')).toBeTruthy();
    expect(within(result()).getByText('NT$94,400')).toBeTruthy();
    tab('Unexpected costs');
    expect(screen.getByText(/To keep your cash buffer: NT\$10,000 on day 217/)).toBeTruthy();
  });
});

describe('依療程回推', () => {
  const openCourse = (lang: 'zh-TW' | 'en' = 'zh-TW') => {
    renderWithLang(<FinancePage circleId="c1" lang={lang} />, lang);
    fireEvent.click(screen.getByRole('radio', { name: lang === 'en' ? 'From the treatment course' : '依療程回推' }));
  };

  it('療程 2 年：期初需備 199,000 元，第 30 天首次補 5,000 元，還差 184,000 元', () => {
    openCourse();
    const r = screen.getAllByRole('status').find((x) => x.textContent?.includes('期初需備'))!;
    expect(r.textContent).toContain('期初需備 199,000 元');
    expect(r.textContent).toContain('療程 2 年，按 730 天試算。以手上 15,000 元，第 30 天（約 1.0 個月）首次需補 5,000 元。');
    expect(r.textContent).toContain('現在還差 184,000 元');
  });

  it('新增療程結束後的收支會提示未計入；刪除、回到示範', () => {
    openCourse();
    fireEvent.click(screen.getByRole('button', { name: /新增一筆收支/ }));
    const days = screen.getAllByLabelText('第幾天');
    fireEvent.change(days[2]!, { target: { value: '800' } });
    expect(screen.getByText('有 1 筆在療程結束後，本次未計入。')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: '移除這筆收支' })[2]!);
    expect(screen.queryByText(/本次未計入/)).toBeNull();
    fireEvent.change(screen.getByLabelText('預估療程（年，可填小數）'), { target: { value: '' } });
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /回到示範假設/ }));
    expect(screen.getByText('期初需備 199,000 元')).toBeTruthy();
  });

  it('English', () => {
    openCourse('en');
    expect(screen.getByText('Starting cash needed: NT$199,000')).toBeTruthy();
  });
});

describe('存檔', () => {
  it('首年準備金的資金、門檻與策略會存進帳號', async () => {
    const PATH = '/circles/c1/finance-plan';
    const api = fakeApi((r) => (r.path === PATH ? { json: r.method === 'GET' ? { plan: null, updatedAt: null, updatedBy: null } : { plan: r.body } } : undefined));
    renderWithLang(<FinancePage circleId="c1" lang="zh-TW" />);
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/修改後會自動儲存/));
    fireEvent.click(screen.getByRole('radio', { name: '首年準備金' }));
    fireEvent.click(screen.getByRole('radio', { name: '只求付清' }));
    fireEvent.change(screen.getByLabelText('我目前可動用'), { target: { value: '100000' } });
    await waitFor(() => expect(api.calls.filter((c) => c.method === 'PUT').length).toBeGreaterThan(0), { timeout: 2000 });
    const last = api.calls.filter((c) => c.method === 'PUT').at(-1)!.body as { plan: { mode: string; year: unknown } };
    expect(last.plan.mode).toBe('year');
    expect(last.plan.year).toEqual({ cash: 100000, floor: 20000, keep: false });
  });
});
