---
title: API reference
description: WannaLive /api endpoints, authentication, error format and AI streaming.
sidebar:
  order: 2
---

This page lists the API defined in `CONTRACT.md`; the routes are implemented in `apps/api/src/routes/`. `CONTRACT.md` is the source of truth for behavior.

## Common rules

- All endpoints live under `/api`. Requests and responses are JSON, except AI chat, which returns an SSE stream.
- After sign-in, the server sets the `wl_session` cookie with `HttpOnly`, `Secure` and `SameSite=Lax`. The database stores only the SHA-256 of the random token.
- Care circle data is filtered by the caller's `scopes` in that circle.
- Error format:

  ```json
  { "error": { "code": "string", "message": "string" } }
  ```

- Too many requests return `429` (`rate_limited`); oversized bodies return `413` (`too_large`). See the limits in [Privacy and de-identification](/docs/en/tech/privacy/#rate-limits).

## Health check

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Returns `{ "ok": true, "service": "wannalive-api" }` |

## Authentication

| Method | Path | Request | Response |
|---|---|---|---|
| `POST` | `/api/auth/register` | `{email, password, displayName, role, locale}` | `{user}` |
| `POST` | `/api/auth/login` | `{email, password}` | `{user}` |
| `POST` | `/api/auth/logout` | — | — |
| `GET` | `/api/auth/me` | — | `{user, circles: [{id, name, role, scopes}]}` |
| `POST` | `/api/demo/login` | `{role}` | Signs in to Lu's care circle with a demo account |
| `POST` | `/api/demo/reset` | — | Resets the demo circle to the seed data unless it was reset in the last minute; returns `{ok, circleId}` |

Valid `role` values: `patient`, `family`, `case_manager`, `doctor`, `caregiver`, `friend`.

Demo data is writable. On a demo login, if more than an hour has passed since the last reset, it resets to the same seed (`packages/care/src/seed/xiaolu.json`).

## Circle overview

| Method | Path | Response |
|---|---|---|
| `GET` | `/api/circles/:id/overview` | `{patient, today: {meds, meals, appointments}, latestLabs, moodTrend, wallHighlights, nudges}` |

The response is filtered by the caller's `scopes`.

## Timeline, medications and schedule

| Method | Path | Description |
|---|---|---|
| `GET`, `POST` | `/api/circles/:id/timeline` | List or add care events |
| `GET`, `POST` | `/api/circles/:id/medications` | List or add medications |
| `POST` | `/api/medications/:id/doses` | Log a dose; request `{scheduledAt, status}` |
| `GET` | `/api/circles/:id/schedule?date=YYYY-MM-DD` | The day's medications, meals and appointments |
| `GET`, `POST` | `/api/circles/:id/appointments` | Read or add appointments, request `{date, time, dept, note, fasting}`; adding one creates appointment reminders for the patient, family and caregivers. Needs the `timeline` scope |

Valid `status` values: `taken`, `missed`, `skipped`.

## Labs, symptoms and allergies

| Method | Path | Description |
|---|---|---|
| `GET`, `POST` | `/api/circles/:id/labs` | List or add lab values (white cells, hemoglobin, platelets) |
| `GET`, `POST` | `/api/circles/:id/symptoms` | List or add symptom logs |
| `GET` | `/api/circles/:id/allergy-summary` | A one-page allergy summary for doctors |
| `POST` | `/api/circles/:id/uploads` | Upload one symptom photo (JPEG, PNG or WebP, up to 5 MB) to R2; returns `{photoKey}`. Up to 30 per person per hour. Needs the `allergy` scope |
| `GET` | `/api/circles/:id/uploads/:file` | Read an uploaded photo. Needs the `allergy` scope |

## Meals

| Method | Path | Description |
|---|---|---|
| `GET`, `POST` | `/api/circles/:id/meals` | List or add meal logs |
| `GET` | `/api/circles/:id/nutrition-plan?date=` | A one-day menu based on preferences, restrictions and the current phase |

## Message wall

| Method | Path | Description |
|---|---|---|
| `GET`, `POST` | `/api/circles/:id/wall` | List or add posts |

## Members and invites

| Method | Path | Request | Response |
|---|---|---|---|
| `GET`, `POST` | `/api/circles/:id/members` | — | — |
| `POST` | `/api/circles/:id/invites` | — | `{code}` |
| `POST` | `/api/invites/:code/accept` | — | — |
| `PATCH` | `/api/circles/:id/members/:userId` | `{scopes}` | — |

Only the patient can change a member's `scopes`. People invited or added by anyone other than the patient never get more than the inviter's own scopes; see [Privacy and de-identification](/docs/en/tech/privacy/#who-can-see-what).

## Preferences

| Method | Path | Description |
|---|---|---|
| `GET`, `PUT` | `/api/me/preferences` | Read or update preferences such as food likes, reminder times, tone, font size and AI provider |
| `GET` | `/api/me/reminders?within=&all=` | Your reminders that are due (or due within `within` minutes) and not done; `all=1` lists them all |
| `POST` | `/api/me/reminders/:id/done` | Marks one of your reminders as done |

## AI chat

`POST /api/ai/chat`

Request:

```json
{
  "circleId": "string",
  "messages": [{ "role": "user", "content": "string" }],
  "mode": "patient"
}
```

- `mode`: `patient` or `assist-manager`.
- Response: an SSE (Server-Sent Events) stream.

Provider headers:

| Header | Description |
|---|---|
| `X-WL-Provider` | `openrouter`, `anthropic`, `openai` or `gemini`; omit it to use Workers AI |
| `X-WL-Key` | The user's own key. Used for this request only; never written to the database or logs |

See [AI design and safety](/docs/en/tech/ai-safety/) for the safety rules.

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/ai/history?circleId=` | Your last 50 messages in that circle; demo accounts get an empty list |
| `GET` | `/api/ai/models?provider=` | Lists the provider's models; external providers need `X-WL-Key`. Up to 30 calls per person per 10 minutes |

## Treatment cost estimate

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/finance/estimate?…` | Treatment cost estimate computed by `packages/finance` |
| `GET` | `/api/circles/:id/finance-plan` | The circle's saved cost inputs: `{plan, updatedAt, updatedBy}`; `plan` is `null` until first saved. Needs the `finance` scope |
| `PUT` | `/api/circles/:id/finance-plan` | `{plan}` replaces the saved inputs (day-by-day, month-by-month, first-year reserve and course estimate); the server validates every field. Needs the `finance` scope |

`CONTRACT.md` doesn't define the query parameters yet. The public interface of `packages/finance` is `estimateCareCost(input: CareCostInput): CareCostResult`:

| `CareCostInput` field | Description |
|---|---|
| `days` | Number of days to estimate |
| `startingCash` | Starting cash (NTD) |
| `dailyDrugCost` | Fixed daily drug cost (NTD), for example a maintenance targeted drug |
| `monthlyIncome` | Monthly household income (NTD) |
| `monthlyLiving` | Monthly living expenses (NTD) |
| `events` | One-off events `{day, amount, label}`; positive is income, negative is spending |
| `reserveFloor` | The minimum balance you want to keep (NTD) |

| `CareCostResult` field | Description |
|---|---|
| `requiredStartingCash` | Starting cash needed to never drop below `reserveFloor` |
| `maxShortfall` | The largest shortfall |
| `firstShortfallDay` | The first day with a shortfall, or `null` |
| `path` | Daily balances `{day, balance}` |

### Month-by-month ledger (computed in the browser, no API)

The month-by-month view on the costs page doesn't call the API. The front end calls `caseCashflow(months, initialCash)` from `packages/finance` directly. It ports `case_cashflow` from the earlier R model, `reference/ALL-Case-Actual/case_model.R`; see `packages/finance/CROSS_CHECK.md` for the cross-checks.

| Parameter | Description |
|---|---|
| `months` | `CaseMonth` rows for months 1–12: `netIncome`, `insuranceReceived`, `living`, `medical`, `copay`, `transport`, `paidCare` (non-negative whole numbers), plus `status`: `actual`, `estimate`, `demo`, `unverified` or `pending` |
| `initialCash` | Cash at the start of month 1 (non-negative whole number) |

Only months that are `actual`, `estimate` or `demo` without a break from month 1 are counted. The result gives each month's `balance`, `gap` and `reserveThroughMonth` (`null` for months not counted), and a `summary` with `requiredInitialCash`, `peakGap`, `firstShortfallMonth`, `lastMonthBalance` and more. The sample figures are `CASE_DEMO_MONTHS`, taken from `reference/ALL-Case-Import/case_demo.csv`.

### First-year reserve and course estimate (computed in the front end, no API)

These two views don't call the API either. The calculations live in `packages/finance` and port the earlier `ALL-Demo.html`.

| Function | Description |
|---|---|
| `simulateDaily(days, u, L, options)` | Simulates 365 days. `u` is starting cash, `L` the balance to keep (0 for cover-bills-only); `options` can switch off the `pair`, `collection`, `train`, `hotel` and `family` categories. Returns `K` (starting cash needed), `plan` (each top-up's `d`, `amount`, `before`, `after`), `paid` and the daily `path` |
| `withExtraExpense(days, amount, day)` | Adds an `extra` expense on day `day` |
| `scenarioRisk(days, u, L, options, scenarios, alpha)` | Adds each scenario's extra cost on day 217 and returns the weighted scenario count, how many fall below the minimum, the weighted probability and the target reserve. Throws if weights don't total 100, an amount is negative or `alpha` is outside [0, 100) |
| `familyStress(extra, floor)` | The sample family case |
| `redactDays(days)` | Totals each day by category and rounds running totals to NT$100, for the demo download |
| `estimateCourse(duration, cash, reserve, interval, fee, events)` | Starting cash needed for a course; `courseDaysFromYears(years)` converts years to days |

The default data is `FIRST_YEAR_DEMO_DAYS` (a fictional family, `packages/finance/src/fixtures/v0-demo-days.json`). Reading the original Excel workbook, saving the private copy and exporting CSV all happen in the browser (`apps/site/src/app/features/finance/lib/workbook.ts`); files never reach the server.
