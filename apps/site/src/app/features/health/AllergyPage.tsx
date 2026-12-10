import { useEffect, useState, type SubmitEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { FileText, NotebookPen, Printer, Siren, Sparkles, X } from 'lucide-react';
import { apiGet, apiPost, loadLocal, num, pickArray, saveLocal, seed, type Lang } from './shared/api';
import { Card, OfflineNote, Page, PageHero, SectionTitle, ui } from './shared/ui';
import { PatternTimeline, episodes } from './allergy/PatternTimeline';
import ReferenceBadge from '../../components/ReferenceBadge';
import s from './allergy/allergy.module.css';
import { radioKeys } from '../../lib/a11y';

interface Entry {
  id: string;
  kind: string;
  severity: number;
  note: string;
  loggedAt: string;
}

const KINDS = ['allergy', 'nausea', 'fever', 'diarrhea', 'fatigue', 'mood', 'other'] as const;

const T = {
  'zh-TW': {
    eyebrow: '過敏與症狀',
    title: '身體說的話，都記下來',
    lead: '哪裡不舒服、多嚴重，隨手記一筆。累積起來，就是給醫師最清楚的線索。',
    journal: '症狀日記',
    journalHint: '選種類、拉嚴重程度，想寫什麼就寫。',
    kind: '種類',
    kinds: { allergy: '過敏、起疹子', nausea: '噁心', fever: '發燒', diarrhea: '拉肚子', fatigue: '很累', mood: '心情', other: '其他' } as Record<string, string>,
    severity: '嚴重程度',
    sev: ['沒有', '一點點', '有點', '明顯', '很不舒服', '受不了'],
    note: '補充說明（可不填）',
    notePh: '例如：從脖子開始癢，吃完午餐後變多',
    save: '記下來',
    saved: '已記下',
    recent: '最近的紀錄',
    empty: '還沒有紀錄。',
    feverFlag: '發燒或發冷，請立即就醫或聯絡病房。',
    summaryBtn: '產生給醫師的一頁摘要',
    summaryTitle: '過敏與不良反應摘要',
    summarySub: '由病人與家屬的紀錄整理，供醫師參考',
    patient: '病人',
    diagnosis: '診斷',
    status: '目前階段',
    suspect: '疑似相關藥物',
    events: '發生經過',
    colInj: '注射日',
    colReact: '反應日',
    colSym: '症狀',
    colRelief: '處理後',
    patternLine: '兩次反應都出現在注射後隔天。',
    rxField: '病歷的過敏紀錄',
    rxValue: '移植前沒有登錄（移植後過敏原會改變）。醫師提醒：不要到休克性過敏就好。',
    ask: '想請醫師協助',
    asks: ['移植後，是否要把這個藥登錄為過敏或不良反應。', '之後若還需要白血球生長激素，是否要換藥或事先預防。'],
    recentSym: '近期症狀紀錄',
    disclaimer: '本摘要由 WannaLive 依病人紀錄整理，不是診斷，請由醫師判斷。',
    print: '列印或存成 PDF',
    close: '關閉',
    generated: '整理日期',
    fromServer: '照護圈資料',
  },
  en: {
    eyebrow: 'Allergy & symptoms',
    title: 'Write down what your body tells you',
    lead: 'Note what feels wrong and how bad it is. Over time, these notes become the clearest clues for the doctor.',
    journal: 'Symptom journal',
    journalHint: 'Pick a type, slide the severity, add anything you like.',
    kind: 'Type',
    kinds: { allergy: 'Allergy, rash', nausea: 'Nausea', fever: 'Fever', diarrhea: 'Diarrhoea', fatigue: 'Tired', mood: 'Mood', other: 'Other' } as Record<string, string>,
    severity: 'Severity',
    sev: ['None', 'A little', 'Some', 'Clear', 'Bad', 'Unbearable'],
    note: 'Notes (optional)',
    notePh: 'e.g. itching started at the neck, worse after lunch',
    save: 'Save',
    saved: 'Saved',
    recent: 'Recent entries',
    empty: 'No entries yet.',
    feverFlag: 'Fever or chills: seek care or call the ward right away.',
    summaryBtn: 'Make a one-page summary for the doctor',
    summaryTitle: 'Allergy and adverse reaction summary',
    summarySub: 'Compiled from patient and family notes for the doctor',
    patient: 'Patient',
    diagnosis: 'Diagnosis',
    status: 'Current stage',
    suspect: 'Suspected medicine',
    events: 'What happened',
    colInj: 'Injection',
    colReact: 'Reaction',
    colSym: 'Symptoms',
    colRelief: 'After treatment',
    patternLine: 'Both reactions appeared the day after the injection.',
    rxField: 'Allergies in the chart',
    rxValue: 'Not entered before the transplant (allergens change afterwards). Doctor\'s advice: fine as long as it isn\'t anaphylaxis.',
    ask: 'Questions for the doctor',
    asks: ['Now that the transplant is done, should this medicine be recorded as an allergy or adverse reaction?', 'If G-CSF is needed again, should it be switched or pre-treated?'],
    recentSym: 'Recent symptom notes',
    disclaimer: 'Compiled by WannaLive from the patient\'s notes. Not a diagnosis; the doctor decides.',
    print: 'Print or save as PDF',
    close: 'Close',
    generated: 'Compiled on',
    fromServer: 'Care circle data',
  },
} as const;

function normalizeEntries(json: unknown): Entry[] | null {
  const arr = pickArray(json, 'symptoms', 'items', 'data');
  if (!arr) return null;
  return arr
    .map((raw, i) => {
      const r = raw as Record<string, unknown>;
      return {
        id: String(r.id ?? `api-${i}`),
        kind: String(r.kind ?? 'other'),
        severity: num(r.severity) ?? 0,
        note: String(r.note ?? ''),
        loggedAt: String(r.loggedAt ?? r.logged_at ?? new Date().toISOString()),
      };
    })
    // 交接日誌（handoff-*）也存在症狀紀錄裡，但不屬於過敏與症狀，不列在這頁。
    .filter((e) => !e.kind.startsWith('handoff-'))
    .sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
}

function fmtTime(iso: string, lang: Lang) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(lang === 'zh-TW' ? 'zh-TW' : 'en-GB', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function AllergyPage({ circleId, lang }: { circleId: string; lang: 'zh-TW' | 'en' }) {
  const t = T[lang];
  const reduce = useReducedMotion();
  const localKey = `wl-symptoms-${circleId}`;
  const [entries, setEntries] = useState<Entry[]>([]);
  const [offline, setOffline] = useState(false);
  const [kind, setKind] = useState<string>('allergy');
  const [sev, setSev] = useState(2);
  const [note, setNote] = useState('');
  const [justSaved, setJustSaved] = useState(false);
  const [summary, setSummary] = useState<null | { serverText: string | null }>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    const local = loadLocal<Entry[]>(localKey, []);
    setEntries(local);
    apiGet(`/circles/${encodeURIComponent(circleId)}/symptoms`).then((json) => {
      if (!alive) return;
      const list = normalizeEntries(json);
      if (!list) {
        setOffline(true);
        return;
      }
      const merged = [...list, ...local.filter((l) => !list.some((a) => a.id === l.id))].sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
      setEntries(merged);
    });
    return () => {
      alive = false;
    };
  }, [circleId, localKey]);

  const submit = (e: SubmitEvent) => {
    e.preventDefault();
    const entry: Entry = { id: `local-${Date.now()}`, kind, severity: sev, note: note.trim(), loggedAt: new Date().toISOString() };
    setEntries((prev) => [entry, ...prev]);
    // 後端存成功就換成後端的 id；只有失敗（離線）才留在本機，避免重新整理後出現重複紀錄。
    void apiPost<{ symptom?: { id?: string } }>(`/circles/${encodeURIComponent(circleId)}/symptoms`, { kind: entry.kind, severity: entry.severity, note: entry.note, loggedAt: entry.loggedAt }).then((res) => {
      const sid = res?.symptom?.id;
      if (sid) setEntries((prev) => prev.map((x) => (x.id === entry.id ? { ...x, id: sid } : x)));
      else saveLocal(localKey, [entry, ...loadLocal<Entry[]>(localKey, [])].slice(0, 100));
    });
    setNote('');
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  const openSummary = async () => {
    setLoading(true);
    const json = await apiGet<Record<string, unknown>>(`/circles/${encodeURIComponent(circleId)}/allergy-summary`);
    let serverText: string | null = null;
    if (json && typeof json === 'object') {
      for (const k of [lang === 'zh-TW' ? 'zh' : 'en', 'markdown', 'text', 'summary']) {
        const v = (json as Record<string, unknown>)[k];
        if (typeof v === 'string' && v.trim()) {
          serverText = v;
          break;
        }
      }
    }
    setLoading(false);
    setSummary({ serverText });
    if (!reduce) window.setTimeout(() => document.getElementById('allergy-summary')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  return (
    <Page>
      <PageHero icon={<NotebookPen size={26} />} eyebrow={t.eyebrow} title={t.title} lead={t.lead} tone="rose" />

      <ReferenceBadge />
      <PatternTimeline lang={lang} />

      <div className={s.summaryCta}>
        <button type="button" className={ui.btn} onClick={openSummary} disabled={loading}>
          <FileText size={18} aria-hidden /> {t.summaryBtn}
        </button>
      </div>

      <AnimatePresence>
        {summary && (
          <motion.div
            id="allergy-summary"
            initial={reduce ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: 20 }}
          >
            <Summary lang={lang} entries={entries} serverText={summary.serverText} onClose={() => setSummary(null)} />
          </motion.div>
        )}
      </AnimatePresence>

      <OfflineNote lang={lang} show={offline} />

      <Card aria-label={t.journal}>
        <SectionTitle icon={<NotebookPen size={18} />} hint={t.journalHint}>
          {t.journal}
        </SectionTitle>
        <form className={s.form} onSubmit={submit}>
          <fieldset className={s.fieldset}>
            <legend>{t.kind}</legend>
            <div className={ui.chips} role="radiogroup" onKeyDown={radioKeys}>
              {KINDS.map((k) => (
                // biome-ignore lint/a11y/useSemanticElements: styled ARIA radio group; radioKeys adds the arrow-key behaviour of native radios
                <button type="button" key={k} role="radio" aria-checked={kind === k} className={ui.chip} onClick={() => setKind(k)}>
                  {t.kinds[k]}
                </button>
              ))}
            </div>
          </fieldset>
          <AnimatePresence>
            {kind === 'fever' && (
              <motion.p className={s.flag} role="alert" initial={reduce ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                <Siren size={18} aria-hidden /> {t.feverFlag}
              </motion.p>
            )}
          </AnimatePresence>
          <fieldset className={s.fieldset}>
            <legend>
              {t.severity}{lang === 'zh-TW' ? '：' : ': '}<strong>{sev}</strong> · {t.sev[sev]}
            </legend>
            <div className={s.sevRow} role="radiogroup" onKeyDown={radioKeys} aria-label={t.severity}>
              {t.sev.map((label, i) => (
                // biome-ignore lint/a11y/useSemanticElements: styled ARIA radio group; radioKeys adds the arrow-key behaviour of native radios
                <button
                  type="button"
                  key={label}
                  role="radio"
                  aria-checked={sev === i}
                  aria-label={`${i} ${label}`}
                  className={s.sevBtn}
                  style={{ ['--lvl' as string]: `${i * 20}%` }}
                  onClick={() => setSev(i)}
                >
                  {i}
                </button>
              ))}
            </div>
          </fieldset>
          <label className={ui.field}>
            {t.note}
            <textarea className={`${ui.input} ${s.textarea}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t.notePh} rows={2} />
          </label>
          <button className={ui.btn} type="submit">
            <Sparkles size={16} aria-hidden /> {justSaved ? t.saved : t.save}
          </button>
        </form>

        <h3 className={s.recentTitle}>{t.recent}</h3>
        {entries.length === 0 ? (
          <p className={s.muted}>{t.empty}</p>
        ) : (
          <ul className={s.entries}>
            <AnimatePresence initial={false}>
              {entries.slice(0, 12).map((en) => (
                <motion.li
                  key={en.id}
                  className={s.entry}
                  layout={!reduce}
                  initial={reduce ? false : { opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  style={{ ['--lvl' as string]: `${en.severity * 20}%` }}
                >
                  <span className={s.entrySev}>{en.severity}</span>
                  <div>
                    <strong>{t.kinds[en.kind] ?? (en.kind === 'trigger' ? (lang === 'zh-TW' ? '可疑觸發' : 'Suspected trigger') : en.kind)}</strong> <span className={s.muted}>{fmtTime(en.loggedAt, lang)}</span>
                    {en.note && <p className={s.entryNote}>{en.note}</p>}
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </Card>
    </Page>
  );
}

function Summary({ lang, entries, serverText, onClose }: { lang: Lang; entries: Entry[]; serverText: string | null; onClose: () => void }) {
  const t = T[lang];
  const eps = episodes();
  const p = seed.patient;
  const triggers = [...new Set(eps.map((e) => e.injection.trigger))];
  const allergyEntries = entries.filter((e) => e.kind === 'allergy' || e.severity >= 3).slice(0, 6);
  return (
    <article className={s.sheet} aria-labelledby="sheet-title">
      <div className={s.sheetTools}>
        <button type="button" className={ui.btn} onClick={() => window.print()}>
          <Printer size={16} aria-hidden /> {t.print}
        </button>
        <button type="button" className={ui.btnGhost} onClick={onClose} aria-label={t.close}>
          <X size={16} aria-hidden />
        </button>
      </div>
      <header className={s.sheetHead}>
        <p className={s.sheetBrand}>WannaLive</p>
        <h2 id="sheet-title">{t.summaryTitle}</h2>
        <p className={s.muted}>{t.summarySub}</p>
      </header>

      <dl className={s.sheetMeta}>
        <div>
          <dt>{t.patient}</dt>
          <dd>{lang === 'zh-TW' ? `${p.alias}（化名）` : `${p.aliasEn} (pseudonym)`}</dd>
        </div>
        <div>
          <dt>{t.diagnosis}</dt>
          <dd>{lang === 'zh-TW' ? `${p.diagnosis}（${p.diagnosisZh}）` : p.diagnosisEn}</dd>
        </div>
        <div>
          <dt>{t.status}</dt>
          <dd>{lang === 'zh-TW' ? p.status : 'Post-transplant maintenance'}</dd>
        </div>
      </dl>

      <section className={s.sheetBlock}>
        <h3>{t.suspect}</h3>
        <p className={s.suspect}>{triggers.join('、')}</p>
        <p>{t.patternLine}</p>
      </section>

      <section className={s.sheetBlock}>
        <h3>{t.events}</h3>
        <table className={s.table}>
          <thead>
            <tr>
              <th>{t.colInj}</th>
              <th>{t.colReact}</th>
              <th>{t.colSym}</th>
              <th>{t.colRelief}</th>
            </tr>
          </thead>
          <tbody>
            {eps.map((e) => (
              <tr key={e.injection.date}>
                <td>{e.injection.date}</td>
                <td>{e.reaction.date}</td>
                <td>{lang === 'zh-TW' ? e.reaction.symptomsZh : e.reaction.symptomsEn}</td>
                <td>{lang === 'zh-TW' ? e.reaction.reliefZh : e.reaction.reliefEn}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={`${s.sheetBlock} ${s.sheetWarn}`}>
        <h3>{t.rxField}</h3>
        <p className={s.rxInline}>{t.rxValue}</p>
      </section>

      <section className={s.sheetBlock}>
        <h3>{t.ask}</h3>
        <ol>
          {t.asks.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ol>
      </section>

      {allergyEntries.length > 0 && (
        <section className={s.sheetBlock}>
          <h3>{t.recentSym}</h3>
          <ul>
            {allergyEntries.map((e) => (
              <li key={e.id}>
                {fmtTime(e.loggedAt, lang)} · {t.kinds[e.kind] ?? (e.kind === 'trigger' ? (lang === 'zh-TW' ? '可疑觸發' : 'Suspected trigger') : e.kind)} · {e.severity}/5{e.note ? ` · ${e.note}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}

      {serverText && (
        <section className={s.sheetBlock}>
          <h3>{t.fromServer}</h3>
          <p className={s.serverText}>{serverText}</p>
        </section>
      )}

      <footer className={s.sheetFoot}>
        <p>
          {t.generated}{lang === 'zh-TW' ? '：' : ': '}{new Date().toLocaleDateString(lang === 'zh-TW' ? 'zh-TW' : 'en-GB')}
        </p>
        <p>{t.disclaimer}</p>
      </footer>
    </article>
  );
}
