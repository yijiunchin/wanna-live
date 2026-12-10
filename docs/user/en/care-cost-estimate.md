---
title: Care cost estimate
description: Enter your cash on hand, daily drug cost, income and spending to see how much you need up front and when money might run short.
sidebar:
  order: 9
---

After his transplant, Chen takes one targeted pill a day. By his own account it costs more than about NT$2,000 a day; this figure is self-reported and still awaits receipts or official drug prices. The cost comes every single day, so the family's biggest question is: how long will our money last?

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
