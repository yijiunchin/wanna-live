// @vitest-environment happy-dom
// 營養頁：離線建議菜單、住院模式（提醒、喝水、體重）、進食比例、自訂菜單與禁忌警示、伺服器菜單與進食紀錄。
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type ApiReply, fakeApi, freezeDate, installDom, offlineApi, renderWithLang } from '../test-utils';
import NutritionPage from './NutritionPage';

installDom();

const C = 'c1';
const DATE = '2026-12-10';
const plan = () => screen.getByRole('region', { name: '一日菜單' });
const mealItems = () => [...plan().querySelectorAll(':scope ol > li')] as HTMLElement[];
const dishesOf = (li: HTMLElement) => [...li.querySelectorAll(':scope > ul > li')].map((x) => x.textContent);
const dayLog = () => JSON.parse(localStorage.getItem(`wl-nutrition-${C}-${DATE}`) ?? 'null');

beforeEach(() => {
  localStorage.clear();
  freezeDate(new Date(2026, 11, 10, 15, 0));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('NutritionPage 離線', () => {
  it('顯示離線建議菜單：五餐、早午晚餐都帶高蛋白補品；禁忌清單與出處', async () => {
    const api = offlineApi();
    renderWithLang(<NutritionPage circleId={C} lang="zh-TW" />);
    await screen.findByText('目前用示範資料顯示，離線也能看');
    expect(api.gets()[0]!.query.get('inpatient')).toBe('0');
    expect(mealItems()).toHaveLength(5);
    expect(dishesOf(mealItems()[0]!)).toEqual(['白粥', '全熟蒸蛋', '燙青菜', '高蛋白補品']);
    expect(dishesOf(mealItems()[1]!)).toEqual(['香蕉', '蘇打餅乾']);
    expect(within(plan()).queryByRole('note')).toBeNull();
    const avoid = screen.getByRole('region', { name: '先不要吃' });
    expect(avoid.querySelectorAll('li')).toHaveLength(6);
    expect(screen.getByText('列了 6 項禁忌')).toBeTruthy();
    // 住院模式預設關
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByRole('region', { name: '今天的提醒' })).toBeNull();
  });

  it('點進食比例：存本機並 POST（中文菜名）', async () => {
    const api = offlineApi();
    renderWithLang(<NutritionPage circleId={C} lang="zh-TW" />);
    await screen.findByText('目前用示範資料顯示，離線也能看');
    const g = screen.getByRole('radiogroup', { name: '早餐 吃了多少' });
    fireEvent.click(within(g).getByRole('radio', { name: /75%/ }));
    expect(within(g).getByRole('radio', { name: /75%/ }).getAttribute('aria-checked')).toBe('true');
    expect(dayLog().eaten).toEqual({ 'breakfast-1': 75 });
    expect(api.posts(`/circles/${C}/meals`)[0]!.body).toEqual({ date: DATE, slot: 'breakfast', plan: '白粥、全熟蒸蛋、燙青菜、高蛋白補品', eatenPct: 75 });
  });
});

describe('住院模式', () => {
  it('打開後：記住模式、用住院參數重抓菜單、顯示預設提醒與醫院餐標籤', async () => {
    const api = offlineApi();
    renderWithLang(<NutritionPage circleId={C} lang="zh-TW" />);
    await screen.findByText('目前用示範資料顯示，離線也能看');
    fireEvent.click(screen.getByRole('switch'));
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
    expect(localStorage.getItem(`wl-nutrition-inpatient-${C}`)).toBe('true');
    await waitFor(() => expect(api.gets().some((c) => c.query.get('inpatient') === '1')).toBe(true));
    const card = screen.getByRole('region', { name: '今天的提醒' });
    // 量體重 + 五餐 + 五次喝水，依時間排序
    const rem = within(card).getAllByRole('button', { pressed: false }).filter((b) => b.querySelector('span'));
    expect(rem).toHaveLength(11);
    expect(rem[0]!.textContent).toMatch(/07:00.*量體重/);
    expect(within(plan()).getAllByText('醫院餐')).toHaveLength(5);

    fireEvent.click(rem[0]!);
    expect(rem[0]!.getAttribute('aria-pressed')).toBe('true');
    expect(dayLog().done).toEqual({ weigh: true });
    fireEvent.click(rem[0]!);
    expect(rem[0]!.getAttribute('aria-pressed')).toBe('false');
  });

  it('喝水：加減一杯（不低於 0）、改目標杯數（夾在 1..20）；蛋白質進度隨進食比例變化', async () => {
    localStorage.setItem(`wl-nutrition-inpatient-${C}`, 'true');
    offlineApi();
    renderWithLang(<NutritionPage circleId={C} lang="zh-TW" />);
    const card = await screen.findByRole('region', { name: '今天的提醒' });
    expect(within(card).getByText('0 / 8 杯')).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: '-1' }));
    expect(within(card).getByText('0 / 8 杯')).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: /喝了一杯/ }));
    fireEvent.click(within(card).getByRole('button', { name: /喝了一杯/ }));
    expect(within(card).getByText('2 / 8 杯')).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: '-1' }));
    expect(dayLog().water).toBe(1);
    const goal = card.querySelector<HTMLInputElement>('input[max="20"]')!;
    fireEvent.change(goal, { target: { value: '50' } });
    expect(within(card).getByText('1 / 20 杯')).toBeTruthy();
    fireEvent.change(goal, { target: { value: '' } });
    expect(within(card).getByText('1 / 1 杯')).toBeTruthy();

    // 四份有蛋白質的餐：早餐吃一半 → 0.5 / 4；午餐吃完 → 1.5 / 4
    expect(within(card).getByText('有蛋白質的餐吃了 0 / 4 份')).toBeTruthy();
    fireEvent.click(within(screen.getByRole('radiogroup', { name: '早餐 吃了多少' })).getByRole('radio', { name: /50%/ }));
    expect(within(card).getByText('有蛋白質的餐吃了 0.5 / 4 份')).toBeTruthy();
    fireEvent.click(within(screen.getByRole('radiogroup', { name: '午餐 吃了多少' })).getByRole('radio', { name: /100%/ }));
    expect(within(card).getByText('有蛋白質的餐吃了 1.5 / 4 份')).toBeTruthy();
  });

  it('體重：大於 0 才記下，並自動勾選「量體重」', async () => {
    localStorage.setItem(`wl-nutrition-inpatient-${C}`, 'true');
    offlineApi();
    renderWithLang(<NutritionPage circleId={C} lang="zh-TW" />);
    const card = await screen.findByRole('region', { name: '今天的提醒' });
    const input = within(card).getByRole('spinbutton', { name: '今天的體重' });
    fireEvent.change(input, { target: { value: '0' } });
    fireEvent.submit(input.closest('form')!);
    expect(dayLog()).toBeNull();
    fireEvent.change(input, { target: { value: '62.4' } });
    fireEvent.submit(input.closest('form')!);
    expect(within(card).getByText(/62\.4 公斤/)).toBeTruthy();
    expect(dayLog()).toMatchObject({ weight: 62.4, done: { weigh: true } });
    expect((input as HTMLInputElement).value).toBe('');
  });
});

describe('自訂菜單', () => {
  it('輸入禁忌食物會警示並推薦替代；儲存後標成自訂、列出警示；可恢復建議', async () => {
    offlineApi();
    renderWithLang(<NutritionPage circleId={C} lang="zh-TW" />);
    await screen.findByText('目前用示範資料顯示，離線也能看');
    fireEvent.click(screen.getByRole('button', { name: '午餐 改菜單' }));
    const lunch = mealItems()[2]!;
    const input = within(lunch).getByRole('textbox');
    expect(within(lunch).getByRole('button', { name: /加入/ }).hasAttribute('disabled')).toBe(true);

    fireEvent.change(input, { target: { value: '生魚片' } });
    expect(within(lunch).getByRole('alert').textContent).toMatch(/這在「先不要吃」清單上/);
    const recs = within(lunch).getByRole('complementary', { name: '推薦這一餐' });
    // 生食的替代：清蒸魚已在菜單上，所以推全熟蒸蛋
    expect(within(recs).getAllByRole('button')[0]!.textContent!.trim()).toBe('全熟蒸蛋');
    fireEvent.submit(input.closest('form')!);
    expect(within(lunch).queryByRole('alert')).toBeNull();

    // 移除兩道、從推薦加一道、用頓號一次加兩道（重複的不再加）
    fireEvent.click(within(lunch).getByRole('button', { name: '移除 軟飯' }));
    fireEvent.click(within(lunch).getByRole('button', { name: '移除 炒青菜' }));
    fireEvent.click(within(recs).getByRole('button', { name: /家常豆腐/ }));
    fireEvent.change(input, { target: { value: '地瓜粥、生魚片' } });
    fireEvent.submit(input.closest('form')!);
    // 輸入框還沒按加入的字，儲存時一起加進去
    fireEvent.change(input, { target: { value: '南瓜湯' } });
    fireEvent.click(within(lunch).getByRole('button', { name: /儲存/ }));

    await waitFor(() => expect(within(mealItems()[2]!).getByText('自訂')).toBeTruthy());
    expect(dishesOf(mealItems()[2]!)).toEqual(['清蒸魚（全熟）', '豆腐湯', '高蛋白補品', '生魚片', '家常豆腐', '地瓜粥', '南瓜湯']);
    expect(within(mealItems()[2]!).getByRole('note').textContent).toMatch(/這餐有「先不要吃」的東西/);
    expect(JSON.parse(localStorage.getItem(`wl-nutrition-menu-${C}`)!)['lunch-1'].dishes).toContain('南瓜湯');

    // 再編輯一次：有「恢復建議」
    fireEvent.click(screen.getByRole('button', { name: '午餐 改菜單' }));
    fireEvent.click(within(mealItems()[2]!).getByRole('button', { name: /恢復建議/ }));
    await waitFor(() => expect(within(mealItems()[2]!).queryByText('自訂')).toBeNull());
    expect(JSON.parse(localStorage.getItem(`wl-nutrition-menu-${C}`)!)).toEqual({});
  });

  it('清空菜時提示；取消不存；「全部恢復建議菜單」清掉所有自訂', async () => {
    localStorage.setItem(`wl-nutrition-menu-${C}`, JSON.stringify({ 'snack-1': { slot: 'snack', time: '10:30', dishes: ['布丁'] } }));
    offlineApi();
    renderWithLang(<NutritionPage circleId={C} lang="zh-TW" />);
    await waitFor(() => expect(dishesOf(mealItems()[1]!)).toEqual(['布丁']));
    fireEvent.click(screen.getAllByRole('button', { name: '點心 改菜單' })[0]!);
    fireEvent.click(within(mealItems()[1]!).getByRole('button', { name: '移除 布丁' }));
    expect(within(mealItems()[1]!).getByText(/還沒有菜/)).toBeTruthy();
    fireEvent.click(within(mealItems()[1]!).getByRole('button', { name: '取消' }));
    expect(dishesOf(mealItems()[1]!)).toEqual(['布丁']);

    fireEvent.click(screen.getByRole('button', { name: /全部恢復建議菜單/ }));
    expect(dishesOf(mealItems()[1]!)).toEqual(['香蕉', '蘇打餅乾']);
    expect(screen.queryByRole('button', { name: /全部恢復建議菜單/ })).toBeNull();
  });
});

describe('NutritionPage 後端在線', () => {
  function server() {
    return fakeApi((r): ApiReply | undefined => {
      if (r.path === `/circles/${C}/nutrition-plan`)
        return {
          json: {
            plan: { meals: [{ slot: 'breakfast', time: '07:30', items: [{ zh: '鮭魚粥', en: 'Salmon congee' }] }, { slot: 'dinner', time: '18:00', planZh: '雞湯麵', planEn: 'Chicken noodles' }] },
            inpatientReminders: [
              { time: '09:00', zh: '喝水 200 mL', en: 'Drink 200 mL water' },
              { time: '06:30', zh: '量體重', en: 'Weigh in' },
              { time: '12:00', zh: '午餐送餐', en: 'Lunch arrives' },
            ],
            hydration: { noteZh: '每小時喝一點', noteEn: 'Sip every hour' },
          },
        };
      if (r.path === `/circles/${C}/meals`)
        return { json: { meals: [{ slot: 'breakfast', plan: '鮭魚粥、高蛋白補品', eatenPct: 50 }, { slot: 'dinner', plan: 'unknown', eatenPct: 10 }, { slot: 'dinner', plan: 'Chicken noodles, High-protein supplement', eatenPct: null }] } };
      return { status: 201, json: {} };
    });
  }

  it('用伺服器菜單並快取；進食比例以後端紀錄為準', async () => {
    server();
    renderWithLang(<NutritionPage circleId={C} lang="zh-TW" />);
    await waitFor(() => expect(mealItems()).toHaveLength(2));
    expect(dishesOf(mealItems()[0]!)).toEqual(['鮭魚粥', '高蛋白補品']);
    expect(localStorage.getItem(`wl-nutrition-suggested-${C}`)).toContain('鮭魚粥');
    await waitFor(() => expect(within(screen.getByRole('radiogroup', { name: '早餐 吃了多少' })).getByRole('radio', { name: /50%/ }).getAttribute('aria-checked')).toBe('true'));
    expect(within(screen.getByRole('radiogroup', { name: '晚餐 吃了多少' })).queryByRole('radio', { checked: true })).toBeNull();
    expect(screen.queryByText('目前用示範資料顯示，離線也能看')).toBeNull();
  });

  it('住院模式用伺服器的提醒（依時間排序、依文字選圖示）與喝水說明', async () => {
    localStorage.setItem(`wl-nutrition-inpatient-${C}`, 'true');
    server();
    renderWithLang(<NutritionPage circleId={C} lang="zh-TW" />);
    const card = await screen.findByRole('region', { name: '今天的提醒' });
    await waitFor(() => expect(within(card).getByText('每小時喝一點')).toBeTruthy());
    const rem = within(card).getAllByRole('button', { pressed: false }).filter((b) => b.querySelector('span'));
    expect(rem.map((b) => b.textContent)).toEqual(['06:30 量體重', '09:00 喝水 200 mL', '12:00 午餐送餐']);
    expect(rem.map((b) => b.querySelector('svg')!.getAttribute('class'))).toEqual([
      expect.stringContaining('scale'),
      expect.stringContaining('glass-water'),
      expect.stringContaining('utensils-crossed'),
    ]);
  });

  it('英文：菜名、提醒與 POST 用英文', async () => {
    localStorage.setItem(`wl-nutrition-inpatient-${C}`, 'true');
    const api = server();
    renderWithLang(<NutritionPage circleId={C} lang="en" />, 'en');
    const card = await screen.findByRole('region', { name: "Today's reminders" });
    await waitFor(() => expect(within(card).getByText('Sip every hour')).toBeTruthy());
    expect(within(card).getByText(/Weigh in/)).toBeTruthy();
    const breakfast = screen.getByRole('region', { name: 'One-day plan' }).querySelector('ol > li') as HTMLElement;
    expect(dishesOf(breakfast)).toEqual(['Salmon congee', 'High-protein supplement']);
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Breakfast Eaten' })).getByRole('radio', { name: /25%/ }));
    expect(api.posts(`/circles/${C}/meals`)[0]!.body).toMatchObject({ plan: 'Salmon congee, High-protein supplement', eatenPct: 25 });

    fireEvent.click(screen.getByRole('button', { name: 'Breakfast Edit menu' }));
    expect(screen.getByText('What will you eat or did you eat for breakfast?')).toBeTruthy();
    fireEvent.change(within(breakfast).getByRole('textbox'), { target: { value: 'bubble tea' } });
    expect(within(breakfast).getByRole('alert').textContent).toMatch(/Hand-shaken drinks/);
  });
});
