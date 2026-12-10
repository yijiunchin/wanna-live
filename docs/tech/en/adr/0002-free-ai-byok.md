---
title: 0002 Free AI by default, with bring-your-own-key
description: Use Workers AI by default so everyone can use it for free; people who want other models can bring their own key.
sidebar:
  order: 2
---

- Status: Accepted
- Date: 2026-12-10

## Context and problem statement

The AI case manager is WannaLive's core feature. Patients and families facing serious illness are often already under heavy financial strain; if AI requires payment or an API key up front, many of them can't use it. On the other hand, some users already have keys for other AI services and want their preferred model.

Who pays for AI chat, and which model does it use?

## Decision drivers

- Users can use it without paying.
- Users can start without signing up for a third-party service.
- Users who already have a key can use another model.
- Users' keys must not leak.

## Considered options

1. Workers AI by default, plus bring-your-own-key (BYOK)
2. One paid API, with the project covering the cost
3. BYOK only

## Decision outcome

Chosen option 1.

- With no provider header, `POST /api/ai/chat` calls Workers AI through the Worker's `AI` binding.
- Users can send `X-WL-Provider: openrouter|anthropic|openai|gemini` with `X-WL-Key` to use their own key.
- The key is used for that request only and never written to the database or logs.

Option 2 leaves the project with unbounded costs; option 3 locks out anyone without a key.

## Consequences

Good:

- Anyone who signs in can use the AI case manager.
- Users can choose their provider.
- Keys are never stored, which limits exposure.

Bad:

- We maintain calls for five providers.
- Reply quality varies by model. Safety rules (red-flag precheck, no diagnosis) must be enforced in the Worker, not left to the model.

## More information

- [AI design and safety](/docs/en/tech/ai-safety/)
