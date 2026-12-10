import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { sync } from '../scripts/sync-content.mjs';

const appRoot = fileURLToPath(new URL('..', import.meta.url));
const repoRoot = join(appRoot, '../..');
const out = join(appRoot, 'src/content/docs');

function md(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? md(full) : name.endsWith('.md') ? [full] : [];
  });
}

describe('sync-content', () => {
  const count = sync();

  it('copies every published page and skips the writing guides', () => {
    const sources = ['user', 'tech'].flatMap((s) => md(join(repoRoot, 'docs', s)));
    const published = sources.filter((f) => !/(AGENTS|CLAUDE|README)\.md$/.test(f));
    expect(count).toBe(published.length);
    const copied = md(out).map((f) => relative(out, f));
    expect(copied.some((f) => /AGENTS\.md|CLAUDE\.md/.test(f))).toBe(false);
  });

  it('moves English pages under the en locale', () => {
    expect(existsSync(join(out, 'en/user/quick-start.md'))).toBe(true);
    expect(existsSync(join(out, 'user/en'))).toBe(false);
    expect(readFileSync(join(out, 'user/quick-start.md'), 'utf8')).toBe(
      readFileSync(join(repoRoot, 'docs/user/quick-start.md'), 'utf8'),
    );
  });

  it('copies the brand logos and favicon', () => {
    for (const f of ['src/assets/logo.svg', 'src/assets/logo-mark.svg', 'public/favicon.svg']) {
      expect(existsSync(join(appRoot, f))).toBe(true);
    }
  });
});
