import { describe, expect, it } from 'vitest';
import { plannedEvents } from './stage';

const labels = { diagnosis: '確診', transplant: '幹細胞移植（D0）', current: '目前階段：X' };
const today = '2026-12-10';

describe('plannedEvents', () => {
  it('剛確診且有確診日：只寫確診事件', () => {
    expect(plannedEvents({ stage: 'newly', diagnosedOn: '2026-11-01', savedAt: '' }, labels, [], today))
      .toEqual([{ date: '2026-11-01', phase: 'diagnosis', title: '確診' }]);
  });

  it('剛確診沒有日期：以今天當確診事件', () => {
    expect(plannedEvents({ stage: 'newly', savedAt: '' }, labels, [], today))
      .toEqual([{ date: today, phase: 'diagnosis', title: '確診' }]);
  });

  it('移植後恢復：確診、移植 D0、目前階段各一筆', () => {
    expect(plannedEvents({ stage: 'posttransplant', diagnosedOn: '2026-01-05', transplantOn: '2026-09-01', savedAt: '' }, labels, [], today)).toEqual([
      { date: '2026-01-05', phase: 'diagnosis', title: '確診' },
      { date: '2026-09-01', phase: 'transplant', title: '幹細胞移植（D0）' },
      { date: today, phase: 'engraftment', title: '目前階段：X' },
    ]);
  });

  it('準備移植且移植日已過：不再重複寫當天的移植階段', () => {
    const r = plannedEvents({ stage: 'pretransplant', transplantOn: '2026-12-01', savedAt: '' }, labels, [], today);
    expect(r).toEqual([{ date: '2026-12-01', phase: 'transplant', title: '幹細胞移植（D0）' }]);
  });

  it('再次儲存時跳過同日同階段的既有事件', () => {
    const existing = [{ date: '2026-01-05', phase: 'diagnosis' }, { date: today, phase: 'induction' }];
    expect(plannedEvents({ stage: 'induction', diagnosedOn: '2026-01-05', savedAt: '' }, labels, existing, today)).toEqual([]);
  });
});
