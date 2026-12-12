import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { PencilLine, RotateCcw, Syringe, TriangleAlert } from 'lucide-react';
import { seed, type Lang } from '../shared/api';
import { ui } from '../shared/ui';
import s from './allergy.module.css';

type Ev = (typeof seed.allergyEvents)[number];
export interface Episode {
  injection: { date: string; trigger: string };
  reaction: { date: string; symptomsZh: string; symptomsEn: string; reliefZh: string; reliefEn: string };
}

/** 把「注射→反應」配對成一組一組。 */
export function episodes(): Episode[] {
  const out: Episode[] = [];
  const evs: Ev[] = seed.allergyEvents;
  for (let i = 0; i < evs.length; i++) {
    const e = evs[i];
    if ('trigger' in e && e.trigger) {
      const next = evs[i + 1];
      if (next && 'symptomsZh' in next) {
        out.push({
          injection: { date: e.date, trigger: e.trigger },
          reaction: { date: next.date, symptomsZh: next.symptomsZh ?? "", symptomsEn: next.symptomsEn ?? "", reliefZh: next.reliefZh ?? "", reliefEn: next.reliefEn ?? "" },
        });
      }
    }
  }
  return out;
}

function daysBetween(a: string, b: string) {
  return Math.round((new Date(`${b}T00:00:00`).getTime() - new Date(`${a}T00:00:00`).getTime()) / 86_400_000);
}

const T = {
  'zh-TW': {
    title: '小盧自己找到的規律',
    sub: '把兩次過敏攤在同一張時間軸上，答案就跑出來了。',
    round: (n: number) => `第 ${n} 次`,
    injection: '打長效白血球生長激素',
    nextDay: (n: number) => (n === 1 ? '隔天' : `${n} 天後`),
    reaction: '全身過敏',
    relief: '後來',
    pattern: '兩次都一樣：打針後隔天，就起大片蕁麻疹。',
    drew: '小盧自己畫出這張圖',
    rx: '醫師的提醒',
    rxValue: '不要到休克性過敏就好',
    gap: '移植後過敏原會改變，這些過敏沒有記進病歷，只留在小盧畫的紙上。WannaLive 把它整理成醫師一眼看得懂的一頁。',
    replay: '重播',
  },
  en: {
    title: 'The pattern Lu found himself',
    sub: 'Put both reactions on one timeline and the answer appears.',
    round: (n: number) => `Episode ${n}`,
    injection: 'Long-acting G-CSF injection',
    nextDay: (n: number) => (n === 1 ? 'next day' : `${n} days later`),
    reaction: 'Whole-body allergy',
    relief: 'Then',
    pattern: 'Same both times: the day after the injection, widespread hives.',
    drew: 'Lu drew this chart by hand',
    rx: 'The doctor\'s advice',
    rxValue: 'Fine, as long as it isn\'t anaphylaxis',
    gap: 'His allergens would change after the transplant, so these reactions never went into the chart. They lived only on Lu\'s drawing. WannaLive turns it into one page a doctor can read at a glance.',
    replay: 'Replay',
  },
} as const;

export function PatternTimeline({ lang }: { lang: Lang }) {
  const t = T[lang];
  const reduce = useReducedMotion();
  const [run, setRun] = useState(0);
  const eps = episodes();
  const base = (i: number) => (reduce ? 0 : 0.3 + i * 1.4);
  const appear = (delay: number) =>
    reduce
      ? {}
      : { initial: { opacity: 0, y: 10 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true }, transition: { delay, duration: 0.5, ease: [0.22, 1, 0.36, 1] as const } };

  return (
    <section className={s.story} aria-labelledby="pattern-title" key={run}>
      <div className={s.storyHead}>
        <div>
          <h2 id="pattern-title">{t.title}</h2>
          <p className={s.muted}>{t.sub}</p>
        </div>
        <button type="button" className={ui.btnGhost} onClick={() => setRun((n) => n + 1)} aria-label={t.replay}>
          <RotateCcw size={16} aria-hidden />
        </button>
      </div>

      <ol className={s.episodes}>
        {eps.map((ep, i) => {
          const gap = daysBetween(ep.injection.date, ep.reaction.date);
          return (
            <li key={ep.injection.date} className={s.episode}>
              <motion.p className={s.round} {...appear(base(i))}>
                {t.round(i + 1)}
              </motion.p>
              <div className={s.track}>
                <motion.div className={`${s.node} ${s.nodeInj}`} {...appear(base(i) + 0.1)}>
                  <span className={s.nodeIcon} aria-hidden>
                    <Syringe size={20} />
                  </span>
                  <span className={s.nodeDate}>{ep.injection.date.slice(5).replace('-', '/')}</span>
                  <span className={s.nodeTitle}>{t.injection}</span>
                  <span className={s.nodeSub}>{ep.injection.trigger}</span>
                </motion.div>

                <div className={s.connector} aria-hidden>
                  <svg viewBox="0 0 100 24" preserveAspectRatio="none" className={s.arrowSvg} aria-hidden="true">
                    <motion.path
                      d="M2 12 H92"
                      className={s.arrowPath}
                      // 圓頭端點在 pathLength 為 0 時仍會畫出一個點，所以動畫開始前先隱藏
                      initial={reduce ? false : ({ pathLength: 0, opacity: 0 } as never)}
                      whileInView={{ pathLength: 1, opacity: 1 } as never}
                      viewport={{ once: true }}
                      transition={{
                        pathLength: { delay: base(i) + 0.5, duration: 0.6, ease: 'easeInOut' },
                        opacity: { delay: base(i) + 0.5, duration: 0.01 },
                      }}
                    />
                    <motion.path
                      d="M86 5 L96 12 L86 19"
                      className={s.arrowPath}
                      initial={reduce ? false : { opacity: 0 }}
                      whileInView={{ opacity: 1 }}
                      viewport={{ once: true }}
                      transition={{ delay: base(i) + 1.05 }}
                    />
                  </svg>
                  <motion.span className={s.nextDay} {...appear(base(i) + 0.7)}>
                    {t.nextDay(gap)}
                  </motion.span>
                </div>

                <motion.div
                  className={`${s.node} ${s.nodeReact}`}
                  initial={reduce ? false : { opacity: 0, scale: 0.85 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: base(i) + 1.1, type: 'spring', stiffness: 260, damping: 14 }}
                >
                  <span className={s.nodeIcon} aria-hidden>
                    <TriangleAlert size={20} />
                  </span>
                  <span className={s.nodeDate}>{ep.reaction.date.slice(5).replace('-', '/')}</span>
                  <span className={s.nodeTitle}>{t.reaction}</span>
                  <span className={s.nodeSub}>{lang === 'zh-TW' ? ep.reaction.symptomsZh : ep.reaction.symptomsEn}</span>
                </motion.div>
              </div>
              <motion.p className={s.relief} {...appear(base(i) + 1.3)}>
                {t.relief}{lang === 'zh-TW' ? '：' : ': '}{lang === 'zh-TW' ? ep.reaction.reliefZh : ep.reaction.reliefEn}
              </motion.p>
            </li>
          );
        })}
      </ol>

      <motion.p
        className={s.pattern}
        initial={reduce ? false : { opacity: 0, scale: 0.95 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true }}
        transition={{ delay: base(eps.length) , duration: 0.5 }}
      >
        {t.pattern}
      </motion.p>

      <div className={s.contrast}>
        <motion.div className={s.drew} {...appear(base(eps.length) + 0.4)}>
          <PencilLine size={22} aria-hidden />
          <strong>{t.drew}</strong>
        </motion.div>
        <motion.div className={s.rx} {...appear(base(eps.length) + 0.8)}>
          <span className={s.rxLabel}>{t.rx}</span>
          <motion.span
            className={s.stamp}
            initial={reduce ? false : { opacity: 0, scale: 1.6, rotate: -14 }}
            whileInView={{ opacity: 1, scale: 1, rotate: -6 }}
            viewport={{ once: true }}
            transition={{ delay: base(eps.length) + 1.2, type: 'spring', stiffness: 300, damping: 15 }}
          >
            {lang === 'zh-TW' ? `「${t.rxValue}」` : `"${t.rxValue}"`}
          </motion.span>
        </motion.div>
      </div>
      <motion.p className={s.gap} {...appear(base(eps.length) + 1.6)}>
        {t.gap}
      </motion.p>
    </section>
  );
}
