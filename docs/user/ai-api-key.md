---
title: 怎麼取得 AI 金鑰
description: 不懂 API 也沒關係。照著做，大約 5 分鐘就能拿到金鑰，填進 WannaLive，讓 AI 個管師改用你選的模型。
sidebar:
  order: 7.5
---

先說結論：**不填金鑰也能用。** WannaLive 預設用 Workers AI，免費，不用申請任何東西。只有你想換成其他公司的 AI 模型時，才需要這一頁。

## 金鑰是什麼

API 金鑰是一串很長的密碼，通常長得像 `sk-` 開頭的一串英數字。AI 公司用它認出「這次對話是誰在用、費用記在誰帳上」。

- 把它當成提款卡密碼：只給自己用，不要貼到群組或傳給別人。
- 多數公司的金鑰**只會在建立時顯示一次**，關掉視窗就看不到了，請馬上複製。
- 弄丟或外流了也沒關係，回到同一個頁面刪掉舊的、再建一把新的就好。

## 該選哪一家

| 你的情況 | 建議 | 要不要付費 |
| --- | --- | --- |
| 想先免費試試看 | Gemini 或 OpenRouter | 都有免費額度或免費模型 |
| 已經有 ChatGPT 或 Claude 的 API 帳號 | OpenAI 或 Anthropic | 需要先儲值 |

:::note
ChatGPT Plus、Claude Pro 這類「聊天訂閱」和 API 是分開計費的。訂了聊天方案，不代表有 API 額度。
:::

## 各家申請步驟

### Gemini（Google）

1. 用 Google 帳號登入 [Google AI Studio 的金鑰頁面](https://aistudio.google.com/apikey)。
2. 按「Create API key」建立金鑰。
3. 複製那串金鑰。

### OpenRouter

OpenRouter 一個金鑰就能用很多家的模型，模型名稱結尾是 `:free` 的可以免費用。

1. 到 [openrouter.ai](https://openrouter.ai/) 註冊並登入。
2. 打開 [金鑰頁面](https://openrouter.ai/keys)，按「Create Key」。
3. 取個名字（例如 WannaLive），建立後複製金鑰。

### OpenAI

1. 到 [OpenAI Platform](https://platform.openai.com/) 註冊並登入。
2. 在帳單設定先儲值，沒有餘額時呼叫會失敗。
3. 打開 [API keys 頁面](https://platform.openai.com/api-keys)，按「Create new secret key」，複製金鑰。

### Anthropic（Claude）

1. 到 [Anthropic Console](https://console.anthropic.com/) 註冊並登入。
2. 在帳單設定先儲值。
3. 打開 [API Keys 頁面](https://console.anthropic.com/settings/keys)，按「Create Key」，複製金鑰。

:::caution
各家網站的按鈕名稱和位置常常改版。找不到時，在該網站搜尋「API key」通常就能找到。
:::

## 填進 WannaLive

1. 打開 App，按右上角的齒輪進入「設定」。
2. 在「AI 設定」的「AI 供應商」選你申請的那一家。
3. 把金鑰貼到「你的 API 金鑰」。
4. 按「載入可用模型」。看到「連線成功，找到 N 個模型」就代表金鑰可以用。
5. 從清單挑一個模型，或保留空白用預設模型。

如果出現「連線失敗」，通常是這幾個原因：金鑰複製時少了一段或多了空白、帳戶還沒儲值、或是金鑰已經被刪掉。

## 金鑰會被存在哪裡

- 金鑰只存在你這台裝置的瀏覽器裡。
- 每次對話時才附在請求裡送出，WannaLive 的伺服器不會保存，也不會寫進日誌。
- 換手機或清除瀏覽器資料後，要重新貼一次。
- 用自己的金鑰時，對話內容會送到你選的 AI 公司，費用和資料處理照該公司的條款。

## 接下來

- [和 AI 個管師聊天](/docs/user/ai-case-manager/)
- [個人化設定](/docs/user/preferences/)
