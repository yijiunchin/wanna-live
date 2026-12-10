import { useState } from 'react';
import { motion } from 'motion/react';
import { Check, ClipboardList, Pill, Smile, Soup, Stethoscope, Toilet } from 'lucide-react';
import { useI18n, type DictKey } from '../i18n';
import { api, type ScheduleItem, type SymptomLog } from '../lib/api';
import { DEMO_CIRCLE_ID } from '../lib/offline';
import { useAsync, useSession } from '../lib/session';
import { ErrorNote, Page, PageHeader, rise } from '../components/ui';
import { todayISO } from './Today';

/**
 * 照護交接日誌：輪班的家屬一頁看完今天的用藥、排便、情緒、想吃的東西和醫囑注意事項。
 * 交接紀錄存成症狀紀錄的新種類（handoff-*），不會進入過敏分析；備註前面帶上記錄的人。
 */
type Kind = 'handoff-bowel' | 'handoff-craving' | 'handoff-order';

const T = {
  'zh-TW': {
    title: '照護交接日誌',
    lead: '輪班照顧時先看這一頁：今天吃了哪些藥、排便、心情、想吃什麼，還有醫囑要注意的事。寫下來，下一個人就不用再問一次。',
    meds: '今天的藥', medsNone: '今天沒有排定的藥。', taken: '已吃', notYet: '還沒吃',
    bowel: '排便狀況', bowelOpts: ['正常', '偏軟', '腹瀉', '便秘', '今天還沒排便'],
    mood: '情緒', moodNone: '今天還沒有人記錄心情。',
    craving: '想吃什麼', cravingPh: '例如：想吃滷肉飯便當、下午想喝熱豆漿',
    order: '醫囑與注意事項', orderPh: '例如：今天抽血後要壓 5 分鐘；明天早上空腹回診',
    add: '記下來', none: '今天還沒有紀錄。', saved: '已記錄', noteBy: (n: string) => `${n}：`,
    noPerm: '你沒有寫入這一項的權限，請病人到「資料權限」開啟「過敏」。',
    readOnly: '你只能看，不能新增。',
  },
  en: {
    title: 'Care handoff log',
    lead: 'Read this page when you take over a shift: which medicines were taken today, bowel movements, mood, food requests and the care team\'s instructions. Write things down so the next person doesn\'t have to ask again.',
    meds: 'Medicines today', medsNone: 'No medicines scheduled today.', taken: 'Taken', notYet: 'Not yet',
    bowel: 'Bowel movements', bowelOpts: ['Normal', 'Soft', 'Diarrhoea', 'Constipated', 'None yet today'],
    mood: 'Mood', moodNone: 'No one has logged mood today.',
    craving: 'Food requests', cravingPh: 'e.g. would like a braised pork rice box; warm soy milk this afternoon',
    order: 'Care team instructions', orderPh: 'e.g. press 5 minutes after today\'s blood draw; fasting clinic visit tomorrow morning',
    add: 'Save', none: 'Nothing logged today.', saved: 'Saved', noteBy: (n: string) => `${n}: `,
    noPerm: 'You don\'t have permission to write this. The patient can turn on "Allergies" for you under Data access.',
    readOnly: 'You can read this but not add to it.',
  },
} as const;

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Taipei' });
// 和 todayISO 一樣用裝置的本地日期，兩邊的「今天」才會一致
const isToday = (iso: string, date: string) => new Date(iso).toLocaleDateString('sv-SE') === date;

export default function Handoff() {
  const { lang, t: tr } = useI18n();
  const t = T[lang];
  const s = useSession();
  const cid = s.circle?.id ?? DEMO_CIRCLE_ID;
  const date = todayISO();
  const canMeds = s.can('meds');
  const canLog = s.can('allergy');
  const data = useAsync(() => Promise.all([
    canMeds ? api.schedule(cid, date).catch(() => null) : Promise.resolve(null),
    api.symptoms(cid).catch(() => [] as SymptomLog[]),
  ]), [cid, date]);
  const [extra, setExtra] = useState<SymptomLog[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  if (data.error) return <ErrorNote onRetry={data.reload} />;
  const [sched, syms] = data.data ?? [null, [] as SymptomLog[]];
  const meds = (sched?.items ?? []).filter((i: ScheduleItem) => i.kind === 'med');
  const today = [...extra, ...(syms ?? [])].filter((r) => isToday(r.loggedAt, date)).sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
  const of = (k: string) => today.filter((r) => r.kind === k);

  async function add(kind: Kind, note: string, severity = 0) {
    const text = note.trim();
    if (!text) return;
    try {
      const row = await api.logSymptom(cid, { kind, severity, note: t.noteBy(s.user.displayName) + text }) as unknown as SymptomLog | { symptom?: SymptomLog };
      const saved = (row && 'symptom' in row && row.symptom) ? row.symptom : (row as SymptomLog);
      setExtra((e) => [{ ...saved, loggedAt: saved?.loggedAt ?? new Date().toISOString(), kind, note: t.noteBy(s.user.displayName) + text, id: saved?.id ?? String(Date.now()), severity }, ...e]);
      setMsg(t.saved);
    } catch {
      setMsg(t.noPerm);
    }
  }

  const loading = data.loading && !data.data;
  return (
    <Page className="wl-handoff">
      <PageHeader title={t.title} lead={t.lead} />
      {msg && <p role="status" className="wl-perm-msg">{msg}</p>}
      <div className="wl-grid">
        {canMeds && (
          <motion.section className="wl-card" variants={rise}>
            <h2 className="wl-section-title"><Pill size={16} aria-hidden="true" /> {t.meds}</h2>
            {loading ? <span className="wl-skel wl-skel-line" /> : meds.length === 0 ? <p className="wl-muted wl-small">{t.medsNone}</p> : (
              <ul className="wl-handoff-list">
                {meds.map((m) => (
                  <li key={m.id}>
                    <span className="wl-handoff-time">{m.time}</span>
                    <span>{m.title}</span>
                    <span className={m.status === 'taken' ? 'wl-handoff-ok' : 'wl-muted'}>{m.status === 'taken' ? <><Check size={14} aria-hidden="true" /> {t.taken}</> : t.notYet}</span>
                  </li>
                ))}
              </ul>
            )}
          </motion.section>
        )}

        {s.can('mood') && (
          <motion.section className="wl-card" variants={rise}>
            <h2 className="wl-section-title"><Smile size={16} aria-hidden="true" /> {t.mood}</h2>
            {of('mood').length === 0 ? <p className="wl-muted wl-small">{t.moodNone}</p> : (
              <ul className="wl-handoff-list">
                {of('mood').map((r) => (
                  <li key={r.id}><span className="wl-handoff-time">{hhmm(r.loggedAt)}</span><span>{tr(`mood${Math.min(4, Math.max(0, r.severity ?? 2))}` as DictKey)}{r.note ? `｜${r.note}` : ''}</span></li>
                ))}
              </ul>
            )}
          </motion.section>
        )}

        <Block icon={<Toilet size={16} aria-hidden="true" />} title={t.bowel} rows={of('handoff-bowel')} none={t.none} canLog={canLog} readOnly={t.readOnly}>
          <div className="wl-handoff-opts">
            {t.bowelOpts.map((o) => <button type="button" key={o} className="wl-chip-btn" onClick={() => add('handoff-bowel', o)}>{o}</button>)}
          </div>
        </Block>
        <Block icon={<Soup size={16} aria-hidden="true" />} title={t.craving} rows={of('handoff-craving')} none={t.none} canLog={canLog} readOnly={t.readOnly}>
          <NoteInput placeholder={t.cravingPh} label={t.add} onSave={(v) => add('handoff-craving', v)} />
        </Block>
        <Block icon={<Stethoscope size={16} aria-hidden="true" />} title={t.order} rows={of('handoff-order')} none={t.none} canLog={canLog} readOnly={t.readOnly}>
          <NoteInput placeholder={t.orderPh} label={t.add} onSave={(v) => add('handoff-order', v)} />
        </Block>
      </div>
    </Page>
  );
}

function Block({ icon, title, rows, none, canLog, readOnly, children }: { icon: React.ReactNode; title: string; rows: SymptomLog[]; none: string; canLog: boolean; readOnly: string; children: React.ReactNode }) {
  return (
    <motion.section className="wl-card" variants={rise}>
      <h2 className="wl-section-title">{icon} {title}</h2>
      {rows.length === 0 ? <p className="wl-muted wl-small">{none}</p> : (
        <ul className="wl-handoff-list">
          {rows.map((r) => <li key={r.id}><span className="wl-handoff-time">{hhmm(r.loggedAt)}</span><span>{r.note}</span></li>)}
        </ul>
      )}
      {canLog ? children : <p className="wl-muted wl-small"><ClipboardList size={14} aria-hidden="true" /> {readOnly}</p>}
    </motion.section>
  );
}

function NoteInput({ placeholder, label, onSave }: { placeholder: string; label: string; onSave: (v: string) => void }) {
  const [v, setV] = useState('');
  return (
    <form className="wl-handoff-form" onSubmit={(e) => { e.preventDefault(); onSave(v); setV(''); }}>
      <input className="wl-input" value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} maxLength={300} aria-label={placeholder} />
      <button className="wl-btn wl-btn-primary" type="submit" disabled={!v.trim()}>{label}</button>
    </form>
  );
}
