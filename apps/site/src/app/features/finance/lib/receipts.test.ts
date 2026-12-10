import { describe, expect, it } from 'vitest';
import { dayOfCourse, receiptEvents } from './receipts';

const costs = {
  firstAdmission: { from: '2025-08-27' },
  payments: [
    { date: '2025-08-27', label: '急診', amount: 1025 },
    { date: '2025-09-15', label: '家人抽血做幹細胞配對', amount: 520 },
    { date: '2025-09-19', label: '住院第 1 期', amount: 3281 },
    { date: '2025-09-19', label: '住院第 2 期', amount: 9397 },
    { date: '2025-09-24', label: '住院第 3 期', amount: 46054 },
    { date: '2025-09-25', label: '冷凍保存精子', amount: 12000 },
    { date: '2025-10-07', label: '住院第 4 期', amount: 47070 },
    { date: '2025-10-14', label: '住院第 5 期', amount: 45777 },
    { date: '2025-10-19', label: '出院結清', amount: 36400 },
  ],
};

describe('dayOfCourse', () => {
  it('counts the admission date as day 1 (hand-checked: Aug has 31 days)', () => {
    expect(dayOfCourse('2025-08-27', '2025-08-27')).toBe(1);
    expect(dayOfCourse('2025-08-27', '2025-09-01')).toBe(6);
    expect(dayOfCourse('2025-08-27', '2025-09-15')).toBe(20);
    expect(dayOfCourse('2025-08-27', '2025-10-19')).toBe(54);
  });
});

describe('receiptEvents', () => {
  it('turns every receipt into an outgoing event on the right day', () => {
    const ev = receiptEvents(costs);
    expect(ev).toHaveLength(9);
    expect(ev.map((e) => e.day)).toEqual([1, 20, 24, 24, 29, 30, 42, 49, 54]);
    expect(ev.every((e) => e.kind === 'out')).toBe(true);
    // 1,025 + 520 + 3,281 + 9,397 + 46,054 + 12,000 + 47,070 + 45,777 + 36,400 = 201,524
    expect(ev.reduce((s, e) => s + e.amount, 0)).toBe(201524);
  });
});
