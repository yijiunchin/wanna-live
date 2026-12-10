import { beforeEach, describe, expect, it } from 'vitest';
import { taipeiDate } from '../../src/lib/time';
import { Client, makeEnv, signUp, type TestEnv } from '../helpers/app';

type User = Awaited<ReturnType<typeof signUp>>;

let t: TestEnv;
let cid: string;
let base: string;
let patient: User;
let family: User;
let friend: User;
let caregiver: User;
let doctor: User;
let manager: User;
let outsider: User;

const DATE = '2026-03-10';

/** 病人建立照護圈，其他角色用邀請碼或 Email 加入。 */
beforeEach(async () => {
  t = makeEnv();
  patient = await signUp(t, 'patient', '小盧');
  cid = patient.circles[0]!.id;
  base = `/api/circles/${cid}`;
  const join = async (role: string) => {
    const u = await signUp(t, role);
    const inv = await patient.client.post(`${base}/invites`, { role });
    const acc = await u.client.post(`/api/invites/${inv.body.code}/accept`, { relation: `${role}-rel` });
    if (acc.status !== 200) throw new Error(acc.text);
    return u;
  };
  family = await join('family');
  friend = await join('friend');
  caregiver = await join('caregiver');
  manager = await join('case_manager');
  doctor = await signUp(t, 'doctor');
  const add = await patient.client.post(`${base}/members`, { email: doctor.email, role: 'doctor', relation: '主治' });
  if (add.status !== 201) throw new Error(add.text);
  outsider = await signUp(t, 'patient');
});

describe('requireMember', () => {
  it('未登入 → 401；不是成員 → 404（不洩漏圈子是否存在）', async () => {
    expect((await new Client(t).get(`${base}/timeline`)).status).toBe(401);
    const r = await outsider.client.get(`${base}/timeline`);
    expect(r.status).toBe(404);
    expect(r.body.error.message).toBe('找不到這個照護圈');
    expect((await outsider.client.get('/api/circles/nope/overview')).status).toBe(404);
  });
});

describe('timeline', () => {
  it('新增並依日期排序列出', async () => {
    const a = await patient.client.post(`${base}/timeline`, { date: '2026-03-01', phase: 'diagnosis', title: '確診', detail: '說明' });
    expect(a.status).toBe(201);
    expect(a.body.event).toEqual({ id: expect.any(String), circleId: cid, date: '2026-03-01', phase: 'diagnosis', title: '確診', detail: '說明', createdBy: patient.user.id });
    const b = await family.client.post(`${base}/timeline`, { date: '2026-02-01', title: '初診' });
    expect(b.body.event).toMatchObject({ phase: 'event', detail: null });
    const list = await doctor.client.get(`${base}/timeline`);
    expect(list.body.events.map((e: { title: string }) => e.title)).toEqual(['初診', '確診']);
  });

  it('驗證錯誤 → 400；沒有 timeline 範圍 → 403', async () => {
    expect((await patient.client.post(`${base}/timeline`, { date: '2026/03/01', title: 'x' })).body.error.message).toBe('date 格式為 YYYY-MM-DD');
    expect((await patient.client.post(`${base}/timeline`, { date: DATE })).body.error.message).toBe('欄位 title 必填，長度 1–200');
    const r = await friend.client.get(`${base}/timeline`);
    expect(r.status).toBe(403);
    expect(r.body.error).toEqual({ code: 'forbidden', message: '沒有「timeline」的檢視權限' });
    expect((await caregiver.client.post(`${base}/timeline`, { date: DATE, title: 'x' })).status).toBe(403);
  });
});

describe('medications、schedule 與 doses', () => {
  let medId: string;
  beforeEach(async () => {
    const r = await patient.client.post(`${base}/medications`, { name: 'Acyclovir', generic: 'acyclovir', dose: '400mg', frequency: 'BID', times: ['21:00', '08:00'], startDate: '2026-03-01', days: 30, notes: '抗病毒' });
    expect(r.status).toBe(201);
    medId = r.body.medication.id;
    expect(r.body.medication).toMatchObject({ timesJson: '["21:00","08:00"]', startDate: '2026-03-01', days: 30, circleId: cid });
  });

  it('新增預設 startDate 為今天；列出用藥', async () => {
    const r = await caregiver.client.post(`${base}/medications`, { name: 'Vit', frequency: 'QD' });
    expect(r.body.medication).toMatchObject({ startDate: taipeiDate(), timesJson: null, days: null, generic: null });
    const list = await family.client.get(`${base}/medications`);
    expect(list.body.medications).toHaveLength(2);
    expect((await friend.client.get(`${base}/medications`)).status).toBe(403);
  });

  it.each([
    [{ name: 'x', frequency: 'QD', times: ['8am'] }, 'times 為 HH:MM 陣列'],
    [{ name: 'x', frequency: 'QD', times: 'x' }, 'times 為 HH:MM 陣列'],
    [{ name: 'x', frequency: 'QD', startDate: '3/1' }, 'startDate 格式為 YYYY-MM-DD'],
    [{ frequency: 'QD' }, '欄位 name 必填，長度 1–100'],
    [{ name: 'x', frequency: 'QD', days: 0 }, '數值需介於 1–3650'],
  ])('新增用藥驗證 %j → 400', async (body, message) => {
    const r = await patient.client.post(`${base}/medications`, body);
    expect(r.status).toBe(400);
    expect(r.body.error.message).toBe(message);
  });

  it('schedule：依日期展開服藥與餐點，記錄服藥後帶出狀態', async () => {
    const sched = await patient.client.get(`${base}/schedule?date=${DATE}`);
    expect(sched.status).toBe(200);
    expect(sched.body).toMatchObject({ date: DATE, wakeTime: '07:00', inpatient: false, prn: [] });
    const meds = sched.body.items.filter((i: { kind: string }) => i.kind === 'med');
    expect(meds.map((m: { time: string; scheduledAt: string; status: null }) => [m.time, m.scheduledAt, m.status])).toEqual([
      ['08:00', '2026-03-10T00:00:00.000Z', null],
      ['21:00', '2026-03-10T13:00:00.000Z', null],
    ]);
    expect(sched.body.items.filter((i: { kind: string }) => i.kind === 'meal')).toHaveLength(4);

    const d1 = await caregiver.client.post(`/api/medications/${medId}/doses`, { scheduledAt: '2026-03-10T00:00:00Z', status: 'taken' });
    expect(d1.status).toBe(201);
    expect(d1.body.dose).toMatchObject({ medicationId: medId, scheduledAt: '2026-03-10T00:00:00.000Z', status: 'taken', takenAt: expect.any(String) });
    // 同一時間再記錄一次 → 更新原本那筆
    const d2 = await patient.client.post(`/api/medications/${medId}/doses`, { scheduledAt: '2026-03-10T00:00:00.000Z', status: 'missed' });
    expect(d2.status).toBe(200);
    expect(d2.body.dose).toMatchObject({ id: d1.body.dose.id, status: 'missed', takenAt: null });
    expect(t.db.query('SELECT * FROM dose_logs')).toHaveLength(1);

    const after = await patient.client.get(`${base}/schedule?date=${DATE}`);
    expect(after.body.items.find((i: { time: string; kind: string }) => i.kind === 'med' && i.time === '08:00').status).toBe('missed');
  });

  it('schedule：沒有 meds／nutrition／timeline 範圍的人只看到空表；date 格式錯誤 → 400', async () => {
    const r = await friend.client.get(`${base}/schedule?date=${DATE}`);
    expect(r.body.items).toEqual([]);
    expect((await friend.client.get(`${base}/schedule?date=bad`)).status).toBe(400);
    // 沒帶 date 用今天
    expect((await patient.client.get(`${base}/schedule`)).body.date).toBe(taipeiDate());
  });

  it('schedule：套用病人的起床時間與住院偏好', async () => {
    await patient.client.put('/api/me/preferences', { wakeTime: '08:00', inpatient: true });
    const r = await family.client.get(`${base}/schedule?date=${DATE}`);
    expect(r.body).toMatchObject({ wakeTime: '08:00', inpatient: true });
    expect(r.body.items.find((i: { slot?: string }) => i.slot === 'breakfast').time).toBe('07:00');
  });

  it('doses：找不到藥、非成員、沒有 meds 範圍 → 404；欄位錯誤 → 400', async () => {
    expect((await patient.client.post('/api/medications/nope/doses', { scheduledAt: DATE, status: 'taken' })).status).toBe(404);
    expect((await outsider.client.post(`/api/medications/${medId}/doses`, { scheduledAt: DATE, status: 'taken' })).status).toBe(404);
    expect((await friend.client.post(`/api/medications/${medId}/doses`, { scheduledAt: DATE, status: 'taken' })).status).toBe(404);
    expect((await patient.client.post(`/api/medications/${medId}/doses`, { scheduledAt: 'nope', status: 'taken' })).body.error.message).toBe('scheduledAt 需為 ISO 時間');
    expect((await patient.client.post(`/api/medications/${medId}/doses`, { scheduledAt: DATE, status: 'eaten' })).body.error.message).toBe('status 必須是 taken/missed/skipped');
    expect((await new Client(t).post(`/api/medications/${medId}/doses`, {})).status).toBe(401);
  });
});

describe('appointments', () => {
  it('新增回診會替病人、家屬、照服員各建立提醒，並去重列出', async () => {
    const r = await family.client.post(`${base}/appointments`, { date: '2026-03-12', time: '14:30', dept: '血液腫瘤科', note: '抽血', fasting: true });
    expect(r.status).toBe(201);
    expect(r.body.appointment).toEqual({ id: expect.any(String), appointment: true, apptId: r.body.appointment.id, date: '2026-03-12', time: '14:30', dept: '血液腫瘤科', note: '抽血', fasting: true });
    const rem = t.db.query<{ target_user_id: string; due_at: string }>("SELECT target_user_id, due_at FROM reminders WHERE kind = 'appointment'");
    expect(new Set(rem.map((x) => x.target_user_id))).toEqual(new Set([patient.user.id, family.user.id, caregiver.user.id]));
    expect(rem[0]!.due_at).toBe('2026-03-12T06:30:00.000Z');

    await patient.client.post(`${base}/appointments`, { date: '2026-03-11' });
    const list = await doctor.client.get(`${base}/appointments`);
    expect(list.body.appointments).toEqual([
      expect.objectContaining({ date: '2026-03-11', time: '09:00', fasting: false }),
      expect.objectContaining({ date: '2026-03-12', time: '14:30', dept: '血液腫瘤科', fasting: true }),
    ]);

    // schedule 當天會出現回診
    const sched = await patient.client.get(`${base}/schedule?date=2026-03-12`);
    expect(sched.body.items.find((i: { kind: string }) => i.kind === 'appointment')).toMatchObject({ time: '14:30', title: '回診：血液腫瘤科', detail: '需空腹；抽血' });
  });

  it('壞掉或不是回診的 payload 會被略過', async () => {
    t.db.execute("INSERT INTO reminders (id, circle_id, target_user_id, kind, due_at, payload_json) VALUES ('a', ?, 'u', 'appointment', '2026-01-01T00:00:00Z', '{bad')", cid);
    t.db.execute("INSERT INTO reminders (id, circle_id, target_user_id, kind, due_at, payload_json) VALUES ('b', ?, 'u', 'appointment', '2026-01-01T00:00:00Z', '{\"dayBefore\":true}')", cid);
    t.db.execute("INSERT INTO reminders (id, circle_id, target_user_id, kind, due_at, payload_json) VALUES ('c', ?, 'u', 'appointment', '2026-01-01T00:00:00Z', NULL)", cid);
    t.db.execute("INSERT INTO reminders (id, circle_id, target_user_id, kind, due_at, payload_json) VALUES ('d', ?, 'u', 'appointment', '2026-01-01T00:00:00Z', '{\"appointment\":true,\"date\":\"2026-01-01\"}')", cid);
    const r = await patient.client.get(`${base}/appointments`);
    expect(r.body.appointments).toEqual([{ id: 'd', date: '2026-01-01', fasting: false }]);
  });

  it('日期錯誤 → 400；朋友沒有 timeline → 403', async () => {
    expect((await patient.client.post(`${base}/appointments`, { date: 'x' })).status).toBe(400);
    expect((await friend.client.post(`${base}/appointments`, { date: DATE })).status).toBe(403);
    expect((await friend.client.get(`${base}/appointments`)).status).toBe(403);
  });
});

describe('labs', () => {
  it('新增與依日期列出，附單位', async () => {
    await doctor.client.post(`${base}/labs`, { date: '2026-03-05', dayOffset: 5, wbc: 1200, hb: 9.1, plt: 30000 });
    const r = await doctor.client.post(`${base}/labs`, { date: '2026-03-01', wbc: '800' });
    expect(r.status).toBe(201);
    expect(r.body.lab).toMatchObject({ date: '2026-03-01', dayOffset: null, wbc: 800, hb: null, plt: null });
    const list = await patient.client.get(`${base}/labs`);
    expect(list.body.units).toEqual({ wbc: '/µL', hb: 'g/dL', plt: '/µL' });
    expect(list.body.labs.map((l: { date: string }) => l.date)).toEqual(['2026-03-01', '2026-03-05']);
  });

  it('數值超出範圍或日期錯誤 → 400；家屬沒有 labs → 403', async () => {
    expect((await doctor.client.post(`${base}/labs`, { date: DATE, hb: 31 })).body.error.message).toBe('數值需介於 0–30');
    expect((await doctor.client.post(`${base}/labs`, { date: DATE, wbc: 'abc' })).status).toBe(400);
    expect((await doctor.client.post(`${base}/labs`, {})).status).toBe(400);
    expect((await family.client.get(`${base}/labs`)).status).toBe(403);
  });
});

describe('symptoms、uploads 與 allergy-summary', () => {
  it('依 kind 檢查範圍：朋友可記 mood 但不能記 allergy，且只看得到 mood', async () => {
    const mood = await friend.client.post(`${base}/symptoms`, { kind: 'mood', severity: 3.6, note: '還不錯', loggedAt: '2026-03-10T10:00:00+08:00' });
    expect(mood.status).toBe(201);
    expect(mood.body.symptom).toMatchObject({ kind: 'mood', severity: 4, note: '還不錯', loggedAt: '2026-03-10T02:00:00.000Z', photoKey: null });
    expect((await friend.client.post(`${base}/symptoms`, { kind: 'allergy' })).status).toBe(403);
    await patient.client.post(`${base}/symptoms`, { kind: 'allergy', note: '起疹子', loggedAt: 'not a date' });

    expect((await friend.client.get(`${base}/symptoms`)).body.symptoms.map((s: { kind: string }) => s.kind)).toEqual(['mood']);
    // 醫師有 allergy 沒有 mood
    expect((await doctor.client.get(`${base}/symptoms`)).body.symptoms.map((s: { kind: string }) => s.kind)).toEqual(['allergy']);
    expect((await patient.client.get(`${base}/symptoms?limit=1`)).body.symptoms).toHaveLength(1);
  });

  it('兩種範圍都沒有 → 403；kind 缺少或 severity 超出 → 400', async () => {
    await patient.client.patch(`${base}/members/${friend.user.id}`, { scopes: ['wall'] });
    expect((await friend.client.get(`${base}/symptoms`)).status).toBe(403);
    expect((await patient.client.post(`${base}/symptoms`, {})).status).toBe(400);
    expect((await patient.client.post(`${base}/symptoms`, { kind: 'mood', severity: 9 })).status).toBe(400);
  });

  it('上傳照片後可附在症狀上並取回；photoKey 必須屬於這個圈子', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    const up = await patient.client.req('POST', `${base}/uploads`, { body: png, headers: { 'Content-Type': 'image/png', 'Content-Length': String(png.byteLength) } });
    expect(up.status).toBe(201);
    const key: string = up.body.photoKey;
    expect(key).toMatch(new RegExp(`^${cid}/[0-9a-f-]{36}\\.png$`));
    expect(t.uploads.get(key)).toMatchObject({ contentType: 'image/png', customMetadata: { uploadedBy: patient.user.id } });

    const sym = await patient.client.post(`${base}/symptoms`, { kind: 'rash', photoKey: key });
    expect(sym.body.symptom.photoKey).toBe(key);
    expect((await patient.client.post(`${base}/symptoms`, { kind: 'rash', photoKey: 'other/x.png' })).body.error.message).toBe('photoKey 不正確');

    const file = key.split('/')[1]!;
    const got = await caregiver.client.raw('GET', `${base}/uploads/${file}`);
    expect(got.status).toBe(200);
    expect(got.headers.get('Content-Type')).toBe('image/png');
    expect(got.headers.get('Cache-Control')).toBe('private, max-age=3600');
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(png);

    expect((await friend.client.get(`${base}/uploads/${file}`)).status).toBe(403);
    expect((await patient.client.get(`${base}/uploads/..%2Fsecret.png`)).status).toBe(404);
    expect((await patient.client.get(`${base}/uploads/00000000-0000-0000-0000-000000000000.png`)).status).toBe(404);
  });

  it('上傳只接受 JPEG/PNG/WebP 且最大 5 MB；非圖片內容被 CSRF 防護擋下', async () => {
    const one = new Uint8Array([1]);
    const gif = await patient.client.req('POST', `${base}/uploads`, { body: one, headers: { 'Content-Type': 'image/gif', 'Content-Length': '1' } });
    expect(gif.status).toBe(400);
    expect(gif.body.error.message).toBe('只接受 JPEG、PNG、WebP 圖片');
    const big = await patient.client.req('POST', `${base}/uploads`, { body: one, headers: { 'Content-Type': 'image/jpeg', 'Content-Length': String(6 * 1024 * 1024) } });
    expect(big.status).toBe(413);
    const empty = await patient.client.req('POST', `${base}/uploads`, { body: new Uint8Array(), headers: { 'Content-Type': 'image/webp' } });
    expect(empty.status).toBe(413);
    expect(empty.body.error.code).toBe('too_large');
    const text = await patient.client.req('POST', `${base}/uploads`, { body: 'hi', headers: { 'Content-Type': 'text/plain' } });
    expect(text.status).toBe(415);
  });

  it('allergy-summary 找出「注射隔天過敏」重複兩次的規律', async () => {
    const log = (kind: string, loggedAt: string, note: string) => patient.client.post(`${base}/symptoms`, { kind, loggedAt, note });
    await log('trigger', '2026-01-01T02:00:00Z', 'Pegfilgrastim');
    await log('allergy', '2026-01-02T00:00:00Z', '全身紅疹');
    await log('trigger', '2026-02-01T02:00:00Z', 'Pegfilgrastim');
    await log('allergy', '2026-02-02T00:00:00Z', '全身紅疹');
    const r = await doctor.client.get(`${base}/allergy-summary`);
    expect(r.status).toBe(200);
    expect(r.body.triggers).toHaveLength(2);
    expect(r.body.patterns).toEqual([expect.objectContaining({ trigger: 'Pegfilgrastim', occurrences: 2, lagDays: 1 })]);
    expect((await friend.client.get(`${base}/allergy-summary`)).status).toBe(403);
  });
});

describe('meals 與 nutrition-plan', () => {
  it('記錄餐點並可依日期篩選', async () => {
    const a = await caregiver.client.post(`${base}/meals`, { date: DATE, slot: 'lunch', plan: '粥', eatenPct: 49.5, note: '吃一半' });
    expect(a.status).toBe(201);
    expect(a.body.meal).toMatchObject({ date: DATE, slot: 'lunch', eatenPct: 50, plan: '粥' });
    const b = await caregiver.client.post(`${base}/meals`, { slot: 'snack' });
    expect(b.body.meal).toMatchObject({ date: taipeiDate(), eatenPct: null, plan: null, note: null });
    expect((await family.client.get(`${base}/meals`)).body.meals).toHaveLength(2);
    expect((await family.client.get(`${base}/meals?date=${DATE}`)).body.meals.map((m: { slot: string }) => m.slot)).toEqual(['lunch']);
  });

  it('slot 錯誤 → 400；醫師沒有 nutrition → 403', async () => {
    expect((await patient.client.post(`${base}/meals`, { slot: 'brunch' })).status).toBe(400);
    expect((await patient.client.post(`${base}/meals`, { slot: 'lunch', eatenPct: 101 })).status).toBe(400);
    expect((await doctor.client.get(`${base}/meals`)).status).toBe(403);
    expect((await doctor.client.get(`${base}/nutrition-plan`)).status).toBe(403);
  });

  it('nutrition-plan 依病程推算階段，也可用 query 覆寫階段與住院狀態', async () => {
    await patient.client.post(`${base}/timeline`, { date: '2026-03-01', phase: 'induction', title: '誘導化療' });
    const r = await family.client.get(`${base}/nutrition-plan?date=${DATE}`);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ date: DATE, phase: 'induction', inpatient: false });
    expect(r.body.meals.length).toBeGreaterThan(0);
    const o = await family.client.get(`${base}/nutrition-plan?date=${DATE}&phase=maintenance&inpatient=1`);
    expect(o.body).toMatchObject({ phase: 'maintenance', inpatient: true });
    expect((await family.client.get(`${base}/nutrition-plan?inpatient=0`)).body.inpatient).toBe(false);
  });
});

describe('wall', () => {
  it('留言附作者名稱與角色；指定日期的留言在送出日前對病人隱藏', async () => {
    const future = '2999-01-01';
    const now = await friend.client.post(`${base}/wall`, { body: '加油！' });
    expect(now.status).toBe(201);
    expect(now.body.post).toMatchObject({ kind: 'cheer', deliverOn: null, authorName: '測試friend', authorRole: 'friend', authorUserId: friend.user.id });
    const later = await family.client.post(`${base}/wall`, { body: '生日快樂', kind: 'milestone', deliverOn: future });
    expect(later.body.post.kind).toBe('milestone');
    const ev = await family.client.post(`${base}/wall`, { body: '移植日加油', deliverOn: 'event:transplant-day:1', kind: 'other' });
    expect(ev.body.post).toMatchObject({ kind: 'cheer', deliverOn: 'event:transplant-day:1' });

    const forPatient = await patient.client.get(`${base}/wall`);
    expect(forPatient.body.posts.map((p: { body: string }) => p.body)).toEqual(['加油！']);
    const forFamily = await family.client.get(`${base}/wall?limit=2`);
    expect(forFamily.body.posts).toHaveLength(2);
    expect((await caregiver.client.get(`${base}/wall`)).body.posts).toHaveLength(3);
  });

  it('作者離開圈子後 authorRole 為 null', async () => {
    await friend.client.post(`${base}/wall`, { body: 'hi' });
    t.db.execute('DELETE FROM circle_members WHERE user_id = ?', friend.user.id);
    const r = await patient.client.get(`${base}/wall`);
    expect(r.body.posts[0]).toMatchObject({ authorName: '測試friend', authorRole: null });
  });

  it('deliverOn 格式錯誤或沒有內容 → 400；醫師沒有 wall → 403', async () => {
    expect((await family.client.post(`${base}/wall`, { body: 'x', deliverOn: 'tomorrow' })).status).toBe(400);
    expect((await family.client.post(`${base}/wall`, { body: '' })).status).toBe(400);
    expect((await doctor.client.get(`${base}/wall`)).status).toBe(403);
  });
});

describe('overview', () => {
  beforeEach(async () => {
    await patient.client.post(`${base}/timeline`, { date: '2026-03-01', phase: 'diagnosis', title: '確診' });
    await patient.client.post(`${base}/timeline`, { date: '2026-03-08', phase: 'induction', title: '化療' });
    await patient.client.post(`${base}/medications`, { name: 'Med', frequency: 'QD', startDate: '2026-03-01' });
    await doctor.client.post(`${base}/labs`, { date: '2026-03-09', wbc: 1000 });
    await doctor.client.post(`${base}/labs`, { date: '2026-03-02', wbc: 500 });
    await patient.client.post(`${base}/symptoms`, { kind: 'mood', severity: 2, loggedAt: '2026-03-09T00:00:00Z' });
    await patient.client.post(`${base}/symptoms`, { kind: 'mood', severity: 4, loggedAt: '2026-03-10T00:00:00Z' });
    await patient.client.post(`${base}/appointments`, { date: '2026-03-11', dept: '血液科' });
    await family.client.post(`${base}/wall`, { body: '之後才看得到', deliverOn: '2999-01-01' });
    await friend.client.post(`${base}/wall`, { body: '今天的留言' });
  });

  it('病人看到完整首頁：病程、今日用藥、最新血球、心情趨勢、可見留言', async () => {
    const r = await patient.client.get(`${base}/overview?date=${DATE}`);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ date: DATE, role: 'patient', hidden: [], nudges: [] });
    expect(r.body.patient).toEqual({ id: patient.user.id, displayName: '小盧', diagnosedOn: '2026-03-01', phase: 'induction' });
    expect(r.body.today.meds).toEqual([expect.objectContaining({ time: '09:00', scheduledAt: '2026-03-10T01:00:00.000Z', status: null })]);
    expect(r.body.today.meals).toHaveLength(4);
    expect(r.body.today.appointments).toEqual([expect.objectContaining({ date: '2026-03-11', dept: '血液科' })]);
    expect(r.body.latestLabs).toMatchObject({ date: '2026-03-09', wbc: 1000 });
    expect(r.body.moodTrend.map((m: { severity: number }) => m.severity)).toEqual([2, 4]);
    expect(r.body.wallHighlights.map((w: { body: string }) => w.body)).toEqual(['今天的留言']);
  });

  it('朋友：看不到的欄位清空並列在 hidden；家屬提醒含化療第 3 天與回診前一晚', async () => {
    const r = await friend.client.get(`${base}/overview?date=${DATE}`);
    expect(r.body.hidden).toEqual(['today.meds', 'today.meals', 'today.appointments', 'latestLabs']);
    expect(r.body.today).toEqual({ meds: [], meals: [], appointments: [] });
    expect(r.body.latestLabs).toBeNull();
    expect(r.body.wallHighlights).toHaveLength(2);
    // 3/8 開始化療，3/10 是第 3 天；3/11 有回診
    expect(r.body.nudges.map((n: { key: string }) => n.key)).toEqual(['chemo-d3-2026-03-08', expect.stringMatching(/^appt-eve-/)]);
  });

  it('沒有任何病程時 phase 為 null', async () => {
    t.db.execute('DELETE FROM timeline_events');
    const r = await family.client.get(`${base}/overview?date=${DATE}`);
    expect(r.body.patient).toMatchObject({ diagnosedOn: null, phase: null });
  });
});

describe('members 與 invites', () => {
  it('列出成員（含顯示名稱與解析後的 scopes）', async () => {
    const r = await friend.client.get(`${base}/members`);
    expect(r.status).toBe(200);
    expect(r.body.members).toHaveLength(6);
    expect(r.body.members.find((m: { userId: string }) => m.userId === doctor.user.id)).toMatchObject({ role: 'doctor', relation: '主治', displayName: '測試doctor', scopes: ['timeline', 'meds', 'labs', 'allergy'] });
    expect(r.body.members.find((m: { userId: string }) => m.userId === friend.user.id).relation).toBe('friend-rel');
  });

  it('直接加入成員：只有病人或個管師；角色與 Email 要正確', async () => {
    const other = await signUp(t, 'family');
    expect((await family.client.post(`${base}/members`, { email: other.email, role: 'family' })).status).toBe(403);
    expect((await patient.client.post(`${base}/members`, { email: other.email, role: 'patient' })).body.error.message).toBe('role 不正確');
    expect((await patient.client.post(`${base}/members`, { email: 'ghost@example.com', role: 'family' })).status).toBe(404);
    const r = await manager.client.post(`${base}/members`, { email: other.email.toUpperCase(), role: 'family' });
    expect(r.status).toBe(201);
    // 個管師加入的家屬：範圍不超過個管師自己的（個管師預設看不到財務）
    expect(r.body.member).toMatchObject({ userId: other.user.id, role: 'family', relation: null });
    expect(r.body.member.scopes).not.toContain('finance');
    // 重複加入不報錯
    expect((await manager.client.post(`${base}/members`, { email: other.email, role: 'friend' })).status).toBe(201);
    expect(t.db.query<{ role: string }>('SELECT role FROM circle_members WHERE user_id = ?', other.user.id)).toEqual([{ role: 'family' }]);
  });

  it('邀請碼：權限、角色檢查與預設 family', async () => {
    expect((await friend.client.post(`${base}/invites`, { role: 'friend' })).status).toBe(403);
    expect((await patient.client.post(`${base}/invites`, { role: 'patient' })).status).toBe(400);
    const r = await family.client.post(`${base}/invites`);
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ code: expect.stringMatching(/^[A-HJ-NP-Z2-9]{8}$/), role: 'family', expiresAt: expect.any(String) });
    expect(Date.parse(r.body.expiresAt) - Date.now()).toBeGreaterThan(6.9 * 86_400_000);
  });

  it('接受邀請：格式錯誤、不存在、過期 → 404；成功後邀請碼失效', async () => {
    const u = await signUp(t, 'friend');
    expect((await u.client.post('/api/invites/x!/accept')).status).toBe(404);
    expect((await u.client.post('/api/invites/ABCDEFGH/accept')).status).toBe(404);
    expect((await new Client(t).post('/api/invites/ABCDEFGH/accept')).status).toBe(401);

    t.db.execute("INSERT INTO invites (code, circle_id, role, created_by, expires_at) VALUES ('EXPIRED1', ?, 'friend', ?, '2000-01-01T00:00:00Z')", cid, patient.user.id);
    expect((await u.client.post('/api/invites/expired1/accept')).body.error.message).toBe('邀請碼無效或已過期');

    const inv = await patient.client.post(`${base}/invites`, { role: 'friend' });
    const acc = await u.client.post(`/api/invites/${inv.body.code.toLowerCase()}/accept`);
    expect(acc.status).toBe(200);
    expect(acc.body).toEqual({ circleId: cid, role: 'friend', scopes: ['mood', 'wall'] });
    expect(t.db.query('SELECT * FROM invites WHERE code = ?', inv.body.code)).toHaveLength(0);
    expect((await u.client.post(`/api/invites/${inv.body.code}/accept`)).status).toBe(404);
    expect((await u.client.get(`${base}/wall`)).status).toBe(200);
  });

  it('調整可見範圍：只有病人、scopes 要合法、不能改自己、成員要存在', async () => {
    expect((await family.client.patch(`${base}/members/${friend.user.id}`, { scopes: ['labs'] })).status).toBe(403);
    expect((await patient.client.patch(`${base}/members/${friend.user.id}`, { scopes: ['admin'] })).body.error.message).toBe('scopes 必須是可見範圍陣列');
    expect((await patient.client.patch(`${base}/members/${patient.user.id}`, { scopes: [] })).body.error.message).toBe('病人本人的範圍不能修改');
    expect((await patient.client.patch(`${base}/members/nobody`, { scopes: [] })).status).toBe(404);

    const r = await patient.client.patch(`${base}/members/${friend.user.id}`, { scopes: ['labs', 'labs', 'wall'] });
    expect(r.status).toBe(200);
    expect(r.body.member).toMatchObject({ userId: friend.user.id, role: 'friend', scopes: ['labs', 'wall'] });
    expect((await friend.client.get(`${base}/labs`)).status).toBe(200);
    expect((await friend.client.get(`${base}/symptoms`)).status).toBe(403);
  });

  it('成員資料的角色不合法時視為非成員', async () => {
    t.db.execute("UPDATE circle_members SET role = 'admin' WHERE user_id = ?", friend.user.id);
    expect((await friend.client.get(`${base}/wall`)).status).toBe(404);
  });
});
