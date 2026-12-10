---
title: Treatment cost estimate
description: Enter your cash on hand, daily drug cost, income and spending to see how much you need up front and when money might run short.
sidebar:
  order: 9
---

After his transplant, Lu takes one targeted pill a day. His self-pay statement lists 21 pills for NT$42,189, which is NT$2,009 a pill, not covered by national health insurance. The cost comes every single day, so the family's biggest question is: how long will our money last?

For a real example, press "Load the 9 receipts from Lu’s first stay" under one-off income or costs. That stay lasted 54 days. The family paid NT$187,913 themselves, NT$180,000 of it for the ward room, in five instalments.

:::note
WannaLive is under active development. The cost model (`packages/finance`) is specified in the interface contract and is still being built.
:::

## What you provide

- **Days to estimate**: how far ahead to look.
- **Starting cash**: the money you can use right now.
- **Daily fixed drug cost**: for example, a targeted maintenance drug.
- **Monthly income and monthly living costs**.
- **One-off events**: which day, how much and what for. For example, a hospital co-payment due on a certain day, or an insurance payout arriving.
- **Reserve floor**: the minimum you want to keep in the bank even at the tightest point.

## What you get

- **Required starting cash**: how much you need up front so your balance never drops below your reserve floor.
- **Maximum shortfall**: how much you're short on the worst day.
- **First shortfall day**: empty if the money always lasts.
- **Daily balance**: roughly what's left each day, so you can see the tight stretches.

## Using the results

The estimate helps you prepare early, for example by asking a hospital social worker about support or talking with family about sharing costs. It's only as accurate as what you enter. Re-run it when income or payout timing changes.

:::caution
This is a planning tool, not financial or insurance advice. For major financial decisions, talk to a professional such as a hospital social worker or financial adviser.
:::

## Next steps

- [FAQ](/docs/en/user/faq/)
- [Disclaimer](/docs/en/user/disclaimer/)
