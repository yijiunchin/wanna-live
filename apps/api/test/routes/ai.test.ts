import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AI_TAG_EN, AI_TAG_ZH } from '../../src/ai/prompt';
import { DEFAULT_WORKERS_MODEL } from '../../src/ai/providers';
import { DEMO_CIRCLE_ID } from '../../src/demo/seed';
import { defaultScopes } from '../../src/lib/scopes';
import { Client, makeEnv, parseSse, type SseEvent, sseStream, signUp, type TestEnv } from '../helpers/app';

let t: TestEnv;
let patient: Client;

const demoLogin = async (role: string) => {
  const c = new Client(t);
  const r = await c.post('/api/demo/login', { role });
  if (r.status !== 200) throw new Error(r.text);
  return c;
};

const ask = (c: Client, content: string, opts: { headers?: Record<string, string>; mode?: string; circleId?: string } = {}) =>
  c.req('POST', '/api/ai/chat', { json: { circleId: opts.circleId ?? DEMO_CIRCLE_ID, mode: opts.mode, messages: [{ role: 'user', content }] }, headers: opts.headers });

const deltas = (events: SseEvent[]) => events.filter((e) => e.event === 'delta').map((e) => e.data.text as string);
const fullText = (events: SseEvent[]) => deltas(events).join('');
const systemPrompt = () => t.ai.calls.at(-1)!.input.messages[0]!.content;

/** 假的上游 fetch：記錄請求並回傳 SSE。 */
function stubFetch(handler: (url: string, init: RequestInit) => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init: init ?? {} });
    return handler(url, init ?? {});
  });
  vi.stubGlobal('fetch', fn);
  return calls;
}
const sseResponse = (datas: string[], done = true) => new Response(sseStream(datas, done), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });

/**
 * 一般帳號，以病人角色加進示範圈子：系統提示用的是小盧的資料，
 * 對話也會照一般帳號的規則存下來（示範帳號不存，見最後的測試）。
 */
async function realPatientInDemoCircle() {
  await demoLogin('patient');
  const u = await signUp(t, 'patient', '真人病人');
  t.db.execute(
    "INSERT INTO circle_members (circle_id, user_id, role, scopes, relation, invited_at) VALUES (?, ?, 'patient', ?, '本人', '2026-01-01T00:00:00Z')",
    DEMO_CIRCLE_ID,
    u.user.id,
    JSON.stringify(defaultScopes('patient')),
  );
  return u.client;
}

beforeEach(async () => {
  t = makeEnv();
  patient = await realPatientInDemoCircle();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('POST /api/ai/chat：驗證', () => {
  it('未登入 → 401', async () => {
    expect((await ask(new Client(t), 'hi')).status).toBe(401);
  });

  it.each([
    [{ circleId: DEMO_CIRCLE_ID, messages: [] }, 'messages 不可為空'],
    [{ circleId: DEMO_CIRCLE_ID }, 'messages 不可為空'],
    [{ circleId: DEMO_CIRCLE_ID, messages: [{ role: 'system', content: 'x' }] }, 'messages 格式為 [{role:user|assistant, content}]'],
    [{ circleId: DEMO_CIRCLE_ID, messages: [null] }, 'messages 格式為 [{role:user|assistant, content}]'],
    [{ circleId: DEMO_CIRCLE_ID, messages: [{ role: 'user', content: '' }] }, 'messages 格式為 [{role:user|assistant, content}]'],
    [{ circleId: DEMO_CIRCLE_ID, messages: [{ role: 'assistant', content: 'hi' }] }, '需要至少一則使用者訊息'],
  ])('%j → 400', async (json, message) => {
    const r = await patient.post('/api/ai/chat', json);
    expect(r.status).toBe(400);
    expect(r.body.error.message).toBe(message);
  });

  it('不是圈子成員 → 404；非個管師用 assist-manager → 403', async () => {
    const other = await signUp(t, 'patient');
    expect((await ask(other.client, 'hi')).status).toBe(404);
    expect((await ask(patient, 'hi', { circleId: 123 as unknown as string })).status).toBe(404);
    const r = await ask(patient, 'hi', { mode: 'assist-manager' });
    expect(r.status).toBe(403);
    expect(r.body.error.message).toBe('assist-manager 模式只給個管師使用');
    expect(t.db.query('SELECT * FROM ai_messages')).toHaveLength(0);
  });
});

describe('POST /api/ai/chat：Workers AI', () => {
  it('串流 meta → delta → AI 標示 → done，並存下雙方訊息', async () => {
    const r = await ask(patient, '今天要吃什麼？');
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toContain('text/event-stream');
    const ev = parseSse(r.text);
    expect(ev.map((e) => e.event)).toEqual(['meta', 'delta', 'delta', 'delta', 'done']);
    expect(ev[0]!.data).toEqual({ name: 'WannaLive 個管師', provider: 'workers-ai', mode: 'patient', redFlags: [] });
    expect(deltas(ev)).toEqual(['你好，', '我在。', `\n\n${AI_TAG_ZH}`]);
    expect(ev.at(-1)!.data).toEqual({ id: expect.any(String), aiGenerated: true, tag: AI_TAG_ZH, fallback: false, model: DEFAULT_WORKERS_MODEL });

    expect(t.ai.calls[0]!.model).toBe(DEFAULT_WORKERS_MODEL);
    expect(t.ai.calls[0]!.input).toMatchObject({ stream: true, max_tokens: 900 });
    const rows = t.db.query<{ role: string; content: string; provider: string }>('SELECT role, content, provider FROM ai_messages ORDER BY role DESC');
    expect(rows).toEqual([
      { role: 'user', content: '今天要吃什麼？', provider: 'workers-ai' },
      { role: 'assistant', content: `你好，我在。\n\n${AI_TAG_ZH}`, provider: `workers-ai:${DEFAULT_WORKERS_MODEL}` },
    ]);
  });

  it('系統提示依病人資料與偏好組成，不含看不到的資料', async () => {
    await ask(patient, 'hi');
    const sys = systemPrompt();
    expect(sys).toContain('病人：小盧（化名）');
    expect(sys).toContain('語氣偏好：語氣溫和');
    expect(sys).toContain('病程時間軸：');
    expect(sys).toContain('目前用藥：');
    expect(sys).toContain('血球數值');
    expect(sys).toContain('飲食偏好：喜歡 粥、豆腐；不喜歡 苦瓜');
    expect(sys).toContain('症狀／過敏紀錄：');
    expect(sys).toContain('提問者的角色：patient');

    const friend = await demoLogin('friend');
    await ask(friend, 'hi');
    const fs = systemPrompt();
    expect(fs).not.toContain('目前用藥：');
    expect(fs).not.toContain('血球數值');
    expect(fs).not.toContain('病程時間軸：');
  });

  it('只保留最近 20 則訊息並截斷到 4000 字', async () => {
    const messages = Array.from({ length: 25 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `m${i}${i === 24 ? 'x'.repeat(5000) : ''}` }));
    await patient.post('/api/ai/chat', { circleId: DEMO_CIRCLE_ID, messages });
    const sent = t.ai.calls[0]!.input.messages;
    expect(sent).toHaveLength(21);
    expect(sent[1]!.content).toBe('m5');
    expect(sent.at(-1)!.content).toHaveLength(4000);
  });

  it('回覆已含 AI 標示時不重複加；X-WL-Model 只接受白名單，否則用 WL_AI_MODEL', async () => {
    t.ai.chunks = [`好的。${AI_TAG_ZH}`];
    const ev = parseSse((await ask(patient, 'hi', { headers: { 'X-WL-Model': '@cf/meta/llama-4-scout-17b-16e-instruct' } })).text);
    expect(deltas(ev)).toEqual([`好的。${AI_TAG_ZH}`]);
    expect(t.ai.calls[0]!.model).toBe('@cf/meta/llama-4-scout-17b-16e-instruct');

    t.env.WL_AI_MODEL = '@cf/custom/model';
    await ask(patient, 'hi', { headers: { 'X-WL-Model': '@cf/expensive/model' } });
    expect(t.ai.calls[1]!.model).toBe('@cf/custom/model');
  });

  it('紅旗症狀：meta 帶出紅旗、第一段是就醫提醒、系統提示也提醒模型', async () => {
    const ev = parseSse((await ask(patient, '我今天燒到 38.5 度，還有點喘不過氣')).text);
    expect(ev[0]!.data.redFlags).toEqual([
      expect.objectContaining({ level: 'er' }),
      expect.objectContaining({ level: 'er' }),
    ]);
    expect(deltas(ev)[0]).toMatch(/^⚠️ 你提到「.+」。請立刻到急診或打電話給病房/);
    expect(systemPrompt()).toContain('系統偵測到使用者訊息可能有紅旗症狀');
    expect(t.db.query<{ content: string }>("SELECT content FROM ai_messages WHERE role = 'assistant'")[0]!.content).toMatch(/^⚠️/);
  });

  it('英文介面：英文就醫提醒、英文標示', async () => {
    const ev = parseSse((await ask(patient, 'I have a fever', { headers: { 'Accept-Language': 'en-US' } })).text);
    expect(deltas(ev)[0]).toMatch(/^⚠️ You mentioned fever.*emergency room/);
    expect(ev.at(-1)!.data.tag).toBe(AI_TAG_EN);
    expect(fullText(ev).endsWith(AI_TAG_EN)).toBe(true);
    expect(systemPrompt()).toContain('Answer in English.');
  });

  it('模型失敗或回空：改送備援訊息並標記 fallback', async () => {
    t.ai.error = new Error('upstream down');
    let ev = parseSse((await ask(patient, 'hi')).text);
    expect(fullText(ev)).toContain('現在暫時連不上');
    expect(fullText(ev)).not.toContain('原因');
    expect(ev.at(-1)!.data).toMatchObject({ fallback: true, model: '' });

    t.ai.error = null;
    t.ai.chunks = [];
    ev = parseSse((await ask(patient, 'hi')).text);
    expect(ev.at(-1)!.data.fallback).toBe(true);
    expect(t.db.query<{ provider: string }>("SELECT provider FROM ai_messages WHERE role = 'assistant'").map((r) => r.provider)).toEqual(['workers-ai:fallback', 'workers-ai:fallback']);
  });

  it('Workers AI 未綁定：備援訊息附上原因', async () => {
    t.env.AI = undefined as unknown as Ai;
    const ev = parseSse((await ask(patient, 'hi')).text);
    expect(fullText(ev)).toContain('（原因：Workers AI 未綁定。請到設定檢查 API 金鑰與模型。）');
  });

  it('存回覆失敗不影響串流', async () => {
    const realPrepare = t.db.prepare.bind(t.db);
    let inserts = 0;
    t.db.prepare = (sql: string) => {
      if (sql.startsWith('insert into "ai_messages"') && ++inserts === 2) throw new Error('disk full');
      return realPrepare(sql);
    };
    const ev = parseSse((await ask(patient, 'hi')).text);
    expect(ev.at(-1)!.event).toBe('done');
    expect(t.db.query('SELECT * FROM ai_messages')).toHaveLength(1);
  });

  it('個管師的 assist-manager 模式', async () => {
    const cm = await demoLogin('case_manager');
    const ev = parseSse((await ask(cm, '幫我整理近況', { mode: 'assist-manager' })).text);
    expect(ev[0]!.data.mode).toBe('assist-manager');
    expect(systemPrompt()).toContain('【模式：協助真人個管師】');
  });
});

describe('POST /api/ai/chat：自備金鑰的外部供應商', () => {
  const headers = (provider: string, extra: Record<string, string> = {}) => ({ 'X-WL-Provider': provider, 'X-WL-Key': 'sk-test-key', ...extra });

  it('openai：送到 chat/completions，帶 Bearer 金鑰，金鑰不寫入 DB', async () => {
    const calls = stubFetch(() => sseResponse([JSON.stringify({ choices: [{ delta: { content: 'Hello' } }] }), 'not json', JSON.stringify({ choices: [{ delta: {} }] })]));
    const ev = parseSse((await ask(patient, 'hi', { headers: headers('openai', { 'X-WL-Model': 'gpt-x' }) })).text);
    expect(calls[0]!.url).toBe('https://api.openai.com/v1/chat/completions');
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test-key');
    expect(JSON.parse(calls[0]!.init.body as string)).toMatchObject({ model: 'gpt-x', stream: true, max_tokens: 900 });
    expect(deltas(ev)[0]).toBe('Hello');
    expect(ev.at(-1)!.data).toMatchObject({ model: 'gpt-x', fallback: false });
    const all = JSON.stringify(t.db.query('SELECT * FROM ai_messages'));
    expect(all).not.toContain('sk-test-key');
    expect(all).toContain('openai:gpt-x');
  });

  it('openrouter：帶 Referer 與 X-Title，預設免費模型', async () => {
    const calls = stubFetch(() => sseResponse([JSON.stringify({ choices: [{ delta: { content: 'OR' } }] })]));
    await ask(patient, 'hi', { headers: headers('OpenRouter') });
    const h = calls[0]!.init.headers as Record<string, string>;
    expect(calls[0]!.url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(h['HTTP-Referer']).toBe('https://wannalive.yijiun.com');
    expect(h['X-Title']).toBe('WannaLive');
    expect(JSON.parse(calls[0]!.init.body as string).model).toBe('meta-llama/llama-3.3-70b-instruct:free');
  });

  it('anthropic：system 另外放，只取 content_block_delta', async () => {
    const calls = stubFetch(() =>
      sseResponse([JSON.stringify({ type: 'message_start' }), JSON.stringify({ type: 'content_block_delta', delta: { text: 'Hi from Claude' } })], false),
    );
    const ev = parseSse((await ask(patient, 'hi', { headers: headers('anthropic') })).text);
    expect(calls[0]!.url).toBe('https://api.anthropic.com/v1/messages');
    const h = calls[0]!.init.headers as Record<string, string>;
    expect(h['x-api-key']).toBe('sk-test-key');
    const body = JSON.parse(calls[0]!.init.body as string);
    expect(body.system).toContain('WannaLive 個管師');
    expect(body.messages).toEqual([{ role: 'user', content: 'hi' }]);
    expect(deltas(ev)[0]).toBe('Hi from Claude');
  });

  it('gemini：assistant 轉成 model，最後一行沒有換行也能讀到', async () => {
    const enc = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(ctrl) {
        ctrl.enqueue(enc.encode(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Gem' }, {}] } }] })}\r\n`));
        ctrl.enqueue(enc.encode(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ini' }] } }] })}`));
        ctrl.close();
      },
    });
    const calls = stubFetch(() => new Response(body));
    const r = await patient.post(
      '/api/ai/chat',
      { circleId: DEMO_CIRCLE_ID, messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: 'c' }] },
      { headers: headers('gemini') },
    );
    const ev = parseSse(r.text);
    expect(calls[0]!.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse');
    const sent = JSON.parse(calls[0]!.init.body as string);
    expect(sent.contents.map((x: { role: string }) => x.role)).toEqual(['user', 'model', 'user']);
    expect(sent.systemInstruction.parts[0].text).toContain('WannaLive 個管師');
    expect(deltas(ev).slice(0, 2)).toEqual(['Gem', 'ini']);
  });

  it('沒帶金鑰或上游回錯：備援訊息只附狀態碼，不含金鑰', async () => {
    let ev = parseSse((await ask(patient, 'hi', { headers: { 'X-WL-Provider': 'openai' } })).text);
    expect(fullText(ev)).toContain('（原因：使用外部供應商需要 X-WL-Key。');

    stubFetch(() => new Response('{"error":"invalid key sk-test-key"}', { status: 401 }));
    ev = parseSse((await ask(patient, 'hi', { headers: headers('openai') })).text);
    expect(fullText(ev)).toContain('（原因：openai 回應 401。');
    expect(fullText(ev)).not.toContain('sk-test-key');

    ev = parseSse((await ask(patient, 'hi', { headers: headers('anthropic', { 'Accept-Language': 'en' }) })).text);
    expect(fullText(ev)).toContain("Sorry, WannaLive 個管師 is unavailable right now.");
    expect(fullText(ev)).toContain('(Reason: anthropic returned 401. Check the API key and model in Settings.)');
  });
});

describe('GET /api/ai/models', () => {
  it('workers-ai 回白名單（預設）', async () => {
    const r = await patient.get('/api/ai/models');
    expect(r.status).toBe(200);
    expect(r.body.provider).toBe('workers-ai');
    expect(r.body.models.map((m: { id: string }) => m.id)).toContain(DEFAULT_WORKERS_MODEL);
  });

  it('openrouter：免費模型排前面，可不帶金鑰', async () => {
    const calls = stubFetch(() => Response.json({ data: [{ id: 'a/paid', name: 'Paid' }, { id: 'b/free:free', name: 'Free' }] }));
    const r = await patient.get('/api/ai/models?provider=openrouter');
    expect(r.body.models).toEqual([{ id: 'b/free:free', name: 'Free' }, { id: 'a/paid', name: 'Paid' }]);
    expect(calls[0]!.init.headers).toEqual({});
    stubFetch(() => Response.json({}));
    expect((await patient.get('/api/ai/models', { headers: { 'X-WL-Provider': 'openrouter', 'X-WL-Key': 'k' } })).body.models).toEqual([]);
  });

  it('openai：只留聊天模型並倒序', async () => {
    stubFetch(() => Response.json({ data: [{ id: 'gpt-4o' }, { id: 'text-embedding-3' }, { id: 'o3-mini' }, { id: 'gpt-4o-mini-tts' }, { id: 'dall-e-3' }, { id: 'gpt-4.1' }] }));
    const r = await patient.get('/api/ai/models?provider=openai', { headers: { 'X-WL-Key': 'k' } });
    expect(r.body.models).toEqual([{ id: 'o3-mini' }, { id: 'gpt-4o' }, { id: 'gpt-4.1' }]);
    stubFetch(() => Response.json({}));
    expect((await patient.get('/api/ai/models?provider=openai', { headers: { 'X-WL-Key': 'k' } })).body.models).toEqual([]);
  });

  it('anthropic：帶 display_name', async () => {
    const calls = stubFetch(() => Response.json({ data: [{ id: 'claude-x', display_name: 'Claude X' }] }));
    const r = await patient.get('/api/ai/models?provider=anthropic', { headers: { 'X-WL-Key': 'k' } });
    expect(r.body.models).toEqual([{ id: 'claude-x', name: 'Claude X' }]);
    expect((calls[0]!.init.headers as Record<string, string>)['x-api-key']).toBe('k');
    stubFetch(() => Response.json({}));
    expect((await patient.get('/api/ai/models?provider=anthropic', { headers: { 'X-WL-Key': 'k' } })).body.models).toEqual([]);
  });

  it('gemini：只留支援 generateContent 的 gemini 模型', async () => {
    stubFetch(() =>
      Response.json({
        models: [
          { name: 'models/gemini-2.5-flash', displayName: 'Flash', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-embedding', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-x', supportedGenerationMethods: ['embedContent'] },
          { name: 'models/gemini-y' },
          { name: 'models/other', supportedGenerationMethods: ['generateContent'] },
        ],
      }),
    );
    const r = await patient.get('/api/ai/models?provider=gemini', { headers: { 'X-WL-Key': 'k' } });
    expect(r.body.models).toEqual([{ id: 'gemini-2.5-flash', name: 'Flash' }]);
    stubFetch(() => Response.json({}));
    expect((await patient.get('/api/ai/models?provider=gemini', { headers: { 'X-WL-Key': 'k' } })).body.models).toEqual([]);
  });

  it.each(['openrouter', 'openai', 'anthropic', 'gemini'])('%s 上游回錯 → 502 並帶上游狀態碼', async (provider) => {
    stubFetch(() => new Response('nope', { status: 403 }));
    const r = await patient.get(`/api/ai/models?provider=${provider}`, { headers: { 'X-WL-Key': 'k' } });
    expect(r.status).toBe(502);
    expect(r.body.error).toEqual({ code: 'provider', status: 403, message: `${provider} 回應 403` });
  });

  it('需要金鑰卻沒帶 → 502 status 400；上游連不上 → 502 status 502', async () => {
    const r = await patient.get('/api/ai/models?provider=openai');
    expect(r.body.error).toEqual({ code: 'provider', status: 400, message: '需要 API 金鑰' });
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('network down'))));
    const down = await patient.get('/api/ai/models?provider=openrouter');
    expect(down.status).toBe(502);
    expect(down.body.error).toEqual({ code: 'provider', status: 502, message: 'provider unreachable' });
  });

  it('未登入 → 401', async () => {
    expect((await new Client(t).get('/api/ai/models')).status).toBe(401);
  });
});

describe('GET /api/ai/history', () => {
  it('只回自己在該圈子的對話，由舊到新', async () => {
    await ask(patient, '第一題');
    const family = await demoLogin('family');
    await ask(family, '家屬的問題');
    const r = await patient.get(`/api/ai/history?circleId=${DEMO_CIRCLE_ID}`);
    expect(r.status).toBe(200);
    expect(r.body.messages.map((m: { role: string }) => m.role).sort()).toEqual(['assistant', 'user']);
    expect(r.body.messages.find((m: { role: string }) => m.role === 'user').content).toBe('第一題');
    expect((await patient.get('/api/ai/history')).body.messages).toEqual([]);
  });
});

describe('示範帳號與用量限制', () => {
  it('示範帳號：對話不存檔，對話紀錄一律回空，避免下一位訪客看到', async () => {
    const demo = await demoLogin('patient');
    const before = t.db.query('SELECT * FROM ai_messages').length;
    expect((await ask(demo, '示範問題')).status).toBe(200);
    expect(t.db.query('SELECT * FROM ai_messages')).toHaveLength(before);
    await ask(patient, '真人的問題');
    expect((await demo.get(`/api/ai/history?circleId=${DEMO_CIRCLE_ID}`)).body.messages).toEqual([]);
  });

  it('每人 10 分鐘最多 20 則；示範帳號改以 IP 計，不同訪客不互相影響', async () => {
    for (let i = 0; i < 20; i++) expect((await ask(patient, `第 ${i} 題`)).status).toBe(200);
    const r = await ask(patient, '第 21 題');
    expect(r.status).toBe(429);
    expect(r.body.error.code).toBe('rate_limited');

    const demo = await demoLogin('family');
    const ipA = { 'CF-Connecting-IP': '203.0.113.1' };
    for (let i = 0; i < 20; i++) await ask(demo, 'hi', { headers: ipA });
    expect((await ask(demo, 'hi', { headers: ipA })).status).toBe(429);
    expect((await ask(demo, 'hi', { headers: { 'CF-Connecting-IP': '203.0.113.2' } })).status).toBe(200);
  });

  it('列模型也有次數上限', async () => {
    for (let i = 0; i < 30; i++) expect((await patient.get('/api/ai/models')).status).toBe(200);
    expect((await patient.get('/api/ai/models')).status).toBe(429);
  });
});
