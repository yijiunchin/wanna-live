---
title: 0004 Use de-identified real data under a pseudonym for the demo
description: Demo mode uses the de-identified real treatment history of a teammate, Lu (a pseudonym), instead of made-up data.
sidebar:
  order: 4
---

- Status: Accepted
- Date: 2026-12-10

## Context and problem statement

Demo mode needs a treatment history. Made-up data is easy but often unrealistic: the timeline is too tidy, the medications too simple, and the real problems don't show. For example, Lu's own hand-drawn timeline showed that both whole-body allergic reactions came the day after long-acting G-CSF injections. Because a transplant was coming and his allergens would change afterwards, the reactions never went into his chart; they existed only on his paper. Only real data reveals problems like this.

Medical records are also highly sensitive personal data. What data should the demo use?

## Decision drivers

- The demo must show real care challenges.
- No personally identifying information may leak.
- The person must consent.
- Medical numbers must be traceable to a source.

## Considered options

1. A teammate's real treatment history, provided with consent and de-identified, under a pseudonym
2. A fully made-up treatment history
3. A public anonymized dataset

## Decision outcome

Chosen option 1.

- The data lives in `packages/care/src/seed/xiaolu.json`; the patient is "小盧" (`Lu` in English).
- Names, record numbers, birthdays, doctors' names, phone numbers and QR codes were removed; dates are kept to show the real course of treatment.
- `_meta.consent` records that the person consented to publishing the de-identified data under a pseudonym; originals are not in the repo.
- Numbers without a source aren't written. For example, the NT$2,009 daily drug cost went into the seed only after the self-pay statement was obtained.

## Consequences

Good:

- The demo is real, so judges and users can see actual care problems.
- Every medical number traces to a document listed in `_meta.source`.

Bad:

- It's one patient's data and doesn't represent other patients or diseases.
- Ongoing review is needed so that no real names, record numbers, ID numbers, birthdays, doctors' names, phone numbers or QR codes appear anywhere.

## More information

- [Privacy and de-identification](/docs/en/tech/privacy/)
