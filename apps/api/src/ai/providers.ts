/**
 * LLM 供應商。全部回傳「文字片段」的 async iterable。
 * 使用者自備金鑰只在這次請求的 fetch header 裡出現，不寫入資料庫或日誌。
 */

export type ProviderId = 'workers-ai' | 'openrouter' | 'anthropic' | 'openai' | 'gemini';
export interface ChatMsg {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/**
 * 預設 Workers AI 模型：Llama 3.3 70B Instruct（fp8-fast）。
 * 選它是因為在 Workers AI 免費額度內可用、支援串流，繁體中文表現穩定；
 * 系統提示另外要求只用繁體中文。可用 WL_AI_MODEL 覆寫（例如 @cf/qwen/qwen3-30b-a3b-fp8）。
 */
export const DEFAULT_WORKERS_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const DEFAULT_MODELS: Record<Exclude<ProviderId, 'workers-ai'>, string> = {
  openrouter: 'meta-llama/llama-3.3-70b-instruct:free',
  anthropic: 'claude-haiku-4-5',
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.5-flash',
};

export function parseProvider(h: string | undefined): ProviderId {
  const v = (h ?? '').trim().toLowerCase();
  if (v === 'openrouter' || v === 'anthropic' || v === 'openai' || v === 'gemini') return v;
  return 'workers-ai';
}

/** 逐行讀 SSE，回傳每個 data: 的內容。 */
export async function* sseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf('\n')) !== -1) {
      const line = buf.slice(0, nl).replace(/\r$/, '');
      buf = buf.slice(nl + 1);
      if (line.startsWith('data:')) yield line.slice(5).trimStart();
    }
  }
  const last = buf.trim();
  if (last.startsWith('data:')) yield last.slice(5).trimStart();
}

/** 從各家 JSON 片段取出文字。 */
export function extractDelta(provider: ProviderId, json: unknown): string {
  const j = json as Record<string, any>;
  if (!j || typeof j !== 'object') return '';
  switch (provider) {
    case 'workers-ai':
      if (typeof j.response === 'string') return j.response;
      return typeof j.choices?.[0]?.delta?.content === 'string' ? j.choices[0].delta.content : '';
    case 'openrouter':
    case 'openai':
      return typeof j.choices?.[0]?.delta?.content === 'string' ? j.choices[0].delta.content : '';
    case 'anthropic':
      return j.type === 'content_block_delta' && typeof j.delta?.text === 'string' ? j.delta.text : '';
    case 'gemini':
      return (j.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
  }
}

async function* fromSse(provider: ProviderId, body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  for await (const data of sseData(body)) {
    if (data === '[DONE]') return;
    try {
      const t = extractDelta(provider, JSON.parse(data));
      if (t) yield t;
    } catch {
      /* 非 JSON 片段略過 */
    }
  }
}

export class ProviderError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function ensureOk(res: Response, name: string): Promise<ReadableStream<Uint8Array>> {
  if (!res.ok || !res.body) {
    // 不回傳對方的錯誤內容（可能夾帶金鑰片段），只給狀態碼。
    throw new ProviderError(res.status, `${name} 回應 ${res.status}`);
  }
  return res.body;
}

export interface StreamOpts {
  provider: ProviderId;
  messages: ChatMsg[];
  key?: string;
  model?: string;
  ai?: Ai;
  workersModel?: string;
  maxTokens?: number;
}

export async function streamChat(o: StreamOpts): Promise<{ model: string; stream: AsyncGenerator<string> }> {
  const maxTokens = o.maxTokens ?? 900;
  if (o.provider === 'workers-ai') {
    if (!o.ai) throw new ProviderError(500, 'Workers AI 未綁定');
    const model = o.workersModel || DEFAULT_WORKERS_MODEL;
    const out = (await (o.ai as unknown as { run: (m: string, i: unknown) => Promise<unknown> }).run(model, { messages: o.messages, stream: true, max_tokens: maxTokens })) as ReadableStream<Uint8Array>;
    return { model, stream: fromSse('workers-ai', out) };
  }
  if (!o.key) throw new ProviderError(400, '使用外部供應商需要 X-WL-Key');
  const model = o.model || DEFAULT_MODELS[o.provider];
  if (o.provider === 'openrouter' || o.provider === 'openai') {
    const url = o.provider === 'openrouter' ? 'https://openrouter.ai/api/v1/chat/completions' : 'https://api.openai.com/v1/chat/completions';
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Authorization: `Bearer ${o.key}` };
    if (o.provider === 'openrouter') {
      headers['HTTP-Referer'] = 'https://wannalive.yijiun.com';
      headers['X-Title'] = 'WannaLive';
    }
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ model, messages: o.messages, stream: true, max_tokens: maxTokens }) });
    return { model, stream: fromSse(o.provider, await ensureOk(res, o.provider)) };
  }
  if (o.provider === 'anthropic') {
    const system = o.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const msgs = o.messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role, content: m.content }));
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': o.key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, system, messages: msgs, stream: true, max_tokens: maxTokens }),
    });
    return { model, stream: fromSse('anthropic', await ensureOk(res, 'anthropic')) };
  }
  // gemini
  const system = o.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  const contents = o.messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': o.key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { maxOutputTokens: maxTokens } }),
  });
  return { model, stream: fromSse('gemini', await ensureOk(res, 'gemini')) };
}
