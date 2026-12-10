// @vitest-environment happy-dom
// lib/offline.ts：瀏覽器內的離線示範後端（offlineHandle）與固定 AI 回覆（offlineChat）。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SCOPES, seed } from '@wannalive/care';
import { installDom } from '../test-utils/screens';
import { DEMO_CIRCLE_ID, DIAGNOSED_ON, offlineChat, offlineHandle } from './offline';

installDom();

const NOW = new Date(2026, 3, 7, 10, 0, 0); // 2026-04-07：xiaolu.json 有這天的回診
const TODAY = '2026-04-07';
const C = `/circles/${DEMO_CIRCLE_ID}`;

async function call<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const p = offlineHandle(method, path, body);
  await vi.advanceTimersByTimeAsync(150);
  return (await p) as T;
}
async function fails(method: string, path: string, body?: unknown) {
  const p = offlineHandle(method, path, body).then(() => null, (e: unknown) => e as { status: number; code: string });
  await vi.advanceTimersByTimeAsync(150);
  return p;
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('offlineHandle：登入與帳號', () => {
  it('DIAGNOSED_ON 取自時間軸第一筆', () => {
    expect(DIAGNOSED_ON).toBe(seed.timeline[0]!.date);
  });

  it('demo/login 記下角色並回傳示範使用者；未帶角色時當病人', async () => {
    const r = await call<{ user: { id: string; role: string; email: string } }>('POST', '/demo/login', { role: 'doctor' });
    expect(r.user).toMatchObject({ id: 'demo-doctor', role: 'doctor', email: 'doctor@demo.wannalive' });
    expect(localStorage.getItem('wl-demo-role')).toBe('doctor');
    const p = await call<{ user: { role: string } }>('POST', '/demo/login');
    expect(p.user.role).toBe('patient');
  });

  it('auth/me 依目前角色回傳示範照護圈與預設權限；英文時換英文名稱', async () => {
    localStorage.setItem('wl-demo-role', 'friend');
    const me = await call<{ user: { id: string }; circles: { id: string; name: string; scopes: string[] }[] }>('GET', '/auth/me');
    expect(me.user.id).toBe('demo-friend');
    expect(me.circles[0]).toMatchObject({ id: DEMO_CIRCLE_ID, name: '小盧的照護圈', scopes: DEFAULT_SCOPES.friend });
    localStorage.setItem('wl-lang', 'en');
    const en = await call<{ user: { displayName: string }; circles: { name: string }[] }>('GET', '/auth/me');
    expect(en.circles[0]!.name).toBe("Lu's care circle");
    expect(en.user.displayName).toBe('Jay');
  });

  it('沒有角色時當病人；未知角色時退回第一位成員', async () => {
    const me = await call<{ user: { id: string } }>('GET', '/auth/me');
    expect(me.user.id).toBe('demo-patient');
    const odd = await call<{ user: { id: string; role: string } }>('POST', '/demo/login', { role: 'alien' });
    expect(odd.user).toMatchObject({ id: 'demo-patient', role: 'alien' });
  });

  it('auth/logout 回空物件；其他 auth 路徑回 503', async () => {
    expect(await call('POST', '/auth/logout')).toEqual({});
    expect(await fails('POST', '/auth/login', {})).toMatchObject({ status: 503, code: 'offline' });
  });
});

describe('offlineHandle：偏好、服藥、邀請', () => {
  it('偏好：PUT 合併並保存，GET 讀回', async () => {
    expect(await call('GET', '/me/preferences')).toEqual({ preferences: {} });
    await call('PUT', '/me/preferences', { theme: 'dark' });
    await call('PUT', '/me/preferences', { locale: 'en' });
    expect(await call('GET', '/me/preferences')).toEqual({ preferences: { theme: 'dark', locale: 'en' } });
  });

  it('服藥紀錄寫入後，排程該項顯示為已吃', async () => {
    const at = `${TODAY}T09:00:00`;
    expect(await call('POST', '/medications/ponatinib/doses', { scheduledAt: at, status: 'taken' })).toEqual({ ok: true });
    const s = await call<{ items: { id: string; status: string | null }[] }>('GET', `${C}/schedule?date=${TODAY}`);
    expect(s.items.find((i) => i.id === `ponatinib@${at}`)?.status).toBe('taken');
    expect(s.items.find((i) => i.id === `baktar@${at}`)?.status).toBeNull();
  });

  it('邀請碼：太短 404，否則加入示範圈', async () => {
    expect(await fails('POST', '/invites/AB/accept')).toMatchObject({ status: 404, code: 'invite_not_found' });
    expect(await call('POST', '/invites/ABCD12/accept')).toEqual({ circleId: DEMO_CIRCLE_ID });
  });

  it('建立邀請碼回 6 碼大寫', async () => {
    const r = await call<{ code: string }>('POST', `${C}/invites`, { role: 'family' });
    expect(r.code).toMatch(/^[0-9A-Z]{1,6}$/);
  });

  it('不認得的路徑回 404', async () => {
    expect(await fails('GET', '/nope')).toMatchObject({ status: 404, code: 'not_found' });
    expect(await fails('GET', `${C}/unknown`)).toMatchObject({ status: 404 });
  });

  it('壞掉的本機資料會被忽略，改用全新資料', async () => {
    localStorage.setItem('wl-offline-store', '{');
    expect(await call('GET', '/me/preferences')).toEqual({ preferences: {} });
  });
});

describe('offlineHandle：照護圈資料', () => {
  it('排程：藥依頻率展開、四餐、當天回診，依時間排序', async () => {
    const s = await call<{ date: string; items: { id: string; time: string; kind: string; title: string; detail?: string }[] }>('GET', `${C}/schedule?date=${TODAY}`);
    expect(s.date).toBe(TODAY);
    const kinds = s.items.map((i) => i.kind);
    expect(kinds.filter((k) => k === 'med')).toHaveLength(seed.medications.length);
    expect(kinds.filter((k) => k === 'meal')).toHaveLength(4);
    expect(s.items.find((i) => i.kind === 'appointment')).toMatchObject({ id: `appt-${TODAY}`, title: '血液腫瘤部' });
    const times = s.items.map((i) => i.time);
    expect([...times].sort()).toEqual(times);
    const med = s.items.find((i) => i.kind === 'med')!;
    expect(seed.medications.map((m) => m.purposeZh)).toContain(med.detail);
  });

  it('排程：英文介面用英文，沒指定日期用今天，沒有回診的日子沒有回診', async () => {
    localStorage.setItem('wl-lang', 'en');
    const s = await call<{ date: string; items: { kind: string; title: string; detail?: string }[] }>('GET', `${C}/schedule`);
    expect(s.date).toBe(TODAY);
    expect(s.items.find((i) => i.kind === 'meal')!.title).toMatch(/^Breakfast/);
    expect(s.items.find((i) => i.kind === 'appointment')!.title).toBe('Haematology-oncology');
    const other = await call<{ items: { kind: string }[] }>('GET', `${C}/schedule?date=2026-04-08`);
    expect(other.items.some((i) => i.kind === 'appointment')).toBe(false);
  });

  it('overview：病人資料、今日分類、最新血球、心情、留言精選與提醒', async () => {
    const o = await call<{
      patient: { alias: string; diagnosedOn: string };
      today: { meds: unknown[]; meals: unknown[]; appointments: unknown[] };
      latestLabs: { dayOffset: number; wbc: number };
      moodTrend: unknown[]; wallHighlights: { id: string }[]; nudges: { kind: string; text: string }[];
    }>('GET', `${C}/overview`);
    const last = seed.bloodCounts.series.at(-1)!;
    expect(o.patient).toMatchObject({ alias: seed.patient.alias, diagnosedOn: DIAGNOSED_ON });
    expect(o.today.meds).toHaveLength(seed.medications.length);
    expect(o.today.meals).toHaveLength(4);
    expect(o.today.appointments).toHaveLength(1);
    expect(o.latestLabs).toMatchObject({ dayOffset: last.day, wbc: last.wbc });
    expect(o.moodTrend).toHaveLength(7);
    expect(o.wallHighlights.map((p) => p.id)).toEqual(['w1', 'w2', 'w3']);
    expect(o.nudges[0]!.kind).toBe('family-nudge');
    localStorage.setItem('wl-lang', 'en');
    const en = await call<{ nudges: { text: string }[] }>('GET', `${C}/overview`);
    expect(en.nudges[0]!.text).toMatch(/Lu/);
  });

  it('時間軸：依語言給標題與說明', async () => {
    const zh = await call<{ id: string; title: string }[]>('GET', `${C}/timeline`);
    expect(zh).toHaveLength(seed.timeline.length);
    expect(zh[0]).toMatchObject({ id: 't0', title: seed.timeline[0]!.titleZh });
    localStorage.setItem('wl-lang', 'en');
    const en = await call<{ title: string; detail: string }[]>('GET', `${C}/timeline`);
    expect(en[0]).toMatchObject({ title: seed.timeline[0]!.titleEn, detail: seed.timeline[0]!.detailEn });
  });

  it('症狀：POST 新增後 GET 看得到', async () => {
    const before = await call<unknown[]>('GET', `${C}/symptoms`);
    const row = await call<{ id: string; kind: string; severity: number; note?: string }>('POST', `${C}/symptoms`, { kind: 'mood', severity: '2', note: 'ok' });
    expect(row).toMatchObject({ kind: 'mood', severity: 2, note: 'ok' });
    const after = await call<{ id: string }[]>('GET', `${C}/symptoms`);
    expect(after).toHaveLength(before.length + 1);
    expect(after.at(-1)!.id).toBe(row.id);
  });

  it('留言牆：新貼文以目前角色署名；排程中的貼文只有作者看得到，到期後大家都看得到', async () => {
    localStorage.setItem('wl-demo-role', 'family');
    const now = await call<{ authorUserId: string; authorName: string; deliverOn: null }>('POST', `${C}/wall`, { body: '加油', kind: 'cheer' });
    expect(now).toMatchObject({ authorUserId: 'demo-family', authorName: '小盧媽媽', deliverOn: null });
    const later = await call<{ id: string }>('POST', `${C}/wall`, { body: '出院快樂', kind: 'cheer', deliverOn: 'event:discharge' });
    const past = await call<{ id: string }>('POST', `${C}/wall`, { body: '之前', kind: 'diary', deliverOn: '2026-01-01' });
    const mine = await call<{ id: string; createdAt: string }[]>('GET', `${C}/wall`);
    expect(mine.map((p) => p.id)).toEqual(expect.arrayContaining([later.id, past.id]));
    // 依建立時間新到舊
    expect(mine.map((p) => p.createdAt)).toEqual([...mine.map((p) => p.createdAt)].sort().reverse());
    localStorage.setItem('wl-demo-role', 'friend');
    localStorage.setItem('wl-lang', 'en');
    const theirs = await call<{ id: string }[]>('GET', `${C}/wall`);
    expect(theirs.map((p) => p.id)).not.toContain(later.id);
    expect(theirs.map((p) => p.id)).toContain(past.id);
    const enPost = await call<{ authorName: string }>('POST', `${C}/wall`, { body: 'hi', kind: 'cheer' });
    expect(enPost.authorName).toBe('Jay');
  });

  it('成員：列出示範成員與權限；只有病人能改權限', async () => {
    const ms = await call<{ userId: string; scopes: string[]; relation: string }[]>('GET', `${C}/members`);
    expect(ms).toHaveLength(6);
    expect(ms.find((m) => m.userId === 'demo-friend')!.scopes).toEqual(DEFAULT_SCOPES.friend);
    localStorage.setItem('wl-demo-role', 'family');
    expect(await fails('PATCH', `${C}/members/demo-friend`, { scopes: ['wall'] })).toMatchObject({ status: 403 });
    localStorage.setItem('wl-demo-role', 'patient');
    expect(await call('PATCH', `${C}/members/demo-friend`, { scopes: ['wall', 'mood'] })).toEqual({ ok: true });
    localStorage.setItem('wl-lang', 'en');
    const after = await call<{ userId: string; scopes: string[]; relation: string }[]>('GET', `${C}/members`);
    expect(after.find((m) => m.userId === 'demo-friend')).toMatchObject({ scopes: ['wall', 'mood'], relation: 'College roommate' });
  });

  it('檢驗、用藥、過敏摘要直接來自種子資料', async () => {
    const labs = await call<{ dayOffset: number }[]>('GET', `${C}/labs`);
    expect(labs).toHaveLength(seed.bloodCounts.series.length);
    expect(await call('GET', `${C}/medications`)).toEqual(seed.medications);
    expect(await call('GET', `${C}/allergy-summary`)).toEqual({ events: seed.allergyEvents });
  });
});

describe('offlineChat', () => {
  function reduceMotion(on: boolean) {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: on && q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  }
  async function chat(text: string, mode = 'patient', lang = 'zh-TW', signal?: AbortSignal) {
    let out = '';
    const p = offlineChat({ messages: [{ role: 'assistant', content: 'hi' }, { role: 'user', content: text }], mode, lang }, (d) => { out += d; }, signal);
    await vi.runAllTimersAsync();
    await p;
    return out;
  }

  it('急症關鍵字優先：叫人去急診', async () => {
    reduceMotion(true);
    expect(await chat('我發燒了')).toMatch(/急診/);
    expect(await chat('呼吸急促')).toMatch(/急診/);
    expect(await chat('I have a fever', 'patient', 'en')).toMatch(/ER/);
  });

  it('個管師模式回整理與草稿', async () => {
    reduceMotion(true);
    expect(await chat('整理一下', 'assist-manager')).toMatch(/給小盧的草稿/);
    expect(await chat('summary', 'assist-manager', 'en')).toMatch(/Draft for Lu:/);
  });

  it('漏吃藥、飲食、回診與預設回覆', async () => {
    reduceMotion(true);
    const rule = seed.medicationRules.find((r) => r.id === 'missed-dose')!;
    expect(await chat('忘了吃藥')).toContain(rule.textZh);
    expect(await chat('I forgot a dose', 'patient', 'en')).toContain(rule.textEn);
    expect(await chat('今天可以吃什麼')).toContain(seed.nutrition.avoid[0]!.zh);
    expect(await chat('what food is ok', 'patient', 'en')).toContain(seed.nutrition.avoid[0]!.en);
    expect(await chat('回診要準備什麼')).toMatch(/回診前準備/);
    expect(await chat('next appointment', 'patient', 'en')).toMatch(/next visit/);
    expect(await chat('你好')).toMatch(/今天想先聊哪一個/);
    expect(await chat('hello', 'patient', 'en')).toMatch(/What's on your mind/);
  });

  it('沒有使用者訊息時給預設回覆；沒有 reduce motion 時逐字延遲輸出', async () => {
    reduceMotion(false);
    let out = '';
    const chunks: string[] = [];
    const p = offlineChat({ messages: [], mode: 'patient', lang: 'en' }, (d) => { out += d; chunks.push(d); });
    await vi.runAllTimersAsync();
    await p;
    expect(out).toMatch(/^I can help/);
    expect(chunks.every((c) => c.length <= 4)).toBe(true);
  });

  it('中途取消就停止輸出', async () => {
    reduceMotion(false);
    const ctrl = new AbortController();
    let out = '';
    const p = offlineChat({ messages: [{ role: 'user', content: '你好' }], mode: 'patient', lang: 'zh-TW' }, (d) => { out += d; if (out.length >= 4) ctrl.abort(); }, ctrl.signal);
    await vi.runAllTimersAsync();
    await p;
    expect(out).toHaveLength(4);
  });
});
