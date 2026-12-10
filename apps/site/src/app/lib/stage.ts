// 新帳號的「目前治療階段」：存在 localStorage，並在照護圈有時間軸權限時寫成時間軸事件，
// 讓「今天」與「歷程」有真實內容。示範模式不使用。
import { api, type TimelineEvent } from './api';

export const STAGES = ['newly', 'induction', 'consolidation', 'pretransplant', 'posttransplant', 'maintenance'] as const;
export type Stage = (typeof STAGES)[number];
export interface StageInfo { stage: Stage; diagnosedOn?: string; transplantOn?: string; savedAt: string }

/** 對應到後端時間軸的 phase（apps/api/src/lib/nutrition.ts 的 Phase）。 */
export const STAGE_PHASE: Record<Stage, string> = {
  newly: 'diagnosis', induction: 'induction', consolidation: 'consolidation',
  pretransplant: 'transplant', posttransplant: 'engraftment', maintenance: 'maintenance',
};

const PENDING_KEY = 'wl-stage-pending';
const key = (userId: string) => `wl-stage:${userId}`;

export function markStagePending() { try { localStorage.setItem(PENDING_KEY, '1'); } catch {} }
export function clearStagePending() { try { localStorage.removeItem(PENDING_KEY); } catch {} }
export function stagePending(): boolean { try { return localStorage.getItem(PENDING_KEY) === '1'; } catch { return false; } }

/** 路由判斷：剛註冊（有待辦旗標）且不是示範模式時，先顯示階段引導；設定頁與邀請連結不擋。 */
export function needsStageOnboarding(opts: { demo: boolean; pending: boolean; seg: string | undefined }): boolean {
  return !opts.demo && opts.pending && opts.seg !== 'settings' && opts.seg !== 'invite';
}

export function loadStage(userId: string): StageInfo | null {
  try {
    const raw = localStorage.getItem(key(userId));
    if (!raw) return null;
    const v = JSON.parse(raw) as StageInfo;
    return STAGES.includes(v.stage) ? v : null;
  } catch { return null; }
}
export function saveStageLocal(userId: string, info: StageInfo) {
  try { localStorage.setItem(key(userId), JSON.stringify(info)); } catch {}
}

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export interface PlannedEvent { date: string; phase: string; title: string }

/** 依使用者填的階段與日期，算出要寫進時間軸的事件（已存在同日同 phase 的事件會跳過）。 */
export function plannedEvents(info: StageInfo, labels: { diagnosis: string; transplant: string; current: string }, existing: Pick<TimelineEvent, 'date' | 'phase'>[] = [], today = todayISO()): PlannedEvent[] {
  const out: PlannedEvent[] = [];
  if (info.diagnosedOn) out.push({ date: info.diagnosedOn, phase: 'diagnosis', title: labels.diagnosis });
  if (info.transplantOn) out.push({ date: info.transplantOn, phase: 'transplant', title: labels.transplant });
  const phase = STAGE_PHASE[info.stage];
  const covered = out.some((e) => e.phase === phase && e.date <= today);
  if (!covered && info.stage !== 'newly') out.push({ date: today, phase, title: labels.current });
  if (!covered && info.stage === 'newly' && !info.diagnosedOn) out.push({ date: today, phase, title: labels.diagnosis });
  return out.filter((e) => !existing.some((x) => x.date === e.date && x.phase === e.phase));
}

/** 寫進照護圈時間軸；失敗不擋流程（資料仍留在本機）。 */
export async function syncStageToTimeline(circleId: string, events: (existing: TimelineEvent[]) => PlannedEvent[]): Promise<boolean> {
  try {
    const existing = await api.timeline(circleId).catch(() => [] as TimelineEvent[]);
    for (const e of events(existing)) await api.addTimelineEvent(circleId, e);
    return true;
  } catch { return false; }
}
