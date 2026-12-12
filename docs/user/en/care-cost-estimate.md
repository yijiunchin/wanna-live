---
title: Treatment cost estimate
description: Enter your cash on hand, drug costs, income and spending to see how much you need up front and when money might run short.
sidebar:
  order: 9
---

After his transplant, Lu takes one targeted pill a day. His self-pay statement lists 21 pills for NT$42,189, which is NT$2,009 a pill, not covered by national health insurance. The cost comes every single day, so the family's biggest question is: how long will our money last?

In the app, open **More**, then **Costs**. At the top of the page you can pick one of four ways to estimate:

- **Day by day**: best when the drug cost is the same every day and the rest of your money is simple. You see the balance for each day.
- **Month by month**: best when money comes and goes in many ways, such as reduced pay during leave, insurance paid out in instalments, travel to hospital, or paid carers. You fill in one row per month and see what is left at each month-end.
- **First-year reserve**: hospital bills come first and insurance pays out later. Using day-by-day cash flows for the first year of treatment, it works out when you need to add cash and how much.
- **From the treatment course**: when you only know roughly how many years treatment lasts and how often you pay, it works out how much to have at the start.

## Day by day

### What you provide

- **How many days**: pick 30, 90, 180 or 365, or type your own.
- **Cash available now**.
- **Daily out-of-pocket drug cost**: for example, a targeted maintenance drug. You can leave it blank if you're unsure, but the result will look rosier than it should. "Use Lu's actual cost" fills in NT$2,009.
- **Monthly household income** and **Monthly living costs**.
- **One-off income or costs**: which day, how much and what for. For example, a hospital bill due on a certain day, or an insurance payout arriving.
- **Minimum cash to keep on hand**: the safety line you want to keep in the bank even at the tightest point.

For a real example, press "Load the 9 receipts from Lu’s first stay" under one-off income or costs. That stay lasted 54 days. The family paid NT$187,913 themselves, NT$180,000 of it for the ward room, in five instalments.

### What you get

- **Start with**: how much you need up front so your balance never drops below your safety line.
- **Biggest shortfall**: how much you're short on the worst day.
- **First short day**: shows "Never short" if the money always lasts.
- **How the balance moves**: roughly what's left each day, so you can see the tight stretches.

## Month by month

This follows WannaLive's earlier household cash-flow model. Month 1 is the month of diagnosis or the start of treatment, and the table covers 12 months.

### How to fill it in

1. Under "Cash on hand at the start of month 1", enter the money you could use at that point.
2. For each month, enter seven amounts:

   | Column | What to enter |
   |---|---|
   | Take-home pay | Pay and income the family actually received. Pay lost to leave is already reflected here, so don't subtract it again. |
   | Insurance paid out | Insurance money that actually arrived that month. Leave out payouts that haven't come in yet. |
   | Living costs | Everyday spending such as food, rent and utilities. |
   | Out-of-pocket medical | Medical costs national health insurance doesn't cover, such as self-pay drugs. |
   | Co-payment | The share of a visit or hospital stay you pay under national health insurance rules. |
   | Transport | Getting to and from hospital. |
   | Paid care | Paid carers or other paid help. |

3. Set each month's **Status**: Actual, Includes estimates, Sample, Not checked or Missing.
4. If a month has nothing in a column, enter 0 rather than leaving it blank. If a box is blank, the page tells you which month and column still need a number.

Status decides which months count. Counting starts at month 1 and includes Actual, Includes estimates and Sample months. It stops at the first Not checked or Missing month, and later months wait even if they have numbers. That way a missing month in the middle can't make the later balances look more certain than they are.

When you switch to month by month, the table starts with sample figures. They describe a made-up family from the earlier model, not Lu's real income and costs. Press "Clear all" to enter your own, and "Load sample figures" to bring the samples back.

### What you get

- **Have at least this at the start of month 1**: the cash you need so no counted month-end drops below NT$0.
- **Biggest shortfall**: how far below NT$0 the worst month-end is.
- **First short month**: the first month that ends below NT$0.
- **The closing balance of the last counted month**.
- **What is left at each month-end**: a bar chart, green when there's money left and red when there isn't. The last column of the table shows the same month-end balances.

With the sample figures, the family starts month 1 with NT$10,000 and is NT$20,000 short by the end of it. The NT$60,000 insurance payout in month 2 brings the balance back above zero, but it runs short again from month 7. To keep every month-end at or above NT$0, they would need NT$30,000 at the start of month 1.

## First-year reserve

This ports the first-year planner from an earlier version of WannaLive. By default it uses 365 days of cash flows for a fictional family, in New Taiwan dollars, with days counted from the start of treatment. These are not Lu's actual figures. There are five tabs.

### Overview

1. Enter the **cash you have now** and the **balance to keep**: the money you want left in the bank even at the tightest point. You can write amounts as 320000 or 320,000.
2. Pick a strategy:
   - **Keep a cash buffer**: the end-of-day balance never drops below the balance to keep.
   - **Just cover the bills**: the end-of-day balance never drops below NT$0.
3. You see the **first top-up**: which day, how much, and the balance before it. "See why" lists every cash flow that day, the balance before the top-up and the amount to add.

"Quick presets" has four buttons: reset amounts, exactly enough for the year, NT$1 short of the year, and short from the start. Open "Compare the two strategies for the year" to see, side by side, the starting cash each strategy needs and the first top-up with your current cash.

With the defaults (NT$320,000 now, keep NT$20,000), day 176 brings a NT$110,000 hospital bill and a NT$1,350 train fare, leaving −NT$74,400 before any top-up. Keeping the buffer means adding NT$94,400; just covering the bills means adding NT$74,400.

### Full-year chart

The solid line is the end-of-day balance after following the top-up schedule, the dashed line is the balance with no top-ups, and the dotted line is the balance to keep. "Zoom in on the first top-up" shows 14 days either side of it.

### Top-up schedule

Every top-up in the year: the latest day to add cash, how much, and the balance after. Ten rows per page; "View details" lists that day's cash flows. A line above the table gives the number of top-ups and the total.

### Unexpected costs

- **Sample family**: a simplified example. It starts with NT$80,000 and keeps NT$20,000, pays NT$30,000 on day 210 and NT$10,000 on day 217, and receives a NT$30,000 payout on day 224. Enter an extra cost for day 217 to see when and how much each strategy needs to add. With an extra NT$45,000, the balance on day 217 is −NT$5,000 before any top-up: keeping the buffer means adding NT$25,000, covering the bills means adding NT$5,000.
- **Advanced: compare scenarios**: uses the overview's cash and settings and adds an extra cost on day 217. Set the amount and weight for three scenarios (weights must total 100%) and the chance of running short you can accept. You see how many scenarios dip below the balance to keep, the weighted probability, and how much to start with for your risk target. The weights are illustrative.
- **Adjust my costs**: leave out the matching fee, collection fee, patient train fares, follow-up lodging or family train fares, or add a custom cost on a given day. The overview updates when you go back.

### Data & tools

- **Original Excel workbook**: if you have the family cash-flow workbook from the earlier version, pick it here. It's read on this device only, never uploaded or saved to your account. Every day's transactions are reconciled against the daily total; if one day doesn't match, nothing is loaded. Once loaded, days show calendar dates and "See why" lists the original rows.
- **Save a new Excel copy (private)**: adds a top-up home, cover-bills-only, comparison chart and check sheets to the original file, for your own use.
- **Download case data for demos**: a CSV of the loaded workbook with relative days and each category rounded to NT$100, so individual transactions can't be read off.
- **Download the fictional family data**: the default family as CSV.
- **Back to the fictional family**: drops the loaded workbook.
- **First-use test log**: have a first-time user work through the task, press "Start timer" and "Finish task", note what you saw and download the log.

## From the treatment course

Enter the expected treatment length in years (decimals are fine; each year counts as 365 days), cash available now, the balance to keep, how often you pay and how much each time. Regular payments start at the end of the first interval: every 30 days means paying on days 30, 60 and 90. Below that you can add other payments or insurance payouts by day and amount.

You see the starting cash needed, when you'll first need to add cash with what you have now, and how much more you'd need to cover the whole course up front. Items after the course ends aren't counted, and the page tells you how many there are.

The prefilled numbers are a sample: 2 years, NT$15,000 on hand, keep NT$2,000, NT$8,000 every 30 days, an extra NT$10,000 on day 1 and a NT$5,000 payout on day 45. That needs NT$199,000 at the start, with NT$5,000 to add on day 30. "Reset to the sample" fills them back in.

## Using the results

The estimate helps you prepare early, for example by asking a hospital social worker about support or talking with family about sharing costs. It's only as accurate as what you enter. Re-run it when income or payout timing changes. In month by month, update months marked Includes estimates once the money actually comes in or goes out.

## Your numbers save automatically

When you're signed in with your own account, the numbers you enter are saved to your care circle, separately for each way of estimating. The first-year reserve saves only your cash, balance to keep and strategy; a loaded Excel workbook is never saved. Pause after a change and "Saved" appears under the switch; next time you open the page, you pick up where you left off.

Everyone in the circle who can see costs works from the same copy. If a family member changes a number, the patient sees it too. The patient decides who can see costs on the Data access page.

:::note
In the demo, numbers aren't saved and reset when you leave the page.
:::

:::caution
This is a planning tool, not financial or insurance advice. For major financial decisions, talk to a professional such as a hospital social worker or financial adviser.
:::

## Next steps

- [FAQ](/docs/en/user/faq/)
- [Disclaimer](/docs/en/user/disclaimer/)
