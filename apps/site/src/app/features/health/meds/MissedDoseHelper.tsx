import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlarmClockOff, ArrowRight, CircleCheck, CircleSlash, Phone, RotateCcw, Stethoscope, X } from 'lucide-react';
import type { Lang } from '../shared/api';
import { SourceTag, ui } from '../shared/ui';
import { MISSED_RULE, freqLabel, hoursSince, missedWindowHours, type Med } from './data';
import s from './meds.module.css';
import { radioKeys } from '../../../lib/a11y';

const T = {
  'zh-TW': {
    title: '我忘了吃，怎麼辦？',
    step1: '1. 是哪一顆藥？',
    step2: '2. 原本幾點該吃？',
    late: (h: number) => `已經過了大約 ${h} 小時`,
    adjust: '時間不對？可以拉動調整',
    step3: '3. 這次之前，最近還漏過嗎？',
    prev: ['沒有', '漏過 1 次', '2 次以上'],
    takeNow: '現在補吃這一次',
    takeNowBody: (w: number) => `還在 ${w} 小時內，現在補吃，下一次照原本的時間吃就好。`,
    skip: '這次跳過，不要補',
    skipBody: (w: number) => `已經超過 ${w} 小時，這一次就不補了。下一次照原本的時間、原本的量吃。`,
    noRule: '單子上沒有寫這種藥的補吃時限',
    noRuleBody: '請看藥袋說明，或打電話問藥師、病房。先不要自己補吃。',
    never: '不管哪一種情況，都不要一次吃兩倍。',
    tellDoctor: '加上這次已經漏了兩次以上，請告訴醫師。',
    tellDoctorShort: '告訴醫師',
    logTaken: '我補吃了',
    logMissed: '記錄這次沒吃',
    done: '已記下',
    sourceNote: '這條規則出自 Cyclosporine 的用藥教育單。其他藥若藥袋寫法不同，以藥袋和藥師說明為準。',
    close: '關閉',
    reset: '重新開始',
  },
  en: {
    title: 'I forgot a dose. What now?',
    step1: '1. Which medicine?',
    step2: '2. When was it due?',
    late: (h: number) => `About ${h} hour${h === 1 ? '' : 's'} ago`,
    adjust: 'Not right? Drag to adjust',
    step3: '3. Any other missed doses recently?',
    prev: ['None', '1 before', '2 or more'],
    takeNow: 'Take this dose now',
    takeNowBody: (w: number) => `You're still within ${w} hours. Take it now, then the next dose at the usual time.`,
    skip: 'Skip this dose',
    skipBody: (w: number) => `It's been more than ${w} hours. Skip this one and take the next dose at the usual time and amount.`,
    noRule: 'The leaflet gives no catch-up window for this medicine',
    noRuleBody: 'Check the pharmacy label or call the pharmacist or ward. Don\'t catch up on your own yet.',
    never: 'Whatever happens, never take a double dose.',
    tellDoctor: 'Counting this one, that\'s two or more missed doses. Please tell the doctor.',
    tellDoctorShort: 'Tell the doctor',
    logTaken: 'I took it',
    logMissed: 'Log as missed',
    done: 'Saved',
    sourceNote: 'This rule comes from the cyclosporine drug leaflet. If another medicine\'s label says otherwise, follow the label and your pharmacist.',
    close: 'Close',
    reset: 'Start over',
  },
} as const;

export function MissedDoseHelper(props: {
  lang: Lang;
  meds: Med[];
  date: string;
  initial?: { medId: string; time: string } | null;
  onClose: () => void;
  onLog: (medId: string, time: string, status: 'taken' | 'missed') => void;
}) {
  const t = T[props.lang];
  const reduce = useReducedMotion();
  const scheduled = props.meds.filter((m) => !m.prn);
  const [medId, setMedId] = useState(props.initial?.medId ?? scheduled[0]?.id ?? '');
  const med = scheduled.find((m) => m.id === medId) ?? scheduled[0];
  const [time, setTime] = useState(props.initial?.time ?? med?.times[0] ?? '09:00');
  const [late, setLate] = useState(() => Math.round(hoursSince(props.date, props.initial?.time ?? med?.times[0] ?? '09:00')));
  const [prev, setPrev] = useState<number | null>(null);
  const [logged, setLogged] = useState(false);

  const pickMed = (m: Med) => {
    setMedId(m.id);
    setTime(m.times[0]);
    setLate(Math.round(hoursSince(props.date, m.times[0])));
    setLogged(false);
  };
  const pickTime = (tm: string) => {
    setTime(tm);
    setLate(Math.round(hoursSince(props.date, tm)));
    setLogged(false);
  };

  const win = med ? missedWindowHours(med.frequency) : null;
  const verdict = useMemo(() => {
    if (win == null) return 'unknown' as const;
    return late <= win ? ('take' as const) : ('skip' as const);
  }, [win, late]);

  if (!med) return null;
  const anim = reduce ? {} : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -8 } };

  return (
    <motion.div
      id="wl-missed-helper"
      className={s.helper}
      role="dialog"
      aria-modal="false"
      aria-labelledby="missed-title"
      initial={reduce ? false : { opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={reduce ? undefined : { opacity: 0, scale: 0.97 }}
    >
      <div className={s.helperHead}>
        <h2 id="missed-title">
          <AlarmClockOff size={20} aria-hidden /> {t.title}
        </h2>
        <button type="button" className={s.iconBtn} onClick={props.onClose} aria-label={t.close}>
          <X size={20} />
        </button>
      </div>

      <fieldset className={s.step}>
        <legend>{t.step1}</legend>
        <div className={ui.chips} role="radiogroup" onKeyDown={radioKeys}>
          {scheduled.map((m) => (
            // biome-ignore lint/a11y/useSemanticElements: styled ARIA radio group; radioKeys adds the arrow-key behaviour of native radios
            <button type="button" key={m.id} role="radio" aria-checked={m.id === med.id} className={ui.chip} onClick={() => pickMed(m)}>
              {m.name}
            </button>
          ))}
        </div>
        <p className={s.small}>{freqLabel(med.frequency, props.lang)}</p>
      </fieldset>

      <fieldset className={s.step}>
        <legend>{t.step2}</legend>
        <div className={ui.chips} role="radiogroup" onKeyDown={radioKeys}>
          {med.times.map((tm) => (
            // biome-ignore lint/a11y/useSemanticElements: styled ARIA radio group; radioKeys adds the arrow-key behaviour of native radios
            <button type="button" key={tm} role="radio" aria-checked={tm === time} className={ui.chip} onClick={() => pickTime(tm)}>
              {tm}
            </button>
          ))}
        </div>
        <label className={s.lateRow}>
          <span className={s.lateValue}>{t.late(late)}</span>
          <input
            type="range"
            min={0}
            max={24}
            step={1}
            value={late}
            onChange={(e) => {
              setLate(Number(e.target.value));
              setLogged(false);
            }}
            aria-label={t.adjust}
            className={s.range}
          />
          <span className={s.small}>{t.adjust}</span>
        </label>
      </fieldset>

      <fieldset className={s.step}>
        <legend>{t.step3}</legend>
        <div className={ui.chips} role="radiogroup" onKeyDown={radioKeys}>
          {t.prev.map((label, i) => (
            // biome-ignore lint/a11y/useSemanticElements: styled ARIA radio group; radioKeys adds the arrow-key behaviour of native radios
            <button type="button" key={label} role="radio" aria-checked={prev === i} className={ui.chip} onClick={() => setPrev(i)}>
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      <AnimatePresence mode="wait">
        <motion.div key={`${verdict}-${med.id}`} className={`${s.verdict} ${s[`verdict_${verdict}`]}`} {...anim} aria-live="polite">
          <div className={s.verdictIcon} aria-hidden>
            {verdict === 'take' ? <CircleCheck size={28} /> : verdict === 'skip' ? <CircleSlash size={28} /> : <Phone size={28} />}
          </div>
          <div>
            <h3>{verdict === 'take' ? t.takeNow : verdict === 'skip' ? t.skip : t.noRule}</h3>
            <p>{verdict === 'take' && win != null ? t.takeNowBody(win) : verdict === 'skip' && win != null ? t.skipBody(win) : t.noRuleBody}</p>
            <p className={s.never}>
              <strong>{t.never}</strong>
            </p>
            {verdict !== 'unknown' && (
              <div className={s.verdictActions}>
                {logged ? (
                  <span className={s.loggedTag}>
                    <CircleCheck size={16} aria-hidden /> {t.done}
                  </span>
                ) : (
                  <button type="button"
                    className={verdict === 'take' ? ui.btn : ui.btnGhost}
                    onClick={() => {
                      props.onLog(med.id, time, verdict === 'take' ? 'taken' : 'missed');
                      setLogged(true);
                    }}
                  >
                    {verdict === 'take' ? t.logTaken : t.logMissed} <ArrowRight size={16} aria-hidden />
                  </button>
                )}
              </div>
            )}
          </div>
        </motion.div>
      </AnimatePresence>

      <AnimatePresence>
        {prev != null && prev >= 1 && (
          <motion.div className={s.doctorNote} {...anim} role="alert">
            <Stethoscope size={20} aria-hidden />
            <p>
              <strong>{t.tellDoctorShort}</strong> {t.tellDoctor}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={s.helperFoot}>
        {MISSED_RULE && <SourceTag>{MISSED_RULE.source}</SourceTag>}
        <p className={s.small}>{t.sourceNote}</p>
        <button type="button"
          className={ui.btnGhost}
          onClick={() => {
            setPrev(null);
            setLogged(false);
            pickMed(scheduled[0]);
          }}
        >
          <RotateCcw size={16} aria-hidden /> {t.reset}
        </button>
      </div>
    </motion.div>
  );
}
