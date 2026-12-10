import { describe, expect, it } from 'vitest';
import { MISSED_RULE, SEED_MEDS, buildSlots, freqLabel, hoursSince, missedWindowHours, normalizeMeds, routeLabel, rulesFor, scheduledISO, timesFor, type Med } from './data';

const med = (over: Partial<Med>): Med => ({
  id: 'x', name: 'X', generic: 'x', dose: '', frequency: 'QD', times: ['09:00'], prn: false, route: 'oral', purposeZh: '', purposeEn: '', ...over,
});

describe('頻次與時間', () => {
  it('timesFor 依頻次排出當天時間；PRN 沒有固定時間；不認得的當 QD', () => {
    expect(timesFor('qd')).toEqual(['09:00']);
    expect(timesFor('BID')).toEqual(['09:00', '21:00']);
    expect(timesFor('Q12H')).toEqual(['09:00', '21:00']);
    expect(timesFor('TID')).toEqual(['08:00', '13:00', '19:00']);
    expect(timesFor('QID')).toHaveLength(4);
    expect(timesFor('PRN BID')).toEqual([]);
    expect(timesFor('weird')).toEqual(['09:00']);
  });

  it('補吃時限：一天一次 12 小時、一天兩次 6 小時，其他頻次沒有規則', () => {
    expect(missedWindowHours('QD')).toBe(12);
    expect(missedWindowHours('bid')).toBe(6);
    expect(missedWindowHours('Q12H')).toBe(6);
    expect(missedWindowHours('TID')).toBeNull();
    expect(MISSED_RULE?.kind).toBe('missed-dose');
  });

  it('freqLabel／routeLabel 中英文，不認得時原樣回傳', () => {
    expect(freqLabel('bid', 'zh-TW')).toBe('一天兩次');
    expect(freqLabel('PRN BID', 'en')).toBe('As needed, up to twice a day');
    expect(freqLabel('Q8H', 'en')).toBe('Q8H');
    expect(routeLabel('eye', 'zh-TW')).toBe('眼藥水');
    expect(routeLabel('oral-dispersible', 'en')).toBe('Melts on the tongue');
    expect(routeLabel('iv', 'en')).toBe('iv');
  });

  it('rulesFor 依學名比對間隔／時間規則，不含補吃規則', () => {
    expect(rulesFor(med({ generic: 'Cyclosporine' })).map((r) => r.kind)).toEqual(['timing']);
    expect(rulesFor(med({ generic: 'Dasatinib' })).map((r) => r.kind)).toEqual(['spacing']);
    expect(rulesFor(med({ generic: 'Nothing' }))).toEqual([]);
  });

  it('buildSlots 依時間、再依藥名排序', () => {
    const slots = buildSlots([med({ id: 'b', name: 'B', times: ['21:00', '09:00'] }), med({ id: 'a', name: 'A', times: ['09:00'] })]);
    expect(slots.map((s) => s.key)).toEqual(['a@09:00', 'b@09:00', 'b@21:00']);
  });

  it('scheduledISO 以台北時間換算；hoursSince 不會是負數', () => {
    expect(scheduledISO('2026-12-10', '09:00')).toBe('2026-12-10T01:00:00.000Z');
    const now = new Date(2026, 11, 10, 15, 30);
    expect(hoursSince('2026-12-10', '09:00', now)).toBe(6.5);
    expect(hoursSince('2026-12-10', '21:00', now)).toBe(0);
  });
});

describe('normalizeMeds', () => {
  it('空的或不是清單時回 null', () => {
    expect(normalizeMeds(null)).toBeNull();
    expect(normalizeMeds({ medications: [] })).toBeNull();
    expect(normalizeMeds([{ name: '' }])).toBeNull();
  });

  it('用種子資料補齊缺漏欄位；times 可以是 JSON 字串', () => {
    const [p] = normalizeMeds({ medications: [{ id: 'ponatinib', generic: 'Ponatinib', timesJson: '["08:30"]' }] })!;
    const seedP = SEED_MEDS.find((m) => m.id === 'ponatinib')!;
    expect(p).toMatchObject({ name: seedP.name, dose: seedP.dose, route: 'oral', times: ['08:30'], prn: false, purposeZh: seedP.purposeZh });
  });

  it('沒有對應種子時用 notes 當用途；壞掉的 times 退回頻次預設', () => {
    const [m] = normalizeMeds([{ id: 'm1', name: 'Newdrug', frequency: 'BID', times: 'not json', notes: '止痛' }])!;
    expect(m).toMatchObject({ generic: 'Newdrug', times: ['09:00', '21:00'], purposeZh: '止痛', purposeEn: '止痛', notesZh: '止痛', dose: '' });
    const [prn] = normalizeMeds({ items: [{ id: 'p', generic: 'Ondansetron', frequency: 'PRN', times: ['9am'] }] })!;
    expect(prn).toMatchObject({ prn: true, times: [] });
  });
});
