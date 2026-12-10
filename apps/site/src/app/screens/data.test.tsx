// @vitest-environment happy-dom
// 資料相關頁面：匯出與匯入（DataTransfer）、資料權限表（Permissions）、照護交接日誌（Handoff）。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { DEFAULT_SCOPES } from '@wannalive/care';
import { dict } from '../i18n';
import { DEMO_CIRCLE_ID } from '../lib/offline';
import { CIRCLE_ID, USER, fakeApi, installDom, json, makeSession, renderScreen, todayISO } from '../test-utils/screens';
import DataTransfer from './DataTransfer';
import Handoff from './Handoff';
import Permissions from './Permissions';

installDom();

const zh = dict['zh-TW'];
const C = `/circles/${CIRCLE_ID}`;

beforeEach(() => {
  localStorage.clear();
  location.hash = '#/data';
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('DataTransfer', () => {
  const checks = (c: HTMLElement) => [...c.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
  const fileInput = (c: HTMLElement) => c.querySelector<HTMLInputElement>('input[type="file"]')!;
  function pickFile(c: HTMLElement, content: string | null) {
    const input = fileInput(c);
    const files = content === null ? [] : [new File([content], 'x.json', { type: 'application/json' })];
    Object.defineProperty(input, 'files', { value: files, configurable: true });
    fireEvent.change(input);
  }

  it('只列出有權限的項目；全不選時按鈕停用，全選恢復', () => {
    const { container } = renderScreen(<DataTransfer />, { session: makeSession({ role: 'friend', scopes: ['wall', 'mood'] }) });
    expect(checks(container)).toHaveLength(3); // symptoms、wall、local
    const exportBtn = container.querySelector<HTMLButtonElement>('.wl-btn-primary')!;
    fireEvent.click(screen.getByRole('button', { name: '全不選' }));
    expect(checks(container).every((x) => !x.checked)).toBe(true);
    expect(exportBtn.disabled).toBe(true);
    expect(fileInput(container).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '全選' }));
    expect(checks(container).every((x) => x.checked)).toBe(true);
    fireEvent.click(checks(container)[0]!);
    expect(checks(container)[0]!.checked).toBe(false);
    fireEvent.click(checks(container)[0]!);
    expect(checks(container)[0]!.checked).toBe(true);
    expect(screen.queryByText(/示範模式的資料每小時重設/)).toBeNull();
  });

  it('匯出：逐項 GET、收進本機設定（排除 AI 金鑰），下載 JSON 檔', async () => {
    const srv = fakeApi({
      [`GET ${C}/timeline`]: { events: [{ id: 1 }, { id: 2 }] },
      [`GET ${C}/wall`]: [{ id: 'w' }],
      [`GET ${C}/symptoms`]: { error: 'x' },
    });
    localStorage.setItem(`wl-menu:${CIRCLE_ID}`, '[1]');
    localStorage.setItem(`wl-stage:${USER.id}`, '{"stage":"newly"}');
    localStorage.setItem('wl-ai-key', 'secret');
    let blob: Blob | undefined;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => { blob = b as Blob; return 'blob:x'; });
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { container } = renderScreen(<DataTransfer />, { session: makeSession({ role: 'friend', scopes: ['timeline', 'wall', 'mood'] }) });
    // 只留 timeline、symptoms、wall、local
    fireEvent.click(checks(container)[1]!); // appointments 取消
    fireEvent.click(container.querySelector<HTMLButtonElement>('.wl-btn-primary')!);
    const status = await screen.findByRole('status');
    expect(status.textContent).toBe('已匯出 5 筆資料。');
    expect(srv.calls.map((c) => c.url)).toEqual([
      `/api${C}/timeline?limit=500`, `/api${C}/symptoms?limit=500`, `/api${C}/wall?limit=500`,
    ]);
    expect(click).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith('blob:x');
    const file = JSON.parse(await blob!.text());
    expect(file).toMatchObject({ format: 'wannalive-export', version: 1, circle: '小盧的照護圈' });
    expect(file.data.timeline).toHaveLength(2);
    expect(file.data.symptoms).toEqual([]);
    expect(Object.keys(file.data.local).sort()).toEqual([`wl-menu:${CIRCLE_ID}`, `wl-stage:${USER.id}`]);
  });

  it('匯入：只匯入勾選且格式正確的項目，計算成功與失敗；本機設定只寫入允許的鍵', async () => {
    let n = 0;
    const srv = fakeApi({
      [`POST ${C}/timeline`]: () => (n++ === 0 ? json(201, {}) : json(403, {})),
      [`POST ${C}/wall`]: {},
    });
    const { container } = renderScreen(<DataTransfer />, { session: makeSession({ role: 'patient' }) });
    pickFile(container, JSON.stringify({
      format: 'wannalive-export',
      data: {
        timeline: [{ id: 'x', date: '2026-01-01', title: 'A' }, { date: '2026-01-02', title: 'B' }, { title: 'no date' }],
        wall: [{ body: 'hi', authorName: 'drop me' }],
        labs: 'not-an-array',
        local: { [`wl-menu:${CIRCLE_ID}`]: '[2]', 'wl-ai-key': 'evil', 'wl-other': 'x', [`wl-num:${CIRCLE_ID}`]: 5 },
      },
    }));
    const status = await screen.findByRole('status');
    expect(status.textContent).toBe('匯入 3 筆，2 筆失敗（權限不足或格式不符）。');
    expect(srv.find('POST', `${C}/timeline`).map((c) => c.body)).toEqual([{ date: '2026-01-01', title: 'A' }, { date: '2026-01-02', title: 'B' }]);
    expect(srv.find('POST', `${C}/wall`)[0]!.body).toEqual({ body: 'hi' });
    expect(localStorage.getItem(`wl-menu:${CIRCLE_ID}`)).toBe('[2]');
    expect(localStorage.getItem('wl-ai-key')).toBeNull();
    expect(localStorage.getItem('wl-other')).toBeNull();
  });

  it('匯入：不是 JSON、不是 WannaLive 格式都顯示錯誤；沒選檔案不動作', async () => {
    fakeApi();
    const { container } = renderScreen(<DataTransfer />, { lang: 'en' });
    pickFile(container, null);
    expect(screen.queryByRole('status')).toBeNull();
    pickFile(container, '{');
    expect((await screen.findByRole('status')).textContent).toBe('This is not a WannaLive export file.');
    cleanup();
    const r = renderScreen(<DataTransfer />, { lang: 'en' });
    pickFile(r.container, JSON.stringify({ format: 'other', data: {} }));
    expect((await screen.findByRole('status')).textContent).toBe('This is not a WannaLive export file.');
    cleanup();
    const r2 = renderScreen(<DataTransfer />, { lang: 'en' });
    pickFile(r2.container, JSON.stringify({ format: 'wannalive-export', data: {} }));
    expect((await screen.findByRole('status')).textContent).toBe('Imported 0 records.');
  });

  it('示範照護圈顯示重設提醒；沒有照護圈時用示範 id', async () => {
    renderScreen(<DataTransfer />, { session: makeSession({ circle: { id: DEMO_CIRCLE_ID, name: 'd', role: 'family', scopes: [] } }) });
    expect(screen.getByText(/示範模式的資料每小時重設/)).toBeTruthy();
    cleanup();
    const srv = fakeApi();
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:y');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { container } = renderScreen(<DataTransfer />, { session: makeSession({ role: 'friend', scopes: ['wall'], circle: null }) });
    fireEvent.click(container.querySelector<HTMLButtonElement>('.wl-btn-primary')!);
    await screen.findByRole('status');
    expect(srv.calls[0]!.url).toBe(`/api/circles/${DEMO_CIRCLE_ID}/wall?limit=500`);
  });
});

describe('Permissions', () => {
  const members = [
    { userId: 'p', displayName: '小盧', role: 'patient', scopes: [] },
    { userId: 'f', displayName: '媽媽', role: 'family', scopes: ['timeline'] },
    { userId: 'f2', displayName: '爸爸', role: 'family', scopes: [] },
    { userId: 'd', displayName: '醫師', role: 'doctor', scopes: ['labs'] },
  ];

  it('病人：逐格勾選送出 PATCH，成功顯示已更新', async () => {
    const srv = fakeApi({ [`GET ${C}/members`]: members, [`PATCH ${C}/members/f`]: {} });
    renderScreen(<Permissions />, { session: makeSession({ role: 'patient' }) });
    expect(screen.getByRole('status').textContent).toBe(zh.loading);
    const box = await screen.findByRole('checkbox', { name: `媽媽 · ${zh.scope_meds}` });
    expect(screen.getAllByRole('row')).toHaveLength(4); // 表頭 + 3 位非病人
    fireEvent.click(box);
    await waitFor(() => expect(srv.find('PATCH', `${C}/members/f`)[0]?.body).toEqual({ scopes: ['timeline', 'meds'] }));
    expect((await screen.findByText('已更新')).getAttribute('role')).toBe('status');
    fireEvent.click(screen.getByRole('checkbox', { name: `媽媽 · ${zh.scope_timeline}` }));
    await waitFor(() => expect(srv.find('PATCH', `${C}/members/f`)[1]?.body).toEqual({ scopes: ['meds'] }));
  });

  it('病人：套用角色預設會更新該角色所有人；失敗時還原並提示', async () => {
    let fail = false;
    const srv = fakeApi({
      [`GET ${C}/members`]: members,
      [`PATCH ${C}/members/f`]: () => (fail ? json(500, {}) : json(200, {})),
      [`PATCH ${C}/members/f2`]: {},
      [`PATCH ${C}/members/d`]: {},
    });
    const { container } = renderScreen(<Permissions />, { session: makeSession({ role: 'patient' }) });
    await screen.findByRole('checkbox', { name: `媽媽 · ${zh.scope_meds}` });
    const presets = container.querySelectorAll<HTMLButtonElement>('.wl-perm-presets button');
    expect(presets).toHaveLength(2);
    fireEvent.click(presets[0]!);
    await waitFor(() => expect(srv.find('PATCH', `${C}/members/f2`)).toHaveLength(1));
    expect(srv.find('PATCH', `${C}/members/f`)[0]!.body).toEqual({ scopes: DEFAULT_SCOPES.family });
    fail = true;
    fireEvent.click(presets[1]!);
    await waitFor(() => expect(srv.find('PATCH', `${C}/members/d`)).toHaveLength(1));
    fireEvent.click(screen.getByRole('checkbox', { name: `媽媽 · ${zh.scope_finance}` }));
    expect(await screen.findByText('沒有存成功，已還原。')).toBeTruthy();
  });

  it('非病人：唯讀提示，勾選框停用，沒有角色預設', async () => {
    fakeApi({ [`GET ${C}/members`]: members });
    const { container } = renderScreen(<Permissions />, { session: makeSession({ role: 'family' }), lang: 'en' });
    await screen.findByText('Only the patient can change this; you are seeing the current settings.');
    expect(screen.getAllByRole('checkbox').every((b) => (b as HTMLInputElement).disabled)).toBe(true);
    expect(container.querySelector('.wl-perm-presets')).toBeNull();
    expect(screen.getByText('What each item covers')).toBeTruthy();
  });

  it('只有病人時顯示說明；載入失敗可重試', async () => {
    let ok = false;
    fakeApi({ [`GET ${C}/members`]: () => (ok ? json(200, [members[0]]) : json(500, {})) });
    renderScreen(<Permissions />, { session: makeSession({ role: 'patient' }) });
    const alert = await screen.findByRole('alert');
    ok = true;
    fireEvent.click(within(alert).getByRole('button'));
    await screen.findByText(/照護圈目前只有你/);
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('Handoff', () => {
  const date = todayISO();
  const now = new Date().toISOString();
  const schedule = {
    date,
    items: [
      { id: 'm1', time: '09:00', kind: 'med', title: 'Ponatinib', status: 'taken' },
      { id: 'm2', time: '21:00', kind: 'med', title: 'Baktar', status: null },
      { id: 'meal', time: '12:00', kind: 'meal', title: '午餐' },
    ],
  };
  const symptoms = [
    { id: 's1', loggedAt: now, kind: 'mood', severity: 2, note: '還好' },
    { id: 's1b', loggedAt: now, kind: 'mood', severity: 9 },
    { id: 's2', loggedAt: now, kind: 'handoff-order', severity: 0, note: '媽媽：明天空腹' },
    { id: 's3', loggedAt: '2020-01-01T00:00:00Z', kind: 'handoff-bowel', severity: 0, note: '舊的' },
  ];

  it('有完整權限：今天的藥、心情、交接紀錄；按選項與表單新增紀錄', async () => {
    const srv = fakeApi({
      [`GET ${C}/schedule`]: schedule,
      [`GET ${C}/symptoms`]: symptoms,
      [`POST ${C}/symptoms`]: ({ body }) => ({ json: { symptom: { id: 'new', loggedAt: new Date().toISOString(), ...(body as object) } } }),
    });
    const { container } = renderScreen(<Handoff />, { session: makeSession({ role: 'caregiver', scopes: ['meds', 'mood', 'allergy'] }) });
    expect(container.querySelector('.wl-skel-line')).not.toBeNull();
    await screen.findByText('Ponatinib');
    const sections = container.querySelectorAll<HTMLElement>('section.wl-card');
    expect(sections).toHaveLength(5);
    const meds = sections[0]!.querySelectorAll('li');
    expect(meds).toHaveLength(2);
    expect(meds[0]!.querySelector('.wl-handoff-ok')).not.toBeNull();
    expect(sections[1]!.textContent).toContain('普通｜還好');
    expect(sections[1]!.textContent).toContain(zh.mood4);
    expect(sections[2]!.textContent).toContain('今天還沒有紀錄');
    expect(sections[4]!.textContent).toContain('明天空腹');

    fireEvent.click(within(sections[2]!).getByRole('button', { name: '腹瀉' }));
    await waitFor(() => expect(srv.find('POST', `${C}/symptoms`)).toHaveLength(1));
    expect(srv.find('POST', `${C}/symptoms`)[0]!.body).toEqual({ kind: 'handoff-bowel', severity: 0, note: `${USER.displayName}：腹瀉` });
    expect(await within(sections[2]!).findByText(`${USER.displayName}：腹瀉`)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('已記錄');

    const form = sections[3]!.querySelector('form')!;
    const input = within(form).getByRole('textbox') as HTMLInputElement;
    const btn = within(form).getByRole('button') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.submit(form); // 空白不送
    fireEvent.change(input, { target: { value: '  想吃粥  ' } });
    fireEvent.submit(form);
    expect(input.value).toBe('');
    await waitFor(() => expect(srv.find('POST', `${C}/symptoms`)).toHaveLength(2));
    expect(srv.find('POST', `${C}/symptoms`)[1]!.body).toMatchObject({ kind: 'handoff-craving', note: `${USER.displayName}：想吃粥` });
  });

  it('後端直接回傳紀錄或空回應也能顯示；寫入失敗提示沒有權限', async () => {
    let mode: 'row' | 'empty' | 'fail' = 'row';
    fakeApi({
      [`GET ${C}/schedule`]: { date, items: [] },
      [`GET ${C}/symptoms`]: [],
      [`POST ${C}/symptoms`]: () => (mode === 'fail' ? json(403, {}) : mode === 'empty' ? new Response(null, { status: 204 }) : json(201, { id: 'r1', loggedAt: new Date().toISOString() })),
    });
    const { container } = renderScreen(<Handoff />, { session: makeSession({ role: 'patient' }), lang: 'en' });
    await screen.findByText('No medicines scheduled today.');
    expect(screen.getByText('No one has logged mood today.')).toBeTruthy();
    const bowel = container.querySelectorAll<HTMLElement>('section.wl-card')[2]!;
    fireEvent.click(within(bowel).getByRole('button', { name: 'Normal' }));
    expect(await within(bowel).findByText(`${USER.displayName}: Normal`)).toBeTruthy();
    mode = 'empty';
    fireEvent.click(within(bowel).getByRole('button', { name: 'Soft' }));
    expect(await within(bowel).findByText(`${USER.displayName}: Soft`)).toBeTruthy();
    mode = 'fail';
    fireEvent.click(within(bowel).getByRole('button', { name: 'Diarrhoea' }));
    expect(await screen.findByText(/You don't have permission to write this/)).toBeTruthy();
  });

  it('沒有用藥、心情、過敏權限：不打排程 API，交接區只能看；症狀讀取失敗當作空的', async () => {
    const srv = fakeApi({ [`GET ${C}/symptoms`]: () => json(403, {}) });
    const { container } = renderScreen(<Handoff />, { session: makeSession({ role: 'friend', scopes: ['wall'] }) });
    await waitFor(() => expect(srv.calls).toHaveLength(1));
    expect(srv.find('GET', `${C}/schedule`)).toHaveLength(0);
    expect(container.querySelectorAll('section.wl-card')).toHaveLength(3);
    expect(screen.getAllByText('你只能看，不能新增。')).toHaveLength(3);
    expect(container.querySelector('form')).toBeNull();
  });

  it('排程失敗時當作沒有藥', async () => {
    fakeApi({ [`GET ${C}/schedule`]: () => json(500, {}), [`GET ${C}/symptoms`]: [] });
    renderScreen(<Handoff />, { session: makeSession({ role: 'caregiver', scopes: ['meds'] }) });
    await screen.findByText('今天沒有排定的藥。');
  });
});
