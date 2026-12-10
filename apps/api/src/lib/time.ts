// 時區工具：產品以 Asia/Taipei（UTC+8，無夏令時間）為準。

export const TZ_OFFSET_MIN = 8 * 60;

export function nowIso(): string {
  return new Date().toISOString();
}

/** 回傳台北當地日期 YYYY-MM-DD。 */
export function taipeiDate(d: Date = new Date()): string {
  return new Date(d.getTime() + TZ_OFFSET_MIN * 60_000).toISOString().slice(0, 10);
}

/** 台北當地 HH:MM。 */
export function taipeiTime(d: Date = new Date()): string {
  return new Date(d.getTime() + TZ_OFFSET_MIN * 60_000).toISOString().slice(11, 16);
}

/** 台北當地日期 + HH:MM → UTC ISO 字串。 */
export function taipeiToIso(date: string, hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const base = Date.parse(`${date}T00:00:00Z`);
  return new Date(base + ((h ?? 0) * 60 + (m ?? 0) - TZ_OFFSET_MIN) * 60_000).toISOString();
}

export function addDays(date: string, days: number): string {
  const t = Date.parse(`${date}T00:00:00Z`) + days * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

export function diffDays(a: string, b: string): number {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);
}

export function isDate(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
}

export function isHhmm(s: unknown): s is string {
  return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

export function hhmmToMin(s: string): number {
  const [h, m] = s.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** 分鐘數轉 HH:MM，自動繞回 0–24 小時。 */
export function minToHhmm(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
