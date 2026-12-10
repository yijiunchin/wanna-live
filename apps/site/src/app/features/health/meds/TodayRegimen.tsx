import { useState } from 'react';
import { CalendarCheck, RefreshCw } from 'lucide-react';
import { apiPost, todayISO, type Lang } from '../shared/api';
import { Card, SectionTitle, SourceTag, ui } from '../shared/ui';
import { DIAGNOSED_ON } from '../../../lib/offline';
import { regimenOn } from './regimen';
import type { Med } from './data';
import ReferenceBadge from '../../../components/ReferenceBadge';
import s from './meds.module.css';

const T = {
  'zh-TW': {
    title: '小盧今天的建議用藥',
    hint: (d: string, n: number) => `${d}，確診第 ${n} 天。依最近一次門診處方推算，處方以醫師開立為準。`,
    perDay: (n: number, u: string) => `每天 ${n} ${u}`,
    until: (d: string) => `處方到 ${d}`,
    selfPay: '自費，持續服用',
    sync: '同步到用藥清單',
    syncing: '同步中…',
    synced: (n: number) => (n ? `已加入 ${n} 種藥。` : '用藥清單已經是最新的。'),
    extra: (names: string) => `清單裡的 ${names} 不在今天的處方裡。是否停用，請先問醫師或藥師，不要自己停藥。`,
    failed: '同步失敗，請稍後再試。',
    source: '健保存摺門診用藥、自費收據',
  },
  en: {
    title: "Lu's suggested medicines for today",
    hint: (d: string, n: number) => `${d}, day ${n} since diagnosis. Worked out from the latest outpatient prescription; the doctor's prescription always wins.`,
    perDay: (n: number, _u: string) => `${n} a day`,
    until: (d: string) => `Prescribed until ${d}`,
    selfPay: 'Self-paid, ongoing',
    sync: 'Sync to my medicine list',
    syncing: 'Syncing…',
    synced: (n: number) => (n ? `Added ${n} medicine(s).` : 'Your medicine list is already up to date.'),
    extra: (names: string) => `${names} is on your list but not in today's prescription. Ask your doctor or pharmacist before stopping anything.`,
    failed: 'Sync failed. Please try again later.',
    source: 'NHI passbook prescriptions, self-pay receipt',
  },
} as const;

const FREQ: Record<number, string> = { 1: 'QD', 2: 'BID', 3: 'TID' };
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export default function TodayRegimen({ circleId, lang, meds, canSync, onSynced }: { circleId: string; lang: Lang; meds: Med[]; canSync: boolean; onSynced: () => void }) {
  const t = T[lang];
  const date = todayISO();
  const items = regimenOn(date);
  const dayN = Math.floor((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${DIAGNOSED_ON}T00:00:00Z`)) / 86_400_000) + 1;
  const [state, setState] = useState<{ busy: boolean; msg?: string }>({ busy: false });
  const missing = items.filter((r) => !meds.some((m) => same(m.name, r.name) || same(m.generic, r.generic)));
  const extra = meds.filter((m) => !m.prn && !items.some((r) => same(m.name, r.name) || same(m.generic, r.generic)));

  async function sync() {
    setState({ busy: true });
    let added = 0;
    for (const r of missing) {
      const days = r.until ? Math.round((Date.parse(r.until) - Date.parse(date)) / 86_400_000) + 1 : 28;
      const res = await apiPost(`/circles/${encodeURIComponent(circleId)}/medications`, {
        name: r.name, generic: r.generic, dose: r.dose, frequency: FREQ[r.perDay] ?? 'QD', startDate: date, days,
        notes: lang === 'en' ? r.purposeEn : r.purposeZh,
      });
      if (res === null) { setState({ busy: false, msg: t.failed }); return; }
      added++;
    }
    setState({ busy: false, msg: t.synced(added) });
    onSynced();
  }

  return (
    <Card aria-label={t.title}>
      <SectionTitle icon={<CalendarCheck size={18} />} hint={t.hint(date, dayN)}>
        {t.title}
      </SectionTitle>
      <ReferenceBadge />
      <ul className={s.regimen}>
        {items.map((r) => (
          <li key={r.drug}>
            <strong>{r.name} {r.dose}</strong>
            <span>{lang === 'en' ? r.purposeEn : r.purposeZh}</span>
            <small>{t.perDay(r.perDay, r.unit)} · {r.selfPay ? t.selfPay : t.until(r.until!)}</small>
          </li>
        ))}
      </ul>
      {canSync && (
        <div className={s.regimenActions}>
          <button type="button" className={ui.btn} onClick={sync} disabled={state.busy}>
            <RefreshCw size={16} aria-hidden /> {state.busy ? t.syncing : t.sync}
          </button>
          {state.msg && <span role="status" className={s.regimenMsg}>{state.msg}</span>}
        </div>
      )}
      {extra.length > 0 && <p className={s.regimenWarn}>{t.extra(extra.map((m) => m.name).join('、'))}</p>}
      <SourceTag>{t.source}</SourceTag>
    </Card>
  );
}
