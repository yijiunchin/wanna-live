---
title: Architecture
description: WannaLive's system context, containers and runtime flows, using arc42 as a checklist and C4 diagrams.
sidebar:
  order: 1
---

This page uses [arc42](https://arc42.org/) as a checklist. Sections that don't apply are marked "Not applicable". `CONTRACT.md` is the source of truth for interfaces.

## 1. Introduction and goals

WannaLive is an AI case manager in your pocket, plus a care circle where the patient, family, case managers, doctors, caregivers and friends take part together. The demo data is the de-identified real treatment history of a teammate, Lu (a pseudonym).

Architecture goals:

- One person can deploy and maintain it: one Cloudflare Worker, one domain, one language.
- Free by default: AI runs on Workers AI by default, and users can bring their own key (BYOK).
- Privacy first: data is filtered by role and scopes, and keys are never stored.
- Bilingual: Traditional Chinese (default) and English.

## 2. Constraints

| Type | Constraint |
|---|---|
| Runtime | Cloudflare Workers (`compatibility_date` `2026-12-01`, `nodejs_compat`) |
| Language and tools | TypeScript, pnpm workspace, Turborepo |
| Data | D1 (SQLite) and R2 (uploads); no real personal data |
| Domain | `wannalive.yijiun.com`, served by a single Worker |
| License | AGPL-3.0 |
| Process | `CONTRACT.md` defines every cross-package interface |

## 3. Context and scope

### C4 system context

```mermaid
flowchart TB
  patient["Patient<br/>patient"]
  circle["Care circle members<br/>family, caregiver, friend"]
  pro["Health professionals<br/>case_manager, doctor"]
  wl["WannaLive<br/>site, app, docs, API"]
  wai["Cloudflare Workers AI<br/>default AI provider"]
  byok["External AI providers<br/>OpenRouter, Anthropic, OpenAI, Gemini<br/>only with a user's own key"]
  patient -->|"logs meds, symptoms and meals, chats with the AI case manager"| wl
  circle -->|"checks in, leaves encouragement"| wl
  pro -->|"reads summaries, assist-manager mode"| wl
  wl -->|"AI chat"| wai
  wl -.->|"AI chat, BYOK"| byok
```

Text version:

- Users: the patient (`patient`), care circle members (`family`, `caregiver`, `friend`) and health professionals (`case_manager`, `doctor`).
- They all use WannaLive's site, app and API in a browser.
- By default WannaLive calls Cloudflare Workers AI for AI replies.
- When a user brings their own key, WannaLive calls OpenRouter, Anthropic, OpenAI or Gemini instead.

In scope: care timeline, medications and dose logs, lab values, symptom and allergy logs, meals and nutrition planning, the message wall, reminders, the AI case manager, treatment cost estimates and demo mode.
Out of scope: diagnosis, dose changes and integration with hospital information systems.

## 4. Solution strategy

| Goal | Strategy | Related ADR |
|---|---|---|
| Maintainable by one person | TypeScript monorepo with shared types | [ADR 0001](/docs/en/tech/adr/0001-typescript-workers-monorepo/) |
| Free by default | Workers AI by default, BYOK as an option | [ADR 0002](/docs/en/tech/adr/0002-free-ai-byok/) |
| Simple deployment | One Worker serves the site, app, docs and API | [ADR 0003](/docs/en/tech/adr/0003-single-worker/) |
| Real yet safe demo | De-identified real history with a pseudonym | [ADR 0004](/docs/en/tech/adr/0004-deidentified-pseudonym-data/) |

## 5. Building block view

### C4 container

```mermaid
flowchart TB
  user["User's browser"]
  subgraph worker["Cloudflare Worker: wannalive"]
    assets["Static assets<br/>dist/public"]
    api["API<br/>Hono, /api/*"]
    cron["Cron trigger<br/>every 15 minutes"]
  end
  site["Product site<br/>apps/site, Astro<br/>/ and /en/"]
  app["App<br/>React SPA in apps/site<br/>/app/"]
  docs["Docs site<br/>apps/docs, Starlight<br/>/docs/"]
  d1[("D1<br/>wannalive-db")]
  r2[("R2<br/>wannalive-uploads")]
  ai["Workers AI"]
  user --> assets
  user -->|"JSON, SSE"| api
  assets --- site
  assets --- app
  assets --- docs
  api -->|"binding DB"| d1
  api -->|"binding UPLOADS"| r2
  api -->|"binding AI"| ai
  cron --> d1
```

Text version:

| Container | Technology | Responsibility |
|---|---|---|
| Product site | `apps/site`, Astro | Serves `/` and `/en/` |
| App | React SPA in `apps/site`, HashRouter | Serves `/app/`, for example `/app/#/timeline` |
| Docs site | `apps/docs`, Astro Starlight | Serves `/docs/` |
| API | `apps/api`, Hono | Handles `/api/*` |
| Cron trigger | Worker cron `*/15 * * * *`; the `scheduled` handler calls `runCron` | Generates today's and tomorrow's `reminders` and cleans up expired data |
| D1 | `wannalive-db`, binding `DB` | Structured data |
| R2 | `wannalive-uploads`, binding `UPLOADS` | Uploads such as symptom photos |
| Workers AI | binding `AI` | Default AI provider |

Shared packages:

- `packages/brand`: design tokens (`tokens.css`) and logos.
- `packages/care`: roles, scopes (`DEFAULT_SCOPES`) and Lu's de-identified seed data.
- `packages/finance`: the treatment cost model (`estimateCareCost`); `reference/` holds the earlier R model used as reference answers.

## 6. Runtime view

### AI case manager chat

```mermaid
sequenceDiagram
  participant B as Browser
  participant W as Worker API
  participant D as D1
  participant P as AI provider
  B->>W: POST /api/ai/chat with cookie wl_session
  W->>D: Verify session, load circle and scopes
  W->>W: Check for redFlags symptoms
  alt X-WL-Provider and X-WL-Key present
    W->>P: Call the external provider with the user's key
  else Not present
    W->>P: Call Workers AI
  end
  P-->>W: Streamed reply
  W-->>B: SSE stream
  W->>D: Store ai_messages with provider (not for demo accounts)
```

Text version:

1. The browser calls `POST /api/ai/chat` with the `wl_session` cookie.
2. The Worker verifies the session and the caller's role and scopes in that circle.
3. The Worker checks the seed's `redFlags` first; on a match, it streams a warning that tells the user to seek care now or contact the ward, before the AI reply.
4. With `X-WL-Provider` and `X-WL-Key`, the Worker uses the external provider; otherwise it uses Workers AI. The key is used for this request only.
5. The reply streams back as SSE, and the messages are stored in `ai_messages` together with `provider`. Demo accounts are shared by every visitor, so their chats aren't stored.

See [AI design and safety](/docs/en/tech/ai-safety/).

### Demo login

`POST /api/demo/login` takes a role and signs you in to Lu's care circle with a demo account. Demo data is writable. If more than an hour has passed since the last reset when someone signs in, the Worker resets the demo circle to the same seed and deletes the demo circle's photos from R2.

### Scheduled job

Every 15 minutes, the `scheduled` handler in `apps/api/src/index.ts` calls `runCron` in `apps/api/src/cron.ts`:

1. For each care circle it calls `materializeReminders` to write today's and tomorrow's reminders (medicines, meals, the evening before an appointment, family nudges and scheduled wall posts). Reminder ids are deterministic, so reruns don't create duplicates.
2. It deletes expired `sessions`.
3. It deletes `login_attempts` (failed sign-ins and rate-limit records) older than one day.
4. It deletes `reminders` completed more than 30 days ago.

Users read their reminders with `GET /api/me/reminders` and mark one done with `POST /api/me/reminders/:id/done`.

## 7. Deployment view

A single Worker, `wannalive`, is bound to the custom domain `wannalive.yijiun.com`. `run_worker_first: ["/api/*"]` sends API requests to the Worker first; all other paths are served directly from static assets. See [Deployment and CI/CD](/docs/en/tech/deployment/).

## 8. Crosscutting concepts

- **Internationalization**: `zh-TW` (default) and `en`, stored in `localStorage['wl-lang']`. The docs site serves Traditional Chinese at the root and English under `/docs/en/`.
- **Theming**: `<html data-theme="light|dark">`, stored in `localStorage['wl-theme']`; follows the system when unset. Colors and fonts come only from the `--wl-*` variables in `packages/brand/tokens.css`.
- **Motion**: animations always respect `prefers-reduced-motion`.
- **Authentication**: cookie `wl_session` (HttpOnly, Secure, SameSite=Lax); the database stores only the SHA-256 of the token.
- **Authorization**: circle members get default scopes by role, and only the patient can change them. The API filters data by the caller's scopes.
- **Errors**: `{ "error": { "code": "string", "message": "string" } }`.

## 9. Architecture decisions

See [Architecture decision records](/docs/en/tech/adr/).

## 10. Quality requirements

| Quality | Approach |
|---|---|
| Safety | No diagnosis, no dose changes; red-flag symptoms come first |
| Privacy | De-identification, scopes, keys never stored |
| Accessibility | Bilingual, light and dark themes, reduced-motion support |
| Maintainability | One language, shared types, CI runs lint, typecheck, tests, coverage and build |

## 11. Risks and technical debt

- AI replies can be wrong. Red-flag prechecks, the fixed label "AI-generated, not a substitute for medical judgment" and human review (`assist-manager` mode) reduce the risk.
- The demo data covers one patient and doesn't represent other patients.
- Treatment cost estimates are model output, not financial advice.
- Reminder notifications rely on the open app polling `GET /api/me/reminders` every minute and showing them with the browser Notification API. There's no Web Push, so a closed tab gets nothing.

## 12. Glossary

See `docs/glossary.json`. The docs site adds an explanation tooltip to the first occurrence of each term on a page.
