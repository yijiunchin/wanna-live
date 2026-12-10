import { DEFAULT_SCOPES, ROLES, type Role, type Scope } from '@wannalive/care';

export const ALL_SCOPES: Scope[] = ['timeline', 'meds', 'labs', 'nutrition', 'allergy', 'mood', 'wall', 'finance'];

export function isRole(r: unknown): r is Role {
  return typeof r === 'string' && (ROLES as string[]).includes(r);
}

export function defaultScopes(role: Role): Scope[] {
  return [...DEFAULT_SCOPES[role]];
}

/** 解析 DB 內的 scopes JSON，丟掉不認得的值。 */
export function parseScopes(json: string | null | undefined): Scope[] {
  try {
    const arr = JSON.parse(json ?? '[]');
    if (!Array.isArray(arr)) return [];
    return arr.filter((s): s is Scope => (ALL_SCOPES as string[]).includes(s));
  } catch {
    return [];
  }
}

export function sanitizeScopes(input: unknown): Scope[] | null {
  if (!Array.isArray(input)) return null;
  if (!input.every((s) => typeof s === 'string' && (ALL_SCOPES as string[]).includes(s))) return null;
  return [...new Set(input as Scope[])];
}

export function hasScope(scopes: Scope[], s: Scope): boolean {
  return scopes.includes(s);
}

/** 症狀紀錄：mood 類需要 mood 範圍，其他（過敏、噁心、發燒…）需要 allergy 範圍。 */
export function symptomScope(kind: string): Scope {
  return kind === 'mood' ? 'mood' : 'allergy';
}

export function filterSymptoms<T extends { kind: string }>(rows: T[], scopes: Scope[]): T[] {
  return rows.filter((r) => scopes.includes(symptomScope(r.kind)));
}

export interface OverviewParts {
  patient: unknown;
  today: { meds: unknown[]; meals: unknown[]; appointments: unknown[] };
  latestLabs: unknown;
  moodTrend: unknown[];
  wallHighlights: unknown[];
  nudges: unknown[];
}

/** 依 scopes 清空看不到的欄位。欄位對應：meds→meds、meals→nutrition、appointments→timeline、labs→labs、mood→mood、wall→wall。 */
export function filterOverview(o: OverviewParts, scopes: Scope[]): OverviewParts & { hidden: string[] } {
  const hidden: string[] = [];
  const pick = <T>(s: Scope, v: T, empty: T, name: string): T => {
    if (scopes.includes(s)) return v;
    hidden.push(name);
    return empty;
  };
  return {
    patient: o.patient,
    today: {
      meds: pick('meds', o.today.meds, [], 'today.meds'),
      meals: pick('nutrition', o.today.meals, [], 'today.meals'),
      appointments: pick('timeline', o.today.appointments, [], 'today.appointments'),
    },
    latestLabs: pick('labs', o.latestLabs, null, 'latestLabs'),
    moodTrend: pick('mood', o.moodTrend, [], 'moodTrend'),
    wallHighlights: pick('wall', o.wallHighlights, [], 'wallHighlights'),
    nudges: o.nudges,
    hidden,
  };
}
