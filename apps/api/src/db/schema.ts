import { sqliteTable, text, integer, real, primaryKey, index } from 'drizzle-orm/sqlite-core';

// 依 CONTRACT.md「資料庫」一節。時間一律存 ISO 8601 字串（UTC，結尾 Z）；日期存 YYYY-MM-DD（Asia/Taipei）。

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  displayName: text('display_name').notNull(),
  role: text('role').notNull(),
  locale: text('locale').notNull().default('zh-TW'),
  createdAt: text('created_at').notNull(),
});

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(), // SHA-256(token) hex
    userId: text('user_id').notNull(),
    expiresAt: text('expires_at').notNull(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

export const circles = sqliteTable('circles', {
  id: text('id').primaryKey(),
  patientUserId: text('patient_user_id').notNull(),
  name: text('name').notNull(),
  createdAt: text('created_at').notNull(),
});

export const circleMembers = sqliteTable(
  'circle_members',
  {
    circleId: text('circle_id').notNull(),
    userId: text('user_id').notNull(),
    role: text('role').notNull(),
    scopes: text('scopes').notNull(), // JSON array
    relation: text('relation'),
    invitedAt: text('invited_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.circleId, t.userId] }), index('circle_members_user_idx').on(t.userId)],
);

export const invites = sqliteTable('invites', {
  code: text('code').primaryKey(),
  circleId: text('circle_id').notNull(),
  role: text('role').notNull(),
  createdBy: text('created_by').notNull(),
  expiresAt: text('expires_at').notNull(),
});

export const preferences = sqliteTable('preferences', {
  userId: text('user_id').primaryKey(),
  json: text('json').notNull(),
});

export const timelineEvents = sqliteTable(
  'timeline_events',
  {
    id: text('id').primaryKey(),
    circleId: text('circle_id').notNull(),
    date: text('date').notNull(),
    phase: text('phase').notNull(),
    title: text('title').notNull(),
    detail: text('detail'),
    createdBy: text('created_by'),
  },
  (t) => [index('timeline_circle_idx').on(t.circleId, t.date)],
);

export const medications = sqliteTable(
  'medications',
  {
    id: text('id').primaryKey(),
    circleId: text('circle_id').notNull(),
    name: text('name').notNull(),
    generic: text('generic'),
    dose: text('dose'),
    frequency: text('frequency').notNull(),
    timesJson: text('times_json'), // 可選：自訂服藥時間 ["09:00","21:00"]
    startDate: text('start_date'),
    days: integer('days'),
    notes: text('notes'),
  },
  (t) => [index('medications_circle_idx').on(t.circleId)],
);

export const doseLogs = sqliteTable(
  'dose_logs',
  {
    id: text('id').primaryKey(),
    medicationId: text('medication_id').notNull(),
    scheduledAt: text('scheduled_at').notNull(),
    takenAt: text('taken_at'),
    status: text('status').notNull(), // taken/missed/skipped
  },
  (t) => [index('dose_logs_med_idx').on(t.medicationId, t.scheduledAt)],
);

export const labs = sqliteTable(
  'labs',
  {
    id: text('id').primaryKey(),
    circleId: text('circle_id').notNull(),
    date: text('date').notNull(),
    dayOffset: integer('day_offset'),
    wbc: real('wbc'),
    hb: real('hb'),
    plt: real('plt'),
  },
  (t) => [index('labs_circle_idx').on(t.circleId, t.date)],
);

export const symptomLogs = sqliteTable(
  'symptom_logs',
  {
    id: text('id').primaryKey(),
    circleId: text('circle_id').notNull(),
    loggedAt: text('logged_at').notNull(),
    kind: text('kind').notNull(), // allergy/nausea/fever/mood/trigger/…
    severity: integer('severity'), // 0–5
    note: text('note'),
    photoKey: text('photo_key'),
  },
  (t) => [index('symptoms_circle_idx').on(t.circleId, t.loggedAt)],
);

export const meals = sqliteTable(
  'meals',
  {
    id: text('id').primaryKey(),
    circleId: text('circle_id').notNull(),
    date: text('date').notNull(),
    slot: text('slot').notNull(), // breakfast/lunch/dinner/snack
    plan: text('plan'),
    eatenPct: integer('eaten_pct'),
    note: text('note'),
  },
  (t) => [index('meals_circle_idx').on(t.circleId, t.date)],
);

export const wallPosts = sqliteTable(
  'wall_posts',
  {
    id: text('id').primaryKey(),
    circleId: text('circle_id').notNull(),
    authorUserId: text('author_user_id').notNull(),
    body: text('body').notNull(),
    kind: text('kind').notNull(), // cheer/diary/milestone
    deliverOn: text('deliver_on'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [index('wall_circle_idx').on(t.circleId, t.createdAt)],
);

export const reminders = sqliteTable(
  'reminders',
  {
    id: text('id').primaryKey(),
    circleId: text('circle_id').notNull(),
    targetUserId: text('target_user_id').notNull(),
    kind: text('kind').notNull(), // med/meal/appointment/checkin/family-nudge
    dueAt: text('due_at').notNull(),
    payloadJson: text('payload_json'),
    doneAt: text('done_at'),
  },
  (t) => [index('reminders_target_idx').on(t.targetUserId, t.dueAt), index('reminders_circle_idx').on(t.circleId, t.dueAt)],
);

export const aiMessages = sqliteTable(
  'ai_messages',
  {
    id: text('id').primaryKey(),
    circleId: text('circle_id').notNull(),
    userId: text('user_id').notNull(),
    role: text('role').notNull(), // user/assistant
    content: text('content').notNull(),
    provider: text('provider'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [index('ai_messages_circle_idx').on(t.circleId, t.createdAt)],
);

// 契約外的輔助表：登入失敗次數（防暴力破解）。
export const loginAttempts = sqliteTable(
  'login_attempts',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    attemptedAt: text('attempted_at').notNull(),
  },
  (t) => [index('login_attempts_email_idx').on(t.email, t.attemptedAt)],
);

// 治療費用頁的試算輸入（逐日估算與按月記帳），每個照護圈一份。json 結構見 src/lib/finance-plan.ts。
export const financePlans = sqliteTable('finance_plans', {
  circleId: text('circle_id').primaryKey(),
  json: text('json').notNull(),
  updatedBy: text('updated_by').notNull(),
  updatedAt: text('updated_at').notNull(),
});
