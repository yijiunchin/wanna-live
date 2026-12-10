import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { and, desc, eq } from 'drizzle-orm';
import * as s from '../db/schema';
import { AI_NAME, AI_TAG_EN, AI_TAG_ZH, buildSystemPrompt, type ChatMode } from '../ai/prompt';
import { cleanModel, listModels, parseProvider, ProviderError, streamChat, type ChatMsg } from '../ai/providers';
import type { AppEnv } from '../env';
import { patientPrefs } from '../lib/circle-data';
import { newId } from '../lib/crypto';
import { badRequest, forbidden, notFound, readJson } from '../lib/http';
import { detectRedFlags, redFlagPreamble } from '../lib/redflags';
import { actorKey, isDemoUser, limit, MINUTE } from '../lib/ratelimit';
import { isRole, parseScopes } from '../lib/scopes';
import { db, requireUser } from '../lib/session';
import { taipeiDate } from '../lib/time';

export const ai = new Hono<AppEnv>();
ai.use('*', requireUser);

const MAX_MSGS = 20;
const MAX_CHARS = 4000;

const FALLBACK_ZH = `抱歉，${AI_NAME}現在暫時連不上。你可以先查看今天的用藥時間表與飲食建議，或直接聯絡你的個管師。如果有發燒、呼吸急促、出血等狀況，請立刻就醫或打電話給病房。`;
const FALLBACK_EN = `Sorry, ${AI_NAME} is unavailable right now. Check today's schedule and meal plan, or contact your case manager. If you have fever, trouble breathing or bleeding, go to the ER or call the ward now.`;

ai.post('/chat', async (c) => {
  const user = c.get('user');
  const b = await readJson(c);
  const circleId = typeof b.circleId === 'string' ? b.circleId : '';
  const mode: ChatMode = b.mode === 'assist-manager' ? 'assist-manager' : 'patient';
  if (!Array.isArray(b.messages) || b.messages.length === 0) throw badRequest('messages 不可為空');
  const history: ChatMsg[] = b.messages.slice(-MAX_MSGS).map((m: unknown) => {
    const o = (m ?? {}) as Record<string, unknown>;
    if ((o.role !== 'user' && o.role !== 'assistant') || typeof o.content !== 'string' || o.content.length === 0) throw badRequest('messages 格式為 [{role:user|assistant, content}]');
    return { role: o.role, content: o.content.slice(0, MAX_CHARS) };
  });
  const lastUser = [...history].reverse().find((m) => m.role === 'user');
  if (!lastUser) throw badRequest('需要至少一則使用者訊息');

  const d = db(c);
  const [mem] = await d
    .select({ m: s.circleMembers, patientUserId: s.circles.patientUserId })
    .from(s.circleMembers)
    .innerJoin(s.circles, eq(s.circles.id, s.circleMembers.circleId))
    .where(and(eq(s.circleMembers.circleId, circleId), eq(s.circleMembers.userId, user.id)))
    .limit(1);
  if (!mem || !isRole(mem.m.role)) throw notFound('找不到這個照護圈');
  const role = mem.m.role;
  if (mode === 'assist-manager' && role !== 'case_manager') throw forbidden('assist-manager 模式只給個管師使用');
  // Workers AI 的用量算在我們帳上：每人（示範帳號以 IP 計）10 分鐘 20 則。
  await limit(d, `${actorKey(c, user)}:ai`, 20, 10 * MINUTE);
  // 示範帳號是所有訪客共用的，不保存對話，避免下一位訪客讀到。
  const keep = !isDemoUser(user);
  const scopes = parseScopes(mem.m.scopes);
  const prefs = await patientPrefs(d, mem.patientUserId);
  const locale = (c.req.header('Accept-Language') ?? '').startsWith('en') || user.locale === 'en' ? 'en' : 'zh-TW';
  const [patient] = await d.select({ displayName: s.users.displayName }).from(s.users).where(eq(s.users.id, mem.patientUserId)).limit(1);

  const hits = detectRedFlags(lastUser.content);
  const system = buildSystemPrompt({
    mode,
    role,
    scopes,
    locale,
    patientName: (patient?.displayName ?? '病人').replace(/（示範）$/, ''),
    prefs,
    today: taipeiDate(),
    timeline: scopes.includes('timeline') ? await d.select().from(s.timelineEvents).where(eq(s.timelineEvents.circleId, circleId)).orderBy(s.timelineEvents.date) : undefined,
    meds: scopes.includes('meds') ? await d.select().from(s.medications).where(eq(s.medications.circleId, circleId)) : undefined,
    labs: scopes.includes('labs') ? await d.select().from(s.labs).where(eq(s.labs.circleId, circleId)).orderBy(s.labs.date) : undefined,
    symptoms: scopes.includes('allergy') ? (await d.select().from(s.symptomLogs).where(eq(s.symptomLogs.circleId, circleId)).orderBy(desc(s.symptomLogs.loggedAt)).limit(20)).reverse() : undefined,
    redFlagHits: hits,
  });

  const provider = parseProvider(c.req.header('X-WL-Provider'));
  const key = c.req.header('X-WL-Key') || undefined;
  const modelOverride = cleanModel(c.req.header('X-WL-Model'));
  const tag = locale === 'en' ? AI_TAG_EN : AI_TAG_ZH;
  const preamble = redFlagPreamble(hits, locale);

  const userMsgId = newId();
  if (keep) await d.insert(s.aiMessages).values({ id: userMsgId, circleId, userId: user.id, role: 'user', content: lastUser.content, provider, createdAt: new Date().toISOString() });

  return streamSSE(c, async (stream) => {
    let text = '';
    let model = '';
    let fallback = false;
    await stream.writeSSE({ event: 'meta', data: JSON.stringify({ name: AI_NAME, provider, mode, redFlags: hits.map((h) => ({ level: h.level, zh: h.zh, en: h.en })) }) });
    if (preamble) {
      text += preamble;
      await stream.writeSSE({ event: 'delta', data: JSON.stringify({ text: preamble }) });
    }
    try {
      const r = await streamChat({ provider, messages: [{ role: 'system', content: system }, ...history], key, model: modelOverride, ai: c.env.AI, workersModel: c.env.WL_AI_MODEL });
      model = r.model;
      let got = false;
      for await (const t of r.stream) {
        got = true;
        text += t;
        await stream.writeSSE({ event: 'delta', data: JSON.stringify({ text: t }) });
      }
      if (!got) throw new Error('empty response');
    } catch (e) {
      fallback = true;
      console.error('ai provider failed', provider, e instanceof Error ? e.message.slice(0, 200) : 'unknown');
      // 只回報供應商的狀態碼（ProviderError 訊息不含金鑰），方便使用者知道是金鑰還是模型的問題。
      const why = e instanceof ProviderError ? (locale === 'en' ? `\n\n(Reason: ${e.message.replace('回應', 'returned')}. Check the API key and model in Settings.)` : `\n\n（原因：${e.message}。請到設定檢查 API 金鑰與模型。）`) : '';
      const fb = (locale === 'en' ? FALLBACK_EN : FALLBACK_ZH) + why;
      text += fb;
      await stream.writeSSE({ event: 'delta', data: JSON.stringify({ text: fb }) });
    }
    // 保證每則回覆都有 AI 標示。
    if (!text.includes(tag.replace(/[（）()]/g, '').slice(0, 6))) {
      const t = `\n\n${tag}`;
      text += t;
      await stream.writeSSE({ event: 'delta', data: JSON.stringify({ text: t }) });
    }
    const id = newId();
    try {
      if (keep) await d.insert(s.aiMessages).values({ id, circleId, userId: user.id, role: 'assistant', content: text, provider: fallback ? `${provider}:fallback` : `${provider}:${model}`, createdAt: new Date().toISOString() });
    } catch {
      /* 存檔失敗不影響回覆 */
    }
    await stream.writeSSE({ event: 'done', data: JSON.stringify({ id, aiGenerated: true, tag, fallback, model }) });
  });
});

/** 用使用者的金鑰列出可選模型，也當作「測試連線」。金鑰只放在這次請求的 header。 */
ai.get('/models', async (c) => {
  await limit(db(c), `${actorKey(c, c.get('user'))}:models`, 30, 10 * MINUTE);
  const provider = parseProvider(c.req.query('provider') ?? c.req.header('X-WL-Provider'));
  const key = c.req.header('X-WL-Key') || undefined;
  try {
    return c.json({ provider, models: await listModels(provider, key) });
  } catch (e) {
    const status = e instanceof ProviderError ? e.status : 502;
    const message = e instanceof ProviderError ? e.message : 'provider unreachable';
    return c.json({ error: { code: 'provider', status, message } }, 502);
  }
});

/** 對話紀錄（只看自己在該圈子的）。 */
ai.get('/history', async (c) => {
  if (isDemoUser(c.get('user'))) return c.json({ messages: [] });
  const circleId = c.req.query('circleId') ?? '';
  const rows = await db(c)
    .select()
    .from(s.aiMessages)
    .where(and(eq(s.aiMessages.circleId, circleId), eq(s.aiMessages.userId, c.get('user').id)))
    .orderBy(desc(s.aiMessages.createdAt))
    .limit(50);
  return c.json({ messages: rows.reverse() });
});
