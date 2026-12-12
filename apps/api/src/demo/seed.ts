import { eq, inArray } from 'drizzle-orm';
import { seed, type Role } from '@wannalive/care';
import * as s from '../db/schema';
import { hashPassword, randomToken } from '../lib/crypto';
import type { DB } from '../lib/session';
import { defaultScopes } from '../lib/scopes';
import { addDays, taipeiDate, taipeiToIso } from '../lib/time';

export const DEMO_CIRCLE_ID = 'demo-xiaolu';
export const DEMO_MAX_AGE_MS = 60 * 60_000;

export const DEMO_USERS: Record<Role, { id: string; displayName: string; relation: string }> = {
  patient: { id: 'demo-patient', displayName: `${seed.patient.alias}（示範）`, relation: '本人' },
  family: { id: 'demo-family', displayName: '小盧的媽媽（示範）', relation: '媽媽' },
  case_manager: { id: 'demo-case_manager', displayName: '個管師（示範）', relation: '個案管理師' },
  doctor: { id: 'demo-doctor', displayName: '主治醫師（示範）', relation: '主治醫師' },
  caregiver: { id: 'demo-caregiver', displayName: '照顧服務員（示範）', relation: '照顧服務員' },
  friend: { id: 'demo-friend', displayName: '大學同學（示範）', relation: '朋友' },
};

export const demoEmail = (role: Role) => `demo-${role}@wannalive.demo`;

/** 圈子存在且建立不到一小時就不用重設。 */
export async function demoIsFresh(d: DB, now = Date.now()): Promise<boolean> {
  const [c] = await d.select({ createdAt: s.circles.createdAt }).from(s.circles).where(eq(s.circles.id, DEMO_CIRCLE_ID)).limit(1);
  return !!c && now - Date.parse(c.createdAt) < DEMO_MAX_AGE_MS;
}

/** 清掉示範圈子的所有資料後重新種入（示範帳號本身保留，避免登出正在看的評審）。 */
export async function reseedDemo(d: DB, now = new Date()): Promise<void> {
  const today = taipeiDate(now);
  const nowIso = now.toISOString();
  const cid = DEMO_CIRCLE_ID;
  const roles = Object.keys(DEMO_USERS) as Role[];
  const userIds = roles.map((r) => DEMO_USERS[r].id);

  // 示範帳號：不可用密碼登入（隨機密碼，丟棄）。
  const existing = await d.select({ id: s.users.id }).from(s.users).where(inArray(s.users.id, userIds));
  const have = new Set(existing.map((u) => u.id));
  const unusable = await hashPassword(randomToken(24), 1000);
  const userInserts = roles
    .filter((r) => !have.has(DEMO_USERS[r].id))
    .map((r) => d.insert(s.users).values({ id: DEMO_USERS[r].id, email: demoEmail(r), passwordHash: unusable, displayName: DEMO_USERS[r].displayName, role: r, locale: 'zh-TW', createdAt: nowIso }).onConflictDoNothing());

  const meds = await d.select({ id: s.medications.id }).from(s.medications).where(eq(s.medications.circleId, cid));
  const medIds = meds.map((m) => m.id);

  const wipe = [
    ...(medIds.length > 0 ? [d.delete(s.doseLogs).where(inArray(s.doseLogs.medicationId, medIds))] : []),
    d.delete(s.medications).where(eq(s.medications.circleId, cid)),
    d.delete(s.timelineEvents).where(eq(s.timelineEvents.circleId, cid)),
    d.delete(s.labs).where(eq(s.labs.circleId, cid)),
    d.delete(s.symptomLogs).where(eq(s.symptomLogs.circleId, cid)),
    d.delete(s.meals).where(eq(s.meals.circleId, cid)),
    d.delete(s.wallPosts).where(eq(s.wallPosts.circleId, cid)),
    d.delete(s.reminders).where(eq(s.reminders.circleId, cid)),
    d.delete(s.aiMessages).where(eq(s.aiMessages.circleId, cid)),
    d.delete(s.financePlans).where(eq(s.financePlans.circleId, cid)),
    d.delete(s.invites).where(eq(s.invites.circleId, cid)),
    d.delete(s.circleMembers).where(eq(s.circleMembers.circleId, cid)),
    d.delete(s.circles).where(eq(s.circles.id, cid)),
    d.delete(s.preferences).where(inArray(s.preferences.userId, userIds)),
  ];

  const circle = d.insert(s.circles).values({ id: cid, patientUserId: DEMO_USERS.patient.id, name: `${seed.patient.alias}的照護圈（示範）`, createdAt: nowIso });
  const members = d.insert(s.circleMembers).values(
    roles.map((r) => ({ circleId: cid, userId: DEMO_USERS[r].id, role: r, scopes: JSON.stringify(defaultScopes(r)), relation: DEMO_USERS[r].relation, invitedAt: nowIso })),
  );

  // D1 一個語句最多 100 個綁定參數：時間軸每列 8 欄，所以每 10 列分一批。
  const tlRows = seed.timeline.map((t, i) => ({ id: `${cid}-tl-${i}`, circleId: cid, date: t.date, phase: t.phase, title: t.titleZh, detail: t.detailZh, createdBy: DEMO_USERS.patient.id }));
  const timeline = Array.from({ length: Math.ceil(tlRows.length / 10) }, (_, k) => d.insert(s.timelineEvents).values(tlRows.slice(k * 10, k * 10 + 10)));

  // 用藥：以出院處方模擬「今天開始」，讓示範時看得到完整一天的用藥時間表。
  const medRows = seed.medications.map((m) => ({
    id: `${cid}-med-${m.id}`,
    circleId: cid,
    name: m.name,
    generic: m.generic,
    dose: m.dose,
    frequency: m.frequency,
    timesJson: null,
    startDate: today,
    days: m.days,
    notes: [m.purposeZh, 'notesZh' in m ? m.notesZh : null].filter(Boolean).join('。'),
  }));
  const medsInsert = d.insert(s.medications).values(medRows);

  const day0 = seed.bloodCounts.transplantDay0;
  const labs = d.insert(s.labs).values(
    seed.bloodCounts.series.map((p) => ({ id: `${cid}-lab-${p.day}`, circleId: cid, date: addDays(day0, p.day), dayOffset: p.day, wbc: p.wbc, hb: p.hb, plt: p.plt })),
  );

  // 過敏事件：注射紀錄存 kind=trigger，反應存 kind=allergy。嚴重度來源未記載，留空。
  const symptoms = d.insert(s.symptomLogs).values(
    seed.allergyEvents.map((e, i) => {
      const isTrigger = 'trigger' in e && !!e.trigger;
      return {
        id: `${cid}-sym-${i}`,
        circleId: cid,
        loggedAt: taipeiToIso(e.date, isTrigger ? '10:00' : '08:00'),
        kind: isTrigger ? 'trigger' : 'allergy',
        severity: null,
        note: isTrigger ? (e as { trigger: string }).trigger : [(e as { symptomsZh?: string }).symptomsZh, (e as { reliefZh?: string }).reliefZh].filter(Boolean).join('；'),
        photoKey: null,
      };
    }),
  );

  // 回診：種子裡的回診當作 appointment 提醒；另加一筆「明天」的示範回診，讓前一天提醒看得到。
  const appts = [
    ...seed.appointments.map((a, i) => ({ id: `${cid}-appt-${i}`, date: a.date, dept: a.dept, note: a.note, fasting: a.fasting, demo: false })),
    { id: `${cid}-appt-demo`, date: addDays(today, 1), dept: '血液腫瘤科', note: '示範用回診（非真實資料）', fasting: false, demo: true },
  ];
  const apptReminders = appts.flatMap((a) =>
    [DEMO_USERS.patient.id, DEMO_USERS.family.id].map((uid) => ({
      id: `${a.id}-${uid}`,
      circleId: cid,
      targetUserId: uid,
      kind: 'appointment',
      dueAt: taipeiToIso(a.date, '09:00'),
      payloadJson: JSON.stringify({ appointment: true, apptId: a.id, date: a.date, time: '09:00', dept: a.dept, note: a.note, fasting: a.fasting, demo: a.demo }),
      doneAt: a.date < today ? taipeiToIso(a.date, '12:00') : null,
    })),
  );
  const reminders = d.insert(s.reminders).values(apptReminders);

  // 留言牆：以下全部是示範用的虛構留言，不是真實家屬寫的話。
  const posts = [
    { author: 'family', kind: 'cheer', body: '（示範留言）今天天氣很好，媽媽燉了湯，等你回家喝。慢慢來，我們都在。', daysAgo: 2 },
    { author: 'friend', kind: 'cheer', body: '（示範留言）系上大家都在等你回來打球，先把身體顧好，我們幫你留位置。', daysAgo: 1 },
    { author: 'caregiver', kind: 'cheer', body: '（示範留言）今天藥都按時吃完了，很棒！晚上記得早點休息。', daysAgo: 0 },
    {
      author: 'patient',
      kind: 'diary',
      body: '（示範內容）過來人的話：兩次全身過敏都發生在打長效白血球生長激素的隔天。我是自己把日期畫成時序圖才看出來的。如果你也有說不出原因的反應，把日期記下來，拿給醫師看。',
      daysAgo: 3,
    },
    { author: 'family', kind: 'milestone', body: '（示範留言）明天回診，媽媽陪你去。', daysAgo: 0, deliverOn: addDays(today, 1) },
  ] as const;
  const wall = d.insert(s.wallPosts).values(
    posts.map((p, i) => ({
      id: `${cid}-wall-${i}`,
      circleId: cid,
      authorUserId: DEMO_USERS[p.author].id,
      body: p.body,
      kind: p.kind,
      deliverOn: 'deliverOn' in p ? p.deliverOn : null,
      createdAt: new Date(now.getTime() - p.daysAgo * 86_400_000 - (i + 1) * 3_600_000).toISOString(),
    })),
  );

  const prefs = d.insert(s.preferences).values({
    userId: DEMO_USERS.patient.id,
    json: JSON.stringify({ wakeTime: '07:00', tone: 'gentle', diet: { likes: ['粥', '豆腐'], dislikes: ['苦瓜'], vegetarian: false }, inpatient: false, locale: 'zh-TW' }),
  });

  await d.batch([wipe[0]!, ...wipe.slice(1), ...userInserts, circle, members, ...timeline, medsInsert, labs, symptoms, reminders, wall, prefs]);
}
