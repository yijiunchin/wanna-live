const test = require('node:test');
const assert = require('node:assert/strict');
const { defaults, model, parseProposal } = require('./model.js');

test('ties every monthly balance to the Excel acceptance example', () => {
  const expected = [
    [-20, -40, -50, -53, -56, -59, -61, -63, -65, -67, -69, -71],
    [-20, 20, 10, 7, 4, 1, -1, -3, -5, -7, -9, -11],
    [-20, -40, 10, 7, 4, 1, -1, -3, -5, -7, -9, -11],
  ];
  const results = model(defaults);
  assert.deepEqual(results.map(s => s.rows.map(r => r.balance)), expected.map(row => row.map(n => n * 1000)));
  assert.deepEqual(results.map(s => s.peakGap), [71000, 20000, 40000]);
  assert.deepEqual(results.map(s => s.peakGapMonth), [12, 1, 2]);
  assert.deepEqual(results.map(s => s.firstShortMonth), [1, 1, 1]);
});

test('same year-end cash can hide a different reserve need', () => {
  const [, early, late] = model(defaults);
  assert.equal(early.finalBalance, late.finalBalance);
  assert.equal(late.reserve - early.reserve, 20000);
  assert.equal(early.reserve, 30000);
  assert.equal(late.reserve, 50000);
});

test('late month four produces the AI example result', () => {
  const late = model({ ...defaults, lateMonth: 4 })[2];
  assert.equal(late.peakGap, 50000);
  assert.equal(late.peakGapMonth, 3);
});

test('extra recurring expenses affect all three cases equally by year end', () => {
  const result = model({ ...defaults, extraMonthly: 3000 });
  assert.deepEqual(result.map(s => s.finalBalance), [-107000, -47000, -47000]);
});

test('exact reserve keeps the balance nonnegative', () => {
  const [, early, late] = model({ ...defaults, initialCash: 50000 });
  assert.equal(early.firstShortMonth, null);
  assert.equal(late.peakGap, 0);
  assert.equal(late.peakGapMonth, null);
});

test('explicit zero benefit equals the no-insurance trajectory', () => {
  const result = model({ ...defaults, benefit: 0 });
  assert.deepEqual(result[0].rows, result[2].rows);
});

test('same receipt month gives identical A and B trajectories', () => {
  const [, early, late] = model({ ...defaults, lateMonth: 2 });
  assert.deepEqual(early.rows, late.rows);
});

test('rejects a blank or invalid calculation input', () => {
  assert.throws(() => model({ ...defaults, lateMonth: null }));
  assert.throws(() => model({ ...defaults, lateMonth: 13 }));
});

test('accepts a proposal with one numeric change', () => {
  assert.deepEqual(parseProposal('{"changes":{"lateMonth":4},"questions":[]}'), { changes: { lateMonth: 4 }, questions: [] });
});

test('accepts a fenced proposal and preserves explicit zero', () => {
  const text = '```json\n{"changes":{"benefit":0},"questions":[]}\n```';
  assert.equal(parseProposal(text).changes.benefit, 0);
});

test('allows clarification without guessed values', () => {
  assert.deepEqual(parseProposal('{"changes":{},"questions":["方案 B 要改到第幾月？"]}').changes, {});
});

test('rejects unknown keys, unsupported values and extra prose', () => {
  for (const invalid of [
    '{"changes":{"lateMonth":13},"questions":[]}',
    '{"changes":{"lateMonth":"4"},"questions":[]}',
    '{"changes":{"__proto__":1},"questions":[]}',
    '{"changes":{"lateMonth":4},"questions":[],"summary":"50000"}',
    '{"changes":{},"questions":[]}',
    '結果如下 {"changes":{"lateMonth":4},"questions":[]}',
  ]) assert.throws(() => parseProposal(invalid));
});
