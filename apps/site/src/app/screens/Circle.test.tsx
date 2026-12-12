// @vitest-environment happy-dom
// 照護圈頁：成員與權限開關（只有病人可改）、邀請碼產生／複製／分享、輸入邀請碼加入、尚未加入照護圈的說明頁。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { Role } from '@wannalive/care';
import { dict } from '../i18n';
import { CIRCLE_ID, USER, fakeApi, installDom, json, makeSession, renderScreen } from '../test-utils/screens';
import Circle, { AcceptInvite, NoCircle } from './Circle';

installDom();

const zh = dict['zh-TW'];
const MEMBERS = `/circles/${CIRCLE_ID}/members`;
const members = [
  { user_id: USER.id, display_name: '測試', role: 'patient', scopes: [] },
  { user_id: 'u-fam', display_name: '媽媽', role: 'family', relation: '媽媽', scopes: ['timeline', 'wall'] },
  { user_id: 'u-doc', display_name: '醫師', role: 'doctor', scopes: '["labs"]' },
];

beforeEach(() => {
  localStorage.clear();
  location.hash = '#/circle';
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const render = (role: Role, node = <Circle />) => renderScreen(node, { session: makeSession({ role }) });

describe('Circle 成員', () => {
  it('病人：展開成員可開關權限，送出 PATCH；失敗時還原', async () => {
    let fail = false;
    const srv = fakeApi({
      [`GET ${MEMBERS}`]: members,
      [`PATCH ${MEMBERS}/u-fam`]: () => (fail ? json(500, {}) : json(200, {})),
      [`POST /circles/${CIRCLE_ID}/invites`]: { code: 'ABC123' },
    });
    const { container } = render('patient');
    await screen.findByText('媽媽', { selector: '.wl-strong' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('小盧的照護圈');
    expect(container.querySelector('.wl-member .wl-pill')!.textContent).toBe(zh.you);
    expect(screen.queryByText(zh.scopesHint)).toBeNull();

    const rows = container.querySelectorAll<HTMLElement>('.wl-member');
    const famHead = within(rows[1]!).getAllByRole('button')[0]!;
    fireEvent.click(famHead);
    expect(famHead.getAttribute('aria-expanded')).toBe('true');
    const moodSwitch = within(rows[1]!).getByRole('switch', { name: `媽媽：${zh.scope_mood}` });
    expect(moodSwitch.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(moodSwitch);
    await waitFor(() => expect(srv.find('PATCH', `${MEMBERS}/u-fam`)).toHaveLength(1));
    expect(srv.find('PATCH', `${MEMBERS}/u-fam`)[0]!.body).toEqual({ scopes: ['timeline', 'wall', 'mood'] });
    expect(within(rows[1]!).getByRole('switch', { name: `媽媽：${zh.scope_mood}` }).getAttribute('aria-checked')).toBe('true');

    // 關掉 wall，伺服器失敗 → 還原
    fail = true;
    fireEvent.click(within(rows[1]!).getByRole('switch', { name: `媽媽：${zh.scope_wall}` }));
    await waitFor(() => expect(srv.find('PATCH', `${MEMBERS}/u-fam`)).toHaveLength(2));
    expect(srv.find('PATCH', `${MEMBERS}/u-fam`)[1]!.body).toEqual({ scopes: ['timeline', 'mood'] });
    await waitFor(() => expect(within(rows[1]!).getByRole('switch', { name: `媽媽：${zh.scope_wall}` }).getAttribute('aria-checked')).toBe('true'));

    // 病人本人的開關全開且停用
    fireEvent.click(within(rows[0]!).getAllByRole('button')[0]!);
    const own = within(rows[0]!).getAllByRole('switch');
    expect(own.every((s) => s.getAttribute('aria-checked') === 'true' && (s as HTMLButtonElement).disabled)).toBe(true);
    fireEvent.click(famHead);
    await waitFor(() => expect(within(rows[1]!).queryAllByRole('switch')).toHaveLength(0));
  });

  it('家屬：看到唯讀提示，開關停用；可以邀請', async () => {
    fakeApi({ [`GET ${MEMBERS}`]: members });
    const { container } = render('family');
    await screen.findByText('醫師', { selector: '.wl-strong' });
    expect(screen.getByText(zh.scopesHint)).toBeTruthy();
    const row = container.querySelectorAll<HTMLElement>('.wl-member')[2]!;
    fireEvent.click(within(row).getAllByRole('button')[0]!);
    expect(within(row).getAllByRole('switch').every((s) => (s as HTMLButtonElement).disabled)).toBe(true);
    expect(container.querySelector('.wl-invite')).not.toBeNull();
  });

  it('親友：不能邀請；載入失敗顯示錯誤並可重試', async () => {
    let ok = false;
    fakeApi({ [`GET ${MEMBERS}`]: () => (ok ? json(200, members) : json(500, {})) });
    const { container } = render('friend');
    const alert = await screen.findByRole('alert');
    expect(container.querySelector('.wl-invite')).toBeNull();
    ok = true;
    fireEvent.click(within(alert).getByRole('button'));
    await screen.findByText('媽媽', { selector: '.wl-strong' });
  });
});

describe('邀請卡', () => {
  it('選角色後產生邀請碼；複製到剪貼簿；沒有 Web Share 時改用複製；換角色清掉邀請碼', async () => {
    const srv = fakeApi({ [`GET ${MEMBERS}`]: [], [`POST /circles/${CIRCLE_ID}/invites`]: { code: 'XYZ789' } });
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    const { container } = render('patient');
    const card = container.querySelector<HTMLElement>('.wl-invite')!;
    const radios = within(card).getAllByRole('radio');
    expect(radios).toHaveLength(5);
    fireEvent.click(radios[2]!); // doctor
    fireEvent.click(within(card).getByRole('button', { name: zh.inviteCreate }));
    await within(card).findByText('XYZ789');
    expect(srv.find('POST', `/circles/${CIRCLE_ID}/invites`)[0]!.body).toEqual({ role: 'doctor' });
    const link = `${location.origin}/app/#/invite/XYZ789`;
    expect(card.querySelector('.wl-code-link')!.textContent).toBe(link);

    fireEvent.click(within(card).getByRole('button', { name: zh.copy }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(link));
    await within(card).findByRole('button', { name: zh.copied });
    await within(card).findByRole('button', { name: zh.copy }, { timeout: 3000 });

    fireEvent.click(within(card).getByRole('button', { name: zh.share }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));

    fireEvent.click(radios[0]!);
    await waitFor(() => expect(within(card).queryByText('XYZ789')).toBeNull());
  });

  it('有 Web Share 時用分享；分享取消或複製失敗都不會壞；產生失敗維持按鈕', async () => {
    let fail = false;
    fakeApi({ [`GET ${MEMBERS}`]: [], [`POST /circles/${CIRCLE_ID}/invites`]: () => (fail ? json(500, {}) : json(200, { code: 'S1' })) });
    const share = vi.fn(async () => { throw new Error('cancel'); });
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(async () => { throw new Error('denied'); }) }, configurable: true });
    const { container } = render('case_manager');
    const card = container.querySelector<HTMLElement>('.wl-invite')!;
    fireEvent.click(within(card).getByRole('button', { name: zh.inviteCreate }));
    await within(card).findByText('S1');
    fireEvent.click(within(card).getByRole('button', { name: zh.share }));
    await waitFor(() => expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: expect.stringContaining('/invite/S1') })));
    fireEvent.click(within(card).getByRole('button', { name: zh.copy }));
    await new Promise((r) => setTimeout(r, 0));
    expect(within(card).getByRole('button', { name: zh.copy })).toBeTruthy();

    fail = true;
    fireEvent.click(within(card).getAllByRole('radio')[1]!);
    const btn = await within(card).findByRole('button', { name: zh.inviteCreate });
    fireEvent.click(btn);
    await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(false));
    expect(within(card).queryByText('S1')).toBeNull();
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  });
});

describe('加入照護圈', () => {
  it('邀請連結帶入代碼並醒目顯示；成功後重新整理並回到照護圈', async () => {
    const srv = fakeApi({ [`GET ${MEMBERS}`]: [], 'POST /invites/ABCD/accept': { circleId: 'c2' } });
    const s = makeSession({ role: 'family' });
    const { container } = renderScreen(<Circle inviteCode="ABCD" />, { session: s });
    const card = container.querySelector<HTMLElement>('.wl-accept.hl')!;
    expect(container.querySelectorAll('.wl-accept')).toHaveLength(1);
    const input = within(card).getByLabelText(zh.acceptPlaceholder) as HTMLInputElement;
    expect(input.value).toBe('ABCD');
    fireEvent.change(within(card).getByLabelText(zh.acceptRelation), { target: { value: ' 媽媽 ' } });
    location.hash = '#/invite/ABCD';
    fireEvent.submit(card.querySelector('form')!);
    expect(await within(card).findByText(zh.acceptDone)).toBeTruthy();
    expect(srv.find('POST', '/invites/ABCD/accept')).toHaveLength(1);
    expect(srv.find('POST', '/invites/ABCD/accept')[0]!.body).toEqual({ relation: '媽媽' });
    expect(s.refresh).toHaveBeenCalled();
    await waitFor(() => expect(location.hash).toBe('#/circle'), { timeout: 2000 });
  });

  it('輸入會轉大寫並去掉空白；無效代碼顯示錯誤', async () => {
    const srv = fakeApi({ 'POST /invites/BAD1/accept': () => json(404, { error: { code: 'invite_not_found' } }) });
    renderScreen(<AcceptInvite />);
    const input = screen.getByLabelText(zh.acceptPlaceholder) as HTMLInputElement;
    fireEvent.change(input, { target: { value: ' bad1 ' } });
    expect(input.value).toBe(' BAD1 ');
    fireEvent.submit(input.closest('form')!);
    const msg = await screen.findByText(zh.acceptFail);
    expect(msg.className).toBe('wl-form-err');
    expect(srv.calls[0]!.url).toBe('/api/invites/BAD1/accept');
    // 沒填關係就不送 body
    expect(srv.calls[0]!.body).toBeUndefined();
  });

  it('NoCircle：說明步驟、角色與 Email，帶入邀請碼', () => {
    const { container } = renderScreen(<NoCircle inviteCode="QQQQ" />, { session: makeSession({ role: 'doctor', circle: null }) });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(zh.noCircleTitle);
    expect(container.querySelectorAll('.wl-steps li')).toHaveLength(3);
    expect(container.textContent).toContain(`${zh.role_doctor} · ${USER.email}`);
    expect((screen.getByLabelText(zh.acceptPlaceholder) as HTMLInputElement).value).toBe('QQQQ');
    renderScreen(<NoCircle />, { session: makeSession({ circle: null }) });
    expect((screen.getAllByLabelText(zh.acceptPlaceholder)[1] as HTMLInputElement).value).toBe('');
  });

  it('沒有照護圈時用示範圈 id 與預設標題', async () => {
    const srv = fakeApi({ 'GET /circles/demo-xiaolu/members': [] });
    renderScreen(<Circle />, { session: makeSession({ role: 'friend', circle: null }), lang: 'en' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(dict.en.circleTitle);
    await waitFor(() => expect(srv.calls).toHaveLength(1));
  });
});
