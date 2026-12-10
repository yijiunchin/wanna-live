// 把各 app 的建置結果組成 Worker 要提供的單一靜態目錄。
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
const out = 'dist/public';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync('apps/site/dist', out, { recursive: true });
if (existsSync('apps/docs/dist')) cpSync('apps/docs/dist', `${out}/docs`, { recursive: true });
console.log('assembled ->', out);
