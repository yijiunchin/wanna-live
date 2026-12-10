#!/usr/bin/env node
// PostToolUse hook（Edit|Write）：編輯 .md 後自動排版。
// - 從 stdin 讀 hook JSON，取 tool_input.file_path。
// - 只處理 .md；有安裝 autocorrect / markdownlint-cli2 才執行，沒有就安靜跳過。
// - 任何錯誤都吞掉並以 0 結束，絕不阻擋 Claude 的工作。
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const has = (bin) => spawnSync('sh', ['-c', `command -v ${bin}`], { stdio: 'ignore' }).status === 0;

async function main() {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  const input = JSON.parse(raw || '{}');
  const file = input?.tool_input?.file_path ?? input?.tool_response?.filePath;
  if (typeof file !== 'string' || !file.endsWith('.md') || !existsSync(file)) return;

  const opts = { stdio: 'ignore', timeout: 20_000, cwd: input.cwd || process.cwd() };
  if (has('autocorrect')) spawnSync('autocorrect', ['--fix', file], opts);
  if (has('markdownlint-cli2')) spawnSync('markdownlint-cli2', ['--fix', file], opts);
}

main()
  .catch(() => {})
  .finally(() => process.exit(0));
