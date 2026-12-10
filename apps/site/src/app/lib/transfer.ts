/** 匯出／匯入的純邏輯：抽出回應裡的陣列、把匯出的資料列轉成 POST 內容、篩選可匯出的本機鍵。 */
export type CategoryId = 'timeline' | 'appointments' | 'medications' | 'labs' | 'symptoms' | 'meals' | 'wall' | 'local';

/** API 回應形如 { events: [...] }、{ medications: [...] }：取第一個陣列。 */
export function firstArray(json: unknown): Record<string, unknown>[] {
  if (Array.isArray(json)) return json as Record<string, unknown>[];
  if (json && typeof json === 'object') for (const v of Object.values(json)) if (Array.isArray(v)) return v as Record<string, unknown>[];
  return [];
}

/** 伺服器會重新產生或依目前使用者決定的欄位，匯入時拿掉。 */
const DROP = new Set(['id', 'circleId', 'createdAt', 'createdBy', 'authorUserId', 'authorName', 'authorRole', 'photoKey', 'timesJson']);

export function buildImportBody(cat: CategoryId, row: unknown): Record<string, unknown> | null {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const r = row as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(r)) if (!DROP.has(k) && v !== null) out[k] = v;
  if (cat === 'medications' && typeof r.timesJson === 'string') {
    try { const times = JSON.parse(r.timesJson); if (Array.isArray(times)) out.times = times; } catch { /* 忽略壞掉的時間 */ }
  }
  const need: Partial<Record<CategoryId, string[]>> = {
    timeline: ['date', 'title'], medications: ['name', 'frequency'], symptoms: ['kind'], meals: ['slot'], wall: ['body'], labs: ['date'],
  };
  for (const k of need[cat] ?? []) if (out[k] === undefined || out[k] === '') return null;
  return out;
}

/** 可以匯出的本機資料：這個照護圈或這個使用者的設定；AI 金鑰與登入狀態永遠排除。 */
export function localKeysFor(circleId: string, userId: string | undefined, keys: string[]): string[] {
  return keys.filter((k) => {
    if (k.startsWith('wl-ai-') || k === 'wl-demo-role' || k.includes('token') || k.includes('session')) return false;
    return (k.startsWith('wl-') && k.includes(circleId)) || (!!userId && k === `wl-stage:${userId}`);
  });
}
