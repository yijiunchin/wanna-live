import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const model = html.match(/function simulate\([\s\S]*?return \{K,plan,paid,path\}\}/);
assert.ok(model, '找不到展示版模型');
const simulate = runInNewContext('(' + model[0] + ')');
const days = Array.from({length:365}, () => []);
days[0] = [['medical',100]];
days[1] = [['claim',-50]];
days[2] = [['family',40],['family',40]];
for (const [funds, expected] of [[149,1],[150,0],[151,0],[10,140]]) {
  const result = simulate(days, funds, 20, {});
  assert.equal(result.K, 150);
  assert.equal(result.paid, expected);
  assert.ok(result.path.every(day => day.funded >= 20));
}
assert.equal(simulate(days,149,20,{}).plan[0].d,3);
assert.equal(simulate(days,10,20,{}).plan[0].d,0);
assert.equal(simulate(days,150,20,{family:false}).K,120);
console.log('首年準備金回歸測試通過');
