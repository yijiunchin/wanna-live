import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  site: 'https://wannalive.yijiun.com',
  integrations: [react()],
  i18n: { defaultLocale: 'zh-TW', locales: ['zh-TW', 'en'], routing: { prefixDefaultLocale: false } },
  vite: { ssr: { noExternal: ['@wannalive/brand'] } },
});
