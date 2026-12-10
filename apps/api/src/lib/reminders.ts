import type { Role } from '@wannalive/care';
import type { Preferences } from './preferences';
import { buildSchedule, type AppointmentLike, type MedLike } from './schedule';
import { addDays, diffDays, taipeiToIso } from './time';

export interface ReminderDraft {
  id: string;
  circleId: string;
  targetUserId: string;
  kind: 'med' | 'meal' | 'appointment' | 'checkin' | 'family-nudge';
  dueAt: string;
  payloadJson: string;
}

export interface CircleSnapshot {
  circleId: string;
  patientUserId: string;
  patientName: string;
  patientNameEn?: string;
  members: { userId: string; role: Role }[];
  meds: MedLike[];
  appointments: AppointmentLike[];
  timeline: { date: string; phase: string; title: string }[];
  lastWallPostAt: string | null;
  wallDeliveries: { id: string; deliverOn: string; authorName: string }[];
  prefs: Preferences;
}

const CHEMO_PHASES = ['induction', 'consolidation'];

/** 家屬提醒：依病程階段決定今天要不要提醒家屬主動聯絡。AI 不代寫，只提醒人去做。 */
export function familyNudges(date: string, snap: CircleSnapshot): { key: string; zh: string; en: string; time: string }[] {
  const out: { key: string; zh: string; en: string; time: string }[] = [];
  const name = snap.patientName;
  const nameEn = snap.patientNameEn ?? name;
  const phases = snap.timeline.filter((t) => t.phase !== 'event' && t.date <= date).sort((a, b) => a.date.localeCompare(b.date));
  const current = phases.at(-1);
  if (current) {
    const day = diffDays(date, current.date) + 1;
    if (CHEMO_PHASES.includes(current.phase) && day === 3) {
      out.push({ key: `chemo-d3-${current.date}`, time: '19:00', zh: `${name}這輪治療到第 3 天了，這幾天常常比較難熬。今晚打個電話給他吧。`, en: `Day 3 of ${nameEn}'s treatment course — often a rough stretch. Give them a call tonight.` });
    }
    if (current.phase === 'transplant' && current.date === date) {
      out.push({ key: `transplant-${date}`, time: '10:00', zh: `今天是${name}的重要日子（${current.title}）。在留言牆留一句話給他吧。`, en: `Big day for ${nameEn} (${current.title}). Leave them a note on the wall.` });
    }
    if (current.phase === 'discharge' && current.date === date) {
      out.push({ key: `discharge-${date}`, time: '10:00', zh: `${name}今天出院。問問他回家需要準備什麼。`, en: `${nameEn} is discharged today. Ask what they need at home.` });
    }
  }
  for (const a of snap.appointments) {
    if (a.date === addDays(date, 1)) {
      out.push({ key: `appt-eve-${a.id}`, time: '20:00', zh: `${name}明天要回診${a.dept ? `（${a.dept}）` : ''}。問問他需不需要人陪。`, en: `${nameEn} has a clinic visit tomorrow. Ask if they'd like company.` });
    }
  }
  if (!snap.lastWallPostAt || Date.parse(`${date}T12:00:00+08:00`) - Date.parse(snap.lastWallPostAt) > 3 * 86_400_000) {
    out.push({ key: `quiet-wall-${date}`, time: '19:30', zh: `留言牆已經三天沒有新訊息了。今天傳一句話給${name}吧。`, en: `No new notes on the wall for three days. Send ${nameEn} a few words today.` });
  }
  return out;
}

/** 產生某一天的提醒（決定式 id，重跑不會重複）。 */
export function remindersForDay(date: string, snap: CircleSnapshot): ReminderDraft[] {
  const out: ReminderDraft[] = [];
  const cid = snap.circleId;
  const sched = buildSchedule(date, snap.meds, [], snap.prefs, { meds: true, meals: true, appointments: false });
  const medTargets = snap.members.filter((m) => m.role === 'patient' || m.role === 'caregiver').map((m) => m.userId);
  const wantMeds = snap.prefs.reminders?.meds !== false;
  const wantMeals = snap.prefs.reminders?.meals !== false;
  for (const it of sched.items) {
    if (it.kind === 'med' && wantMeds) {
      for (const uid of medTargets) {
        out.push({ id: `r:${cid}:med:${it.id}:${uid}`, circleId: cid, targetUserId: uid, kind: 'med', dueAt: taipeiToIso(date, it.time), payloadJson: JSON.stringify({ medicationId: it.medicationId, title: it.title, time: it.time, date }) });
      }
    }
    if (it.kind === 'meal' && wantMeals) {
      out.push({ id: `r:${cid}:meal:${it.id}`, circleId: cid, targetUserId: snap.patientUserId, kind: 'meal', dueAt: taipeiToIso(date, it.time), payloadJson: JSON.stringify({ slot: it.slot, title: it.title, time: it.time, date }) });
    }
  }
  // 回診前一天晚上
  const apptTargets = snap.members.filter((m) => m.role === 'patient' || m.role === 'family' || m.role === 'caregiver').map((m) => m.userId);
  for (const a of snap.appointments) {
    if (a.date !== addDays(date, 1)) continue;
    for (const uid of apptTargets) {
      out.push({ id: `r:${cid}:appt-eve:${a.id}:${uid}`, circleId: cid, targetUserId: uid, kind: 'appointment', dueAt: taipeiToIso(date, '20:00'), payloadJson: JSON.stringify({ dayBefore: true, date: a.date, dept: a.dept, note: a.note, fasting: a.fasting }) });
    }
  }
  // 家屬提醒
  const family = snap.members.filter((m) => m.role === 'family' || m.role === 'friend').map((m) => m.userId);
  for (const n of familyNudges(date, snap)) {
    for (const uid of family) {
      out.push({ id: `r:${cid}:nudge:${n.key}:${uid}`, circleId: cid, targetUserId: uid, kind: 'family-nudge', dueAt: taipeiToIso(date, n.time), payloadJson: JSON.stringify({ zh: n.zh, en: n.en, date }) });
    }
  }
  // 指定日期送出的留言
  for (const w of snap.wallDeliveries) {
    if (w.deliverOn !== date) continue;
    out.push({ id: `r:${cid}:wall:${w.id}`, circleId: cid, targetUserId: snap.patientUserId, kind: 'checkin', dueAt: taipeiToIso(date, '08:30'), payloadJson: JSON.stringify({ wallPostId: w.id, zh: `${w.authorName}留了一則訊息給你。`, en: `${w.authorName} left you a message.` }) });
  }
  return out;
}
