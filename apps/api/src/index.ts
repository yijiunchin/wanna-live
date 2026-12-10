import { Hono } from 'hono';

export type Env = { DB: D1Database; UPLOADS: R2Bucket; AI: Ai; ASSETS: Fetcher };

const app = new Hono<{ Bindings: Env }>();
app.get('/api/health', (c) => c.json({ ok: true }));

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, _env: Env, _ctx: ExecutionContext) {},
} satisfies ExportedHandler<Env>;
