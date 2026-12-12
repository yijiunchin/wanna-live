import { describe, expect, it } from 'vitest';
import { dueForNotice, reminderNotice, type Reminder } from './reminders';

const r = (over: Partial<Reminder>): Reminder => ({ id: 'r1', circleId: 'c1', kind: 'med', dueAt: '2026-12-12T01:00:00.000Z', doneAt: null, payload: null, ...over });

describe('reminderNotice', () => {
  it('med: medicine name and time; opens the meds page', () => {
    expect(reminderNotice(r({ payload: { title: 'Iclusig', time: '09:00' } }), 'zh-TW')).toEqual({ title: '該吃藥了', body: '09:00 Iclusig', path: '/meds' });
    expect(reminderNotice(r({ payload: { title: 'Iclusig', time: '09:00' } }), 'en')).toEqual({ title: 'Time for your medicine', body: '09:00 Iclusig', path: '/meds' });
  });

  it('meal: slot title and time; opens nutrition', () => {
    expect(reminderNotice(r({ kind: 'meal', payload: { title: '早餐', time: '07:30' } }), 'zh-TW')).toEqual({ title: '該吃飯了', body: '07:30 早餐', path: '/nutrition' });
  });

  it('appointment: the evening before, with fasting note; and on the day', () => {
    const eve = r({ kind: 'appointment', payload: { dayBefore: true, date: '2026-12-13', dept: '血液科', fasting: true } });
    expect(reminderNotice(eve, 'zh-TW')).toEqual({ title: '明天要回診', body: '2026-12-13 血液科。記得空腹。', path: '/today' });
    expect(reminderNotice(eve, 'en')).toEqual({ title: 'Appointment tomorrow', body: '2026-12-13 血液科. Remember to fast.', path: '/today' });
    const day = r({ kind: 'appointment', payload: { appointment: true, date: '2026-12-13', time: '10:00', dept: null } });
    expect(reminderNotice(day, 'zh-TW')).toEqual({ title: '回診時間到了', body: '2026-12-13 10:00', path: '/today' });
  });

  it('family nudge and wall check-in use the text in the payload', () => {
    expect(reminderNotice(r({ kind: 'family-nudge', payload: { zh: '打個電話給小盧吧', en: 'Give Lu a call' } }), 'en')).toEqual({ title: 'WannaLive', body: 'Give Lu a call', path: '/today' });
    expect(reminderNotice(r({ kind: 'checkin', payload: { zh: '媽媽留了一則訊息給你。', en: 'Mom left you a message.' } }), 'zh-TW')).toEqual({ title: '有新的留言', body: '媽媽留了一則訊息給你。', path: '/wall' });
  });

  it('missing payload still gives a readable notice', () => {
    expect(reminderNotice(r({ payload: null }), 'zh-TW')).toEqual({ title: '該吃藥了', body: '', path: '/meds' });
    expect(reminderNotice(r({ kind: 'unknown', payload: 'x' }), 'zh-TW')).toEqual({ title: 'WannaLive', body: '', path: '/today' });
  });
});

describe('dueForNotice', () => {
  const now = Date.parse('2026-12-12T01:10:00.000Z');
  it('keeps reminders that came due in the last 30 minutes, are not done and were not shown yet', () => {
    const list = [
      r({ id: 'a', dueAt: '2026-12-12T01:00:00.000Z' }),
      r({ id: 'b', dueAt: '2026-12-12T00:30:00.000Z' }), // 40 分鐘前：太舊
      r({ id: 'c', dueAt: '2026-12-12T01:20:00.000Z' }), // 還沒到
      r({ id: 'd', dueAt: '2026-12-12T01:05:00.000Z', doneAt: '2026-12-12T01:06:00.000Z' }),
      r({ id: 'e', dueAt: '2026-12-12T01:09:00.000Z' }), // 已通知過
    ];
    expect(dueForNotice(list, new Set(['e']), now).map((x) => x.id)).toEqual(['a']);
  });
});
