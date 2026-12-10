import { describe, expect, it } from 'vitest';
import { regimenOn } from './regimen';

const ids = (date: string) => regimenOn(date).map((r) => `${r.drug}:${r.perDay}`);

// 預期答案依健保存摺門診處方手算：同一天取「最近一次、還在給藥日數內」的那次門診開的藥，再加上自費的 Iclusig。
describe('regimenOn', () => {
  it('today (2026-12-10) is Iclusig, Baktar and Valtrex, once a day', () => {
    expect(ids('2026-12-10')).toEqual(['ponatinib:1', 'baktar:1', 'valtrex:1']);
  });
  it('right after transplant discharge includes 6 cyclosporine capsules a day', () => {
    expect(ids('2026-04-10')).toEqual(['ponatinib:1', 'baktar:1', 'folic:1', 'cyclosporine:6', 'valtrex:1']);
  });
  it('on a refill day uses the new prescription, not the one ending that day', () => {
    expect(ids('2026-04-13')).toEqual(['ponatinib:1', 'baktar:1', 'folic:1', 'cyclosporine:5', 'valganciclovir:1']);
  });
  it('before discharge there is no outpatient regimen', () => {
    expect(ids('2026-04-01')).toEqual([]);
  });
  it('after the last prescription runs out only the self-paid drug remains', () => {
    expect(ids('2026-12-29')).toEqual(['ponatinib:1']);
  });
});
