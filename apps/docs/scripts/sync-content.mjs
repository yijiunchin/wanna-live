// 把 repo 根目錄 docs/ 的 Markdown 原稿同步進 Starlight content collection。
// 原稿是唯一真相；src/content/docs/{user,tech,en/user,en/tech} 是建置產物，已列入 .gitignore。
//
//   docs/user/<slug>.md        -> src/content/docs/user/<slug>.md        （繁體中文，根語系）
//   docs/user/en/<slug>.md     -> src/content/docs/en/user/<slug>.md     （English）
//   docs/tech/**/<slug>.md     -> src/content/docs/tech/**/<slug>.md
//   docs/tech/en/**/<slug>.md  -> src/content/docs/en/tech/**/<slug>.md
//
// AGENTS.md、CLAUDE.md（寫作規範）與 README.md 不會發布。
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, copyFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(here, '..');
const repoRoot = resolve(appRoot, '../..');
const srcDocs = join(repoRoot, 'docs');
const outDocs = join(appRoot, 'src/content/docs');

const EXCLUDE = new Set(['AGENTS.md', 'CLAUDE.md', 'README.md']);
const SECTIONS = ['user', 'tech'];

/** 列出目錄下所有 .md，回傳相對路徑。 */
function listMarkdown(dir, base = dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listMarkdown(full, base));
    else if (name.endsWith('.md') && !EXCLUDE.has(name)) out.push(relative(base, full));
  }
  return out;
}

export function sync() {
  let count = 0;
  for (const section of SECTIONS) {
    const zhOut = join(outDocs, section);
    const enOut = join(outDocs, 'en', section);
    rmSync(zhOut, { recursive: true, force: true });
    rmSync(enOut, { recursive: true, force: true });

    for (const rel of listMarkdown(join(srcDocs, section))) {
      const isEn = rel === 'en' || rel.startsWith(`en/`) || rel.startsWith(`en\\`);
      const target = isEn ? join(enOut, rel.slice(3)) : join(zhOut, rel);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(srcDocs, section, rel), target);
      count++;
    }
  }
  // 品牌 Logo（Starlight 需要 src/ 下的檔案路徑）
  mkdirSync(join(appRoot, 'src/assets'), { recursive: true });
  for (const logo of ['logo.svg', 'logo-mark.svg']) {
    copyFileSync(join(repoRoot, 'packages/brand', logo), join(appRoot, 'src/assets', logo));
  }
  mkdirSync(join(appRoot, 'public'), { recursive: true });
  copyFileSync(join(repoRoot, 'packages/brand/logo-mark.svg'), join(appRoot, 'public/favicon.svg'));
  // 文件內引用的圖片等資產
  const assets = join(srcDocs, 'assets');
  if (existsSync(assets)) cpSync(assets, join(appRoot, 'public/assets'), { recursive: true });
  return count;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const n = sync();
  console.log(`[sync-content] ${n} pages: docs/ -> apps/docs/src/content/docs`);
}
