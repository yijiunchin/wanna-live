import { seed } from '@wannalive/care';

/** 小盧某一天該吃的口服藥，依 xiaolu.json 的 medicationHistory（健保存摺門診處方）推算。 */
export interface RegimenItem {
  drug: string;
  name: string;
  generic: string;
  dose: string;
  unit: string;
  perDay: number;
  purposeZh: string;
  purposeEn: string;
  /** 處方開立日（自費藥為開始日） */
  since: string;
  /** 這次處方的最後一天；自費藥為 null */
  until: string | null;
  selfPay: boolean;
}

const H = seed.medicationHistory;
const DAY = 86_400_000;
const t = (d: string) => Date.parse(`${d}T00:00:00Z`);
const addDays = (d: string, n: number) => new Date(t(d) + n * DAY).toISOString().slice(0, 10);

function info(drug: string) {
  const d = (H.drugs as Record<string, (typeof H.drugs)[keyof typeof H.drugs]>)[drug]!;
  return { name: d.name, generic: d.generic, dose: d.dose, unit: d.unit, purposeZh: d.purposeZh, purposeEn: d.purposeEn };
}

/**
 * 規則：取開立日不晚於 date、而且 date 還在給藥日數內的「最近一次門診」所開的藥；
 * 回診當天以新處方為準（舊處方的最後一天不重複計算）。自費藥從開始日起每天都算。
 */
export function regimenOn(date: string): RegimenItem[] {
  const x = t(date);
  const covering = H.courses.filter((c) => t(c.start) <= x && x < t(c.start) + c.days * DAY);
  const latest = covering.reduce<string | null>((m, c) => (m == null || c.start > m ? c.start : m), null);
  const out: RegimenItem[] = H.selfPay
    .filter((s) => t(s.start) <= x)
    .map((s) => ({ drug: s.drug, ...info(s.drug), perDay: s.perDay, since: s.start, until: null, selfPay: true }));
  for (const c of covering) {
    if (c.start !== latest || out.some((o) => o.drug === c.drug)) continue;
    out.push({ drug: c.drug, ...info(c.drug), perDay: c.perDay, since: c.start, until: addDays(c.start, c.days - 1), selfPay: false });
  }
  return out;
}
