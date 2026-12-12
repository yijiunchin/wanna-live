---
title: AI design and safety
description: AI case manager providers, red-flag prechecks, the no-diagnosis policy and key handling.
sidebar:
  order: 4
---

This page describes the design rules for the "WannaLive case manager". The `POST /api/ai/chat` endpoint is implemented in `apps/api/src/routes/ai.ts`, and the "AI case manager principles" section of `CONTRACT.md` is the source of truth.

## Identity and labeling

- The name is "WannaLive case manager". It never pretends to be a person.
- Every reply carries the label "AI-generated, not a substitute for medical judgment" (「AI 產生，不取代醫療判斷」).

## Providers

| Provider | How to enable | Key |
|---|---|---|
| Cloudflare Workers AI | Default; send no provider header | None; called through the Worker's `AI` binding |
| OpenRouter | `X-WL-Provider: openrouter` | `X-WL-Key` |
| Anthropic | `X-WL-Provider: anthropic` | `X-WL-Key` |
| OpenAI | `X-WL-Provider: openai` | `X-WL-Key` |
| Gemini | `X-WL-Provider: gemini` | `X-WL-Key` |

Workers AI is the default so everyone can use the AI case manager for free. If you prefer another model, bring your own key (BYOK). See [ADR 0002](/docs/en/tech/adr/0002-free-ai-byok/) for the reasoning.

## Key handling

- `X-WL-Key` is used only for the current request.
- The key is never written to the database or to logs.
- `ai_messages` records which provider (`provider`) produced each message, never the key.
- Users can choose an AI provider in their preferences (`preferences`).

## Red-flag precheck

Before replying, the system checks the `redFlags` list in `packages/care/src/seed/xiaolu.json`. If a listed symptom comes up, the **first sentence** of the reply tells the user to seek care now or contact the ward.

| Level | Symptom |
|---|---|
| `er` | Fever or chills |
| `er` | Shortness of breath or wheezing |
| `er` | Seizure |
| `er` | Blood in stool or urine, bleeding that won't stop, large bruises |
| `tell-doctor` | Hand tremor, inflamed gums |

`er` means seek care immediately; `tell-doctor` means tell your doctor. The list comes from Lu's discharge and medication leaflets. It isn't a complete clinical standard.

## No diagnosis, no dose changes

- The AI doesn't diagnose.
- The AI doesn't change doses or suggest that users change them.
- Dose and medication questions are referred to a doctor or pharmacist.

## Two modes

| `mode` | Users | Behavior |
|---|---|---|
| `patient` | The patient and circle members | Answers care questions under the safety rules above |
| `assist-manager` | A human case manager | Summarizes the patient's recent status, lists follow-up questions and drafts advice for the patient; **nothing is sent until a human confirms** |

```mermaid
flowchart LR
  ai["AI drafts advice"] --> human{"Human case manager reviews"}
  human -->|"Approve"| send["Send to patient"]
  human -->|"Edit or reject"| ai
```

Text version: in `assist-manager` mode the AI only drafts. A human case manager reviews the draft and sends it to the patient, or edits or rejects it.

## Emotional support comes from people

The AI can remind family members to reach out to the patient and can deliver message wall posts (`wall_posts`) at the right moment (`deliver_on`). It never writes on behalf of family.
