// 新帳號引導：選目前治療階段與關鍵日期；「今天」頁顯示「接下來可能會發生什麼」。
// 文字放在本檔而非 i18n.ts，避免與其他功能爭用共用字典；內容是一般衛教資訊，不是醫療建議。
import { useState, type SubmitEvent } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Compass, FlaskConical, Pill, Users, Utensils, Wallet, type LucideIcon } from 'lucide-react';
import { useI18n } from '../i18n';
import { isDemo } from '../lib/api';
import { href, navigate } from '../lib/router';
import { useSession } from '../lib/session';
import {
  STAGES, clearStagePending, loadStage, plannedEvents, saveStageLocal, syncStageToTimeline,
  type Stage, type StageInfo,
} from '../lib/stage';
import { Card, Page, PageHeader } from './ui';

type L = 'zh-TW' | 'en';
type Link = 'meds' | 'nutrition' | 'labs' | 'circle' | 'finance';

const UI = {
  'zh-TW': {
    obTitle: '病人現在在哪個階段？',
    obLead: '選一個最接近的階段，App 會告訴你接下來大概會遇到什麼、可以先看哪些頁面。之後隨時可以在設定裡修改。',
    stageLegend: '目前治療階段',
    diagnosedOn: '確診日',
    diagnosedHint: '大概的日期也可以',
    transplantOn: '移植日（選填）',
    transplantHint: '已移植或已排定日期再填',
    save: '儲存，去看今天',
    saveSettings: '儲存階段',
    saved: '已儲存',
    skip: '先跳過，之後再設定',
    saveErr: '已存在這台裝置，但沒能寫進照護圈時間軸。',
    settingsTitle: '治療階段',
    settingsLead: '用來調整「今天」頁的提醒；有照護圈時也會寫進時間軸。',
    nextTitle: '接下來可能會發生什麼',
    nextNote: '這是一般資訊，不能取代醫療建議。每個人的療程不同，請以醫療團隊的說明為準。',
    nextUse: '可以先用這幾頁',
    setupTitle: '告訴我們目前的治療階段',
    setupLead: '選好階段後，這裡會說明接下來可能會遇到什麼。',
    setupBtn: '設定治療階段',
    edit: '修改階段',
    evDiagnosis: '確診',
    evTransplant: '幹細胞移植（D0）',
    evCurrent: (s: string) => `目前階段：${s}`,
  },
  en: {
    obTitle: 'Where is the patient in treatment right now?',
    obLead: 'Pick the closest stage and the app will tell you what usually comes next and which pages to open first. You can change it any time in Settings.',
    stageLegend: 'Current treatment stage',
    diagnosedOn: 'Diagnosis date',
    diagnosedHint: 'A rough date is fine',
    transplantOn: 'Transplant date (optional)',
    transplantHint: 'Only if done or scheduled',
    save: 'Save and see today',
    saveSettings: 'Save stage',
    saved: 'Saved',
    skip: 'Skip for now',
    saveErr: 'Saved on this device, but it could not be added to the circle’s timeline.',
    settingsTitle: 'Treatment stage',
    settingsLead: 'Used for the tips on Today. With a care circle it is also added to the timeline.',
    nextTitle: 'What may happen next',
    nextNote: 'General information only. Every treatment is different; follow your care team. This is not medical advice.',
    nextUse: 'Pages to start with',
    setupTitle: 'Tell us the current treatment stage',
    setupLead: 'Once you pick a stage, this card explains what may come next.',
    setupBtn: 'Set treatment stage',
    edit: 'Change stage',
    evDiagnosis: 'Diagnosis',
    evTransplant: 'Stem-cell transplant (D0)',
    evCurrent: (s: string) => `Current stage: ${s}`,
  },
} as const;

const STAGE_LABEL: Record<L, Record<Stage, string>> = {
  'zh-TW': {
    newly: '剛確診', induction: '誘導化療', consolidation: '鞏固化療',
    pretransplant: '準備移植', posttransplant: '移植後恢復', maintenance: '維持治療與門診追蹤',
  },
  en: {
    newly: 'Just diagnosed', induction: 'Induction chemo', consolidation: 'Consolidation chemo',
    pretransplant: 'Preparing for transplant', posttransplant: 'Recovering after transplant', maintenance: 'Maintenance and follow-up',
  },
};

const NEXT: Record<L, Record<Stage, string[]>> = {
  'zh-TW': {
    newly: [
      '醫療團隊通常會再安排幾項檢查，確認疾病類型後才決定治療計畫。',
      '可能很快就要住院開始治療，可以先準備住院用品，安排請假與照顧分工。',
      '把想問的問題記下來，回診時一次問清楚；也可以邀家人加入照護圈一起看。',
    ],
    induction: [
      '化療後一到兩週，血球常會降到最低，比較容易感染，病房可能會限制探病。',
      '飲食通常要特別注意衛生，例如避開生食，細節以醫院衛教為準。',
      '發燒或畏寒，通常要馬上告訴醫護人員。',
      '這個療程結束後，通常會做檢查看治療效果。',
    ],
    consolidation: [
      '鞏固化療常分成好幾個療程，住院和回家休養會交替。',
      '每個療程後血球會先掉再回升，可以在「檢驗」頁記下數值看趨勢。',
      '醫療團隊可能會開始討論後續是否需要移植。',
    ],
    pretransplant: [
      '移植前通常會有一連串身體評估，也要找到合適的捐贈者。',
      '住進移植病房前，常會先做較強的前置化療，可能要隔離好幾週。',
      '家人可以先排好照顧和探視的分工，用「照護圈」同步近況。',
    ],
    posttransplant: [
      '移植後的頭幾週到幾個月，重點常是等血球回升、預防感染，並留意排斥反應。',
      '藥物種類多、服藥時間固定，可以用「用藥」頁記錄與提醒。',
      '回診和抽血會比較頻繁，飲食限制也可能持續一段時間，以醫院衛教為準。',
    ],
    maintenance: [
      '可能需要長期每天吃藥，並定期回門診抽血追蹤。',
      '生活會慢慢恢復，但仍要留意感染和藥物副作用，有變化就記下來。',
      '長期藥費可能是一筆負擔，可以用「費用」頁估算，也可以找醫院社工或個管師討論。',
    ],
  },
  en: {
    newly: [
      'The care team usually runs a few more tests to confirm the exact type before deciding on a treatment plan.',
      'A hospital stay may start soon. Pack essentials and sort out time off and who helps with what.',
      'Write questions down and ask them all at the next visit. You can invite family to the care circle too.',
    ],
    induction: [
      'One to two weeks after chemo, blood counts often hit their lowest point and infections are more likely; visits may be limited.',
      'Food hygiene usually matters more, such as avoiding raw food. Follow the hospital’s own guidance.',
      'Fever or chills are often treated as a reason to tell the care team straight away.',
      'Tests at the end of this course usually show how well treatment worked.',
    ],
    consolidation: [
      'Consolidation is often given in several courses, alternating hospital stays and rest at home.',
      'Counts drop and recover after each course. Log the numbers on Labs to see the trend.',
      'The care team may start discussing whether a transplant is needed.',
    ],
    pretransplant: [
      'Before a transplant there is usually a series of health checks and a search for a suitable donor.',
      'Stronger conditioning chemo often comes first, followed by several weeks in isolation.',
      'Family can plan caregiving and visits now and share updates in the care circle.',
    ],
    posttransplant: [
      'The first weeks to months usually focus on counts recovering, avoiding infection and watching for rejection-type reactions.',
      'There are many medicines on fixed schedules. Use Meds to log doses and get reminders.',
      'Clinic visits and blood tests are more frequent, and food rules may continue for a while. Follow the hospital’s guidance.',
    ],
    maintenance: [
      'Daily medicine may continue for a long time, with regular clinic visits and blood tests.',
      'Life slowly returns to normal, but keep an eye on infections and side effects and note any changes.',
      'Long-term drug costs can add up. Estimate them on Costs, or ask the hospital social worker or case manager.',
    ],
  },
};

const LINKS: Record<Stage, Link[]> = {
  newly: ['circle', 'meds', 'finance'],
  induction: ['labs', 'nutrition', 'meds'],
  consolidation: ['labs', 'meds', 'nutrition'],
  pretransplant: ['circle', 'nutrition', 'labs'],
  posttransplant: ['meds', 'labs', 'nutrition'],
  maintenance: ['meds', 'labs', 'finance'],
};
const LINK_META: Record<Link, { icon: LucideIcon; zh: string; en: string; tone: string }> = {
  meds: { icon: Pill, zh: '用藥', en: 'Meds', tone: 'var(--wl-sunrise)' },
  nutrition: { icon: Utensils, zh: '營養', en: 'Nutrition', tone: 'var(--wl-leaf)' },
  labs: { icon: FlaskConical, zh: '檢驗', en: 'Labs', tone: 'var(--wl-sky)' },
  circle: { icon: Users, zh: '照護圈', en: 'Care circle', tone: 'var(--wl-rose)' },
  finance: { icon: Wallet, zh: '費用', en: 'Costs', tone: 'var(--wl-gold)' },
};

const useL = (): L => (useI18n().lang === 'en' ? 'en' : 'zh-TW');

function StageForm({ submitLabel, onDone, secondary }: { submitLabel: string; onDone: () => void; secondary?: { label: string; onClick: () => void } }) {
  const l = useL();
  const u = UI[l];
  const s = useSession();
  const prev = loadStage(s.user.id);
  const [stage, setStage] = useState<Stage>(prev?.stage ?? 'newly');
  const [diagnosedOn, setDiagnosedOn] = useState(prev?.diagnosedOn ?? '');
  const [transplantOn, setTransplantOn] = useState(prev?.transplantOn ?? '');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<'' | 'saved' | 'partial'>('');

  const submit = async (e: SubmitEvent) => {
    e.preventDefault();
    setBusy(true); setStatus('');
    const info: StageInfo = { stage, diagnosedOn: diagnosedOn || undefined, transplantOn: transplantOn || undefined, savedAt: new Date().toISOString() };
    saveStageLocal(s.user.id, info);
    let ok = true;
    if (s.circle && s.can('timeline') && !isDemo()) {
      const labels = { diagnosis: u.evDiagnosis, transplant: u.evTransplant, current: u.evCurrent(STAGE_LABEL[l][stage]) };
      ok = await syncStageToTimeline(s.circle.id, (existing) => plannedEvents(info, labels, existing));
    }
    setBusy(false);
    setStatus(ok ? 'saved' : 'partial');
    // 引導流程：本機已存好就繼續；設定頁則停留並顯示結果。
    if (ok || secondary) onDone();
  };

  return (
    <form className="wl-form" onSubmit={submit}>
      <fieldset className="wl-fieldset">
        <legend>{u.stageLegend}</legend>
        <div className="wl-role-pick compact" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(10rem, 1fr))' }}>
          {STAGES.map((st) => (
            <label key={st} className="wl-role-opt" style={{ ['--tone' as string]: 'var(--wl-sunrise)' }} data-on={stage === st}>
              <input type="radio" name="wl-stage" value={st} checked={stage === st} onChange={() => setStage(st)} />
              <span>{STAGE_LABEL[l][st]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.9rem' }}>
        <label className="wl-field"><span>{u.diagnosedOn}</span>
          <input type="date" value={diagnosedOn} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDiagnosedOn(e.target.value)} />
          <small className="wl-muted wl-small" style={{ fontWeight: 400 }}>{u.diagnosedHint}</small>
        </label>
        <label className="wl-field"><span>{u.transplantOn}</span>
          <input type="date" value={transplantOn} onChange={(e) => setTransplantOn(e.target.value)} />
          <small className="wl-muted wl-small" style={{ fontWeight: 400 }}>{u.transplantHint}</small>
        </label>
      </div>
      {status === 'partial' && <p className="wl-form-err" role="alert">{u.saveErr}</p>}
      {status === 'saved' && !secondary && <p className="wl-muted wl-small" role="status">{u.saved}</p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
        <button type="submit" className="wl-btn wl-btn-primary" disabled={busy}>
          {busy ? <span className="wl-sunspin sm" /> : <>{submitLabel}<ArrowRight size={16} aria-hidden="true" /></>}
        </button>
        {secondary && <button type="button" className="wl-btn wl-btn-ghost" onClick={secondary.onClick} disabled={busy}>{secondary.label}</button>}
      </div>
    </form>
  );
}

/** 註冊後的全頁引導。完成或跳過後回到「今天」。 */
export function StageOnboarding() {
  const u = UI[useL()];
  const s = useSession();
  const done = () => { clearStagePending(); navigate('/today'); s.refresh(); };
  return (
    <Page>
      <PageHeader eyebrow="WannaLive" title={u.obTitle} lead={u.obLead} />
      <Card tone="var(--wl-sunrise)">
        <StageForm submitLabel={u.save} onDone={done} secondary={{ label: u.skip, onClick: done }} />
      </Card>
    </Page>
  );
}

/** 設定頁的「治療階段」卡片。 */
export function StageSettingsCard() {
  const u = UI[useL()];
  if (isDemo()) return null;
  return (
    <Card tone="var(--wl-sunrise)" aria-labelledby="stage-settings-h">
      <h2 id="stage-settings-h" className="wl-card-title"><Compass size={18} aria-hidden="true" />{u.settingsTitle}</h2>
      <p className="wl-muted wl-small">{u.settingsLead}</p>
      <StageForm submitLabel={u.saveSettings} onDone={clearStagePending} />
    </Card>
  );
}

/** 「今天」頁：依目前階段說明接下來可能會發生什麼。示範模式不顯示。 */
export function StageNextCard() {
  const l = useL();
  const u = UI[l];
  const s = useSession();
  if (isDemo()) return null;
  const info = loadStage(s.user.id);
  if (!info) {
    return (
      <Card tone="var(--wl-sunrise)" aria-labelledby="stage-next-h">
        <h2 id="stage-next-h" className="wl-card-title"><Compass size={18} aria-hidden="true" />{u.setupTitle}</h2>
        <p className="wl-muted">{u.setupLead}</p>
        <a className="wl-btn wl-btn-primary" style={{ width: 'fit-content' }} href={href('/settings')}>{u.setupBtn}<ArrowRight size={16} aria-hidden="true" /></a>
      </Card>
    );
  }
  return (
    <Card tone="var(--wl-sunrise)" aria-labelledby="stage-next-h">
      <p className="wl-eyebrow" style={{ margin: 0 }}>{STAGE_LABEL[l][info.stage]}</p>
      <h2 id="stage-next-h" className="wl-card-title"><Compass size={18} aria-hidden="true" />{u.nextTitle}</h2>
      <ul style={{ margin: 0, paddingInlineStart: '1.2rem', display: 'grid', gap: '0.35rem' }}>
        {NEXT[l][info.stage].map((x) => <li key={x}>{x}</li>)}
      </ul>
      <p className="wl-small" style={{ margin: 0, fontWeight: 650 }}>{u.nextUse}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        {LINKS[info.stage].map((k) => {
          const m = LINK_META[k];
          const Icon = m.icon;
          return (
            <motion.a key={k} className="wl-btn wl-btn-ghost" href={href(`/${k}`)} style={{ ['--tone' as string]: m.tone }} whileTap={{ scale: 0.97 }}>
              <Icon size={16} aria-hidden="true" style={{ color: m.tone }} />{l === 'en' ? m.en : m.zh}
            </motion.a>
          );
        })}
      </div>
      <p className="wl-muted wl-small" style={{ margin: 0 }}>{u.nextNote}</p>
      <a className="wl-small" href={href('/settings')}>{u.edit}</a>
    </Card>
  );
}
