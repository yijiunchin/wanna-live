// 提醒通知：把 GET /api/me/reminders 的提醒（由 Worker 每 15 分鐘的排程產生，見 apps/api/src/lib/reminders.ts）
// 轉成瀏覽器通知的標題、內文與點開後要去的頁面。
export interface Reminder {
  id: string;
  circleId: string;
  kind: string;
  dueAt: string;
  doneAt: string | null;
  payload: unknown;
}

export interface Notice {
  title: string;
  body: string;
  /** 點通知後切到的 App 頁面（hash 路徑） */
  path: string;
}

/** 只通知最近 30 分鐘內到期的提醒，避免一打開就把今天稍早的提醒全部跳出來。 */
export const NOTICE_WINDOW_MS = 30 * 60_000;

const TEXT = {
  'zh-TW': { med: '該吃藥了', meal: '該吃飯了', apptEve: '明天要回診', appt: '回診時間到了', fasting: '記得空腹。', checkin: '有新的留言' },
  en: { med: 'Time for your medicine', meal: 'Time to eat', apptEve: 'Appointment tomorrow', appt: 'Appointment time', fasting: 'Remember to fast.', checkin: 'New message' },
} as const;

const str = (v: unknown) => (typeof v === 'string' ? v : '');

export function reminderNotice(r: Reminder, lang: 'zh-TW' | 'en'): Notice {
  const t = TEXT[lang];
  const p = (r.payload && typeof r.payload === 'object' ? r.payload : {}) as Record<string, unknown>;
  const join = (...parts: string[]) => parts.filter(Boolean).join(' ');
  switch (r.kind) {
    case 'med':
      return { title: t.med, body: join(str(p.time), str(p.title)), path: '/meds' };
    case 'meal':
      return { title: t.meal, body: join(str(p.time), str(p.title)), path: '/nutrition' };
    case 'appointment': {
      const what = join(str(p.date), p.dayBefore ? '' : str(p.time), str(p.dept));
      const fasting = p.fasting === true ? (lang === 'zh-TW' ? `。${t.fasting}` : `. ${t.fasting}`) : '';
      return { title: p.dayBefore ? t.apptEve : t.appt, body: what + fasting, path: '/today' };
    }
    case 'checkin':
      return { title: t.checkin, body: str(lang === 'zh-TW' ? p.zh : p.en), path: '/wall' };
    case 'family-nudge':
      return { title: 'WannaLive', body: str(lang === 'zh-TW' ? p.zh : p.en), path: '/today' };
    default:
      return { title: 'WannaLive', body: '', path: '/today' };
  }
}

export function dueForNotice(list: readonly Reminder[], shown: ReadonlySet<string>, now = Date.now()): Reminder[] {
  return list.filter((r) => {
    const due = Date.parse(r.dueAt);
    return !r.doneAt && !shown.has(r.id) && due <= now && now - due <= NOTICE_WINDOW_MS;
  });
}
