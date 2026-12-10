import { isHhmm } from './time';

/** preferences.json 的形狀。全部欄位可選；未設定時使用預設值。 */
export interface Preferences {
  /** 起床時間，預設 07:00。服藥與餐點時間會隨之平移。 */
  wakeTime?: string;
  mealTimes?: { breakfast?: string; lunch?: string; dinner?: string; snack?: string };
  diet?: { likes?: string[]; dislikes?: string[]; vegetarian?: boolean };
  /** 由醫療團隊給的每日飲水目標（毫升）；沒有就不顯示數字。 */
  hydrationTargetMl?: number;
  /** 住院中：改用住院餐時間並加上住院營養提醒。 */
  inpatient?: boolean;
  tone?: 'gentle' | 'direct' | 'cheerful' | 'concise';
  /** App 顯示偏好（跨裝置同步）。 */
  theme?: 'light' | 'dark' | 'system';
  fontSize?: 'sm' | 'md' | 'lg' | 'xl';
  /** 睡覺時間：提醒避開這段。 */
  sleepTime?: string;
  notifications?: boolean;
  fontScale?: number;
  aiProvider?: string;
  locale?: 'zh-TW' | 'en';
  reminders?: { meds?: boolean; meals?: boolean; familyNudges?: boolean };
}

const MAX_JSON = 8_000;

export function parsePreferences(json: string | null | undefined): Preferences {
  if (!json) return {};
  try {
    const v = JSON.parse(json);
    return sanitizePreferences(v) ?? {};
  } catch {
    return {};
  }
}

function strList(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 40).slice(0, 50);
}

/** 只保留已知欄位並驗證型別；無效輸入回傳 null。 */
export function sanitizePreferences(v: unknown): Preferences | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  if (JSON.stringify(v).length > MAX_JSON) return null;
  const i = v as Record<string, unknown>;
  const out: Preferences = {};
  if (isHhmm(i.wakeTime)) out.wakeTime = i.wakeTime;
  if (i.mealTimes && typeof i.mealTimes === 'object') {
    const m = i.mealTimes as Record<string, unknown>;
    const mt: NonNullable<Preferences['mealTimes']> = {};
    for (const k of ['breakfast', 'lunch', 'dinner', 'snack'] as const) if (isHhmm(m[k])) mt[k] = m[k] as string;
    out.mealTimes = mt;
  }
  if (i.diet && typeof i.diet === 'object') {
    const d = i.diet as Record<string, unknown>;
    out.diet = { likes: strList(d.likes), dislikes: strList(d.dislikes), vegetarian: d.vegetarian === true };
  }
  if (typeof i.hydrationTargetMl === 'number' && i.hydrationTargetMl > 0 && i.hydrationTargetMl < 10_000) out.hydrationTargetMl = Math.round(i.hydrationTargetMl);
  if (typeof i.inpatient === 'boolean') out.inpatient = i.inpatient;
  if (i.tone === 'gentle' || i.tone === 'direct' || i.tone === 'cheerful' || i.tone === 'concise') out.tone = i.tone;
  if (i.theme === 'light' || i.theme === 'dark' || i.theme === 'system') out.theme = i.theme;
  if (i.fontSize === 'sm' || i.fontSize === 'md' || i.fontSize === 'lg' || i.fontSize === 'xl') out.fontSize = i.fontSize;
  if (isHhmm(i.sleepTime)) out.sleepTime = i.sleepTime;
  if (typeof i.notifications === 'boolean') out.notifications = i.notifications;
  if (typeof i.fontScale === 'number' && i.fontScale >= 0.5 && i.fontScale <= 3) out.fontScale = i.fontScale;
  if (typeof i.aiProvider === 'string' && i.aiProvider.length <= 32) out.aiProvider = i.aiProvider;
  if (i.locale === 'zh-TW' || i.locale === 'en') out.locale = i.locale;
  if (i.reminders && typeof i.reminders === 'object') {
    const r = i.reminders as Record<string, unknown>;
    out.reminders = {};
    for (const k of ['meds', 'meals', 'familyNudges'] as const) if (typeof r[k] === 'boolean') out.reminders[k] = r[k] as boolean;
  }
  return out;
}
