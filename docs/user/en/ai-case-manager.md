---
title: Chat with the AI case manager (including your own key)
description: The WannaLive case manager helps you make sense of how things are going and answers care questions. It's free by default, or you can bring your own AI key.
sidebar:
  order: 7
---

It's the middle of the night and something is on your mind, but you're not sure it's worth calling the ward. You can ask the WannaLive case manager first. It reads the circle data you're allowed to see, helps you sort out what's happening, and suggests what to ask your care team.

:::note
WannaLive is under active development. This page follows the interface contract (`CONTRACT.md`); screens may change.
:::

## What it is, and isn't

- It's called the WannaLive case manager. It's an AI and never pretends to be a person.
- Every reply is labelled "AI-generated, not a substitute for medical judgement".
- It doesn't diagnose, and it never tells you to change a dose or stop a medicine.
- If you mention a warning sign such as fever, chills or shortness of breath, its first sentence tells you to get medical care or contact your ward straight away.

## Start a chat

1. Open the AI case manager in your care circle.
2. Ask in your own words, for example "What should I bring to tomorrow's appointment?"
3. The reply appears as it's written, so you don't wait for the whole answer.

## Assist mode for human case managers

If you're a hospital case manager, you can switch to assist mode. The AI summarises how the patient is doing, lists things worth following up, and drafts advice for the patient. Nothing is sent until you've checked it.

## Free by default, or bring your own key

By default WannaLive uses Cloudflare's Workers AI at no cost. If you'd rather use another model, you can bring your own key (BYOK). OpenRouter, Anthropic, OpenAI and Gemini are supported. If you have never done this before, see [How to get an AI key](/docs/en/user/ai-api-key/).

Your key is used only for that one request. It isn't written to the database or to any log.

:::caution
With your own key, your conversation is sent to the AI provider you chose, and that provider's pricing and data terms apply. Only use a key that belongs to you.
:::

## Next steps

- [Personal settings](/docs/en/user/preferences/)
- [Disclaimer](/docs/en/user/disclaimer/)
- Technical details: [AI design and safety](/docs/en/tech/ai-safety/)
