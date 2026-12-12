// @vitest-environment happy-dom
// 過敏與症狀頁：注射→反應的時間軸、症狀日記（本機／後端）、給醫師的一頁摘要（開啟、列印、關閉）。
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type ApiReply, fakeApi, installDom, offlineApi, renderWithLang } from '../test-utils';
import AllergyPage from './AllergyPage';
import { PatternTimeline, episodes } from './allergy/PatternTimeline';

installDom();

const C = 'c1';
const journal = (name = '症狀日記') => screen.getByRole('region', { name });
const entries = (name?: string) => [...journal(name).querySelectorAll('ul li')].map((li) => li.querySelector('strong')!.textContent);

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('PatternTimeline', () => {
  it('把兩次注射與隔天的反應配成一組', () => {
    const eps = episodes();
    expect(eps).toHaveLength(2);
    expect(eps.map((e) => [e.injection.date, e.reaction.date])).toEqual([
      ['2025-10-04', '2025-10-05'],
      ['2025-12-04', '2025-12-05'],
    ]);
    renderWithLang(<PatternTimeline lang="zh-TW" />);
    expect(screen.getAllByText('隔天')).toHaveLength(2);
    expect(screen.getByText('第 2 次')).toBeTruthy();
    expect(screen.getByText('10/04')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '重播' }));
    expect(screen.getByText('第 1 次')).toBeTruthy();
  });

  it('英文版', () => {
    renderWithLang(<PatternTimeline lang="en" />, 'en');
    expect(screen.getAllByText('next day')).toHaveLength(2);
    expect(screen.getByText(/Fine, as long as it isn't anaphylaxis/)).toBeTruthy();
  });
});

describe('症狀日記', () => {
  it('離線：沒有紀錄時顯示空狀態；記一筆發燒會先跳出就醫提醒，存到本機', async () => {
    const api = offlineApi();
    renderWithLang(<AllergyPage circleId={C} lang="zh-TW" />);
    await screen.findByText('目前用示範資料顯示，離線也能看');
    expect(within(journal()).getByText('還沒有紀錄。')).toBeTruthy();

    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(within(journal()).getByRole('radio', { name: '發燒' }));
    expect(screen.getByRole('alert').textContent).toMatch(/請立即就醫/);
    fireEvent.click(within(journal()).getByRole('radio', { name: '4 很不舒服' }));
    expect(within(journal()).getByRole('radio', { name: '4 很不舒服' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.change(within(journal()).getByRole('textbox'), { target: { value: '  38.5 度  ' } });
    fireEvent.submit(journal().querySelector('form')!);

    expect(entries()).toEqual(['發燒']);
    expect(within(journal()).getByText('38.5 度')).toBeTruthy();
    expect(within(journal()).getByRole('button', { name: /已記下/ })).toBeTruthy();
    expect((within(journal()).getByRole('textbox') as HTMLTextAreaElement).value).toBe('');
    expect(api.posts(`/circles/${C}/symptoms`)[0]!.body).toMatchObject({ kind: 'fever', severity: 4, note: '38.5 度' });
    await waitFor(() => expect(JSON.parse(localStorage.getItem(`wl-symptoms-${C}`) ?? '[]')).toHaveLength(1));
  });

  it('後端在線：列出後端紀錄（排除交接日誌）並併入本機紀錄；新紀錄存成功就換成後端 id、不存本機', async () => {
    localStorage.setItem(`wl-symptoms-${C}`, JSON.stringify([{ id: 'local-1', kind: 'nausea', severity: 1, note: '', loggedAt: '2026-12-01T00:00:00Z' }]));
    const api = fakeApi((r): ApiReply | undefined => {
      if (r.path === `/circles/${C}/symptoms` && r.method === 'GET')
        return {
          json: {
            symptoms: [
              { id: 's1', kind: 'allergy', severity: '3', note: '頸部起疹', logged_at: '2026-12-05T08:00:00Z' },
              { id: 's2', kind: 'handoff-note', severity: 0, loggedAt: '2026-12-06T00:00:00Z' },
              { kind: 'trigger', loggedAt: '2026-12-04T00:00:00Z' },
              { id: 's4', kind: 'custom-thing', severity: 1, loggedAt: 'not-a-date' },
            ],
          },
        };
      if (r.path === `/circles/${C}/symptoms` && r.method === 'POST') return { status: 201, json: { symptom: { id: 'srv-9' } } };
      return undefined;
    });
    renderWithLang(<AllergyPage circleId={C} lang="zh-TW" />);
    await waitFor(() => expect(entries()).toEqual(['custom-thing', '過敏、起疹子', '可疑觸發', '噁心']));
    expect(within(journal()).getByText('not-a-date')).toBeTruthy();
    expect(screen.queryByText('目前用示範資料顯示，離線也能看')).toBeNull();

    fireEvent.click(within(journal()).getByRole('radio', { name: '很累' }));
    fireEvent.submit(journal().querySelector('form')!);
    await waitFor(() => expect(api.posts()).toHaveLength(1));
    expect(entries()[0]).toBe('很累');
    // 存成功：本機只剩原本那一筆
    await waitFor(() => expect(JSON.parse(localStorage.getItem(`wl-symptoms-${C}`)!)).toHaveLength(1));
  });
});

describe('給醫師的一頁摘要', () => {
  it('開啟：病人化名、疑似藥物、兩次經過、近期嚴重或過敏紀錄與照護圈資料；可列印、可關閉', async () => {
    localStorage.setItem(
      `wl-symptoms-${C}`,
      JSON.stringify([
        { id: 'a', kind: 'allergy', severity: 2, note: '手臂癢', loggedAt: '2026-12-08T10:00:00Z' },
        { id: 'b', kind: 'nausea', severity: 1, note: '', loggedAt: '2026-12-07T10:00:00Z' },
        { id: 'c', kind: 'trigger', severity: 3, note: '', loggedAt: '2026-12-06T10:00:00Z' },
      ]),
    );
    fakeApi((r) => (r.path === `/circles/${C}/allergy-summary` ? { json: { zh: '', markdown: '照護圈整理的過敏摘要' } } : { network: true }));
    // 新版 happy-dom 沒有實作 window.print，直接放一個假的
    const print = vi.fn();
    vi.stubGlobal('print', print);
    renderWithLang(<AllergyPage circleId={C} lang="zh-TW" />);
    fireEvent.click(screen.getByRole('button', { name: /產生給醫師的一頁摘要/ }));

    const sheet = await screen.findByRole('article');
    expect(within(sheet).getByRole('heading', { level: 2 }).textContent).toBe('過敏與不良反應摘要');
    expect(within(sheet).getByText(/（化名）$/)).toBeTruthy();
    expect(within(sheet).getByText('Pegfilgrastim biosimilar (Fulphila)')).toBeTruthy();
    expect(sheet.querySelectorAll('tbody tr')).toHaveLength(2);
    const recent = within(sheet).getByRole('heading', { name: '近期症狀紀錄' }).parentElement!;
    const items = [...recent.querySelectorAll('li')].map((li) => li.textContent);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatch(/過敏、起疹子 · 2\/5 · 手臂癢$/);
    expect(items[1]).toMatch(/可疑觸發 · 3\/5$/);
    expect(within(sheet).getByText('照護圈整理的過敏摘要')).toBeTruthy();

    fireEvent.click(within(sheet).getByRole('button', { name: /列印或存成 PDF/ }));
    expect(print).toHaveBeenCalled();
    fireEvent.click(within(sheet).getByRole('button', { name: '關閉' }));
    await waitFor(() => expect(screen.queryByRole('article')).toBeNull());
  });

  it('後端沒有摘要文字時只顯示本機整理的內容', async () => {
    offlineApi();
    renderWithLang(<AllergyPage circleId={C} lang="zh-TW" />);
    fireEvent.click(screen.getByRole('button', { name: /產生給醫師的一頁摘要/ }));
    const sheet = await screen.findByRole('article');
    expect(within(sheet).queryByText('照護圈資料')).toBeNull();
    expect(within(sheet).queryByText('近期症狀紀錄')).toBeNull();
  });
});

describe('AllergyPage 英文', () => {
  it('英文日記與摘要（用英文的伺服器摘要欄位）', async () => {
    localStorage.setItem(`wl-symptoms-${C}`, JSON.stringify([{ id: 't', kind: 'trigger', severity: 4, note: 'x', loggedAt: '2026-12-06T10:00:00Z' }]));
    fakeApi((r) => (r.path === `/circles/${C}/allergy-summary` ? { json: { zh: '中文', en: 'English summary' } } : { network: true }));
    renderWithLang(<AllergyPage circleId={C} lang="en" />, 'en');
    await screen.findByText('Showing demo data (works offline)');
    expect(entries('Symptom journal')).toEqual(['Suspected trigger']);
    expect(within(journal('Symptom journal')).getByText(/Severity: /)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Make a one-page summary/ }));
    const sheet = await screen.findByRole('article');
    expect(within(sheet).getByText('Post-transplant maintenance')).toBeTruthy();
    expect(within(sheet).getByText(/\(pseudonym\)$/)).toBeTruthy();
    expect(within(sheet).getByText('English summary')).toBeTruthy();
    expect(within(sheet).getByText(/Suspected trigger · 4\/5 · x$/)).toBeTruthy();
  });
});

describe('症狀照片', () => {
  const SYMPTOMS = `/circles/${C}/symptoms`;
  const UPLOADS = `/circles/${C}/uploads`;
  const png = (size = 10) => new File([new Uint8Array(size)], 'rash.png', { type: 'image/png' });
  const pick = (f: File) => fireEvent.change(screen.getByLabelText(/附上照片/), { target: { files: [f] } });

  beforeEach(() => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  });

  it('先上傳照片、再帶 photoKey 新增症狀；列表顯示縮圖並連到原圖', async () => {
    const api = fakeApi((r) => {
      if (r.path === SYMPTOMS && r.method === 'GET') return { json: { symptoms: [] } };
      if (r.path === UPLOADS) return { status: 201, json: { photoKey: `${C}/11111111-2222-3333-4444-555555555555.png` } };
      if (r.path === SYMPTOMS && r.method === 'POST') return { status: 201, json: { symptom: { id: 's1' } } };
      return undefined;
    });
    renderWithLang(<AllergyPage circleId={C} lang="zh-TW" />);
    await waitFor(() => expect(api.gets(SYMPTOMS)).toHaveLength(1));
    const file = png();
    pick(file);
    expect(within(journal()).getByRole('button', { name: /移除照片/ })).toBeTruthy();
    fireEvent.click(within(journal()).getByRole('button', { name: /記下來/ }));
    await waitFor(() => expect(api.posts(SYMPTOMS)).toHaveLength(1));
    expect(api.posts(UPLOADS)[0]!.body).toBe(file);
    expect(api.posts(SYMPTOMS)[0]!.body).toMatchObject({ kind: 'allergy', photoKey: `${C}/11111111-2222-3333-4444-555555555555.png` });
    const img = await within(journal()).findByRole('img', { name: /過敏、起疹子的照片/ });
    expect(img.getAttribute('src')).toBe(`/api/circles/${C}/uploads/11111111-2222-3333-4444-555555555555.png`);
    // 送出後清掉預覽
    await waitFor(() => expect(within(journal()).queryByRole('button', { name: /移除照片/ })).toBeNull());
  });

  it('上傳失敗：不存紀錄、保留照片並顯示錯誤', async () => {
    const api = fakeApi((r) => (r.path === SYMPTOMS && r.method === 'GET' ? { json: { symptoms: [] } } : r.path === UPLOADS ? { status: 413, json: {} } : undefined));
    renderWithLang(<AllergyPage circleId={C} lang="zh-TW" />);
    await waitFor(() => expect(api.gets(SYMPTOMS)).toHaveLength(1));
    pick(png());
    fireEvent.click(within(journal()).getByRole('button', { name: /記下來/ }));
    expect(await within(journal()).findByRole('alert')).toBeTruthy();
    expect(within(journal()).getByRole('alert').textContent).toMatch(/照片沒有上傳成功/);
    expect(api.posts(SYMPTOMS)).toHaveLength(0);
    expect(within(journal()).getByRole('button', { name: /移除照片/ })).toBeTruthy();
  });

  it('擋下不支援的格式與超過 5 MB 的照片；心情紀錄與離線時不顯示照片欄', async () => {
    const api = fakeApi((r) => (r.path === SYMPTOMS && r.method === 'GET' ? { json: { symptoms: [] } } : undefined));
    renderWithLang(<AllergyPage circleId={C} lang="zh-TW" />);
    await waitFor(() => expect(api.gets(SYMPTOMS)).toHaveLength(1));
    pick(new File(['x'], 'a.gif', { type: 'image/gif' }));
    expect(within(journal()).getByRole('alert').textContent).toMatch(/只能附 JPEG、PNG 或 WebP/);
    pick(png(5 * 1024 * 1024 + 1));
    expect(within(journal()).getByRole('alert').textContent).toMatch(/最大 5 MB/);
    fireEvent.click(within(journal()).getByRole('radio', { name: '心情' }));
    expect(screen.queryByLabelText(/附上照片/)).toBeNull();
    cleanup();
    offlineApi();
    renderWithLang(<AllergyPage circleId={C} lang="zh-TW" />);
    await screen.findByText('目前用示範資料顯示，離線也能看');
    expect(screen.queryByLabelText(/附上照片/)).toBeNull();
  });
});
