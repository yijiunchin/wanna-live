/** 把小盧的真實收據換成費用估算用的一次性支出。 */
export interface ReceiptCosts {
  firstAdmission: { from: string };
  payments: { date: string; label: string; amount: number }[];
}

export interface ReceiptEvent { day: number; amount: number; label: string; kind: 'out' }

/** 以入院日為第 1 天，回傳某日期是第幾天（用 UTC 計算，避免時區造成差一天）。 */
export function dayOfCourse(from: string, date: string): number {
  const ms = Date.parse(`${date}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.round(ms / 86_400_000) + 1;
}

export function receiptEvents(c: ReceiptCosts): ReceiptEvent[] {
  return c.payments.map((p) => ({ day: dayOfCourse(c.firstAdmission.from, p.date), amount: p.amount, label: p.label, kind: 'out' as const }));
}
