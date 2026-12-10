// @vitest-environment happy-dom
// 留言牆：貼文列表、三種貼文類型、立即／指定日期／事件時刻送出、錯誤與空狀態；WallCard 與 describeDelivery。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { dict, translate } from '../i18n';
import { CIRCLE_ID, fakeApi, installDom, json, makeSession, renderScreen } from '../test-utils/screens';
import Wall, { describeDelivery, WallCard } from './Wall';

installDom();

const zh = dict['zh-TW'];
const W = `/circles/${CIRCLE_ID}/wall`;
const posts = [
  { id: 'p1', author_user_id: 'u1', author_name: '媽媽', author_role: 'family', body: '加油', kind: 'cheer', created_at: '2026-04-06T10:00:00Z' },
  { id: 'p2', authorUserId: 'u2', authorRole: 'case_manager', body: '記得吃藥', kind: 'diary', deliverOn: 'event:chemo-day:3', createdAt: '2026-04-05T10:00:00Z' },
  { id: 'p3', authorUserId: 'u3', body: '奇怪類型', kind: 'weird', createdAt: '2026-04-04T10:00:00Z' },
];

beforeEach(() => {
  localStorage.clear();
  location.hash = '#/wall';
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('describeDelivery', () => {
  const t = (k: Parameters<typeof translate>[1], v?: Record<string, string | number>) => translate('zh-TW', k, v);
  it('日期、化療第 N 天、移植後第 N 天、出院、未知格式', () => {
    expect(describeDelivery('2026-05-01', t, 'zh-TW')).toMatch(/5/);
    expect(describeDelivery('event:chemo-day:3', t, 'zh-TW')).toBe('化療第 3 天');
    expect(describeDelivery('event:chemo-day', t, 'zh-TW')).toBe('化療第 1 天');
    expect(describeDelivery('event:transplant-day:7', t, 'zh-TW')).toBe('移植後第 7 天');
    expect(describeDelivery('event:transplant-day', t, 'zh-TW')).toBe('移植後第 1 天');
    expect(describeDelivery('event:discharge', t, 'zh-TW')).toBe('出院那天');
    expect(describeDelivery('whenever', t, 'zh-TW')).toBe('whenever');
  });
});

describe('WallCard', () => {
  it('個管師貼文標示；沒有作者名稱時用角色名稱；未知類型當作加油', () => {
    const { container } = renderScreen(<>
      <WallCard post={{ id: 'a', authorUserId: 'x', authorRole: 'case_manager', body: 'b', kind: 'diary', createdAt: '2026-04-01T00:00:00Z' }} />
      <WallCard post={{ id: 'b', authorUserId: 'y', body: 'c', kind: 'weird' as never, createdAt: '2026-04-01T00:00:00Z' }} index={3} compact />
    </>);
    const [a, b] = container.querySelectorAll('article');
    expect(a!.querySelector('.wl-post-cm')!.textContent).toBe(zh.wallFromCM);
    expect(b!.getAttribute('data-kind')).toBe('cheer');
    expect(b!.className).toContain('compact');
    expect(b!.querySelector('.wl-strong')!.textContent).toBe(zh.role_friend);
  });
});

describe('Wall', () => {
  it('列出貼文（含排程中）並可立即貼上；貼上後重新載入', async () => {
    let list = posts;
    const srv = fakeApi({
      [`GET ${W}`]: () => json(200, { posts: list }),
      [`POST ${W}`]: ({ body }) => { list = [{ id: 'p9', authorUserId: 'me', kind: 'cheer', createdAt: '2026-04-07T00:00:00Z', ...(body as object) } as never, ...list]; return { json: {} }; },
    });
    const { container } = renderScreen(<Wall />);
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0);
    await screen.findByText('加油');
    expect(container.querySelectorAll('.wl-wall-list article')).toHaveLength(3);
    expect(screen.getByText(`排定送出：化療第 3 天`)).toBeTruthy();

    const send = screen.getByRole('button', { name: zh.wallPost }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.submit(container.querySelector('form')!); // 空白不送
    expect(srv.find('POST', W)).toHaveLength(0);
    // 換成「過來人的話」
    fireEvent.click(screen.getByRole('radio', { name: zh.wallKind_diary }));
    fireEvent.change(container.querySelector('#wall-body')!, { target: { value: '  慢慢來  ' } });
    fireEvent.click(send);
    await screen.findByText(zh.wallPosted);
    expect(srv.find('POST', W)[0]!.body).toEqual({ body: '慢慢來', kind: 'diary', deliverOn: null });
    await waitFor(() => expect(container.querySelectorAll('.wl-wall-list article')).toHaveLength(4));
    expect((container.querySelector('#wall-body') as HTMLTextAreaElement).value).toBe('');
  });

  it('指定日期送出', async () => {
    const srv = fakeApi({ [`GET ${W}`]: [], [`POST ${W}`]: {} });
    const { container } = renderScreen(<Wall />);
    await screen.findByText(zh.wallEmpty);
    fireEvent.click(screen.getByRole('radio', { name: zh.deliverDate }));
    const date = await waitFor(() => container.querySelector<HTMLInputElement>('input[type="date"]')!);
    fireEvent.change(date, { target: { value: '2026-12-25' } });
    fireEvent.change(container.querySelector('#wall-body')!, { target: { value: '聖誕快樂' } });
    fireEvent.submit(container.querySelector('form')!);
    await screen.findByText(zh.wallScheduled);
    expect(srv.find('POST', W)[0]!.body).toEqual({ body: '聖誕快樂', kind: 'cheer', deliverOn: '2026-12-25' });
  });

  it('事件時刻：化療／移植第 N 天、出院（沒有 N）', async () => {
    const srv = fakeApi({ [`GET ${W}`]: [], [`POST ${W}`]: {} });
    const { container } = renderScreen(<Wall />, { lang: 'en' });
    await screen.findByText(dict.en.wallEmpty);
    const post = async (body: string) => {
      fireEvent.change(container.querySelector('#wall-body')!, { target: { value: body } });
      fireEvent.submit(container.querySelector('form')!);
      await waitFor(() => expect(srv.find('POST', W).at(-1)?.body).toMatchObject({ body }));
    };
    fireEvent.click(screen.getByRole('radio', { name: dict.en.deliverEvent }));
    await waitFor(() => expect(container.querySelector('select')).not.toBeNull());
    fireEvent.change(container.querySelector('input[type="number"]')!, { target: { value: '5' } });
    await post('a');
    expect(srv.find('POST', W)[0]!.body).toMatchObject({ deliverOn: 'event:chemo-day:5' });
    // 送出後回到「現在」，再選一次
    fireEvent.click(screen.getByRole('radio', { name: dict.en.deliverEvent }));
    fireEvent.change(await waitFor(() => container.querySelector('select')!), { target: { value: 'transplant-day' } });
    await post('b');
    expect(srv.find('POST', W)[1]!.body).toMatchObject({ deliverOn: 'event:transplant-day:5' });
    fireEvent.click(screen.getByRole('radio', { name: dict.en.deliverEvent }));
    fireEvent.change(await waitFor(() => container.querySelector('select')!), { target: { value: 'discharge' } });
    expect(container.querySelector('input[type="number"]')).toBeNull();
    await post('c');
    expect(srv.find('POST', W)[2]!.body).toMatchObject({ deliverOn: 'event:discharge' });
  });

  it('貼文失敗顯示錯誤；列表載入失敗可重試', async () => {
    let ok = false;
    fakeApi({ [`GET ${W}`]: () => (ok ? json(200, posts) : json(500, {})), [`POST ${W}`]: () => json(500, {}) });
    const { container } = renderScreen(<Wall />, { session: makeSession({ role: 'friend' }) });
    const alert = await screen.findByRole('alert');
    fireEvent.change(container.querySelector('#wall-body')!, { target: { value: 'x' } });
    fireEvent.submit(container.querySelector('form')!);
    await screen.findByText(zh.errorGeneric, { selector: '.wl-flash' });
    ok = true;
    fireEvent.click(within(alert).getByRole('button'));
    await screen.findByText('加油');
  });
});
