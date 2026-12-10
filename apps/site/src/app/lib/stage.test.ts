import { describe, expect, it } from 'vitest';
import { needsStageOnboarding, plannedEvents } from './stage';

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

describe('needsStageOnboarding（註冊後的路由判斷）', () => {
  it('剛註冊的真實帳號：進任何一般頁面都先顯示階段引導', () => {
    for (const seg of ['today', 'journey', 'meds', undefined]) {
      expect(needsStageOnboarding({ demo: false, pending: true, seg })).toBe(true);
    }
  });

  it('示範模式永遠不顯示引導，即使殘留待辦旗標', () => {
    expect(needsStageOnboarding({ demo: true, pending: true, seg: 'today' })).toBe(false);
  });

  it('透過邀請連結加入的人不被擋住；設定頁也不擋', () => {
    expect(needsStageOnboarding({ demo: false, pending: true, seg: 'invite' })).toBe(false);
    expect(needsStageOnboarding({ demo: false, pending: true, seg: 'settings' })).toBe(false);
  });

  it('沒有待辦旗標（登入或已完成／跳過）就不顯示', () => {
    expect(needsStageOnboarding({ demo: false, pending: false, seg: 'today' })).toBe(false);
  });
});

describe('plannedEvents（引導流程情境）', () => {
  it('維持治療且有移植日：產生確診、移植 D0 與目前階段', () => {
    expect(plannedEvents({ stage: 'maintenance', diagnosedOn: '2025-08-27', transplantOn: '2026-03-11', savedAt: '' }, labels, [], today)).toEqual([
      { date: '2025-08-27', phase: 'diagnosis', title: '確診' },
      { date: '2026-03-11', phase: 'transplant', title: '幹細胞移植（D0）' },
      { date: today, phase: 'maintenance', title: '目前階段：X' },
    ]);
  });

  it('只填確診日：確診加目前階段，沒有移植事件', () => {
    const r = plannedEvents({ stage: 'consolidation', diagnosedOn: '2026-06-01', savedAt: '' }, labels, [], today);
    expect(r).toEqual([
      { date: '2026-06-01', phase: 'diagnosis', title: '確診' },
      { date: today, phase: 'consolidation', title: '目前階段：X' },
    ]);
    expect(r.some((e) => e.phase === 'transplant')).toBe(false);
  });

  it('同樣內容存第二次：既有事件全部跳過，不產生重複', () => {
    const info = { stage: 'maintenance' as const, diagnosedOn: '2025-08-27', transplantOn: '2026-03-11', savedAt: '' };
    const first = plannedEvents(info, labels, [], today);
    expect(plannedEvents(info, labels, first, today)).toEqual([]);
  });

  it('移植日在未來（已排定）：仍寫 D0 事件，並另外寫今天的目前階段', () => {
    const r = plannedEvents({ stage: 'pretransplant', transplantOn: '2027-01-15', savedAt: '' }, labels, [], today);
    expect(r).toEqual([
      { date: '2027-01-15', phase: 'transplant', title: '幹細胞移植（D0）' },
      { date: today, phase: 'transplant', title: '目前階段：X' },
    ]);
  });
});
