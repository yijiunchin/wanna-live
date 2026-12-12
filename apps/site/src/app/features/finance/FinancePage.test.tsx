// @vitest-environment happy-dom
// 費用試算頁：預設數字、帶入小盧藥費與收據、自訂一次性收支、語言切換。
// 預期金額依 estimate.ts 的慣例手算（藥費第 1..N 天每日扣、每月淨額第 30、60…天入帳）。
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installDom, renderWithLang } from '../test-utils';
import FinancePage from './FinancePage';

installDom();
beforeEach(() => localStorage.clear());
afterEach(cleanup);

const results = (name: string) => screen.getByRole('region', { name });
const numberInputs = (c: HTMLElement) => [...c.querySelectorAll<HTMLInputElement>('input[type="number"]')];

describe('FinancePage（zh-TW）', () => {
  it('預設數字：每月淨收入為正、藥費空白，全程撐得住，只需準備安全線 NT$50,000', () => {
    renderWithLang(<FinancePage circleId="c1" lang="zh-TW" />);
    const r = results('估算結果');
    expect(within(r).getByText('NT$50,000')).toBeTruthy();
    expect(within(r).getByText('沒有缺口')).toBeTruthy();
    expect(within(r).getByText('全程撐得住')).toBeTruthy();
    // 藥費空白時提醒結果可能太樂觀
    expect(within(r).getByText(/藥費還沒填/)).toBeTruthy();
    // 180 天被選取
    expect(screen.getByRole('radio', { name: /180/ }).getAttribute('aria-checked')).toBe('true');
  });

  it('帶入小盧藥費 NT$2,009／天：第 145 天跌破安全線，最大缺口 NT$59,611', () => {
    // B_d = 300000 − 2009d + 10000·floor(d/30)；B_d < 50000 最早在 d=145（290000 < 291305）。
    // 最低點 d=179：300000 − 359611 + 50000 = −9611 → 缺口 59,611、需準備 50000 + 309611 = 359,611。
    const { container } = renderWithLang(<FinancePage circleId="c1" lang="zh-TW" />);
    fireEvent.click(screen.getByRole('button', { name: /帶入小盧的實際藥費/ }));
    expect(screen.getByText(/這是小盧的收據金額/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /帶入小盧的實際藥費/ })).toBeNull();
    const r = results('估算結果');
    expect(within(r).getByText('第 145 天')).toBeTruthy();
    expect(within(r).getByText('NT$59,611')).toBeTruthy();
    expect(within(r).getByText('NT$359,611')).toBeTruthy();
    expect(within(r).getByText(/最低點在第 179 天，餘額約 -NT\$9,611/)).toBeTruthy();
    expect(within(r).queryByText(/藥費還沒填/)).toBeNull();

    // 自己改藥費後，「小盧收據」說明消失
    const drug = numberInputs(container).find((i) => i.placeholder)!;
    fireEvent.change(drug, { target: { value: '100' } });
    expect(screen.queryByText(/這是小盧的收據金額/)).toBeNull();
  });

  it('天數：點 30 天或直接輸入；超出範圍時夾在 1..3650', () => {
    const { container } = renderWithLang(<FinancePage circleId="c1" lang="zh-TW" />);
    fireEvent.click(screen.getByRole('radio', { name: /^30/ }));
    expect(screen.getByRole('radio', { name: /^30/ }).getAttribute('aria-checked')).toBe('true');
    const daysInput = container.querySelector<HTMLInputElement>('input[aria-label="要估幾天"]')!;
    expect(daysInput.value).toBe('30');
    fireEvent.change(daysInput, { target: { value: '0' } });
    // 0 天視為 1 天：沒有任何預設天數被選取
    expect(screen.queryAllByRole('radio', { checked: true }).filter((r) => /天/.test(r.textContent ?? ''))).toHaveLength(0);
  });

  it('期初現金低於安全線：一開始就不夠', () => {
    const { container } = renderWithLang(<FinancePage circleId="c1" lang="zh-TW" />);
    const [, start] = numberInputs(container);
    fireEvent.change(start!, { target: { value: '10000' } });
    expect(within(results('估算結果')).getByText('一開始就不夠')).toBeTruthy();
  });

  it('新增一筆一次性支出、改成收入、再刪掉', async () => {
    const { container } = renderWithLang(<FinancePage circleId="c1" lang="zh-TW" />);
    fireEvent.click(screen.getByRole('button', { name: /新增一筆/ }));
    const row = container.querySelector('input:not([type])')!.closest('div')!.parentElement as HTMLElement;
    const [day, amount] = within(row).getAllByRole('spinbutton') as HTMLInputElement[];
    expect(day!.value).toBe('30');
    // 第 30 天一次支出 300,000：B_30 = 300000 + 10000 − 300000 = 10000 → 缺口 40,000
    fireEvent.change(amount!, { target: { value: '300000' } });
    fireEvent.change(within(row).getByRole('textbox'), { target: { value: '住院自費' } });
    const r = results('估算結果');
    expect(within(r).getByText('NT$40,000')).toBeTruthy();
    expect(within(r).getByText('第 30 天')).toBeTruthy();

    fireEvent.click(within(row).getByRole('radio', { name: '收入' }));
    expect(within(row).getByRole('radio', { name: '收入' }).getAttribute('aria-checked')).toBe('true');
    expect(within(r).getByText('全程撐得住')).toBeTruthy();

    fireEvent.change(day!, { target: { value: '45' } });
    fireEvent.click(within(row).getByRole('button', { name: '刪除' }));
    await waitFor(() => expect(container.querySelectorAll('button[aria-label="刪除"]')).toHaveLength(0));
  });

  it('帶入小盧第一次住院的 9 張收據：天數改成 60，顯示參考資料標示與說明', () => {
    const { container } = renderWithLang(<FinancePage circleId="c1" lang="zh-TW" />);
    fireEvent.click(screen.getByRole('button', { name: /帶入小盧第一次住院/ }));
    expect(container.querySelectorAll('button[aria-label="刪除"]').length).toBe(9);
    expect(container.querySelector<HTMLInputElement>('input[aria-label="要估幾天"]')!.value).toBe('60');
    expect(screen.getByRole('note')).toBeTruthy();
    expect(screen.getByText(/第一次住院 54 天/)).toBeTruthy();
  });
});

describe('FinancePage（en）', () => {
  it('英文版文案與單位；收據說明用英文標籤', () => {
    const { container } = renderWithLang(<FinancePage circleId="c1" lang="en" />, 'en');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Will the money hold?');
    expect(screen.getByText('/day')).toBeTruthy();
    expect(within(results('Results')).getByText('Never short')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Use Lu's actual cost/ }));
    expect(within(results('Results')).getByText('Day 145')).toBeTruthy();
    expect(within(results('Results')).getByText(/drops below the safety line on day 145/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Load the 9 receipts/ }));
    const labels = [...container.querySelectorAll<HTMLInputElement>('input:not([type])')].map((i) => i.value);
    expect(labels.length).toBe(9);
    expect(labels).toContain('Emergency visit');
    expect(labels.some((l) => /[\u4e00-\u9fff]/.test(l))).toBe(false);
  });
});

describe('FinancePage 按月記帳', () => {
  // 預期值：舊版 Excel 驗收「第 2 月入帳」情境（packages/finance/src/case.test.ts 已對過 R 輸出）。
  // 第 1 月：54,000 − 84,000 = −30,000，期初 10,000 → 月底 −20,000；第 12 月底 −11,000；所需期初 30,000。
  const openMonthly = (lang: 'zh-TW' | 'en' = 'zh-TW') => {
    const view = renderWithLang(<FinancePage circleId="c1" lang={lang} />, lang);
    fireEvent.click(screen.getByRole('radio', { name: lang === 'en' ? 'Month by month' : '按月記帳' }));
    return view;
  };

  it('預設帶入示範數字：第 1 月就不夠，最多差 NT$20,000，第 1 月開始要有 NT$30,000', () => {
    openMonthly();
    expect(screen.getByRole('radio', { name: '按月記帳' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText(/虛構家庭，不是小盧的實際收支/)).toBeTruthy();
    const r = results('按月估算結果');
    expect(within(r).getByText('NT$30,000')).toBeTruthy();
    expect(within(r).getByText('NT$20,000')).toBeTruthy();
    expect(within(r).getByText('第 1 月')).toBeTruthy();
    expect(within(r).getByText('第 12 月底餘額')).toBeTruthy();
    expect(within(r).getByText('-NT$11,000')).toBeTruthy();
    // 表格最後一欄是月底餘額：第 2 月 20,000
    const table = screen.getByRole('region', { name: '每月收支表' });
    const row2 = within(table).getByRole('rowheader', { name: '第 2 月' }).closest('tr')!;
    expect(within(row2).getByText('NT$20,000')).toBeTruthy();
  });

  it('期初現金改成 30,000：每個月底都撐得住', () => {
    openMonthly();
    fireEvent.change(screen.getByLabelText(/第 1 月開始時手上的現金/), { target: { value: '30000' } });
    const r = results('按月估算結果');
    expect(within(r).getByText('沒有缺口')).toBeTruthy();
    expect(within(r).getByText('每個月底都撐得住')).toBeTruthy();
    // 第 12 月底 30,000 − 21,000 = 9,000
    expect(within(r).getByText('NT$9,000')).toBeTruthy();
  });

  it('第 3 月改成未核對：只算到第 2 月，後面顯示未計算', () => {
    openMonthly();
    fireEvent.change(screen.getByLabelText('第 3 月 資料狀態'), { target: { value: 'unverified' } });
    const r = results('按月估算結果');
    expect(within(r).getByText(/只算到第 2 月/)).toBeTruthy();
    expect(within(r).getByText('第 2 月底餘額')).toBeTruthy();
    expect(screen.getAllByText('未計算')).toHaveLength(10);
  });

  it('改金額會重算；空欄會指出月份與欄位；清空後提示先核對第 1 月', () => {
    openMonthly();
    // 第 2 月理賠改成 0：等於 Excel「首年未入帳」情境，累計淨流出第 12 月最低 −81,000 → 所需期初 81,000（deterministic_monthly.csv none 的 peak_reserve）。
    fireEvent.change(screen.getByLabelText('第 2 月 理賠入帳'), { target: { value: '0' } });
    expect(within(results('按月估算結果')).getByText('NT$81,000')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('第 4 月 交通'), { target: { value: '' } });
    expect(screen.getByRole('alert').textContent).toMatch(/第 4 月的「交通」還沒填/);
    fireEvent.click(screen.getByRole('button', { name: /清空重填/ }));
    expect(screen.getByRole('alert').textContent).toMatch(/第 1 月還沒核對/);
    expect(screen.queryByText(/虛構家庭/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /帶入示範數字/ }));
    expect(within(results('按月估算結果')).getByText('NT$30,000')).toBeTruthy();
  });

  it('English labels', () => {
    openMonthly('en');
    const r = results('Monthly results');
    expect(within(r).getByText('Month 1')).toBeTruthy();
    expect(within(r).getByText(/runs short at the end of month 1, by up to NT\$20,000/)).toBeTruthy();
    expect(screen.getByLabelText('Month 2 Insurance paid out')).toBeTruthy();
  });
});
