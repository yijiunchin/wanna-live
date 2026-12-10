import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Role, Scope } from '@wannalive/care';
import type { CircleRef, User } from './api';

export interface Session {
  user: User;
  circle: CircleRef | null;
  role: Role;
  scopes: Scope[];
  can: (s: Scope) => boolean;
  refresh: () => void;
  logout: () => void;
}

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('SessionContext missing');
  return s;
}

/** 簡單的資料載入 hook：回傳 data、error、loading 與 reload。 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error?: unknown; loading: boolean }>({ loading: true });
  const [tick, setTick] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: callers pass the deps for fn, like useEffect
  const run = useCallback(fn, deps);
  // biome-ignore lint/correctness/useExhaustiveDependencies: tick is the trigger for reload()
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    run().then(
      (data) => alive && setState({ data, loading: false }),
      (error) => alive && setState({ error, loading: false }),
    );
    return () => { alive = false; };
  }, [run, tick]);
  return { ...state, reload: () => setTick((x) => x + 1), setData: (d: T) => setState({ data: d, loading: false }) };
}
