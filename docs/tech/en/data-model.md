---
title: Data model
description: D1 tables, columns and relationships, plus roles and default scopes.
sidebar:
  order: 3
---

WannaLive stores structured data in Cloudflare D1 (database `wannalive-db`, binding `DB`). The Drizzle schema lives in `apps/api/src/db/schema.ts`. Uploaded files such as symptom photos go to R2 (`wannalive-uploads`, binding `UPLOADS`); tables store only the `photo_key`.

## Relationships

```mermaid
erDiagram
  users ||--o{ sessions : has
  users ||--o| preferences : has
  users ||--o{ circles : "is patient of"
  circles ||--o{ circle_members : has
  users ||--o{ circle_members : joins
  circles ||--o{ invites : issues
  circles ||--o{ timeline_events : has
  circles ||--o{ medications : has
  medications ||--o{ dose_logs : has
  circles ||--o{ labs : has
  circles ||--o{ symptom_logs : has
  circles ||--o{ meals : has
  circles ||--o{ wall_posts : has
  circles ||--o{ reminders : has
  circles ||--o{ ai_messages : has
  users ||--o{ ai_messages : sends
  circles ||--o| finance_plans : has
```

Text version:

- A user (`users`) can have many `sessions` and one `preferences` row.
- A care circle (`circles`) belongs to one patient (`patient_user_id`) and links to many members through `circle_members`.
- A circle has invites, timeline events, medications, labs, symptoms, meals, wall posts, reminders and AI messages, plus at most one treatment cost plan (`finance_plans`).
- Each dose log (`dose_logs`) belongs to one medication (`medications`).

## Tables

### `users`

| Column | Description |
|---|---|
| `id` | text, primary key |
| `email` | unique |
| `password_hash` | Password hash |
| `display_name` | Display name |
| `role` | Role |
| `locale` | Language |
| `created_at` | Created at |

### `sessions`

| Column | Description |
|---|---|
| `id` | text, primary key; SHA-256 of a random token |
| `user_id` | User |
| `expires_at` | Expiry |

### `circles`

| Column | Description |
|---|---|
| `id` | Circle |
| `patient_user_id` | Patient |
| `name` | Name |
| `created_at` | Created at |

### `circle_members`

| Column | Description |
|---|---|
| `circle_id` | Circle |
| `user_id` | Member |
| `role` | Role in this circle |
| `scopes` | Scopes, JSON array |
| `relation` | Relationship to the patient, for example "mom" |
| `invited_at` | Invited at |

### `invites`

| Column | Description |
|---|---|
| `code` | Primary key, invite code |
| `circle_id` | Circle |
| `role` | Invited role |
| `created_by` | Creator |
| `expires_at` | Expiry |

### `preferences`

| Column | Description |
|---|---|
| `user_id` | Primary key |
| `json` | Preferences: food likes, reminder times, tone, font size, AI provider and more |

### `timeline_events`

| Column | Description |
|---|---|
| `id` | Event |
| `circle_id` | Circle |
| `date` | Date |
| `phase` | Treatment phase |
| `title` | Title |
| `detail` | Detail |
| `created_by` | Creator |

`phase` values used in the seed: `diagnosis`, `induction`, `consolidation`, `event`, `discharge`, `transplant`, `engraftment`, `maintenance`.

### `medications`

| Column | Description |
|---|---|
| `id` | Medication |
| `circle_id` | Circle |
| `name` | Brand name |
| `generic` | Generic name |
| `dose` | Dose |
| `frequency` | Frequency, for example `QD` or `Q12H` |
| `times_json` | Dose times |
| `start_date` | Start date |
| `days` | Number of days |
| `notes` | Notes |

### `dose_logs`

| Column | Description |
|---|---|
| `id` | Log |
| `medication_id` | Medication |
| `scheduled_at` | Scheduled time |
| `taken_at` | Time taken |
| `status` | `taken`, `missed`, `skipped` |

### `labs`

| Column | Description |
|---|---|
| `id` | Record |
| `circle_id` | Circle |
| `date` | Date |
| `day_offset` | Relative day; the seed counts from transplant day (D0, `transplantDay0`) |
| `wbc` | White blood cells (/µL) |
| `hb` | Hemoglobin (g/dL) |
| `plt` | Platelets (/µL) |

Units come from the seed's `bloodCounts.unit`.

### `symptom_logs`

| Column | Description |
|---|---|
| `id` | Log |
| `circle_id` | Circle |
| `logged_at` | Logged at |
| `kind` | `allergy`, `nausea`, `fever`, `mood` and more |
| `severity` | 0–5 |
| `note` | Note |
| `photo_key` | R2 object key, optional |

### `meals`

| Column | Description |
|---|---|
| `id` | Record |
| `circle_id` | Circle |
| `date` | Date |
| `slot` | `breakfast`, `lunch`, `dinner`, `snack` |
| `plan` | Planned dishes |
| `eaten_pct` | Share eaten |
| `note` | Note |

### `wall_posts`

| Column | Description |
|---|---|
| `id` | Post |
| `circle_id` | Circle |
| `author_user_id` | Author |
| `body` | Body |
| `kind` | `cheer`, `diary`, `milestone` |
| `deliver_on` | Optional; deliver on a given date or event |
| `created_at` | Created at |

### `reminders`

| Column | Description |
|---|---|
| `id` | Reminder |
| `circle_id` | Circle |
| `target_user_id` | Who gets the reminder |
| `kind` | `med`, `meal`, `appointment`, `checkin`, `family-nudge` |
| `due_at` | Due at |
| `payload_json` | Payload |
| `done_at` | Done at |

Every 15 minutes (`*/15 * * * *`), the Worker's scheduled job writes today's and tomorrow's reminders for each care circle (ids are deterministic, so reruns don't duplicate them) and deletes reminders completed more than 30 days ago. See [Architecture](/docs/en/tech/architecture/#scheduled-job).

### `ai_messages`

| Column | Description |
|---|---|
| `id` | Message |
| `circle_id` | Circle |
| `user_id` | User |
| `role` | `user`, `assistant` |
| `content` | Content |
| `provider` | The AI provider that produced the reply |
| `created_at` | Created at |

### `finance_plans`

The inputs on the treatment costs page, one row per care circle, read and written through `GET/PUT /api/circles/:id/finance-plan`.

| Column | Description |
|---|---|
| `circle_id` | Care circle (primary key) |
| `json` | Inputs for the day-by-day estimate, the month-by-month ledger, the first-year reserve and the course estimate; see `apps/api/src/lib/finance-plan.ts` for the shape and validation. `year` and `course` are optional; older saves don't have them |
| `updated_by` | User who last changed it |
| `updated_at` | When it was last changed |

## Roles and default scopes

Roles and default scopes are defined by `DEFAULT_SCOPES` in `packages/care/src/index.ts`. The patient can adjust each member's scopes one by one.

| Role | `timeline` | `meds` | `labs` | `nutrition` | `allergy` | `mood` | `wall` | `finance` |
|---|---|---|---|---|---|---|---|---|
| `patient` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `family` | ✓ | ✓ | | ✓ | ✓ | ✓ | ✓ | ✓ |
| `case_manager` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | |
| `doctor` | ✓ | ✓ | ✓ | | ✓ | | | |
| `caregiver` | | ✓ | | ✓ | ✓ | | ✓ | |
| `friend` | | | | | | ✓ | ✓ | |
