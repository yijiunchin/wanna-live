// @vitest-environment happy-dom
// 以小盧種子資料為主的頁面：歷史回顧（History）、歷程時間軸（Journey）、更多（More／NoAccess）。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { seed } from '@wannalive/care';
import { dict } from '../i18n';
import { CIRCLE_ID, fakeApi, installDom, json, makeSession, renderScreen } from '../test-utils/screens';
import History from './History';
import Journey, { PHASE_TONE } from './Journey';
import More, { NoAccess } from './More';

installDom();

const zh = dict['zh-TW'];

beforeEach(() => {
  localStorage.clear();
  location.hash = '#/today';
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('History', () => {
  const dateInput = (c: HTMLElement) => c.querySelector<HTMLInputElement>('input[type="date"]')!;
  const cards = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.wl-history-grid article')];

  it('確診日：第 1 天、住院中、當天血球（偏高／偏低）、還沒有基因檢查、前後一週的事件', () => {
    const { container } = renderScreen(<History />);
    const chips = container.querySelectorAll<HTMLButtonElement>('.wl-history-chip');
    expect(chips).toHaveLength(seed.timeline.length);
    fireEvent.click(chips[0]!);
    expect(chips[0]!.getAttribute('aria-pressed')).toBe('true');
    expect(dateInput(container).value).toBe('2025-08-27');
    const [head, meds, labs, mol, events] = cards(container);
    expect(head!.querySelector('.wl-history-date')!.textContent).toBe('2025-08-27');
    expect(head!.textContent).toContain('確診第 1 天');
    expect(head!.textContent).toContain('移植前 D-');
    expect(head!.textContent).toContain('住院中（2025-08-27～2025-10-19');
    expect(meds!.querySelector('ul')).toBeNull();
    expect(labs!.textContent).toContain('2025-08-27 當天');
    expect([...labs!.querySelectorAll('[data-vs]')].map((d) => d.getAttribute('data-vs'))).toEqual(['high', 'low', 'low']);
    expect(mol!.querySelector('ul')).toBeNull();
    expect(events!.querySelectorAll('li').length).toBeGreaterThanOrEqual(2);
    expect(container.querySelector('[role="note"]')).not.toBeNull();
  });

  it('移植日 D0 與移植後：口服藥、基因檢查、不在住院期間', () => {
    const { container } = renderScreen(<History />);
    fireEvent.change(dateInput(container), { target: { value: seed.bloodCounts.transplantDay0 } });
    expect(cards(container)[0]!.textContent).toContain('移植日 D0');
    fireEvent.change(dateInput(container), { target: { value: '2026-06-05' } });
    const [head, meds, labs, mol] = cards(container);
    expect(head!.textContent).toContain('移植後 D+');
    expect(head!.textContent).toContain('不在住院期間');
    expect(meds!.querySelectorAll('li').length).toBeGreaterThan(0);
    expect(labs!.textContent).toContain('這天之前最近的一次');
    expect(mol!.querySelectorAll('li')).toHaveLength(2);
    expect(mol!.textContent).toContain('和捐贈者一致');
  });

  it('確診前：顯示「—」、沒有血球；空白日期不變', () => {
    const { container } = renderScreen(<History />);
    fireEvent.change(dateInput(container), { target: { value: '2025-07-01' } });
    const [head, , labs, , events] = cards(container);
    expect(head!.textContent).toContain('—');
    expect(head!.textContent).not.toContain('當時的階段');
    expect(labs!.textContent).toContain('這天之前還沒有抽血紀錄');
    expect(events!.querySelector('ul')).toBeNull();
    fireEvent.change(dateInput(container), { target: { value: '' } });
    expect(cards(container)[0]!.querySelector('.wl-history-date')!.textContent).toBe('2025-07-01');
  });

  it('英文介面', () => {
    const { container } = renderScreen(<History />, { lang: 'en' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Look back');
    fireEvent.change(dateInput(container), { target: { value: '2026-02-10' } });
    const [head, , , mol] = cards(container);
    expect(head!.textContent).toContain('In hospital');
    expect(head!.textContent).toContain('before transplant');
    expect(mol!.textContent).toContain('Not detected');
    fireEvent.change(dateInput(container), { target: { value: '2026-03-21' } });
    expect(cards(container)[0]!.textContent).toContain('D+10 after transplant');
    fireEvent.change(dateInput(container), { target: { value: seed.bloodCounts.transplantDay0 } });
    expect(cards(container)[0]!.textContent).toContain('Transplant day D0');
  });
});

describe('Journey', () => {
  const TL = `/circles/${CIRCLE_ID}/timeline`;
  const D0 = seed.bloodCounts.transplantDay0;
  const events = [
    { id: 'b', date: D0, phase: 'transplant', title: '移植', detail: '幹細胞輸注' },
    { id: 'a', date: '2025-08-27', phase: 'diagnosis', title: '確診', detail: '確診 Ph+ ALL' },
    { id: 'c', date: '2025-08-30', phase: 'mystery', title: '其他', detail: '說明' },
    { id: 'd', date: '2026-03-21', phase: 'engraftment', title: '植入', titleEn: 'Engraftment', detail: 'x', detailEn: 'EN detail' },
  ];

  it('依日期排序、月份分隔、未知階段顯示原文；移植日當作重生日', async () => {
    fakeApi({ [`GET ${TL}`]: events });
    const { container } = renderScreen(<Journey />);
    expect(screen.getByRole('status')).toBeTruthy();
    await screen.findByText('確診', { selector: '.wl-tl-title' });
    const titles = [...container.querySelectorAll('.wl-tl-title')].map((x) => x.textContent);
    expect(titles).toEqual(['確診', '其他', '移植', '植入']);
    expect(container.querySelectorAll('.wl-tl-month')).toHaveLength(2);
    expect(container.querySelectorAll('.wl-tl-phase')[1]!.textContent).toBe('mystery');
    expect(container.querySelector('.wl-journey-badge')!.textContent).toMatch(/^D\+\d+$/);
    expect(container.querySelectorAll('.wl-phase-legend li')).toHaveLength(4);
    expect(container.querySelector('.wl-journey-sub strong')).not.toBeNull();
  });

  it('點事件開啟詳細；移植與植入事件附白血球曲線', async () => {
    fakeApi({ [`GET ${TL}`]: events });
    const { container } = renderScreen(<Journey />);
    await screen.findByText('確診', { selector: '.wl-tl-title' });
    const btns = container.querySelectorAll<HTMLButtonElement>('.wl-tl-card');
    fireEvent.click(btns[0]!);
    let dlg = await screen.findByRole('dialog', { name: '確診' });
    expect(dlg.querySelector('.wl-tl-sheet-day')!.textContent).toBe(zh.dayN.replace('{n}', '1'));
    expect(dlg.querySelector('svg[role="img"]')).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(btns[2]!);
    dlg = await screen.findByRole('dialog', { name: '移植' });
    expect(dlg.querySelector('svg[role="img"]')!.getAttribute('aria-label')).toMatch(/^白血球最低到/);
    expect(dlg.querySelector('[role="note"]')).not.toBeNull();
  });

  it('英文：用英文標題與說明；沒有移植事件時不顯示重生日', async () => {
    fakeApi({ [`GET ${TL}`]: [events[3], events[1]] });
    const { container } = renderScreen(<Journey />, { lang: 'en' });
    await screen.findByText('Engraftment', { selector: '.wl-tl-title' });
    expect(container.querySelector('.wl-journey-badge')).toBeNull();
    expect(container.querySelector('.wl-journey-hero .wl-muted')).not.toBeNull();
    fireEvent.click(container.querySelectorAll<HTMLButtonElement>('.wl-tl-card')[1]!);
    const dlg = await screen.findByRole('dialog', { name: 'Engraftment' });
    expect(within(dlg).getByText('EN detail')).toBeTruthy();
    expect(dlg.querySelector('svg[role="img"]')!.getAttribute('aria-label')).toMatch(/^WBC fell to/);
  });

  it('一般帳號填的移植事件（標題含 D0）也算重生日；空時間軸沒有英雄區', async () => {
    fakeApi({ [`GET ${TL}`]: [{ id: 'x', date: '2026-05-01', phase: 'transplant', title: '移植日 D0' }] });
    const { container, unmount } = renderScreen(<Journey />);
    await screen.findByText('移植日 D0', { selector: '.wl-tl-title' });
    expect(container.querySelector('.wl-journey-badge')).not.toBeNull();
    unmount();
    fakeApi({ [`GET ${TL}`]: [] });
    const r = renderScreen(<Journey />);
    await waitFor(() => expect(r.container.querySelector('.wl-tl')).not.toBeNull());
    expect(r.container.querySelector('.wl-journey-hero')).toBeNull();
  });

  it('載入失敗顯示錯誤並可重試', async () => {
    let ok = false;
    fakeApi({ [`GET ${TL}`]: () => (ok ? json(200, events) : json(500, {})) });
    renderScreen(<Journey />);
    const alert = await screen.findByRole('alert');
    ok = true;
    fireEvent.click(within(alert).getByRole('button'));
    await screen.findByText('確診', { selector: '.wl-tl-title' });
  });

  it('PHASE_TONE 涵蓋主要階段', () => {
    expect(Object.keys(PHASE_TONE)).toEqual(expect.arrayContaining(['diagnosis', 'transplant', 'maintenance']));
  });
});

describe('More', () => {
  const links = (c: HTMLElement) => [...c.querySelectorAll('.wl-more-list a')].map((a) => a.getAttribute('href'));

  it('病人看到全部項目與使用說明', () => {
    const { container } = renderScreen(<More />, { session: makeSession({ role: 'patient' }) });
    expect(links(container)).toEqual(['#/data', '#/permissions', '#/handoff', '#/history', '#/labs', '#/allergy', '#/finance', '#/wall', '/docs/user/quick-start/']);
  });

  it('只列出有權限的項目；英文版說明連結', () => {
    const { container } = renderScreen(<More />, { session: makeSession({ role: 'friend', scopes: ['wall'] }), lang: 'en' });
    expect(links(container)).toEqual(['#/data', '#/permissions', '#/handoff', '#/wall', '/docs/en/user/quick-start/']);
  });

  it('NoAccess 提示並連回今天', () => {
    const { container } = renderScreen(<NoAccess />);
    expect(screen.getByText(zh.noAccess)).toBeTruthy();
    expect(container.querySelector('a[href="#/today"]')).not.toBeNull();
  });
});
