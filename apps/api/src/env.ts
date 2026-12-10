import type { Role, Scope } from '@wannalive/care';

export type Env = {
  DB: D1Database;
  UPLOADS: R2Bucket;
  AI: Ai;
  ASSETS: Fetcher;
  /** 可選：覆寫 Workers AI 模型 */
  WL_AI_MODEL?: string;
};

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  locale: string;
}

export interface Membership {
  circleId: string;
  role: Role;
  scopes: Scope[];
  patientUserId: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: { user: SessionUser; member: Membership };
};
