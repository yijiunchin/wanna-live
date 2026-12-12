// 帳號開了「提醒通知」、瀏覽器也允許通知時，每分鐘讀一次 /api/me/reminders，到時間就跳出系統通知。
// 示範模式不通知。已通知過的提醒 id 存在 localStorage，重新整理也不會重複跳。
import { useEffect, useState } from 'react';
import { api, isDemo } from './api';
import { dueForNotice, reminderNotice } from './reminders';
import { navigate } from './router';

export const POLL_MS = 60_000;
const SHOWN_KEY = 'wl-notified';

function loadShown(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(SHOWN_KEY) ?? '[]');
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}
function saveShown(shown: Set<string>) {
  try {
    localStorage.setItem(SHOWN_KEY, JSON.stringify([...shown].slice(-200)));
  } catch {
    /* 私密模式等情況，忽略 */
  }
}

export function useReminderNotifications(lang: 'zh-TW' | 'en') {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (isDemo()) return;
    let alive = true;
    api.preferences().then(
      (p) => alive && setEnabled(!!p?.notifications),
      () => {},
    );
    const onSaved = (e: Event) => setEnabled(!!(e as CustomEvent<{ notifications?: boolean }>).detail?.notifications);
    window.addEventListener('wl-preferences-saved', onSaved);
    return () => {
      alive = false;
      window.removeEventListener('wl-preferences-saved', onSaved);
    };
  }, []);

  useEffect(() => {
    if (!enabled || isDemo() || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const shown = loadShown();
    let alive = true;
    const tick = async () => {
      let list: Awaited<ReturnType<typeof api.reminders>>;
      try {
        list = await api.reminders();
      } catch {
        return;
      }
      if (!alive) return;
      for (const r of dueForNotice(list, shown)) {
        const n = reminderNotice(r, lang);
        try {
          const note = new Notification(n.title, { body: n.body, tag: r.id });
          note.onclick = () => {
            window.focus();
            navigate(n.path);
            note.close();
          };
        } catch {
          /* 有些瀏覽器（例如 Android Chrome）只允許 Service Worker 發通知 */
        }
        shown.add(r.id);
      }
      saveShown(shown);
    };
    void tick();
    const timer = setInterval(tick, POLL_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [enabled, lang]);
}
