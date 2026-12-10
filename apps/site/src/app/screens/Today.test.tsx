// @vitest-environment happy-dom
// 今天頁：骨架與快取、各角色看到的卡片、心情與服藥紀錄寫入、紅旗徵兆、錯誤重試。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { Role } from '@wannalive/care';
import { dict } from '../i18n';
import { DEMO_CIRCLE_ID } from '../lib/offline';
import { saveStageLocal } from '../lib/stage';
import { CIRCLE_ID, USER, fakeApi, installDom, json, makeSession, renderScreen } from '../test-utils/screens';
import Today, { daysSince, MoodCard, RedFlagSheet, todayISO } from './Today';

installDom();

const zh = dict['zh-TW'];
const en = dict.en;
const DATE = '2026-04-07';
const OV = `/circles/${CIRCLE_ID}/overview`;
const SCHED = `/circles/${CIRCLE_ID}/schedule`;

const overview = (over: Record<string, unknown> = {}) => ({
  patient: { alias: '小盧', aliasEn: 'Lu', diagnosis: 'Ph+ ALL', status: 'maintenance', diagnosedOn: '2025-08-27' },
  today: {
    meds: [{ id: 'ov-med', time: '08:00', kind: 'med', title: 'OV med' }],
    meals: [{ id: 'meal-lunch', time: '12:00', kind: 'meal', title: '午餐：清蒸魚' }],
    appointments: [],
  },
  latestLabs: { dayOffset: 12, wbc: 5100, hb: 12.1, plt: 150000 },
  moodTrend: [{ date: '2026-04-05', severity: 9 }, { date: '2026-04-06', severity: 1 }],
  wallHighlights: [{ id: 'w1', authorUserId: 'x', authorName: '媽媽', authorRole: 'family', body: '加油', kind: 'cheer', createdAt: '2026-04-06T10:00:00Z' }],
  nudges: [{ kind: 'family-nudge', text: '傳一句話吧' }],
  ...over,
});
const schedule = {
  date: DATE,
  items: [
    { id: 'd1', time: '09:00', kind: 'med', title: 'Ponatinib 15mg', detail: '標靶藥', medicationId: 'ponatinib', scheduledAt: `${DATE}T09:00:00`, status: null },
    { id: 'appt', time: '10:00', kind: 'appointment', title: '血液腫瘤科', detail: '抽血' },
    { id: 'nomed', time: '11:00', kind: 'med', title: 'No id' },
    { id: 'meal-lunch', time: '12:00', kind: 'meal', title: '午餐：清蒸魚' },
    { id: 'd2', time: '21:00', kind: 'med', title: 'Baktar', medicationId: 'baktar', scheduledAt: `${DATE}T21:00:00`, status: 'taken' },
  ],
};

function server(over: Record<string, unknown> = {}) {
  return fakeApi({
    [`GET ${OV}`]: overview(),
    [`GET ${SCHED}`]: schedule,
    [`POST /circles/${CIRCLE_ID}/symptoms`]: {},
    'POST /medications/ponatinib/doses': {},
    ...over,
  });
}
const render = (role: Role, lang: 'zh-TW' | 'en' = 'zh-TW', circle?: NonNullable<Parameters<typeof makeSession>[0]>['circle']) =>
  renderScreen(<Today />, { session: makeSession({ role, circle }), lang });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  location.hash = '#/today';
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 3, 7, 10, 30));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('小工具', () => {
  it('todayISO 用本地日期；daysSince 最少 1 天', () => {
    expect(todayISO()).toBe(DATE);
    expect(daysSince('2026-04-07')).toBe(1);
    expect(daysSince('2026-04-01')).toBe(7);
    expect(daysSince('2027-01-01')).toBe(1);
  });
});

describe('Today', () => {
  it('第一次載入先畫骨架，資料到了換成內容並寫入快取', async () => {
    server();
    const { container } = render('patient');
    expect(container.querySelector('.wl-skel-card')).not.toBeNull();
    expect(screen.getByRole('status').textContent).toBe(zh.loading);
    await screen.findByText('Ponatinib 15mg', { selector: '.wl-sched-list *' });
    expect(container.querySelector('.wl-skel-card')).toBeNull();
    await waitFor(() => expect(sessionStorage.getItem(`wl-today-cache:${CIRCLE_ID}:${DATE}:zh-TW`)).not.toBeNull());
  });

  it('排程 API 回傳的順序是亂的：仍依時間排序，下一件事取現在之後最早的一筆', async () => {
    server({ [`GET ${SCHED}`]: { ...schedule, items: [...schedule.items].reverse() } });
    const { container } = render('patient');
    await screen.findByText('Ponatinib 15mg', { selector: '.wl-sched-list *' });
    const next = container.querySelector('.wl-nextup') as HTMLElement;
    expect(within(next).getByText('11:00')).toBeTruthy();
    const times = [...container.querySelectorAll('.wl-sched-item')].map((el) => el.textContent!.match(/\d\d:\d\d/)![0]);
    expect(times).toEqual(['09:00', '10:00', '11:00', '12:00', '21:00']);
  });

  it('病人：天數、紅旗按鈕、下一件事、可記錄心情與服藥', async () => {
    const srv = server();
    saveStageLocal(USER.id, { stage: 'maintenance', transplantOn: '2026-03-11', savedAt: '' });
    const { container } = render('patient');
    await screen.findByText('Ponatinib 15mg', { selector: '.wl-sched-list *' });
    expect(container.querySelector('.wl-eyebrow')!.textContent).toBe(zh.dayOfJourneyTx.replace('{tx}', '27').replace('{n}', String(daysSince('2025-08-27'))));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`${zh.goodMorning}，${USER.displayName}`);

    // 下一件事：10:30 之後第一個沒吃的（11:00 No id）
    const next = container.querySelector('.wl-nextup')!;
    expect(within(next as HTMLElement).getByText('11:00')).toBeTruthy();

    // 排程：依時間排序、餐點補上菜名、已過時間標記
    const items = [...container.querySelectorAll('.wl-sched-item')];
    expect(items.map((li) => li.querySelector('.wl-sched-time')!.textContent)).toEqual(['09:00', '10:00', '11:00', '12:00', '21:00']);
    expect(items[0]!.getAttribute('data-past')).toBe('true');
    const lunch = items[3]!;
    expect(lunch.querySelector('.wl-strong')!.textContent).toBe('午餐');
    expect(lunch.querySelector('.wl-sched-dishes')!.textContent!.length).toBeGreaterThan(0);
    expect(items[4]!.getAttribute('data-done')).toBe('true');

    // 服藥：按下打勾送出；沒有 medicationId 的不送
    const takeBtns = container.querySelectorAll<HTMLButtonElement>('.wl-take');
    expect(takeBtns).toHaveLength(3);
    fireEvent.click(takeBtns[1]!);
    fireEvent.click(takeBtns[0]!);
    await waitFor(() => expect(srv.find('POST', '/medications/ponatinib/doses')).toHaveLength(1));
    expect(srv.find('POST', '/medications/ponatinib/doses')[0]!.body).toEqual({ scheduledAt: `${DATE}T09:00:00`, status: 'taken' });
    expect(takeBtns[0]!.getAttribute('aria-pressed')).toBe('true');
    expect(takeBtns[1]!.getAttribute('aria-pressed')).toBe('false');

    // 心情
    const moods = screen.getAllByRole('radio');
    fireEvent.click(moods[2]!);
    await waitFor(() => expect(srv.find('POST', `/circles/${CIRCLE_ID}/symptoms`)[0]?.body).toEqual({ kind: 'mood', severity: 2 }));
    expect(moods[2]!.getAttribute('aria-checked')).toBe('true');
    expect(await screen.findByText(zh.moodSaved)).toBeTruthy();
    // 心情趨勢：超出範圍的嚴重度夾在 0–4
    expect(container.querySelectorAll('.wl-mood-bar')).toHaveLength(2);

    // 紅旗
    fireEvent.click(screen.getByRole('button', { name: zh.redFlagBtn }));
    const dlg = await screen.findByRole('dialog', { name: zh.redFlagTitle });
    expect(dlg.querySelector('a[href="tel:119"]')).not.toBeNull();
    fireEvent.click(within(dlg).getByRole('button', { name: zh.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('服藥紀錄寫入失敗時取消打勾', async () => {
    server({ 'POST /medications/ponatinib/doses': () => json(500, {}) });
    const { container } = render('caregiver');
    await screen.findByText('Ponatinib 15mg', { selector: '.wl-sched-list *' });
    const btn = container.querySelector<HTMLButtonElement>('.wl-take')!;
    fireEvent.click(btn);
    await waitFor(() => expect(btn.getAttribute('aria-pressed')).toBe('false'));
  });

  it('心情寫入失敗也不會壞', async () => {
    server({ [`POST /circles/${CIRCLE_ID}/symptoms`]: () => json(500, {}) });
    render('patient');
    await screen.findByText('Ponatinib 15mg', { selector: '.wl-sched-list *' });
    fireEvent.click(screen.getAllByRole('radio')[0]!);
    expect(await screen.findByText(zh.moodSaved)).toBeTruthy();
  });

  it('家屬：提醒卡、留言精選、唯讀心情，沒有打勾按鈕', async () => {
    server();
    const { container } = render('family');
    await screen.findByText(zh.familyNudgeTitle);
    expect(screen.getByText('傳一句話吧')).toBeTruthy();
    expect(container.querySelector('.wl-nudge a[href="#/wall"]')).not.toBeNull();
    expect(container.querySelector('.wl-wallhi .wl-post')).not.toBeNull();
    expect(screen.getByRole('heading', { name: '小盧的心情' })).toBeTruthy();
    expect(container.querySelector('.wl-mood-row')).toBeNull();
    expect(container.querySelector('.wl-take')).toBeNull();
    expect(screen.getByRole('button', { name: zh.redFlagBtn })).toBeTruthy();
  });

  it('個管師：個案卡統計，按簡報前往 AI 頁', async () => {
    server();
    const { container } = render('case_manager');
    await screen.findByText(new RegExp(zh.cmCaseload));
    const card = container.querySelector('.wl-caseload') as HTMLElement;
    expect(card.querySelector('.wl-pill')!.textContent).toBe(`Ph+ ALL · ${zh.phase_maintenance}`);
    expect([...card.querySelectorAll('dd')].map((d) => d.textContent)).toEqual(['1/3', '🙂', `WBC ${(5100).toLocaleString()}`]);
    fireEvent.click(within(card).getByRole('button'));
    expect(location.hash).toBe('#/ai/brief');
    expect(screen.queryByRole('button', { name: zh.redFlagBtn })).toBeNull();
  });

  it('醫師：過敏摘要與檢驗連結，不顯示排程', async () => {
    server();
    const { container } = render('doctor');
    await screen.findByText(zh.doctorAllergy);
    const card = container.querySelector('.wl-doctor')!;
    expect(card.querySelectorAll('.wl-allergy-mini li').length).toBeGreaterThan(0);
    expect(card.textContent).toContain('(D+12)');
    expect([...card.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['#/allergy', '#/labs', '#/journey', '#/meds']);
    expect(container.querySelector('.wl-schedule')).toBeNull();
    expect(container.querySelector('.wl-nextup')).toBeNull();
    expect(card.querySelector('[role="note"]')).not.toBeNull();
  });

  it('醫師（英文）：沒有診斷狀態、沒有血球時省略', async () => {
    server({ [`GET ${OV}`]: overview({ latestLabs: null, patient: { alias: '小盧' }, moodTrend: [], wallHighlights: [] }) });
    const { container } = render('doctor', 'en');
    await screen.findByText(en.doctorAllergy);
    expect(container.querySelector('.wl-doctor .wl-muted svg')).toBeNull();
    expect(container.querySelector('.wl-eyebrow')).toBeNull();
  });

  it('親友：不顯示排程與紅旗', async () => {
    server();
    const { container } = render('friend');
    await screen.findByRole('heading', { level: 1 });
    await waitFor(() => expect(container.querySelector('.wl-skel-card')).toBeNull());
    expect(container.querySelector('.wl-schedule')).toBeNull();
    expect(screen.queryByRole('button', { name: zh.redFlagBtn })).toBeNull();
  });

  it('排程 API 失敗時改用 overview 裡的項目；英文問候與英文別名', async () => {
    server({ [`GET ${SCHED}`]: () => json(500, {}), [`GET ${OV}`]: overview({ wallHighlights: undefined }) });
    const { container } = render('family', 'en');
    await screen.findByText('OV med', { selector: '.wl-sched-list *' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`${en.goodMorning}, ${USER.displayName}`);
    expect(screen.getByRole('heading', { name: "Lu's mood" })).toBeTruthy();
    expect(container.querySelector('.wl-wallhi')).toBeNull();
  });

  it('overview 失敗且沒有快取：顯示錯誤，重試後成功', async () => {
    let fail = true;
    server({ [`GET ${OV}`]: () => (fail ? json(500, {}) : json(200, overview())) });
    render('patient');
    const alert = await screen.findByRole('alert');
    fail = false;
    fireEvent.click(within(alert).getByRole('button'));
    await screen.findByText('Ponatinib 15mg', { selector: '.wl-sched-list *' });
  });

  it('有快取時直接顯示快取，不畫骨架；背景更新失敗仍保留畫面', async () => {
    const cached = [
      { ...overview(), patient: { alias: '快取' }, today: { meds: [], meals: [], appointments: [] }, moodTrend: [], wallHighlights: [], nudges: [] },
      { date: DATE, items: [{ id: 'c1', time: '23:00', kind: 'meal', title: '宵夜' }] },
    ];
    sessionStorage.setItem(`wl-today-cache:${CIRCLE_ID}:${DATE}:zh-TW`, JSON.stringify(cached));
    server({ [`GET ${OV}`]: () => json(500, {}) });
    const { container } = render('patient');
    expect(container.querySelector('.wl-skel-card')).toBeNull();
    expect(screen.getAllByText('宵夜').length).toBeGreaterThan(0);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('壞掉的快取被忽略；全部做完時顯示「沒有下一件事」與空排程', async () => {
    sessionStorage.setItem(`wl-today-cache:${CIRCLE_ID}:${DATE}:zh-TW`, '{');
    server({ [`GET ${SCHED}`]: { date: DATE, items: [] }, [`GET ${OV}`]: overview({ today: undefined, moodTrend: undefined, nudges: undefined }) });
    const { container } = render('patient');
    expect(container.querySelector('.wl-skel-card')).not.toBeNull();
    await screen.findByText(zh.nothingNext);
    expect(screen.getByText(zh.noSchedule)).toBeTruthy();
  });

  it('示範照護圈：沒有確診日時用小盧的確診日與移植日', async () => {
    const C = DEMO_CIRCLE_ID;
    fakeApi({
      [`GET /circles/${C}/overview`]: overview({ patient: { alias: '小盧' } }),
      [`GET /circles/${C}/schedule`]: schedule,
    });
    const { container } = render('patient', 'zh-TW', { id: C, name: '小盧的照護圈', role: 'patient', scopes: [] });
    await waitFor(() => expect(container.querySelector('.wl-eyebrow')).not.toBeNull());
    expect(container.querySelector('.wl-eyebrow')!.textContent).toMatch(/移植後第 27 天/);
  });

  it('沒有照護圈時用示範圈 id；晚上的問候', async () => {
    vi.setSystemTime(new Date(2026, 3, 7, 20, 0));
    const srv = fakeApi({ [`GET /circles/${DEMO_CIRCLE_ID}/overview`]: overview(), [`GET /circles/${DEMO_CIRCLE_ID}/schedule`]: schedule });
    renderScreen(<Today />, { session: makeSession({ role: 'friend', circle: null }) });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain(zh.goodEvening);
    await waitFor(() => expect(srv.find('GET', `/circles/${DEMO_CIRCLE_ID}/overview`)).toHaveLength(1));
  });

  it('下午的問候；伺服器帶 slot 的餐點也補上菜名', async () => {
    vi.setSystemTime(new Date(2026, 3, 7, 14, 0));
    server({ [`GET ${SCHED}`]: { date: DATE, items: [{ id: 'x', time: '18:00', kind: 'meal', slot: 'dinner', title: 'Dinner: soup' }, { id: 'y', time: '19:00', kind: 'meal', slot: 'nope', title: 'Other' }] } });
    const { container } = render('patient', 'en');
    await screen.findByText('Dinner', { selector: '.wl-sched-list *' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain(en.goodAfternoon);
    expect(container.querySelector('.wl-nextup .wl-sched-dishes')).not.toBeNull();
    expect(screen.getAllByText('Other').length).toBeGreaterThan(0);
  });
});

describe('MoodCard 與 RedFlagSheet（英文）', () => {
  it('英文紅旗清單', () => {
    renderScreen(<RedFlagSheet open onClose={() => {}} />, { lang: 'en' });
    expect(screen.getByRole('dialog', { name: en.redFlagTitle }).querySelectorAll('li').length).toBeGreaterThan(0);
  });

  it('沒有趨勢資料時不畫趨勢', () => {
    const { container } = renderScreen(<MoodCard ov={{ moodTrend: [] } as never} cid="c" editable alias="A" />);
    expect(container.querySelector('.wl-mood-trend')).toBeNull();
  });
});

