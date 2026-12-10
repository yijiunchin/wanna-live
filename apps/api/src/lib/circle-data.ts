import { seed } from '@wannalive/care';
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { isRole } from './scopes';
import * as s from '../db/schema';
import { parsePreferences, type Preferences } from './preferences';
import type { CircleSnapshot, ReminderDraft } from './reminders';
import { remindersForDay } from './reminders';
import type { AppointmentLike } from './schedule';
import type { DB } from './session';

export async function patientPrefs(d: DB, patientUserId: string): Promise<Preferences> {
  const [p] = await d.select().from(s.preferences).where(eq(s.preferences.userId, patientUserId)).limit(1);
  return parsePreferences(p?.json);
}

/** 回診存放在 reminders（kind=appointment，payload.appointment=true），依日期與科別去重。 */
export async function appointmentsOf(d: DB, circleId: string): Promise<AppointmentLike[]> {
  const rows = await d
    .select()
    .from(s.reminders)
    .where(and(eq(s.reminders.circleId, circleId), eq(s.reminders.kind, 'appointment')));
  const seen = new Map<string, AppointmentLike>();
  for (const r of rows) {
    try {
      const p = JSON.parse(r.payloadJson ?? '{}');
      if (!p.appointment || typeof p.date !== 'string') continue;
      const key = `${p.date}|${p.time ?? ''}|${p.dept ?? ''}`;
      if (!seen.has(key)) seen.set(key, { id: typeof p.apptId === 'string' ? p.apptId : r.id, date: p.date, time: p.time, dept: p.dept, note: p.note, fasting: !!p.fasting });
    } catch {
      /* skip */
    }
  }
  return [...seen.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export async function circleSnapshot(d: DB, circleId: string): Promise<CircleSnapshot | null> {
  const [circle] = await d.select().from(s.circles).where(eq(s.circles.id, circleId)).limit(1);
  if (!circle) return null;
  const [patient] = await d.select({ displayName: s.users.displayName }).from(s.users).where(eq(s.users.id, circle.patientUserId)).limit(1);
  const members = await d.select({ userId: s.circleMembers.userId, role: s.circleMembers.role }).from(s.circleMembers).where(eq(s.circleMembers.circleId, circleId));
  const meds = await d.select().from(s.medications).where(eq(s.medications.circleId, circleId));
  const timeline = await d.select({ date: s.timelineEvents.date, phase: s.timelineEvents.phase, title: s.timelineEvents.title }).from(s.timelineEvents).where(eq(s.timelineEvents.circleId, circleId));
  const [lastPost] = await d.select({ createdAt: s.wallPosts.createdAt }).from(s.wallPosts).where(eq(s.wallPosts.circleId, circleId)).orderBy(desc(s.wallPosts.createdAt)).limit(1);
  const deliveries = await d
    .select({ id: s.wallPosts.id, deliverOn: s.wallPosts.deliverOn, authorName: s.users.displayName })
    .from(s.wallPosts)
    .innerJoin(s.users, eq(s.users.id, s.wallPosts.authorUserId))
    .where(and(eq(s.wallPosts.circleId, circleId), isNotNull(s.wallPosts.deliverOn)));
  return {
    circleId,
    patientUserId: circle.patientUserId,
    patientName: (patient?.displayName ?? '病人').replace(/（示範）$/, ''),
    patientNameEn: circleId === 'demo-xiaolu' ? seed.patient.aliasEn : undefined,
    members: members.filter((m) => isRole(m.role)).map((m) => ({ userId: m.userId, role: m.role as CircleSnapshot['members'][number]['role'] })),
    meds,
    appointments: await appointmentsOf(d, circleId),
    timeline,
    lastWallPostAt: lastPost?.createdAt ?? null,
    wallDeliveries: deliveries.filter((x): x is { id: string; deliverOn: string; authorName: string } => !!x.deliverOn),
    prefs: await patientPrefs(d, circle.patientUserId),
  };
}

/** 寫入某圈子某天的提醒（INSERT OR IGNORE，可重跑）。 */
export async function materializeReminders(d: DB, circleId: string, date: string): Promise<number> {
  const snap = await circleSnapshot(d, circleId);
  if (!snap) return 0;
  const drafts: ReminderDraft[] = remindersForDay(date, snap);
  if (drafts.length === 0) return 0;
  // D1 單一語句參數上限 100，分批寫。
  const chunks: ReminderDraft[][] = [];
  for (let i = 0; i < drafts.length; i += 12) chunks.push(drafts.slice(i, i + 12));
  const stmts = chunks.map((ch) => d.insert(s.reminders).values(ch.map((r) => ({ ...r, doneAt: null }))).onConflictDoNothing());
  if (stmts.length > 0) await d.batch(stmts as [(typeof stmts)[number], ...(typeof stmts)[number][]]);
  return drafts.length;
}
