// 補足 logic.test.ts 沒碰到的小分支。
import { describe, expect, it } from 'vitest';
import { verifyPassword } from '../src/lib/crypto';
import { sanitizePreferences } from '../src/lib/preferences';
import { detectRedFlags, redFlagPreamble } from '../src/lib/redflags';
import { type CircleSnapshot, familyNudges } from '../src/lib/reminders';
import { doseTimesFor } from '../src/lib/schedule';
import { hasScope } from '../src/lib/scopes';
import { nowIso, taipeiTime } from '../src/lib/time';

describe('crypto.verifyPassword', () => {
  it('salt 不是合法 base64 時回 false 而不是拋錯', async () => {
    expect(await verifyPassword('x', 'pbkdf2-sha256$1000$!!!$AAAA')).toBe(false);
  });
});

describe('preferences.sanitizePreferences', () => {
  it('只保留合法的餐點時間，飲食偏好過濾非字串與過長項目', () => {
    const out = sanitizePreferences({
      mealTimes: { breakfast: '06:45', lunch: 'noon', dinner: '18:30', brunch: '10:00' },
      diet: { likes: ['粥', 3, '', 'x'.repeat(41)], dislikes: 'all', vegetarian: 'yes' },
    });
    expect(out).toEqual({ mealTimes: { breakfast: '06:45', dinner: '18:30' }, diet: { likes: ['粥'], dislikes: undefined, vegetarian: false } });
  });
});

describe('redflags.redFlagPreamble', () => {
  it('只有「告知醫師」等級時用較溫和的提醒（中英文）', () => {
    const hits = detectRedFlags('最近有點手抖');
    expect(hits.map((h) => h.level)).toEqual(['tell-doctor']);
    expect(redFlagPreamble(hits)).toMatch(/^ℹ️ 你提到「.+」。請在下次聯絡時告訴醫師/);
    expect(redFlagPreamble(hits, 'en')).toMatch(/^ℹ️ You mentioned .+\. Please tell your doctor/);
  });
});

describe('reminders.familyNudges', () => {
  const snap = (phase: string, date: string): CircleSnapshot => ({
    circleId: 'c',
    patientUserId: 'p',
    patientName: '小盧',
    members: [],
    meds: [],
    appointments: [],
    timeline: [{ date, phase, title: '重要日子' }],
    lastWallPostAt: new Date('2026-03-10T00:00:00+08:00').toISOString(),
    wallDeliveries: [],
    prefs: {},
  });

  it('移植日與出院日當天提醒家屬', () => {
    expect(familyNudges('2026-03-10', snap('transplant', '2026-03-10'))).toEqual([expect.objectContaining({ key: 'transplant-2026-03-10', time: '10:00' })]);
    expect(familyNudges('2026-03-10', snap('discharge', '2026-03-10'))).toEqual([expect.objectContaining({ key: 'discharge-2026-03-10', time: '10:00' })]);
    expect(familyNudges('2026-03-11', snap('discharge', '2026-03-10'))).toEqual([]);
  });
});

describe('schedule.doseTimesFor', () => {
  it('times_json 壞掉時退回頻率預設時間', () => {
    expect(doseTimesFor({ id: 'm', name: 'x', frequency: 'BID', timesJson: '{bad' }, {})).toEqual(['09:00', '21:00']);
  });
});

describe('scopes 與 time 小工具', () => {
  it('hasScope', () => {
    expect(hasScope(['wall'], 'wall')).toBe(true);
    expect(hasScope(['wall'], 'labs')).toBe(false);
  });
  it('nowIso 與 taipeiTime', () => {
    expect(nowIso()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(taipeiTime(new Date('2026-03-10T16:30:00Z'))).toBe('00:30');
  });
});
