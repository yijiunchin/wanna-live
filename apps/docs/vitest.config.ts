import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Astro 的虛擬模組只在 astro build 時存在；測試裡先指到空殼，再由 vi.mock 換掉
    alias: { 'astro:content': fileURLToPath(new URL('./test/stubs/astro-content.ts', import.meta.url)) },
  },
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,mjs,ts}', 'scripts/**/*.mjs'],
      exclude: ['**/*.test.*', '**/test-utils*/**', '**/test-utils.*', '**/test/**', '**/*.d.ts', '**/node_modules/**', '**/dist/**'],
      reporter: ['text-summary', 'json-summary', 'json'],
      reportsDirectory: 'coverage',
    },
  },
});
