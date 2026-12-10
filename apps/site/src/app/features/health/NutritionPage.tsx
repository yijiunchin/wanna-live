import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, Ban, BedDouble, Check, CupSoda, Drumstick, FileWarning, GlassWater, Leaf, Minus, Pencil, Plus, RotateCcw, Scale, Soup, Sparkles, UtensilsCrossed, X, Zap } from 'lucide-react';
import { apiGet, apiPost, loadLocal, saveLocal, todayISO, type Lang } from './shared/api';
import { Card, OfflineNote, Page, PageHero, SectionTitle, SourceTag, ui } from './shared/ui';
import {
  AVOID, CONFLICT, LOCAL_PLAN, PRINCIPLES, applyCustom, avoidHits, cacheSuggested, loadCustomMenu, normalizePlan, planExtras, saveCustomMenu, suggestDishes,
  type CustomMenu, type Meal, type ServerExtras,
} from './nutrition/plan';
import ReferenceBadge from '../../components/ReferenceBadge';
import s from './nutrition/nutrition.module.css';

const PCTS = [0, 25, 50, 75, 100];

const T = {
  'zh-TW': {
    eyebrow: '營養',
    title: '今天吃什麼',
    lead: '少量多餐、清淡、全熟。吃了多少點一下就好，家人也看得到。',
    planTitle: '一日菜單',
    planHint: '依飲食禁忌與目前階段排的示範菜單；實際請依醫療團隊或營養師建議。',
    slots: { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '點心' },
    hospitalMeal: '醫院餐',
    eaten: '吃了多少',
    protein: '有蛋白質',
    inpatient: '住院模式',
    inpatientOn: '住院中：醫院供餐，這裡幫你記吃了多少、喝了多少，方便跟護理師說。',
    inpatientOff: '在家照護中。住院時打開，提醒會換成病房的節奏。',
    reminders: '今天的提醒',
    remindersHint: '做完點一下。',
    rWeigh: '量體重',
    rMeal: (n: string) => n,
    rWater: '喝水',
    proteinTitle: '蛋白質',
    proteinHint: (a: string, b: number) => `有蛋白質的餐吃了 ${a} / ${b} 份`,
    waterTitle: '喝水',
    waterHint: (n: number, g: number) => `${n} / ${g} 杯`,
    waterGoal: '目標杯數（請依醫療團隊建議調整）',
    weightTitle: '今天的體重',
    weightHint: '每天量一次，留意有沒有水腫。',
    weightSave: '記下',
    kg: '公斤',
    conflictTitle: '資訊打架了',
    docA: '出院叮囑單',
    docAText: '「飲食無特殊限制」',
    docB: '藥物衛教單',
    docBText: (n: number) => `列了 ${n} 項禁忌`,
    avoidTitle: '先不要吃',
    avoidHint: '每一項都附上原因與出處。',
    principlesTitle: '吃的原則',
    disclaimer: '飲食建議僅供參考，以醫療團隊與營養師的指示為準。',
    vs: '對照',
    edit: '改菜單',
    customTag: '自訂',
    resetAll: '全部恢復建議菜單',
    inputLabel: (slot: string) => `${slot}想吃或吃了什麼`,
    inputPh: '輸入菜名，例如：蒸蛋、地瓜粥',
    add: '加入',
    remove: (x: string) => `移除 ${x}`,
    noDish: '還沒有菜，從右邊的推薦挑，或自己輸入。',
    suggestTitle: '推薦這一餐',
    suggestHint: '全熟、清淡，已避開「先不要吃」清單。點一下加入。',
    warnTitle: '這在「先不要吃」清單上',
    mealWarn: '這餐有「先不要吃」的東西',
    save: '儲存',
    cancel: '取消',
    reset: '恢復建議',
  },
  en: {
    eyebrow: 'Nutrition',
    title: 'What to eat today',
    lead: 'Small, light, fully cooked meals. Tap how much was eaten — family can see it too.',
    planTitle: 'One-day plan',
    planHint: 'A sample plan built around the food cautions and current stage. Follow your care team or dietitian.',
    slots: { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' },
    hospitalMeal: 'Hospital meal',
    eaten: 'Eaten',
    protein: 'Protein',
    inpatient: 'Inpatient mode',
    inpatientOn: 'In hospital: meals come from the ward. Log how much was eaten and drunk so you can tell the nurse.',
    inpatientOff: 'Caring at home. Turn this on during a hospital stay to switch to the ward\'s rhythm.',
    reminders: 'Today\'s reminders',
    remindersHint: 'Tap when done.',
    rWeigh: 'Weigh in',
    rMeal: (n: string) => n,
    rWater: 'Water',
    proteinTitle: 'Protein',
    proteinHint: (a: string, b: number) => `${a} of ${b} protein meals eaten`,
    waterTitle: 'Water',
    waterHint: (n: number, g: number) => `${n} / ${g} cups`,
    waterGoal: 'Cup goal (adjust to your care team\'s advice)',
    weightTitle: 'Today\'s weight',
    weightHint: 'Once a day, to catch fluid build-up.',
    weightSave: 'Save',
    kg: 'kg',
    conflictTitle: 'The papers disagree',
    docA: 'Discharge sheet',
    docAText: '"No dietary restrictions"',
    docB: 'Drug leaflets',
    docBText: (n: number) => `List ${n} things to avoid`,
    avoidTitle: 'Avoid for now',
    avoidHint: 'Each with its reason and source.',
    principlesTitle: 'Eating principles',
    disclaimer: 'For reference only. Follow your care team and dietitian.',
    vs: 'vs',
    edit: 'Edit menu',
    customTag: 'Custom',
    resetAll: 'Reset all to suggested',
    inputLabel: (slot: string) => `What will you eat or did you eat for ${slot.toLowerCase()}?`,
    inputPh: 'Type a dish, e.g. steamed egg',
    add: 'Add',
    remove: (x: string) => `Remove ${x}`,
    noDish: 'No dishes yet. Pick from the suggestions or type your own.',
    suggestTitle: 'Suggested for this meal',
    suggestHint: 'Fully cooked, light, and clear of the avoid list. Tap to add.',
    warnTitle: 'This is on the avoid list',
    mealWarn: 'Something in this meal is on the avoid list',
    save: 'Save',
    cancel: 'Cancel',
    reset: 'Use suggested',
  },
} as const;

interface DayLog {
  eaten: Record<string, number>;
  water: number;
  goal: number;
  weight?: number;
  done: Record<string, boolean>;
}

export default function NutritionPage({ circleId, lang }: { circleId: string; lang: 'zh-TW' | 'en' }) {
  const t = T[lang];
  const reduce = useReducedMotion();
  const date = todayISO();
  const key = `wl-nutrition-${circleId}-${date}`;
  const modeKey = `wl-nutrition-inpatient-${circleId}`;
  const [plan, setPlan] = useState<Meal[]>(LOCAL_PLAN);
  const [offline, setOffline] = useState(false);
  const [inpatient, setInpatient] = useState(false);
  const [log, setLog] = useState<DayLog>({ eaten: {}, water: 0, goal: 8, done: {} });
  const [weightDraft, setWeightDraft] = useState('');
  const [extras, setExtras] = useState<ServerExtras>({ reminders: null, hydrationZh: null, hydrationEn: null });
  const [custom, setCustom] = useState<CustomMenu>({});
  const [editing, setEditing] = useState<string | null>(null);
  const menu = useMemo(() => applyCustom(plan, custom), [plan, custom]);

  useEffect(() => {
    setCustom(loadCustomMenu(circleId));
  }, [circleId]);

  const saveMeal = (m: Meal, dishes: string[] | null) => {
    const next = { ...custom };
    if (dishes) next[m.id] = { slot: m.slot, time: m.time, dishes };
    else delete next[m.id];
    setCustom(next);
    saveCustomMenu(circleId, next);
    setEditing(null);
  };
  const resetAll = () => {
    setCustom({});
    saveCustomMenu(circleId, {});
    setEditing(null);
  };

  useEffect(() => {
    setLog(loadLocal<DayLog>(key, { eaten: {}, water: 0, goal: 8, done: {} }));
    setInpatient(loadLocal<boolean>(modeKey, false));
  }, [key, modeKey]);

  useEffect(() => {
    let alive = true;
    apiGet(`/circles/${encodeURIComponent(circleId)}/nutrition-plan?date=${date}&inpatient=${inpatient ? 1 : 0}`).then((json) => {
      if (!alive) return;
      const p = normalizePlan(json);
      if (p) {
        setPlan(p);
        cacheSuggested(circleId, p);
        setExtras(planExtras(json));
        // 後端記錄的進食比例（其他裝置或家人看到的也是這份）覆蓋本機暫存。
        void apiGet<{ meals?: { slot: string; plan?: string | null; eatenPct?: number | null }[] }>(
          `/circles/${encodeURIComponent(circleId)}/meals?date=${date}`,
        ).then((mj) => {
          if (!alive || !mj?.meals?.length) return;
          const eaten: Record<string, number> = {};
          const shown = applyCustom(p, loadCustomMenu(circleId));
          for (const row of [...mj.meals].reverse()) {
            const m = shown.find((x) => x.slot === row.slot && (x.zh === row.plan || x.en === row.plan));
            if (m && typeof row.eatenPct === 'number') eaten[m.id] = row.eatenPct;
          }
          if (Object.keys(eaten).length) setLog((l) => ({ ...l, eaten: { ...l.eaten, ...eaten } }));
        });
      } else setOffline(true);
    });
    return () => {
      alive = false;
    };
  }, [circleId, date, inpatient]);

  const update = (fn: (l: DayLog) => DayLog) =>
    setLog((prev) => {
      const next = fn(prev);
      saveLocal(key, next);
      return next;
    });

  const setEaten = (m: Meal, pct: number) => {
    update((l) => ({ ...l, eaten: { ...l.eaten, [m.id]: pct } }));
    void apiPost(`/circles/${encodeURIComponent(circleId)}/meals`, { date, slot: m.slot, plan: lang === 'zh-TW' ? m.zh : m.en, eatenPct: pct });
  };

  const proteinMeals = menu.filter((m) => m.protein);
  const proteinDone = proteinMeals.reduce((sum, m) => sum + (log.eaten[m.id] ?? 0) / 100, 0);
  const proteinPct = proteinMeals.length ? proteinDone / proteinMeals.length : 0;
  const waterPct = log.goal ? Math.min(1, log.water / log.goal) : 0;

  const reminders = useMemo(() => {
    type R = { id: string; time: string; label: string; icon: 'weigh' | 'meal' | 'water' };
    if (extras.reminders) {
      return extras.reminders
        .map((x, i): R => {
          const label = lang === 'zh-TW' ? x.zh : x.en;
          const icon = /水|water|drink/i.test(label) ? 'water' : /體重|weigh/i.test(label) ? 'weigh' : 'meal';
          return { id: `srv-${i}-${x.time}`, time: x.time, label, icon };
        })
        .sort((a, b) => a.time.localeCompare(b.time));
    }
    const r: R[] = [{ id: 'weigh', time: '07:00', label: t.rWeigh, icon: 'weigh' }];
    for (const m of plan) r.push({ id: `meal-${m.id}`, time: m.time, label: t.slots[m.slot], icon: 'meal' });
    for (const h of [9, 11, 14, 16, 20]) r.push({ id: `water-${h}`, time: `${String(h).padStart(2, '0')}:00`, label: t.rWater, icon: 'water' });
    return r.sort((a, b) => a.time.localeCompare(b.time));
  }, [plan, t, extras, lang]);

  const toggleInpatient = () => {
    const v = !inpatient;
    setInpatient(v);
    saveLocal(modeKey, v);
  };

  return (
    <Page>
      <PageHero icon={<Soup size={26} />} eyebrow={t.eyebrow} title={t.title} lead={t.lead} tone="gold">
        <button className={s.modeSwitch} role="switch" aria-checked={inpatient} onClick={toggleInpatient}>
          <span className={s.modeTrack} aria-hidden>
            <motion.span className={s.modeThumb} layout={!reduce} transition={{ type: 'spring', stiffness: 500, damping: 30 }}>
              <BedDouble size={14} />
            </motion.span>
          </span>
          <span>
            <strong>{t.inpatient}</strong>
            <span className={s.modeDesc}>{inpatient ? t.inpatientOn : t.inpatientOff}</span>
          </span>
        </button>
      </PageHero>

      <OfflineNote lang={lang} show={offline} />

      <ReferenceBadge />
      <Card className={s.conflict} aria-label={t.conflictTitle}>
        <div className={s.conflictHead}>
          <FileWarning size={22} aria-hidden />
          <h2>{t.conflictTitle}</h2>
        </div>
        <div className={s.docs}>
          <motion.div className={`${s.doc} ${s.docA}`} initial={reduce ? false : { rotate: -4, x: -10, opacity: 0 }} whileInView={{ rotate: -2, x: 0, opacity: 1 }} viewport={{ once: true }}>
            <span className={s.docLabel}>{t.docA}</span>
            <strong>{t.docAText}</strong>
          </motion.div>
          <span className={s.vs} aria-hidden>
            <Zap size={22} />
          </span>
          <motion.div className={`${s.doc} ${s.docB}`} initial={reduce ? false : { rotate: 4, x: 10, opacity: 0 }} whileInView={{ rotate: 2, x: 0, opacity: 1 }} viewport={{ once: true }} transition={{ delay: 0.15 }}>
            <span className={s.docLabel}>{t.docB}</span>
            <strong>{t.docBText(AVOID.length)}</strong>
          </motion.div>
        </div>
        <p className={s.conflictText}>{lang === 'zh-TW' ? CONFLICT.zh : CONFLICT.en}</p>
      </Card>

      <AnimatePresence initial={false}>
        {inpatient && (
          <motion.div
            className={s.inpatientWrap}
            initial={reduce ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={reduce ? undefined : { opacity: 0, height: 0 }}
          >
            <Card aria-label={t.reminders}>
              <SectionTitle icon={<BedDouble size={18} />} hint={t.remindersHint}>
                {t.reminders}
              </SectionTitle>
              <div className={s.reminders}>
                {reminders.map((r) => {
                  const done = !!log.done[r.id];
                  return (
                    <button key={r.id} className={`${s.reminder} ${s[`r_${r.icon}`]}`} aria-pressed={done} onClick={() => update((l) => ({ ...l, done: { ...l.done, [r.id]: !done } }))}>
                      {r.icon === 'weigh' ? <Scale size={14} aria-hidden /> : r.icon === 'water' ? <GlassWater size={14} aria-hidden /> : <UtensilsCrossed size={14} aria-hidden />}
                      <span className={s.rTime}>{r.time}</span> {r.label}
                      {done && <Check size={14} aria-hidden />}
                    </button>
                  );
                })}
              </div>

              <div className={s.meters}>
                <div className={s.meter}>
                  <div className={s.meterHead}>
                    <Drumstick size={16} aria-hidden /> <strong>{t.proteinTitle}</strong>
                    <span className={s.muted}>{t.proteinHint(proteinDone.toFixed(proteinDone % 1 ? 1 : 0), proteinMeals.length)}</span>
                  </div>
                  <div className={ui.progress}>
                    <motion.div className={ui.progressBar} initial={false} animate={{ width: `${proteinPct * 100}%` }} transition={{ duration: reduce ? 0 : 0.6 }} />
                  </div>
                </div>
                <div className={s.meter}>
                  <div className={s.meterHead}>
                    <CupSoda size={16} aria-hidden /> <strong>{t.waterTitle}</strong>
                    <span className={s.muted}>{t.waterHint(log.water, log.goal)}</span>
                  </div>
                  <div className={s.cups} aria-hidden>
                    {Array.from({ length: log.goal }).map((_, i) => (
                      <motion.span key={i} className={`${s.cup} ${i < log.water ? s.cupFull : ''}`} animate={i < log.water && !reduce ? { scale: [1, 1.2, 1] } : undefined} />
                    ))}
                  </div>
                  <div className={s.waterBtns}>
                    <button className={ui.btnGhost} onClick={() => update((l) => ({ ...l, water: Math.max(0, l.water - 1) }))} aria-label="-1">
                      <Minus size={16} />
                    </button>
                    <button className={ui.btn} onClick={() => update((l) => ({ ...l, water: l.water + 1 }))}>
                      <Plus size={16} aria-hidden /> {lang === 'zh-TW' ? '喝了一杯' : 'One cup'}
                    </button>
                  </div>
                  {(lang === 'zh-TW' ? extras.hydrationZh : extras.hydrationEn) && <p className={s.muted}>{lang === 'zh-TW' ? extras.hydrationZh : extras.hydrationEn}</p>}
                  <label className={s.goalRow}>
                    <span className={s.muted}>{t.waterGoal}</span>
                    <input className={`${ui.input} ${s.goalInput}`} type="number" min={1} max={20} value={log.goal} onChange={(e) => update((l) => ({ ...l, goal: Math.max(1, Math.min(20, Number(e.target.value) || 1)) }))} />
                  </label>
                </div>
                <div className={s.meter}>
                  <div className={s.meterHead}>
                    <Scale size={16} aria-hidden /> <strong>{t.weightTitle}</strong>
                    {log.weight != null && (
                      <span className={s.weightVal}>
                        {log.weight} {t.kg}
                      </span>
                    )}
                  </div>
                  <p className={s.muted}>{t.weightHint}</p>
                  <form
                    className={s.weightForm}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const w = Number(weightDraft);
                      if (w > 0) update((l) => ({ ...l, weight: w, done: { ...l.done, weigh: true } }));
                      setWeightDraft('');
                    }}
                  >
                    <input className={ui.input} type="number" step="0.1" min={0} inputMode="decimal" placeholder={t.kg} value={weightDraft} onChange={(e) => setWeightDraft(e.target.value)} aria-label={t.weightTitle} />
                    <button className={ui.btnSoft} type="submit">
                      {t.weightSave}
                    </button>
                  </form>
                </div>
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <Card aria-label={t.planTitle}>
        <SectionTitle icon={<UtensilsCrossed size={18} />} hint={t.planHint}>
          {t.planTitle}
        </SectionTitle>
        {Object.keys(custom).length > 0 && (
          <button className={`${ui.btnGhost} ${s.resetAll}`} onClick={resetAll}>
            <RotateCcw size={14} aria-hidden /> {t.resetAll}
          </button>
        )}
        <ol className={s.meals}>
          {menu.map((m, i) => {
            const pct = log.eaten[m.id];
            const warn = m.dishes.some((x) => avoidHits(`${x.zh} ${x.en}`).length > 0);
            return (
              <motion.li key={m.id} className={s.meal} initial={reduce ? false : { opacity: 0, x: -10 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }}>
                <div className={s.mealHead}>
                  <span className={s.mealTime}>{m.time}</span>
                  <strong>{t.slots[m.slot]}</strong>
                  {inpatient && <span className={s.tag}>{t.hospitalMeal}</span>}
                  {m.protein && (
                    <span className={`${s.tag} ${s.tagProtein}`}>
                      <Drumstick size={12} aria-hidden /> {t.protein}
                    </span>
                  )}
                  {m.custom && <span className={`${s.tag} ${s.tagCustom}`}>{t.customTag}</span>}
                  {editing !== m.id && (
                    <button className={s.editBtn} onClick={() => setEditing(m.id)} aria-label={`${t.slots[m.slot]} ${t.edit}`}>
                      <Pencil size={14} aria-hidden /> {t.edit}
                    </button>
                  )}
                </div>
                {editing === m.id ? (
                  <MealEditor
                    meal={m}
                    lang={lang}
                    onSave={(dishes) => saveMeal(m, dishes)}
                    onReset={() => saveMeal(m, null)}
                    onCancel={() => setEditing(null)}
                  />
                ) : (
                  <>
                    <ul className={s.dishes}>
                      {m.dishes.map((x, j) => (
                        <li key={`${x.zh}-${j}`} className={`${s.dish} ${avoidHits(`${x.zh} ${x.en}`).length ? s.dishBad : ''}`}>
                          {lang === 'zh-TW' ? x.zh : x.en}
                        </li>
                      ))}
                    </ul>
                    {warn && (
                      <p className={s.warnLine} role="note">
                        <AlertTriangle size={14} aria-hidden /> {t.mealWarn}
                      </p>
                    )}
                  </>
                )}
                <div className={s.eatenRow} role="radiogroup" aria-label={`${t.slots[m.slot]} ${t.eaten}`}>
                  <span className={s.muted}>{t.eaten}</span>
                  {PCTS.map((p) => (
                    <button key={p} role="radio" aria-checked={pct === p} className={s.pctBtn} onClick={() => setEaten(m, p)}>
                      <span className={s.bowl} aria-hidden>
                        <span className={s.bowlFill} style={{ height: `${p}%` }} />
                      </span>
                      {p}%
                    </button>
                  ))}
                </div>
              </motion.li>
            );
          })}
        </ol>
      </Card>

      <Card aria-label={t.avoidTitle}>
        <SectionTitle icon={<Ban size={18} />} hint={t.avoidHint}>
          {t.avoidTitle}
        </SectionTitle>
        <ul className={s.avoid}>
          {AVOID.map((a) => (
            <li key={a.id} className={s.avoidItem}>
              <span className={s.avoidIcon} aria-hidden>
                <Ban size={16} />
              </span>
              <div>
                <strong>{lang === 'zh-TW' ? a.zh : a.en}</strong>
                <p>{lang === 'zh-TW' ? a.reasonZh : a.reasonEn}</p>
                <SourceTag>{a.source}</SourceTag>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Card aria-label={t.principlesTitle}>
        <SectionTitle icon={<Leaf size={18} />}>{t.principlesTitle}</SectionTitle>
        <ul className={s.principles}>
          {PRINCIPLES.map((p) => (
            <li key={p.en}>{lang === 'zh-TW' ? p.zh : p.en}</li>
          ))}
        </ul>
        <p className={ui.disclaimer}>{t.disclaimer}</p>
      </Card>
    </Page>
  );
}

function MealEditor({ meal, lang, onSave, onReset, onCancel }: { meal: Meal; lang: Lang; onSave: (dishes: string[]) => void; onReset: () => void; onCancel: () => void }) {
  const t = T[lang];
  const zh = lang === 'zh-TW';
  const [draft, setDraft] = useState<string[]>(() => meal.dishes.map((x) => (zh ? x.zh : x.en)));
  const [typed, setTyped] = useState('');
  const hits = avoidHits(typed);
  const recs = suggestDishes(meal.slot, draft, typed);
  const add = (raw: string) => {
    const parts = raw.split(/[、，,;；]/).map((x) => x.trim()).filter(Boolean);
    if (!parts.length) return;
    setDraft((cur) => [...cur, ...parts.filter((x) => !cur.includes(x))]);
    setTyped('');
  };
  const inputId = `meal-input-${meal.id}`;
  return (
    <div className={s.editor}>
      <div className={s.editorMain}>
        <label htmlFor={inputId} className={s.muted}>
          {t.inputLabel(t.slots[meal.slot])}
        </label>
        {draft.length ? (
          <ul className={s.dishes}>
            {draft.map((x) => (
              <li key={x} className={`${s.dish} ${avoidHits(x).length ? s.dishBad : ''}`}>
                {x}
                <button className={s.dishX} onClick={() => setDraft((cur) => cur.filter((y) => y !== x))} aria-label={t.remove(x)}>
                  <X size={12} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={s.muted}>{t.noDish}</p>
        )}
        <form
          className={s.addForm}
          onSubmit={(e) => {
            e.preventDefault();
            add(typed);
          }}
        >
          <input id={inputId} className={ui.input} value={typed} placeholder={t.inputPh} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          <button className={ui.btnSoft} type="submit" disabled={!typed.trim()}>
            <Plus size={14} aria-hidden /> {t.add}
          </button>
        </form>
        {hits.length > 0 && (
          <div className={s.warnBox} role="alert">
            <strong>
              <AlertTriangle size={14} aria-hidden /> {t.warnTitle}
            </strong>
            {hits.map((a) => (
              <p key={a.id}>
                {zh ? `${a.zh}：${a.reasonZh}` : `${a.en}: ${a.reasonEn}`}
              </p>
            ))}
          </div>
        )}
      </div>
      <aside className={s.suggest} aria-label={t.suggestTitle} aria-live="polite">
        <strong className={s.suggestTitle}>
          <Sparkles size={14} aria-hidden /> {t.suggestTitle}
        </strong>
        <span className={s.muted}>{t.suggestHint}</span>
        <div className={s.recs}>
          {recs.map((x) => (
            <button key={x.zh} className={s.rec} onClick={() => add(zh ? x.zh : x.en)}>
              <Plus size={12} aria-hidden /> {zh ? x.zh : x.en}
            </button>
          ))}
        </div>
      </aside>
      <div className={s.editorActions}>
        <button className={ui.btn} onClick={() => onSave(typed.trim() ? [...draft, ...typed.split(/[、，,;；]/).map((x) => x.trim()).filter((x) => x && !draft.includes(x))] : draft)}>
          <Check size={14} aria-hidden /> {t.save}
        </button>
        <button className={ui.btnGhost} onClick={onCancel}>
          {t.cancel}
        </button>
        {meal.custom && (
          <button className={ui.btnGhost} onClick={onReset}>
            <RotateCcw size={14} aria-hidden /> {t.reset}
          </button>
        )}
      </div>
    </div>
  );
}
