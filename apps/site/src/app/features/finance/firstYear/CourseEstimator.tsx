// 依預估療程回推準備金：移植舊版 ALL-Demo.html 的「預估療程試算」。計算在 @wannalive/finance 的 estimateCourse。
import { useMemo, type Dispatch, type SetStateAction } from 'react';
import { CircleAlert, Plus, RotateCcw, Stethoscope, Trash2 } from 'lucide-react';
import { courseDaysFromYears, estimateCourse } from '@wannalive/finance';
import type { Lang } from '../../../i18n';
import { Card, SectionTitle, ui } from '../../health/shared/ui';
import { DEFAULT_COURSE, newCourseEventId, type CourseForm } from '../lib/plan';
import { COURSE_TEXT, dayLabel } from './text';
import s from './firstYear.module.css';

export default function CourseEstimator({ lang, form, setForm }: { lang: Lang; form: CourseForm; setForm: Dispatch<SetStateAction<CourseForm>> }) {
  const t = COURSE_TEXT[lang];
  const set = (patch: Partial<CourseForm>) => setForm((f) => ({ ...f, ...patch }));
  const patchEvent = (id: number, patch: Partial<CourseForm['events'][number]>) =>
    setForm((f) => ({ ...f, events: f.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));

  const out = useMemo(() => {
    try {
      const years = form.years.trim() === '' ? Number.NaN : Number(form.years);
      const duration = courseDaysFromYears(years);
      const num = (v: string) => (v.trim() === '' ? Number.NaN : Number(v));
      const events = form.events.map((e) => ({ type: e.type, day: num(e.day), amount: num(e.amount) }));
      const cash = num(form.cash);
      const result = estimateCourse(duration, cash, num(form.reserve), num(form.interval), num(form.fee), events);
      return { ok: true as const, duration, cash, result, outside: events.filter((e) => e.day > duration).length };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
    }
  }, [form]);

  const interval = Math.max(1, Math.round(Number(form.interval)) || 30);
  const field = (key: 'years' | 'cash' | 'reserve' | 'interval' | 'fee', label: string, extra: Record<string, string | number> = {}) => (
    <label className={ui.field}>
      <span>{label}</span>
      <input className={ui.input} type="number" min={0} {...extra} value={form[key]} onChange={(e) => set({ [key]: e.target.value })} />
    </label>
  );

  return (
    <>
      <Card aria-label={t.title}>
        <SectionTitle icon={<Stethoscope size={18} />} hint={t.lead}>
          {t.title}
        </SectionTitle>
        <div className={s.courseGrid}>
          {field('years', t.years, { step: 'any', max: 100 })}
          {field('cash', t.cash)}
          {field('reserve', t.reserve)}
          {field('interval', t.interval, { min: 1, max: 36500 })}
          {field('fee', t.fee)}
        </div>
        <p className={s.hint}>{t.feeNote(interval)}</p>

        <h3 className={s.heading}>{t.events}</h3>
        <div className={s.courseEvents}>
          {form.events.map((e) => (
            <div key={e.id} className={s.courseEvent}>
              <label className={ui.field}>
                <span>{t.type}</span>
                <select className={ui.input} value={e.type} onChange={(x) => patchEvent(e.id, { type: x.target.value as 'expense' | 'claim' })}>
                  <option value="expense">{t.expense}</option>
                  <option value="claim">{t.claim}</option>
                </select>
              </label>
              <label className={ui.field}>
                <span>{t.day}</span>
                <input className={ui.input} type="number" min={1} max={36500} value={e.day} onChange={(x) => patchEvent(e.id, { day: x.target.value })} />
              </label>
              <label className={ui.field}>
                <span>{t.amount}</span>
                <input className={ui.input} type="number" min={0} value={e.amount} onChange={(x) => patchEvent(e.id, { amount: x.target.value })} />
              </label>
              <button type="button" className={ui.btnGhost} aria-label={t.remove} onClick={() => set({ events: form.events.filter((x) => x.id !== e.id) })}>
                <Trash2 size={16} aria-hidden /> {t.removeShort}
              </button>
            </div>
          ))}
        </div>
        <div className={s.presets}>
          <button
            type="button"
            className={ui.btnGhost}
            onClick={() => set({ events: [...form.events, { id: newCourseEventId(), type: 'expense', day: '1', amount: '0' }] })}
          >
            <Plus size={16} aria-hidden /> {t.add}
          </button>
          <button type="button" className={ui.btnGhost} onClick={() => setForm(DEFAULT_COURSE())}>
            <RotateCcw size={16} aria-hidden /> {t.reset}
          </button>
        </div>
        <p className={s.hint}>{t.eventsNote}</p>
      </Card>

      <Card aria-label={t.title} className={s.result}>
        {out.ok ? (
          <div className={s.courseResult} role="status">
            <strong>{t.resultTitle(out.result.K)}</strong>
            <p>
              {t.resultBody(
                form.years.trim(),
                out.duration,
                out.cash,
                out.result.plan[0] ? t.firstNeed(dayLabel(out.result.plan[0].d, lang), out.result.plan[0].amount) : t.firstNone,
              )}
            </p>
            <p>{t.gap(Math.max(0, out.result.K - out.cash))}</p>
            {out.outside > 0 && <p>{t.outside(out.outside)}</p>}
          </div>
        ) : (
          <p className={s.err} role="alert">
            <CircleAlert size={16} aria-hidden /> {out.error}
          </p>
        )}
      </Card>
    </>
  );
}
