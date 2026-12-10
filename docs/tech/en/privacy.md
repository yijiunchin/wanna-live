---
title: Privacy and de-identification
description: How the demo data is de-identified, who can see what, and how sessions and keys are handled.
sidebar:
  order: 5
---

## De-identification rules

The demo data in `packages/care/src/seed/achen.json` is the real, de-identified treatment history of a teammate, Chen (a pseudonym). The following must **never** appear anywhere in the repo:

- Real names (the patient is always "阿辰", or `Chen` in English)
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

Every medical number must trace back to the seed's `source` or another document. If it can't, it isn't written. For example, the daily cost of the maintenance targeted drug is `null` in the seed, with only a note: the person reports roughly NT$2,000 or more per day, and the official amount will be filled in once receipts or the National Health Insurance drug price confirm it.

See [ADR 0004](/docs/en/tech/adr/0004-deidentified-pseudonym-data/) for the reasoning.

## Who can see what

Each care circle member has `scopes`. A new member gets the `DEFAULT_SCOPES` for their role, and afterward only the patient can change them through `PATCH /api/circles/:id/members/:userId`. The API filters responses by the caller's `scopes`. See the defaults in [Data model](/docs/en/tech/data-model/#roles-and-default-scopes).

Available scopes: `timeline`, `meds`, `labs`, `nutrition`, `allergy`, `mood`, `wall`, `finance`.

## Sessions

- After sign-in, the server sets the `wl_session` cookie with `HttpOnly`, `Secure` and `SameSite=Lax`.
- `sessions.id` stores the SHA-256 of a random token, never the token itself.

## Uploads

Uploads such as symptom photos are stored in R2 (`wannalive-uploads`); `symptom_logs` stores only the object key `photo_key`.

## Secrets and keys

- API keys and tokens live only in Workers secrets or GitHub Actions secrets, never in the repo.
- A user's own AI key (`X-WL-Key`) is used for that request only and never written to the database or logs. See [AI design and safety](/docs/en/tech/ai-safety/).
