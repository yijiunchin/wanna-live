const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'ALL-Demo.html'), 'utf8');
const functions = html.slice(html.indexOf('function simulate('), html.indexOf('async function readBook'));
const run = vm.runInNewContext(functions + '\nfamilyStress');

test('療程估算依理賠可用日回推期初準備金及首補', () => {
  const estimate = vm.runInNewContext(functions + '\nestimateCourse');
  for (const [claimDay, required, topUp] of [[2,15000,0],[4,20000,5000]]) {
    const result = estimate(4, 15000, 2000, 3, 8000, [
      {day:1, type:'expense', amount:10000}, {day:claimDay, type:'claim', amount:5000}
    ]);
    assert.equal(result.K, required);
    assert.equal(result.plan[0]?.amount ?? 0, topUp);
    assert.equal(result.plan[0]?.d ?? null, topUp ? 3 : null);
  }
});

test('以療程末日為界，當天入帳納入，期後入帳不提前認列', () => {
  const estimate = vm.runInNewContext(functions + '\nestimateCourse');
  const events = [{day:30,type:'claim',amount:5000}];
  assert.equal(estimate(30,0,2000,30,8000,events).K,5000);
  assert.equal(estimate(30,0,2000,30,8000,[{...events[0],day:31}]).K,10000);
  assert.throws(() => estimate(36501,0,0,30,0,[]));
});

test('以年輸入療程，保留末日交易及跨年費用', () => {
  const days = vm.runInNewContext(functions + '\ncourseDaysFromYears');
  const estimate = vm.runInNewContext(functions + '\nestimateCourse');
  assert.equal(days(1.5),548);
  assert.equal(days(2),730);
  for (const bad of [NaN,0,-1,101]) assert.throws(() => days(bad));
  // 兩筆年末各付 8,000，第二年最後一天入帳 5,000，另保留 2,000。
  assert.equal(estimate(days(2),0,2000,365,8000,[{day:730,type:'claim',amount:5000}]).K,13000);
  assert.equal(estimate(days(2),0,2000,365,8000,[{day:731,type:'claim',amount:5000}]).K,18000);
});

test('治療日序換算為一位小數的近似月數', () => {
  const label = vm.runInNewContext(functions + '\nrelativeDay');
  for (const [day, expected] of [[0,'期初'],[176,'第 176 天（約 5.8 個月）'],[217,'第 217 天（約 7.1 個月）'],[365,'第 365 天（約 12.0 個月）']]) {
    assert.equal(label(day), expected);
  }
});

// 80,000 − 30,000 − 10,000 leaves 40,000 before the extra expense.
for (const [extra, balance, reserve, settle] of [
  [0, 40000, 0, 0], [20000, 20000, 0, 0],
  [30000, 10000, 10000, 0], [60000, -20000, 40000, 20000],
]) {
  test('第 217 天額外支出 ' + extra + ' 元', () => {
    for (const [floor, needed] of [[20000, reserve], [0, settle]]) {
      const result = run(extra, floor);
      assert.equal(result.path[216].raw, balance);
      assert.equal(result.plan[0]?.d ?? null, needed ? 217 : null);
      assert.equal(result.paid, needed);
      assert.equal(result.path[223].raw, balance + 30000);
    }
  });
}
