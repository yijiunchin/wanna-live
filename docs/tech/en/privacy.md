---
title: Privacy and de-identification
description: How the demo data is de-identified, who can see what, and how sessions and keys are handled.
sidebar:
  order: 5
---

## De-identification rules

The demo data in `packages/care/src/seed/xiaolu.json` is the real, de-identified treatment history of a teammate, Lu (a pseudonym). The following must **never** appear anywhere in the repo:

- Real names (the patient is always "小盧", or `Lu` in English)
- Medical record numbers
- National ID numbers
- Birthdays
- Doctors' names
- Phone numbers
- QR codes

The seed's `_meta` records the source and consent:

| Field | Content |
|---|---|
| `description` | Values come from scans of records provided by the teammate; names, record numbers, birthdays, doctors' names, phone numbers and QR codes were removed; dates are kept to show the real course of treatment |
| `source` | Discharge instructions, prescriptions, chemotherapy consent forms, transplant blood count records, medication leaflets and the patient's hand-drawn allergy timeline (originals are not in the repo) |
| `consent` | The person consented to publishing the de-identified data under a pseudonym |

Every medical number must trace back to the seed's `source` or another document. If it can't, it isn't written. For example, the NT$2,009 daily cost of the maintenance targeted drug carries its source in the seed: the November 2026 inpatient self-pay statement. The original receipt shows a name and admission account number, so it stays out of the repo.

See [ADR 0004](/docs/en/tech/adr/0004-deidentified-pseudonym-data/) for the reasoning.

## Who can see what

Each care circle member has `scopes`. A new member gets the `DEFAULT_SCOPES` for their role, and afterward only the patient can change them through `PATCH /api/circles/:id/members/:userId`. The API filters responses by the caller's `scopes`. See the defaults in [Data model](/docs/en/tech/data-model/#roles-and-default-scopes).

Available scopes: `timeline`, `meds`, `labs`, `nutrition`, `allergy`, `mood`, `wall`, `finance`.

When a member other than the patient (for example family or a case manager) creates an invite code or adds someone by email, the new member gets the intersection of the role's defaults and the inviter's current scopes. A family member who loses a scope can't get it back by inviting a second account. Scopes are computed when the invite is accepted; if the inviter has left the circle, the code no longer works.

## Sessions

- After sign-in, the server sets the `wl_session` cookie with `HttpOnly`, `Secure` and `SameSite=Lax`.
- `sessions.id` stores the SHA-256 of a random token, never the token itself.

## Uploads

Uploads such as symptom photos are stored in R2 (`wannalive-uploads`); `symptom_logs` stores only the object key `photo_key`. Only JPEG, PNG and WebP are accepted, up to 5 MB each.

## Demo accounts

All visitors share the demo accounts, so:

- Conversations with the AI case manager aren't saved, and `GET /api/ai/history` always returns an empty list.
- Resetting the demo data also deletes the demo circle's photos from R2.

## Rate limits

Over a limit, the API returns `429` with the code `rate_limited` (`too_many_attempts` for repeated failed sign-ins). Counts live in the D1 table `login_attempts`, and the cron job deletes entries older than one day.

| Action | Limit | Counted per |
|---|---|---|
| `POST /api/auth/register` | 10 per hour | IP |
| `POST /api/auth/login` | 30 per 15 minutes; 5 failures per account in 15 minutes | IP; email |
| `POST /api/demo/login` | 60 per hour | IP |
| `POST /api/ai/chat` | 20 per 10 minutes | Account (IP for demo accounts) |
| `GET /api/ai/models` | 30 per 10 minutes | Account (IP for demo accounts) |
| `POST /api/circles/:id/uploads` | 30 per hour | Account (IP for demo accounts) |
| `POST /api/circles/:id/members` | 20 per hour | Account (IP for demo accounts) |
| `POST /api/invites/:code/accept` | 10 wrong codes per hour | Account (IP for demo accounts) |

The IP comes from Cloudflare's `CF-Connecting-IP`. Local development has no such header, so the per-IP limits are skipped there.

## Request size

Photo uploads can be up to 5 MB; every other request body up to 256 KB. Larger requests get `413` with the code `too_large`.

## Security headers

- `/api/*`: the Worker adds `Content-Security-Policy: default-src 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security` and `Cache-Control: no-store`.
- Site, app, docs and deck: set in `apps/site/public/_headers`. The CSP's `connect-src 'self'` lets pages talk only to their own `/api`, so even injected code can't send out an AI key stored in the browser. `frame-ancestors 'none'` and `X-Frame-Options: DENY` stop other sites from embedding the pages.

## Secrets and keys

- API keys and tokens live only in Workers secrets or GitHub Actions secrets, never in the repo.
- A user's own AI key (`X-WL-Key`) is used for that request only and never written to the database or logs. See [AI design and safety](/docs/en/tech/ai-safety/).
