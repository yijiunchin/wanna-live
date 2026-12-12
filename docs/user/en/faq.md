---
title: FAQ
description: Common questions about cost, privacy, AI and care circles.
sidebar:
  order: 10
---

## Does WannaLive cost anything?

The AI case manager uses Cloudflare's Workers AI by default at no cost. If you bring your own key, the AI provider you choose bills you directly.

## Is Lu a real person?

Yes. Lu is a pseudonym for one of our teammates. The demo data comes from records he shared, with his name, medical record number, birth date, doctors' names, phone numbers and QR codes removed, and he agreed to publish it under a pseudonym. We kept the dates so you can see the real pace of treatment.

## Can my family see all my data?

Not necessarily. Each role has default visibility, and only the patient can change it item by item. Friends, for example, see only mood and the wall by default. See [Create an account and choose a role](/docs/en/user/account-and-roles/).

## Will the AI diagnose me or adjust my medicines?

No. The WannaLive case manager doesn't diagnose or change doses. It helps you organise what's happening and prepare questions for your care team. Every reply is labelled "AI-generated, not a substitute for medical judgement".

## Is my AI key stored?

Not on the server. Your key is stored only in this device's browser and sent with each chat request; the server uses it for that request only and never writes it to the database or logs.

## I feel unwell at night. Should I ask the AI first?

If you have a warning sign such as fever, chills or shortness of breath, don't wait: get medical care, call 119 in Taiwan (or your local emergency number), or contact your ward. The AI will also tell you to seek care in its first sentence.

## Will my changes in demo mode affect anyone?

Briefly, yes. The demo care circle is shared by every visitor, so until the next reset others can see what you add. Demo data resets to the same seed data every hour, so don't enter real personal details. Chats with the AI case manager from demo accounts aren't saved.

## Why can't I find a feature?

Which pages you see depends on the permissions the patient gives you. Friends, for example, see only mood and the wall by default. If you need to see more, ask the patient to turn it on under Data access. For technical details, see the [architecture overview](/docs/en/tech/architecture/).

## Next steps

- [Disclaimer](/docs/en/user/disclaimer/)
- [Quick start](/docs/en/user/quick-start/)
