// 正式帳號：開頁時讀回照護圈存的費用試算，之後每次修改停頓一下就自動存檔。
// 示範模式不讀也不存。讀取失敗時不存檔，避免用預設值蓋掉伺服器上原有的資料。
import { useEffect, useRef, useState } from 'react';
import { apiGet, apiPut } from '../../health/shared/api';
import { isDemo } from '../../../lib/api';
import { fromPlan, toPlan, type FinanceForm, type FinancePlan } from './plan';

export type SaveState = 'demo' | 'loading' | 'loadFailed' | 'idle' | 'saving' | 'saved' | 'error';
interface PlanReply {
  plan: FinancePlan | null;
  updatedAt: string | null;
}

export const SAVE_DELAY_MS = 800;

export function usePlanSync(circleId: string, form: FinanceForm, apply: (f: FinanceForm) => void): SaveState {
  const [demo] = useState(isDemo);
  const [state, setState] = useState<SaveState>(demo ? 'demo' : 'loading');
  const lastSaved = useRef<string | null>(null);
  const current = JSON.stringify(toPlan(form));
  const currentRef = useRef(current);
  currentRef.current = current;
  const applyRef = useRef(apply);
  applyRef.current = apply;

  useEffect(() => {
    if (demo) return;
    let alive = true;
    setState('loading');
    apiGet<PlanReply>(`/circles/${encodeURIComponent(circleId)}/finance-plan`).then((r) => {
      if (!alive) return;
      if (!r || !('plan' in r)) {
        setState('loadFailed');
        return;
      }
      if (r.plan) {
        const f = fromPlan(r.plan);
        lastSaved.current = JSON.stringify(toPlan(f));
        applyRef.current(f);
        setState('saved');
      } else {
        lastSaved.current = currentRef.current;
        setState('idle');
      }
    });
    return () => {
      alive = false;
    };
  }, [circleId, demo]);

  // 只依「能不能存」決定是否排程；不要依 state，否則 setState('saving') 會取消正在進行的存檔。
  const ready = state !== 'demo' && state !== 'loading' && state !== 'loadFailed';
  useEffect(() => {
    if (!ready || current === lastSaved.current) return;
    let alive = true;
    const timer = setTimeout(() => {
      setState('saving');
      apiPut<PlanReply>(`/circles/${encodeURIComponent(circleId)}/finance-plan`, { plan: JSON.parse(current) }).then((r) => {
        if (!alive) return;
        if (r) {
          lastSaved.current = current;
          setState('saved');
        } else {
          setState('error');
        }
      });
    }, SAVE_DELAY_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [current, circleId, ready]);

  return state;
}
