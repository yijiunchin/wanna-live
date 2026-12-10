// @ts-check
import { defineConfig, passthroughImageService } from 'astro/config';
import starlight from '@astrojs/starlight';
import { unified } from '@astrojs/markdown-remark';
import remarkGlossary from './src/plugins/remark-glossary.mjs';
import remarkMermaid from './src/plugins/remark-mermaid.mjs';
import { sync } from './scripts/sync-content.mjs';

// 每次 dev / build 啟動時，先把 repo 根目錄 docs/ 的原稿同步進 content collection。
sync();

export default defineConfig({
  site: 'https://wannalive.yijiun.com',
  base: '/docs',
  trailingSlash: 'always',
  // 文件只用 SVG，不需要 sharp 做影像最佳化。
  image: { service: passthroughImageService() },
  markdown: {
    processor: unified({ remarkPlugins: [remarkMermaid, remarkGlossary] }),
  },
  vite: { ssr: { noExternal: ['@wannalive/brand'] } },
  integrations: [
    starlight({
      title: { 'zh-TW': 'WannaLive 文件', en: 'WannaLive Docs' },
      description: 'WannaLive：口袋裡的 AI 個案管理師，加上陪你走過治療的照護圈。',
      logo: { src: './src/assets/logo-mark.svg', alt: 'WannaLive' },
      defaultLocale: 'root',
      locales: {
        root: { label: '繁體中文', lang: 'zh-TW' },
        en: { label: 'English', lang: 'en' },
      },
      social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/yijiunchin/wanna-live' }],
      customCss: ['@wannalive/brand/tokens.css', './src/styles/brand.css'],
      components: { Head: './src/components/Head.astro', ThemeSelect: './src/components/ThemeSelect.astro', SocialIcons: './src/components/SocialIcons.astro' },
      sidebar: [
        {
          label: '使用者指南',
          translations: { en: 'User guide' },
          items: [{ autogenerate: { directory: 'user' } }],
        },
        {
          label: '技術文件',
          translations: { en: 'Technical docs' },
          items: [{ autogenerate: { directory: 'tech' } }],
        },
      ],
      lastUpdated: false,
    }),
  ],
});
