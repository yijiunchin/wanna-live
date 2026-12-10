---
title: How to get an AI key
description: No API knowledge needed. In about five minutes you can get a key, paste it into WannaLive and have the AI case manager use the model you pick.
sidebar:
  order: 7.5
---

The short version: **you don't need a key.** WannaLive uses Workers AI by default, which is free and needs no sign-up. You only need this page if you want to switch to another company's AI model.

## What a key is

An API key is a long password, often a string of letters and numbers starting with `sk-`. The AI company uses it to know who is making the request and whose account to bill.

- Treat it like a bank PIN: keep it to yourself and never paste it into a group chat.
- Most companies **show the key only once**, when you create it. Copy it straight away.
- If you lose it or it leaks, go back to the same page, delete the old key and create a new one.

## Which company to pick

| Your situation | Suggestion | Cost |
| --- | --- | --- |
| You want to try it for free | Gemini or OpenRouter | Both have a free tier or free models |
| You already have an OpenAI or Claude API account | OpenAI or Anthropic | You need to add credit first |

:::note
Chat subscriptions such as ChatGPT Plus or Claude Pro are billed separately from the API. A chat plan does not give you API credit.
:::

## Getting a key

### Gemini (Google)

1. Sign in with a Google account on the [Google AI Studio key page](https://aistudio.google.com/apikey).
2. Click "Create API key".
3. Copy the key.

### OpenRouter

One OpenRouter key works with models from many companies. Models whose names end in `:free` cost nothing.

1. Sign up and sign in at [openrouter.ai](https://openrouter.ai/).
2. Open the [keys page](https://openrouter.ai/keys) and click "Create Key".
3. Give it a name (for example WannaLive), create it and copy the key.

### OpenAI

1. Sign up and sign in at the [OpenAI Platform](https://platform.openai.com/).
2. Add credit in the billing settings; requests fail without a balance.
3. Open the [API keys page](https://platform.openai.com/api-keys), click "Create new secret key" and copy it.

### Anthropic (Claude)

1. Sign up and sign in at the [Anthropic Console](https://console.anthropic.com/).
2. Add credit in the billing settings.
3. Open the [API Keys page](https://console.anthropic.com/settings/keys), click "Create Key" and copy it.

:::caution
These sites often rename or move their buttons. If you can't find one, searching the site for "API key" usually works.
:::

## Adding it to WannaLive

1. Open the app and tap the gear in the top-right corner to open Settings.
2. Under AI settings, choose the company you signed up with as the AI provider.
3. Paste the key into "Your API key".
4. Tap "Load available models". "Connected. Found N models." means the key works.
5. Pick a model from the list, or leave it blank to use the default.

If you see "Connection failed", the usual causes are a key copied with a missing part or extra space, an account with no credit, or a key that has been deleted.

## Where the key is kept

- The key stays in the browser on this device.
- It is attached to each chat request only; WannaLive's server does not store or log it.
- After switching phones or clearing browser data, paste it again.
- With your own key, the conversation goes to the AI company you chose, and its terms apply to cost and data handling.

## Next

- [Chat with the AI case manager](/docs/en/user/ai-case-manager/)
- [Personal settings](/docs/en/user/preferences/)
