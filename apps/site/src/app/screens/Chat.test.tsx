// @vitest-environment happy-dom
// AI 個管師對話：建議問題、送出與串流顯示、錯誤、停止、個管師模式的近況整理與草稿送到留言牆、AI 設定面板。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { dict } from '../i18n';
import { CIRCLE_ID, fakeApi, installDom, json, makeSession, renderScreen } from '../test-utils/screens';
import Chat from './Chat';

installDom();

const zh = dict['zh-TW'];
const en = dict.en;

function sse(text: string) {
  const enc = new TextEncoder();
  const lines = text.split('').map((ch) => `data: ${JSON.stringify({ response: ch })}\n`);
  return new Response(new ReadableStream<Uint8Array>({
    start(c) { for (const l of [...lines, 'data: [DONE]\n']) c.enqueue(enc.encode(l)); c.close(); },
  }), { status: 200, headers: { 'content-type': 'text/event-stream' } });
}
const overview = {
  patient: { alias: '小盧' },
  today: { meds: [{ id: 'm', time: '09:00', kind: 'med', title: 'X', status: 'taken' }, { id: 'n', time: '21:00', kind: 'med', title: 'Y' }] },
  latestLabs: { wbc: 5100, hb: 12, plt: 150000 },
  moodTrend: [{ date: '2026-04-01', severity: 1 }],
};

beforeEach(() => {
  localStorage.clear();
  location.hash = '#/ai';
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const log = () => screen.getByRole('log');
const input = () => document.querySelector<HTMLTextAreaElement>('#chat-in')!;

describe('Chat（一般對話）', () => {
  it('點建議問題送出，串流顯示回覆並去掉結尾的 AI 標記', async () => {
    const srv = fakeApi({ 'POST /ai/chat': () => sse('記得按時吃藥（AI 生成）') });
    renderScreen(<Chat />, { session: makeSession({ role: 'patient' }) });
    const chips = within(log()).getAllByRole('button');
    expect(chips.map((c) => c.textContent)).toEqual([zh.aiStarter1, zh.aiStarter2, zh.aiStarter3]);
    fireEvent.click(chips[0]!);
    await waitFor(() => expect(log().getAttribute('aria-busy')).toBe('false'));
    const msgs = log().querySelectorAll('.wl-msg');
    expect(msgs).toHaveLength(2);
    expect(msgs[0]!.className).toContain('user');
    expect(msgs[1]!.querySelector('p')!.textContent).toBe('記得按時吃藥');
    expect(msgs[1]!.querySelector('.wl-ai-badge')).not.toBeNull();
    expect(msgs[1]!.querySelector('.wl-ai-offline')).toBeNull();
    expect(srv.calls[0]!.body).toEqual({ circleId: CIRCLE_ID, messages: [{ role: 'user', content: zh.aiStarter1 }], mode: 'patient' });
  });

  it('表單送出與 Enter 送出；Shift+Enter 不送；空白不送；歷史訊息一起帶上', async () => {
    const srv = fakeApi({ 'POST /ai/chat': () => sse('好') });
    const { container } = renderScreen(<Chat />, { session: makeSession({ role: 'family' }), lang: 'en' });
    const sendBtn = () => screen.getByRole('button', { name: en.send }) as HTMLButtonElement;
    expect(sendBtn().disabled).toBe(true);
    fireEvent.submit(container.querySelector('form.wl-chat-input')!);
    expect(srv.calls).toHaveLength(0);
    fireEvent.change(input(), { target: { value: 'hello' } });
    fireEvent.submit(container.querySelector('form.wl-chat-input')!);
    await waitFor(() => expect(log().getAttribute('aria-busy')).toBe('false'));
    fireEvent.change(input(), { target: { value: 'second' } });
    fireEvent.keyDown(input(), { key: 'Enter', shiftKey: true });
    expect(srv.calls).toHaveLength(1);
    fireEvent.keyDown(input(), { key: 'a' });
    fireEvent.keyDown(input(), { key: 'Enter' });
    await waitFor(() => expect(srv.calls).toHaveLength(2));
    expect((srv.calls[1]!.body as { messages: unknown[] }).messages).toEqual([
      { role: 'user', content: 'hello' }, { role: 'assistant', content: '好' }, { role: 'user', content: 'second' },
    ]);
    expect(input().value).toBe('');
  });

  it('伺服器錯誤：顯示錯誤訊息，不顯示 AI 徽章', async () => {
    fakeApi({ 'POST /ai/chat': () => json(500, { error: { message: 'boom' } }) });
    renderScreen(<Chat />, { session: makeSession({ role: 'patient' }) });
    fireEvent.change(input(), { target: { value: 'hi' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    await screen.findByText(zh.errorGeneric);
    const last = [...log().querySelectorAll('.wl-msg')].at(-1)!;
    expect(last.getAttribute('data-error')).toBe('true');
    expect(last.querySelector('.wl-ai-badge')).toBeNull();
  });

  it('串流中可以停止', async () => {
    vi.stubGlobal('fetch', vi.fn((_u: string, init: RequestInit) => new Promise<Response>((_r, reject) => {
      init.signal!.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    })));
    renderScreen(<Chat />, { session: makeSession({ role: 'patient' }) });
    fireEvent.change(input(), { target: { value: 'hi' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    const stop = await screen.findByRole('button', { name: zh.aiStop });
    expect(log().querySelector('.wl-typing')).not.toBeNull();
    // 串流中不能再送
    fireEvent.change(input(), { target: { value: 'again' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
    fireEvent.click(stop);
    await screen.findByRole('button', { name: zh.send });
  });

  it('示範模式後端不在：改用離線回覆並標示', async () => {
    localStorage.setItem('wl-demo-role', 'patient');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('down'); }));
    renderScreen(<Chat />, { session: makeSession({ role: 'patient' }) });
    fireEvent.change(input(), { target: { value: '你好' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    await waitFor(() => expect(log().querySelector('.wl-ai-offline')).not.toBeNull());
  });

  it('AI 設定面板：開啟、儲存後自動關閉', async () => {
    fakeApi();
    renderScreen(<Chat />, { session: makeSession({ role: 'patient' }) });
    fireEvent.click(screen.getByRole('button', { name: zh.aiSettings }));
    const dlg = await screen.findByRole('dialog', { name: zh.aiSettings });
    fireEvent.click(within(dlg).getByRole('button', { name: zh.save }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 2000 });
  });
});

describe('Chat（個管師）', () => {
  const reply = '近況：穩定。\n\n給小盧的草稿：\n小盧你好，最近很穩。';

  it('預設協助模式：顯示近況整理；從 /ai/brief 進來自動送出整理請求，抽出草稿並送到留言牆', async () => {
    location.hash = '#/ai/brief';
    const srv = fakeApi({
      [`GET /circles/${CIRCLE_ID}/overview`]: overview,
      'POST /ai/chat': () => sse(reply),
      [`POST /circles/${CIRCLE_ID}/wall`]: {},
    });
    const { container } = renderScreen(<Chat />, { session: makeSession({ role: 'case_manager' }) });
    expect(screen.getByRole('radio', { name: zh.aiModeAssist }).getAttribute('aria-checked')).toBe('true');
    const brief = await screen.findByText(zh.aiBriefing);
    const card = brief.closest('section')!;
    expect([...card.querySelectorAll('dd')].map((d) => d.textContent)).toEqual(['1/2', '🙂', `WBC ${(5100).toLocaleString()}`]);

    await waitFor(() => expect(srv.find('POST', '/ai/chat')).toHaveLength(1));
    const sent = srv.find('POST', '/ai/chat')[0]!.body as { mode: string; messages: { content: string }[] };
    expect(sent.mode).toBe('assist-manager');
    expect(sent.messages[0]!.content).toBe('整理小盧這週的近況，列出我該追問的事，並草擬一段給小盧的話。');

    const draft = await screen.findByRole('textbox', { name: zh.aiDraft });
    expect((draft as HTMLTextAreaElement).value).toBe('小盧你好，最近很穩。');
    // 有對話後出現追問建議（不含整理請求本身）
    expect(container.querySelectorAll('.wl-chips-inline button')).toHaveLength(2);

    fireEvent.change(draft, { target: { value: '小盧，今天辛苦了。' } });
    fireEvent.click(screen.getByRole('button', { name: zh.aiConfirmSend }));
    await screen.findByRole('button', { name: zh.aiDraftSent });
    expect(srv.find('POST', `/circles/${CIRCLE_ID}/wall`)[0]!.body).toEqual({ body: `${zh.aiDraftPrefix}小盧，今天辛苦了。`, kind: 'cheer' });

    // 已有前綴就不重複加；送出失敗不改狀態
    fireEvent.change(draft, { target: { value: `${zh.aiDraftPrefix}再一次` } });
    fireEvent.click(screen.getByRole('button', { name: zh.aiConfirmSend }));
    await waitFor(() => expect(srv.find('POST', `/circles/${CIRCLE_ID}/wall`)).toHaveLength(2));
    expect(srv.find('POST', `/circles/${CIRCLE_ID}/wall`)[1]!.body).toEqual({ body: `${zh.aiDraftPrefix}再一次`, kind: 'cheer' });
  });

  it('草稿送出失敗時按鈕維持可按；切到一般對話會清空', async () => {
    fakeApi({
      [`GET /circles/${CIRCLE_ID}/overview`]: () => json(500, {}),
      'POST /ai/chat': () => sse(reply),
      [`POST /circles/${CIRCLE_ID}/wall`]: () => json(500, {}),
    });
    const { container } = renderScreen(<Chat />, { session: makeSession({ role: 'case_manager' }) });
    expect(within(log()).getAllByRole('button')).toHaveLength(3);
    fireEvent.click(within(log()).getAllByRole('button')[1]!);
    await screen.findByRole('textbox', { name: zh.aiDraft });
    expect(container.querySelector('.wl-briefing')).toBeNull();
    const confirm = screen.getByRole('button', { name: zh.aiConfirmSend }) as HTMLButtonElement;
    fireEvent.click(confirm);
    await new Promise((r) => setTimeout(r, 20));
    expect(confirm.disabled).toBe(false);
    // 追問建議
    fireEvent.click(container.querySelectorAll<HTMLButtonElement>('.wl-chips-inline button')[0]!);
    await waitFor(() => expect(log().querySelectorAll('.wl-msg')).toHaveLength(4));
    fireEvent.click(screen.getByRole('radio', { name: zh.aiModePatient }));
    expect(log().querySelectorAll('.wl-msg')).toHaveLength(0);
    await waitFor(() => expect(screen.queryByRole('textbox', { name: zh.aiDraft })).toBeNull());
    expect(within(log()).getAllByRole('button').map((b) => b.textContent)).toEqual([zh.aiStarter1, zh.aiStarter2, zh.aiStarter3]);
  });

  it('真實照護圈用病人稱呼；英文提示；沒有草稿的回覆不出現草稿卡', async () => {
    location.hash = '#/ai/brief';
    const srv = fakeApi({ [`GET /circles/${CIRCLE_ID}/overview`]: { patient: {} }, 'POST /ai/chat': () => sse('No draft here.') });
    renderScreen(<Chat />, { session: makeSession({ role: 'case_manager', circle: { id: CIRCLE_ID, name: '小美的照護圈', role: 'case_manager', scopes: [] } }), lang: 'en' });
    await waitFor(() => expect(srv.find('POST', '/ai/chat')).toHaveLength(1));
    expect((srv.find('POST', '/ai/chat')[0]!.body as { messages: { content: string }[] }).messages[0]!.content).toBe(
      "Summarise 小美's status this week, list what I should follow up on, and draft a short message for 小美.",
    );
    await waitFor(() => expect(log().getAttribute('aria-busy')).toBe('false'));
    expect(screen.queryByRole('textbox', { name: en.aiDraft })).toBeNull();
    const brief = await screen.findByText(en.aiBriefing);
    expect(brief.closest('section')!.querySelectorAll('dd')).toHaveLength(2);
  });

  it('非個管師從 /ai/brief 進來不會自動送出；沒有照護圈時英文用 Lu', async () => {
    location.hash = '#/ai/brief';
    const srv = fakeApi();
    renderScreen(<Chat />, { session: makeSession({ role: 'family', circle: null }), lang: 'en' });
    await new Promise((r) => setTimeout(r, 20));
    expect(srv.calls).toHaveLength(0);
    expect(screen.queryByRole('radio', { name: en.aiModeAssist })).toBeNull();
  });
});
