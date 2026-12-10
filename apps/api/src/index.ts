import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv, Env } from './env';
import { ApiError, err } from './lib/http';
import { runCron } from './cron';
import { auth } from './routes/auth';
import { demo } from './routes/demo';
import { circles, invites, medicationsRoute } from './routes/circles';
import { me } from './routes/me';
import { finance } from './routes/finance';
import { ai } from './routes/ai';

export type { Env };

const app = new Hono<AppEnv>();

// 安全標頭：API 只回 JSON / SSE，不需要載入任何資源。
app.use('/api/*', async (c, next) => {
  await next();
  const h = c.res.headers;
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'DENY');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  h.set('Cross-Origin-Resource-Policy', 'same-origin');
  h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if (!h.has('Cache-Control')) h.set('Cache-Control', 'no-store');
});

// 簡單的 CSRF 防護：會改資料的請求必須是 JSON（跨站表單無法送 application/json 而不觸發 preflight）。
app.use('/api/*', async (c, next) => {
  const m = c.req.method;
  if (m === 'POST' || m === 'PUT' || m === 'PATCH' || m === 'DELETE') {
    const ct = c.req.header('Content-Type') ?? '';
    const len = c.req.header('Content-Length');
    const hasBody = (len !== undefined && len !== '0') || c.req.header('Transfer-Encoding') !== undefined;
    const isUpload = /^\/api\/circles\/[^/]+\/uploads$/.test(new URL(c.req.url).pathname) && ct.toLowerCase().startsWith('image/');
    if (hasBody && !isUpload && !ct.toLowerCase().startsWith('application/json')) return err(c, 415, 'unsupported_media_type', '請用 application/json');
    const origin = c.req.header('Origin');
    if (origin && origin !== new URL(c.req.url).origin) return err(c, 403, 'bad_origin', '不允許的來源');
  }
  await next();
});

// 請求大小上限：照片上傳 5 MB（路由內另有檢查），其他 JSON 256 KB。
const tooLarge = () => new ApiError(413, 'too_large', '請求內容太大');
const uploadLimit = bodyLimit({ maxSize: 5 * 1024 * 1024, onError: () => { throw tooLarge(); } });
const jsonLimit = bodyLimit({ maxSize: 256 * 1024, onError: () => { throw tooLarge(); } });
app.use('/api/*', (c, next) => (/^\/api\/circles\/[^/]+\/uploads$/.test(c.req.path) ? uploadLimit(c, next) : jsonLimit(c, next)));

app.get('/api/health', (c) => c.json({ ok: true, service: 'wannalive-api' }));
app.route('/api/auth', auth);
app.route('/api/demo', demo);
app.route('/api/circles', circles);
app.route('/api/invites', invites);
app.route('/api/medications', medicationsRoute);
app.route('/api/me', me);
app.route('/api/finance', finance);
app.route('/api/ai', ai);

app.all('/api/*', (c) => err(c, 404, 'not_found', '找不到這個 API'));
// 非 /api 的請求交給 static assets（正常情況 run_worker_first 只把 /api/* 送進來）。
app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

app.onError((e, c) => {
  if (e instanceof ApiError) return err(c, e.status, e.code, e.message);
  if (e instanceof HTTPException) return err(c, e.status as 400, 'http_error', e.message || 'Request failed');
  console.error('unhandled', e instanceof Error ? e.message : String(e));
  return err(c, 500, 'internal', '伺服器發生錯誤，請稍後再試');
});

export default {
  fetch: app.fetch,
  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runCron(env, new Date(event.scheduledTime)));
  },
} satisfies ExportedHandler<Env>;
