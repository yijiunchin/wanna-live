import { describe, expect, it } from 'vitest';
import { blankLedger, demoLedger, runLedger, LEDGER_FIELDS } from './ledger';

describe('demoLedger', () => {
  it('fills 12 demo months from case_demo.csv as strings', () => {
    const rows = demoLedger();
    expect(rows).toHaveLength(12);
    expect(rows[0]).toEqual({ month: 1, status: 'demo', netIncome: '54000', living: '60000', medical: '18000', copay: '0', transport: '2000', paidCare: '4000', insuranceReceived: '0' });
    expect(rows[1]!.insuranceReceived).toBe('60000');
  });
});

describe('runLedger', () => {
  it('demo with 10,000 on hand: Excel "early" benchmark, needs 30,000 and short by 20,000 in month 1', () => {
    const r = runLedger(demoLedger(), '10000');
    expect(r.kind).toBe('ok');
    if (r.kind !== 'ok') return;
    expect(r.result.summary).toMatchObject({ requiredInitialCash: 30000, peakGap: 20000, firstShortfallMonth: 1, lastMonthBalance: -11000, calculatedMonths: 12 });
  });

  it('blank ledger: month 1 is not checked yet', () => {
    expect(runLedger(blankLedger(), '0')).toEqual({ kind: 'month1' });
  });

  it('an empty amount in a counted month names the first month and field; later unchecked months may stay empty', () => {
    // 第 1 月填 100 收入，其他 0；第 2 月部分負擔空白 → 指出第 2 月 copay。
    const rows = blankLedger();
    rows[0] = { ...rows[0]!, status: 'actual', netIncome: '100', living: '0', medical: '0', copay: '0', transport: '0', paidCare: '0', insuranceReceived: '0' };
    rows[1] = { ...rows[0]!, month: 2, copay: '' };
    expect(runLedger(rows, '0')).toEqual({ kind: 'missing', month: 2, field: 'copay' });
    rows[1] = { ...rows[1]!, copay: '0' };
    const ok = runLedger(rows, '0');
    // 兩個月各 +100：餘額 100、200；第 3 月起未核對不算。
    expect(ok.kind === 'ok' && ok.result.months.map((m) => m.balance)).toEqual([100, 200, null, null, null, null, null, null, null, null, null, null]);
  });

  it('negative or fractional amounts are reported as invalid; empty initial cash counts as 0', () => {
    const rows = demoLedger();
    rows[2] = { ...rows[2]!, medical: '-5' };
    expect(runLedger(rows, '10000')).toEqual({ kind: 'invalid', month: 3, field: 'medical' });
    rows[2] = { ...rows[2]!, medical: '1.5' };
    expect(runLedger(rows, '10000')).toEqual({ kind: 'invalid', month: 3, field: 'medical' });
    const r = runLedger(demoLedger(), '');
    expect(r.kind === 'ok' && r.result.summary.initialCash).toBe(0);
  });

  it('invalid initial cash', () => {
    expect(runLedger(demoLedger(), '-1')).toEqual({ kind: 'initial' });
  });

  it('lists the seven money fields in table order', () => {
    expect(LEDGER_FIELDS).toEqual(['netIncome', 'insuranceReceived', 'living', 'medical', 'copay', 'transport', 'paidCare']);
  });
});
