import { defineCollection } from 'astro:content';
import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';

// 頁面原稿在 repo 根目錄 docs/，由 scripts/sync-content.mjs 同步到 src/content/docs/。
export const collections = {
  docs: defineCollection({ loader: docsLoader(), schema: docsSchema() }),
};
