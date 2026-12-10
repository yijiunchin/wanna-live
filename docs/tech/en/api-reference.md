---
title: API reference
description: WannaLive /api endpoints, authentication, error format and AI streaming.
sidebar:
  order: 2
---

This page lists the API defined in `CONTRACT.md`. Except for `GET /api/health`, every endpoint below is being implemented **per CONTRACT.md**; `CONTRACT.md` is the source of truth for behavior.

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
| `GET` | `/api/health` | Returns `{ "ok": true }` (implemented) |

## Authentication

| Method | Path | Request | Response |
|---|---|---|---|
| `POST` | `/api/auth/register` | `{email, password, displayName, role, locale}` | `{user}` |
| `POST` | `/api/auth/login` | `{email, password}` | `{user}` |
| `POST` | `/api/auth/logout` | — | — |
| `GET` | `/api/auth/me` | — | `{user, circles: [{id, name, role, scopes}]}` |
| `POST` | `/api/demo/login` | `{role}` | Signs in to Lu's care circle with a demo account |

Valid `role` values: `patient`, `family`, `case_manager`, `doctor`, `caregiver`, `friend`.

Demo data resets to the same seed (`packages/care/src/seed/xiaolu.json`) on every demo login.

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

Valid `status` values: `taken`, `missed`, `skipped`.

## Labs, symptoms and allergies

| Method | Path | Description |
|---|---|---|
| `GET`, `POST` | `/api/circles/:id/labs` | List or add lab values (white cells, hemoglobin, platelets) |
| `GET`, `POST` | `/api/circles/:id/symptoms` | List or add symptom logs |
| `GET` | `/api/circles/:id/allergy-summary` | A one-page allergy summary for doctors |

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

## Treatment cost estimate

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/finance/estimate?…` | Treatment cost estimate computed by `packages/finance` |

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
