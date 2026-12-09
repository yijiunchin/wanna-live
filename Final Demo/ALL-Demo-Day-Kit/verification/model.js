(function exposeModel(root) {
  'use strict';

  const deduction = [6000, 4000, 3000, 1000, 1000, 1000, 500, 500, 500, 500, 500, 500];
  const medical = [18000, 12000, 5000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000];
  const transport = [2000, 2000, 1000, 1000, 1000, 1000, 500, 500, 500, 500, 500, 500];
  const care = [4000, 2000, 1000, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const sample = Object.freeze(deduction.map((lostIncome, i) => Object.freeze({
    month: i + 1,
    stage: i === 0 ? '誘導' : i < 6 ? '鞏固／強化' : '維持',
    income: 60000 - lostIncome,
    expense: 60000 + medical[i] + transport[i] + care[i],
  })));

  const defaults = Object.freeze({ initialCash: 10000, benefit: 60000, earlyMonth: 2, lateMonth: 3, extraMonthly: 0 });
  const fields = Object.freeze({
    initialCash: { label: '期初可用現金', min: 0, max: 10000000, unit: '元' },
    benefit: { label: '兩案共同理賠額', min: 0, max: 10000000, unit: '元' },
    earlyMonth: { label: '方案 A 入帳月', min: 1, max: 12, unit: '月' },
    lateMonth: { label: '方案 B 入帳月', min: 1, max: 12, unit: '月' },
    extraMonthly: { label: '每月額外照護與交通費', min: 0, max: 1000000, unit: '元' },
  });

  function validateField(key, value) {
    const field = fields[key];
    if (!Object.hasOwn(fields, key)) throw new Error('含有未支援的欄位。');
    if (!Number.isInteger(value) || value < field.min || value > field.max) {
      throw new Error(field.label + '須為 ' + field.min.toLocaleString('zh-TW') + ' 至 ' + field.max.toLocaleString('zh-TW') + ' 的整數。');
    }
  }

  function model(input, base = sample) {
    for (const key of Object.keys(fields)) validateField(key, input[key]);
    const scenarios = [
      { id: 'none', name: '無商保', month: null },
      { id: 'early', name: '方案 A', month: input.earlyMonth },
      { id: 'late', name: '方案 B', month: input.lateMonth },
    ];
    return scenarios.map(scenario => {
      let net = 0;
      let reserve = 0;
      let firstShortMonth = null;
      let peakGapMonth = null;
      let peakGap = 0;
      const rows = base.map(row => {
        const payout = row.month === scenario.month ? input.benefit : 0;
        const expense = row.expense + input.extraMonthly;
        net += row.income + payout - expense;
        const balance = input.initialCash + net;
        const gap = Math.max(0, -balance);
        reserve = Math.max(reserve, -net);
        if (gap > 0 && firstShortMonth === null) firstShortMonth = row.month;
        if (gap > peakGap) {
          peakGap = gap;
          peakGapMonth = row.month;
        }
        return { ...row, expense, payout, balance, gap };
      });
      return { ...scenario, rows, reserve, firstShortMonth, peakGapMonth, peakGap, finalBalance: rows.at(-1).balance };
    });
  }

  function parseProposal(text) {
    if (typeof text !== 'string' || text.length > 2400) throw new Error('貼上的 JSON 不可超過 2,400 字。');
    const cleaned = text.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1');
    let data;
    try { data = JSON.parse(cleaned); }
    catch { throw new Error('讀不到有效 JSON。請只貼 AI 回覆裡的一個 JSON 物件。'); }
    const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
    if (!isRecord(data) || Object.keys(data).length !== 2 || !Object.hasOwn(data, 'changes') || !Object.hasOwn(data, 'questions') || !isRecord(data.changes) || !Array.isArray(data.questions)) {
      throw new Error('JSON 必須包含 changes 物件與 questions 陣列。');
    }
    if (data.questions.length > 5 || data.questions.some(q => typeof q !== 'string' || !q.trim() || q.length > 120)) {
      throw new Error('釐清問題最多 5 題，每題須為 1 到 120 字。');
    }
    for (const [key, value] of Object.entries(data.changes)) validateField(key, value);
    if (Object.keys(data.changes).length === 0 && data.questions.length === 0) {
      throw new Error('AI 回覆沒有提出修改或釐清問題。');
    }
    return data;
  }

  const api = { defaults, fields, sample, model, parseProposal };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CashflowDemo = api;
})(globalThis);
