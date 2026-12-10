// 跑每個 workspace 的測試覆蓋率，合併成全專案的數字。
// 用法：node scripts/coverage.mjs [--min 85]
// 各套件的報告在 <package>/coverage/coverage-summary.json；這裡把行數、敘述、函式、分支加總後再算百分比。
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const pkgs = ['apps/api', 'apps/site', 'apps/docs', 'packages/finance', 'packages/care'];
const args = process.argv.slice(2);
const minAt = args.indexOf('--min');
const min = minAt >= 0 ? Number(args[minAt + 1]) : null;

const keys = ['lines', 'statements', 'functions', 'branches'];
const total = Object.fromEntries(keys.map((k) => [k, { covered: 0, total: 0 }]));
const rows = [];
for (const p of pkgs) {
  const dir = join(root, p);
  execSync('pnpm run coverage', { cwd: dir, stdio: process.env.CI ? 'inherit' : 'ignore' });
  const f = join(dir, 'coverage/coverage-summary.json');
  if (!existsSync(f)) throw new Error(`${p} 沒有產生 coverage-summary.json`);
  const t = JSON.parse(readFileSync(f, 'utf8')).total;
  for (const k of keys) {
    total[k].covered += t[k].covered;
    total[k].total += t[k].total;
  }
  rows.push([p, ...keys.map((k) => `${t[k].pct.toFixed(1)}%`), `${t.lines.covered}/${t.lines.total}`]);
}
const pct = (k) => (total[k].total ? (total[k].covered / total[k].total) * 100 : 100);
rows.push(['全專案', ...keys.map((k) => `${pct(k).toFixed(1)}%`), `${total.lines.covered}/${total.lines.total}`]);
console.table(rows.map(([pkg, lines, statements, functions, branches, n]) => ({ pkg, lines, statements, functions, branches, '覆蓋行數': n })));
if (min !== null && pct('lines') < min) {
  console.error(`全專案行覆蓋率 ${pct('lines').toFixed(1)}% 低於門檻 ${min}%`);
  process.exit(1);
}
