import { Hono, type Context } from 'hono';
import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import * as s from '../db/schema';
import type { Role, Scope } from '@wannalive/care';
import type { AppEnv } from '../env';
import { buildAllergySummary } from '../lib/allergy';
import { sanitizeFinancePlan } from '../lib/finance-plan';
import { appointmentsOf, patientPrefs } from '../lib/circle-data';
import { newId, randomCode } from '../lib/crypto';
import { ApiError, badRequest, forbidden, notFound, optNum, readJson, reqStr, str } from '../lib/http';
import { buildNutritionPlan, phaseOn } from '../lib/nutrition';
import { familyNudges } from '../lib/reminders';
import { buildSchedule } from '../lib/schedule';
import { defaultScopes, filterOverview, filterSymptoms, isRole, parseScopes, sanitizeScopes, symptomScope } from '../lib/scopes';
import { actorKey, HOUR, hits, limit, record, tooMany } from '../lib/ratelimit';
import { db, needScope, requireMember, requireUser } from '../lib/session';
import { isDate, isHhmm, taipeiDate, taipeiToIso } from '../lib/time';
import { circleSnapshot } from '../lib/circle-data';

export const circles = new Hono<AppEnv>();
circles.use('/:id/*', requireMember);

const dateParam = (c: Context<AppEnv>) => {
  const q = c.req.query('date');
  if (q === undefined || q === '') return taipeiDate();
  if (!isDate(q)) throw badRequest('date 格式為 YYYY-MM-DD');
  return q;
};
const limitParam = (c: Context<AppEnv>, def = 100) => Math.min(Math.max(Number(c.req.query('limit')) || def, 1), 500);

/** 標上當天已記錄的服藥狀態（scheduledAt 為台北時間換算的 ISO）。 */
async function withDoseStatus<T extends { kind: string; time: string; medicationId?: string }>(d: ReturnType<typeof db>, date: string, items: T[]) {
  const medIds = [...new Set(items.filter((i) => i.kind === 'med' && i.medicationId).map((i) => i.medicationId!))];
  const logs = medIds.length
    ? await d
        .select()
        .from(s.doseLogs)
        .where(and(inArray(s.doseLogs.medicationId, medIds), gte(s.doseLogs.scheduledAt, taipeiToIso(date, '00:00')), lte(s.doseLogs.scheduledAt, taipeiToIso(date, '23:59'))))
    : [];
  return items.map((it) => {
    if (it.kind !== 'med') return it;
    const at = taipeiToIso(date, it.time);
    const log = logs.find((l) => l.medicationId === it.medicationId && l.scheduledAt === at);
    return { ...it, scheduledAt: at, status: log?.status ?? null };
  });
}

// ---------- overview ----------
circles.get('/:id/overview', async (c) => {
  const m = c.get('member');
  const d = db(c);
  const date = dateParam(c);
  const [patient] = await d.select({ id: s.users.id, displayName: s.users.displayName }).from(s.users).where(eq(s.users.id, m.patientUserId)).limit(1);
  const prefs = await patientPrefs(d, m.patientUserId);
  const meds = await d.select().from(s.medications).where(eq(s.medications.circleId, m.circleId));
  const appts = await appointmentsOf(d, m.circleId);
  const sched = buildSchedule(date, meds, appts, prefs);
  const [lab] = await d.select().from(s.labs).where(eq(s.labs.circleId, m.circleId)).orderBy(desc(s.labs.date)).limit(1);
  const moods = await d
    .select({ loggedAt: s.symptomLogs.loggedAt, severity: s.symptomLogs.severity, note: s.symptomLogs.note })
    .from(s.symptomLogs)
    .where(and(eq(s.symptomLogs.circleId, m.circleId), eq(s.symptomLogs.kind, 'mood')))
    .orderBy(desc(s.symptomLogs.loggedAt))
    .limit(14);
  const wallRows = (
    await d
      .select({ post: s.wallPosts, authorName: s.users.displayName, authorRole: s.circleMembers.role })
      .from(s.wallPosts)
      .innerJoin(s.users, eq(s.users.id, s.wallPosts.authorUserId))
      .leftJoin(s.circleMembers, and(eq(s.circleMembers.circleId, s.wallPosts.circleId), eq(s.circleMembers.userId, s.wallPosts.authorUserId)))
      .where(eq(s.wallPosts.circleId, m.circleId))
      .orderBy(desc(s.wallPosts.createdAt))
      .limit(10)
  ).map((r) => ({ ...r.post, authorName: r.authorName, authorRole: r.authorRole ?? null }));
  // 指定日期送出的留言，送出日前不讓病人看到。
  const wall = wallRows.filter((w) => m.role !== 'patient' || !w.deliverOn || w.deliverOn <= taipeiDate()).slice(0, 3);
  const snap = await circleSnapshot(d, m.circleId);
  const nudges = snap && (m.role === 'family' || m.role === 'friend') ? familyNudges(date, snap) : [];
  const upcoming = appts.filter((a) => a.date >= date).slice(0, 3);
  // 病程資訊：確診日（第一筆 diagnosis 事件）與目前階段，讓首頁顯示「確診後第 N 天」。
  const tl = await d.select({ date: s.timelineEvents.date, phase: s.timelineEvents.phase }).from(s.timelineEvents).where(eq(s.timelineEvents.circleId, m.circleId)).orderBy(s.timelineEvents.date);
  const diagnosedOn = tl.find((e) => e.phase === 'diagnosis')?.date ?? null;
  const out = filterOverview(
    {
      patient: patient ? { ...patient, diagnosedOn, phase: tl.length ? phaseOn(date, tl) : null } : null,
      today: { meds: await withDoseStatus(d, date, sched.items.filter((i) => i.kind === 'med')), meals: sched.items.filter((i) => i.kind === 'meal'), appointments: upcoming },
      latestLabs: lab ?? null,
      moodTrend: moods.reverse(),
      wallHighlights: wall,
      nudges,
    },
    m.scopes,
  );
  return c.json({ date, role: m.role, scopes: m.scopes, ...out });
});

// ---------- timeline ----------
circles.get('/:id/timeline', async (c) => {
  needScope(c, 'timeline');
  const rows = await db(c).select().from(s.timelineEvents).where(eq(s.timelineEvents.circleId, c.get('member').circleId)).orderBy(s.timelineEvents.date);
  return c.json({ events: rows });
});
circles.post('/:id/timeline', async (c) => {
  needScope(c, 'timeline');
  const b = await readJson(c);
  if (!isDate(b.date)) throw badRequest('date 格式為 YYYY-MM-DD');
  const row = {
    id: newId(),
    circleId: c.get('member').circleId,
    date: b.date,
    phase: str(b.phase, 32) ?? 'event',
    title: reqStr(b.title, 'title', 200),
    detail: str(b.detail, 2000) ?? null,
    createdBy: c.get('user').id,
  };
  await db(c).insert(s.timelineEvents).values(row);
  return c.json({ event: row }, 201);
});

// ---------- medications ----------
circles.get('/:id/medications', async (c) => {
  needScope(c, 'meds');
  const rows = await db(c).select().from(s.medications).where(eq(s.medications.circleId, c.get('member').circleId));
  return c.json({ medications: rows });
});
circles.post('/:id/medications', async (c) => {
  needScope(c, 'meds');
  const b = await readJson(c);
  let timesJson: string | null = null;
  if (b.times !== undefined) {
    if (!Array.isArray(b.times) || !b.times.every(isHhmm) || b.times.length > 8) throw badRequest('times 為 HH:MM 陣列');
    timesJson = JSON.stringify(b.times);
  }
  if (b.startDate !== undefined && b.startDate !== null && !isDate(b.startDate)) throw badRequest('startDate 格式為 YYYY-MM-DD');
  const row = {
    id: newId(),
    circleId: c.get('member').circleId,
    name: reqStr(b.name, 'name', 100),
    generic: str(b.generic, 100) ?? null,
    dose: str(b.dose, 60) ?? null,
    frequency: reqStr(b.frequency, 'frequency', 30),
    timesJson,
    startDate: (b.startDate as string | undefined) ?? taipeiDate(),
    days: optNum(b.days, 1, 3650),
    notes: str(b.notes, 1000) ?? null,
  };
  await db(c).insert(s.medications).values(row);
  return c.json({ medication: row }, 201);
});

// ---------- schedule ----------
circles.get('/:id/schedule', async (c) => {
  const m = c.get('member');
  const d = db(c);
  const date = dateParam(c);
  const prefs = await patientPrefs(d, m.patientUserId);
  const meds = m.scopes.includes('meds') ? await d.select().from(s.medications).where(eq(s.medications.circleId, m.circleId)) : [];
  const appts = m.scopes.includes('timeline') ? await appointmentsOf(d, m.circleId) : [];
  const sched = buildSchedule(date, meds, appts, prefs, { meds: m.scopes.includes('meds'), meals: m.scopes.includes('nutrition'), appointments: m.scopes.includes('timeline') });
  const items = await withDoseStatus(d, date, sched.items);
  return c.json({ ...sched, items, wakeTime: prefs.wakeTime ?? '07:00', inpatient: prefs.inpatient === true });
});

// ---------- appointments（契約外，供 App 新增回診） ----------
circles.get('/:id/appointments', async (c) => {
  needScope(c, 'timeline');
  return c.json({ appointments: await appointmentsOf(db(c), c.get('member').circleId) });
});
circles.post('/:id/appointments', async (c) => {
  needScope(c, 'timeline');
  const m = c.get('member');
  const b = await readJson(c);
  if (!isDate(b.date)) throw badRequest('date 格式為 YYYY-MM-DD');
  const time = isHhmm(b.time) ? b.time : '09:00';
  const apptId = newId();
  const payload = { appointment: true, apptId, date: b.date, time, dept: str(b.dept, 60), note: str(b.note, 500), fasting: b.fasting === true };
  const members = await db(c).select({ userId: s.circleMembers.userId, role: s.circleMembers.role }).from(s.circleMembers).where(eq(s.circleMembers.circleId, m.circleId));
  const targets = members.filter((x) => x.role === 'patient' || x.role === 'family' || x.role === 'caregiver');
  if (targets.length > 0)
    await db(c)
      .insert(s.reminders)
      .values(targets.map((t) => ({ id: `${apptId}-${t.userId}`, circleId: m.circleId, targetUserId: t.userId, kind: 'appointment', dueAt: taipeiToIso(b.date as string, time), payloadJson: JSON.stringify(payload), doneAt: null })));
  return c.json({ appointment: { id: apptId, ...payload } }, 201);
});

// ---------- labs ----------
circles.get('/:id/labs', async (c) => {
  needScope(c, 'labs');
  const rows = await db(c).select().from(s.labs).where(eq(s.labs.circleId, c.get('member').circleId)).orderBy(s.labs.date);
  return c.json({ labs: rows, units: { wbc: '/µL', hb: 'g/dL', plt: '/µL' } });
});
circles.post('/:id/labs', async (c) => {
  needScope(c, 'labs');
  const b = await readJson(c);
  if (!isDate(b.date)) throw badRequest('date 格式為 YYYY-MM-DD');
  const row = {
    id: newId(),
    circleId: c.get('member').circleId,
    date: b.date,
    dayOffset: optNum(b.dayOffset, -1000, 10000),
    wbc: optNum(b.wbc, 0, 1_000_000),
    hb: optNum(b.hb, 0, 30),
    plt: optNum(b.plt, 0, 5_000_000),
  };
  await db(c).insert(s.labs).values(row);
  return c.json({ lab: row }, 201);
});

// ---------- symptoms ----------
circles.get('/:id/symptoms', async (c) => {
  const m = c.get('member');
  if (!m.scopes.includes('allergy') && !m.scopes.includes('mood')) throw forbidden();
  const rows = await db(c).select().from(s.symptomLogs).where(eq(s.symptomLogs.circleId, m.circleId)).orderBy(desc(s.symptomLogs.loggedAt)).limit(limitParam(c, 200));
  return c.json({ symptoms: filterSymptoms(rows, m.scopes) });
});
circles.post('/:id/symptoms', async (c) => {
  const m = c.get('member');
  const b = await readJson(c);
  const kind = reqStr(b.kind, 'kind', 32);
  needScope(c, symptomScope(kind));
  const loggedAt = typeof b.loggedAt === 'string' && !Number.isNaN(Date.parse(b.loggedAt)) ? new Date(b.loggedAt).toISOString() : new Date().toISOString();
  const sev = optNum(b.severity, 0, 5);
  const row = { id: newId(), circleId: m.circleId, loggedAt, kind, severity: sev === null ? null : Math.round(sev), note: str(b.note, 2000) ?? null, photoKey: null as string | null };
  const pk = str(b.photoKey, 200);
  if (pk) {
    if (!pk.startsWith(`${m.circleId}/`)) throw badRequest('photoKey 不正確');
    row.photoKey = pk;
  }
  await db(c).insert(s.symptomLogs).values(row);
  return c.json({ symptom: row }, 201);
});
// ---------- 症狀照片（R2；契約外） ----------
const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_UPLOAD = 5 * 1024 * 1024;
circles.post('/:id/uploads', async (c) => {
  needScope(c, 'allergy');
  const type = (c.req.header('Content-Type') ?? '').split(';')[0]!.trim().toLowerCase();
  const ext = IMAGE_TYPES[type];
  if (!ext) throw badRequest('只接受 JPEG、PNG、WebP 圖片');
  const len = Number(c.req.header('Content-Length') ?? '0');
  if (len > MAX_UPLOAD) throw new ApiError(413, 'too_large', '圖片最大 5 MB');
  await limit(db(c), `${actorKey(c, c.get('user'))}:upload`, 30, HOUR);
  const buf = await c.req.arrayBuffer();
  if (buf.byteLength === 0 || buf.byteLength > MAX_UPLOAD) throw new ApiError(413, 'too_large', '圖片最大 5 MB');
  const key = `${c.get('member').circleId}/${newId()}.${ext}`;
  await c.env.UPLOADS.put(key, buf, { httpMetadata: { contentType: type }, customMetadata: { uploadedBy: c.get('user').id } });
  return c.json({ photoKey: key }, 201);
});
circles.get('/:id/uploads/:file', async (c) => {
  needScope(c, 'allergy');
  const file = c.req.param('file');
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(file)) throw notFound();
  const obj = await c.env.UPLOADS.get(`${c.get('member').circleId}/${file}`);
  if (!obj) throw notFound();
  return new Response(obj.body, { headers: { 'Content-Type': obj.httpMetadata?.contentType ?? 'application/octet-stream', 'Cache-Control': 'private, max-age=3600' } });
});

circles.get('/:id/allergy-summary', async (c) => {
  needScope(c, 'allergy');
  const rows = await db(c).select().from(s.symptomLogs).where(eq(s.symptomLogs.circleId, c.get('member').circleId));
  return c.json(buildAllergySummary(rows));
});

// ---------- meals & nutrition ----------
circles.get('/:id/meals', async (c) => {
  needScope(c, 'nutrition');
  const m = c.get('member');
  const q = c.req.query('date');
  const where = q && isDate(q) ? and(eq(s.meals.circleId, m.circleId), eq(s.meals.date, q)) : eq(s.meals.circleId, m.circleId);
  const rows = await db(c).select().from(s.meals).where(where).orderBy(desc(s.meals.date)).limit(limitParam(c));
  return c.json({ meals: rows });
});
circles.post('/:id/meals', async (c) => {
  needScope(c, 'nutrition');
  const b = await readJson(c);
  const slot = b.slot;
  if (slot !== 'breakfast' && slot !== 'lunch' && slot !== 'dinner' && slot !== 'snack') throw badRequest('slot 必須是 breakfast/lunch/dinner/snack');
  const pct = optNum(b.eatenPct, 0, 100);
  const row = { id: newId(), circleId: c.get('member').circleId, date: isDate(b.date) ? b.date : taipeiDate(), slot, plan: str(b.plan, 500) ?? null, eatenPct: pct === null ? null : Math.round(pct), note: str(b.note, 1000) ?? null };
  await db(c).insert(s.meals).values(row);
  return c.json({ meal: row }, 201);
});
circles.get('/:id/nutrition-plan', async (c) => {
  needScope(c, 'nutrition');
  const m = c.get('member');
  const d = db(c);
  const date = dateParam(c);
  const prefs = await patientPrefs(d, m.patientUserId);
  const timeline = await d.select({ date: s.timelineEvents.date, phase: s.timelineEvents.phase }).from(s.timelineEvents).where(eq(s.timelineEvents.circleId, m.circleId));
  const phaseQ = str(c.req.query('phase'), 32);
  const inpatientQ = c.req.query('inpatient');
  const effPrefs = inpatientQ === undefined ? prefs : { ...prefs, inpatient: inpatientQ === '1' || inpatientQ === 'true' };
  return c.json(buildNutritionPlan({ date, phase: phaseQ ?? phaseOn(date, timeline), prefs: effPrefs }));
});

// ---------- wall ----------
circles.get('/:id/wall', async (c) => {
  needScope(c, 'wall');
  const m = c.get('member');
  const rows = await db(c)
    .select({ post: s.wallPosts, authorName: s.users.displayName, authorRole: s.circleMembers.role })
    .from(s.wallPosts)
    .innerJoin(s.users, eq(s.users.id, s.wallPosts.authorUserId))
    .leftJoin(s.circleMembers, and(eq(s.circleMembers.circleId, s.wallPosts.circleId), eq(s.circleMembers.userId, s.wallPosts.authorUserId)))
    .where(eq(s.wallPosts.circleId, m.circleId))
    .orderBy(desc(s.wallPosts.createdAt))
    .limit(limitParam(c));
  const today = taipeiDate();
  // 指定日期才送出的留言：送出日前只有作者和病人以外的人看得到（避免先被病人看到）。
  const visible = rows.filter((r) => !r.post.deliverOn || r.post.deliverOn <= today || r.post.authorUserId === c.get('user').id || m.role !== 'patient');
  return c.json({ posts: visible.map((r) => ({ ...r.post, authorName: r.authorName, authorRole: r.authorRole ?? null })) });
});
circles.post('/:id/wall', async (c) => {
  needScope(c, 'wall');
  const b = await readJson(c);
  const kind = b.kind === 'diary' || b.kind === 'milestone' ? b.kind : 'cheer';
  // deliverOn：指定日期（YYYY-MM-DD），或指定事件（event:chemo-day:3、event:transplant-day:1、event:discharge）。
  const isEvent = (v: unknown) => typeof v === 'string' && /^event:(chemo-day|transplant-day|discharge)(:\d{1,3})?$/.test(v);
  if (b.deliverOn !== undefined && b.deliverOn !== null && !isDate(b.deliverOn) && !isEvent(b.deliverOn)) throw badRequest('deliverOn 格式為 YYYY-MM-DD 或 event:…');
  const row = { id: newId(), circleId: c.get('member').circleId, authorUserId: c.get('user').id, body: reqStr(b.body, 'body', 2000), kind, deliverOn: (b.deliverOn as string | undefined) ?? null, createdAt: new Date().toISOString() };
  await db(c).insert(s.wallPosts).values(row);
  return c.json({ post: { ...row, authorName: c.get('user').displayName, authorRole: c.get('member').role } }, 201);
});

// ---------- members & invites ----------
// ---------- finance plan（治療費用頁的試算輸入，每個照護圈一份） ----------
circles.get('/:id/finance-plan', async (c) => {
  needScope(c, 'finance');
  const [row] = await db(c).select().from(s.financePlans).where(eq(s.financePlans.circleId, c.get('member').circleId)).limit(1);
  if (!row) return c.json({ plan: null, updatedAt: null, updatedBy: null });
  return c.json({ plan: JSON.parse(row.json), updatedAt: row.updatedAt, updatedBy: row.updatedBy });
});
circles.put('/:id/finance-plan', async (c) => {
  needScope(c, 'finance');
  const b = await readJson(c);
  const plan = sanitizeFinancePlan(b.plan);
  const row = { circleId: c.get('member').circleId, json: JSON.stringify(plan), updatedBy: c.get('user').id, updatedAt: new Date().toISOString() };
  await db(c)
    .insert(s.financePlans)
    .values(row)
    .onConflictDoUpdate({ target: s.financePlans.circleId, set: { json: row.json, updatedBy: row.updatedBy, updatedAt: row.updatedAt } });
  return c.json({ plan, updatedAt: row.updatedAt, updatedBy: row.updatedBy });
});

circles.get('/:id/members', async (c) => {
  const m = c.get('member');
  const rows = await db(c)
    .select({ userId: s.circleMembers.userId, role: s.circleMembers.role, scopes: s.circleMembers.scopes, relation: s.circleMembers.relation, invitedAt: s.circleMembers.invitedAt, displayName: s.users.displayName })
    .from(s.circleMembers)
    .innerJoin(s.users, eq(s.users.id, s.circleMembers.userId))
    .where(eq(s.circleMembers.circleId, m.circleId));
  return c.json({ members: rows.map((r) => ({ ...r, scopes: parseScopes(r.scopes) })) });
});

/**
 * 新成員拿到的範圍：該角色的預設範圍，但不能超過邀請人自己看得到的。
 * 只有病人本人能放寬範圍（PATCH members）；其他人邀請或加人時不能借此擴權。
 */
function grantedScopes(role: Role, inviter: { role: string; scopes: Scope[] }): Scope[] {
  const base = defaultScopes(role);
  return inviter.role === 'patient' ? base : base.filter((x) => inviter.scopes.includes(x));
}

const canInvite = (role: string) => role === 'patient' || role === 'family' || role === 'case_manager';

/** 以 Email 直接加入已註冊的使用者（病人或個管師）。 */
circles.post('/:id/members', async (c) => {
  const m = c.get('member');
  if (m.role !== 'patient' && m.role !== 'case_manager') throw forbidden('只有病人或個管師可以直接加入成員');
  const b = await readJson(c);
  if (!isRole(b.role) || b.role === 'patient') throw badRequest('role 不正確');
  const email = reqStr(b.email, 'email', 254).toLowerCase();
  // 回應會透露這個 Email 有沒有註冊，限制次數避免被拿來大量查帳號。
  await limit(db(c), `${actorKey(c, c.get('user'))}:add-member`, 20, HOUR);
  const [u] = await db(c).select({ id: s.users.id }).from(s.users).where(eq(s.users.email, email)).limit(1);
  if (!u) throw notFound('找不到這個使用者，請改用邀請碼');
  const scopes = grantedScopes(b.role, m);
  const row = { circleId: m.circleId, userId: u.id, role: b.role, scopes: JSON.stringify(scopes), relation: str(b.relation, 30) ?? null, invitedAt: new Date().toISOString() };
  await db(c).insert(s.circleMembers).values(row).onConflictDoNothing();
  return c.json({ member: { ...row, scopes } }, 201);
});

circles.post('/:id/invites', async (c) => {
  const m = c.get('member');
  if (!canInvite(m.role)) throw forbidden('沒有邀請權限');
  const b = await readJson(c).catch(() => ({}) as Record<string, unknown>);
  const role = b.role ?? 'family';
  if (!isRole(role) || role === 'patient') throw badRequest('role 不正確');
  const code = randomCode(8);
  const expiresAt = new Date(Date.now() + 7 * 86_400_000).toISOString();
  await db(c).insert(s.invites).values({ code, circleId: m.circleId, role, createdBy: c.get('user').id, expiresAt });
  return c.json({ code, role, expiresAt }, 201);
});

circles.patch('/:id/members/:userId', async (c) => {
  const m = c.get('member');
  if (m.role !== 'patient') throw forbidden('只有病人本人可以調整可見範圍');
  const b = await readJson(c);
  const scopes = sanitizeScopes(b.scopes);
  if (!scopes) throw badRequest('scopes 必須是可見範圍陣列');
  const userId = c.req.param('userId');
  if (userId === c.get('user').id) throw badRequest('病人本人的範圍不能修改');
  const res = await db(c)
    .update(s.circleMembers)
    .set({ scopes: JSON.stringify(scopes) })
    .where(and(eq(s.circleMembers.circleId, m.circleId), eq(s.circleMembers.userId, userId)))
    .returning();
  if (res.length === 0) throw notFound('找不到這位成員');
  return c.json({ member: { ...res[0], scopes } });
});

// ---------- invites accept（掛在 /api/invites） ----------
export const invites = new Hono<AppEnv>();
invites.post('/:code/accept', requireUser, async (c) => {
  const code = c.req.param('code').toUpperCase();
  const d = db(c);
  const u = c.get('user');
  // 猜錯邀請碼的次數有上限，避免暴力嘗試
  const failKey = `${actorKey(c, u)}:invite-fail`;
  if ((await hits(d, failKey, HOUR)) >= 10) throw tooMany();
  const invalid = async () => {
    await record(d, failKey);
    return notFound('邀請碼無效或已過期');
  };
  if (!/^[A-Z0-9]{6,12}$/.test(code)) throw await invalid();
  const [inv] = await d.select().from(s.invites).where(eq(s.invites.code, code)).limit(1);
  if (!inv || inv.expiresAt < new Date().toISOString() || !isRole(inv.role)) throw await invalid();
  // 範圍以邀請人「現在」的權限為準；邀請人已不在圈子裡，邀請就失效。
  const [inviter] = await d
    .select({ role: s.circleMembers.role, scopes: s.circleMembers.scopes })
    .from(s.circleMembers)
    .where(and(eq(s.circleMembers.circleId, inv.circleId), eq(s.circleMembers.userId, inv.createdBy)))
    .limit(1);
  if (!inviter) throw await invalid();
  const scopes = grantedScopes(inv.role, { role: inviter.role, scopes: parseScopes(inviter.scopes) });
  const b = await readJson(c).catch(() => ({}) as Record<string, unknown>);
  const row = { circleId: inv.circleId, userId: u.id, role: inv.role, scopes: JSON.stringify(scopes), relation: str(b.relation, 30) ?? null, invitedAt: new Date().toISOString() };
  await d.batch([d.insert(s.circleMembers).values(row).onConflictDoNothing(), d.delete(s.invites).where(eq(s.invites.code, code))]);
  return c.json({ circleId: inv.circleId, role: inv.role, scopes });
});

// ---------- doses（掛在 /api/medications） ----------
export const medicationsRoute = new Hono<AppEnv>();
medicationsRoute.post('/:id/doses', requireUser, async (c) => {
  const d = db(c);
  const [med] = await d.select().from(s.medications).where(eq(s.medications.id, c.req.param('id'))).limit(1);
  if (!med) throw notFound();
  const [mem] = await d
    .select()
    .from(s.circleMembers)
    .where(and(eq(s.circleMembers.circleId, med.circleId), eq(s.circleMembers.userId, c.get('user').id)))
    .limit(1);
  if (!mem || !parseScopes(mem.scopes).includes('meds')) throw notFound();
  const b = await readJson(c);
  if (typeof b.scheduledAt !== 'string' || Number.isNaN(Date.parse(b.scheduledAt))) throw badRequest('scheduledAt 需為 ISO 時間');
  if (b.status !== 'taken' && b.status !== 'missed' && b.status !== 'skipped') throw badRequest('status 必須是 taken/missed/skipped');
  const scheduledAt = new Date(b.scheduledAt).toISOString();
  const existing = await d.select().from(s.doseLogs).where(and(eq(s.doseLogs.medicationId, med.id), eq(s.doseLogs.scheduledAt, scheduledAt))).limit(1);
  const takenAt = b.status === 'taken' ? new Date().toISOString() : null;
  if (existing[0]) {
    await d.update(s.doseLogs).set({ status: b.status, takenAt }).where(eq(s.doseLogs.id, existing[0].id));
    return c.json({ dose: { ...existing[0], status: b.status, takenAt } });
  }
  const row = { id: newId(), medicationId: med.id, scheduledAt, takenAt, status: b.status };
  await d.insert(s.doseLogs).values(row);
  return c.json({ dose: row }, 201);
});

export { ApiError };
