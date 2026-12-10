// 個管師輔助模式：從 AI 回覆抽出要給病人的訊息草稿。
const DRAFT_MARKERS = ['給小盧的草稿：', '給小盧的草稿:', 'Draft for Lu:', '草稿：', 'Draft:'];
const AI_TAG_RE = /[（(]\s*AI[^）)]*[）)]\s*$/;
/** 從個管師模式的回覆抽出「給病人的訊息草稿」段落。後端提示詞用「## 給病人的訊息草稿」標題，也相容冒號標記。 */
export function splitDraft(text: string): string {
  const clean = (x: string) => x
    .replace(/^\s*[（(]?\s*草稿[，,][^：:\n]*確認後才送出[）)]?\s*[：:]?\s*/gm, '')
    .replace(/^\s*[（(]?\s*draft[,，][^:\n]*(confirm|review)[^:\n]*[)）]?\s*:?\s*/gim, '')
    .trim().replace(AI_TAG_RE, '').trim();
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (/^\s*#{1,4}\s*.*(草稿|draft)/i.test(lines[i]!)) {
      // 取到下一個標題為止
      const rest = lines.slice(i + 1);
      const end = rest.findIndex((l) => /^\s*#{1,4}\s/.test(l));
      return clean((end >= 0 ? rest.slice(0, end) : rest).join('\n'));
    }
  }
  for (const m of DRAFT_MARKERS) { const i = text.lastIndexOf(m); if (i >= 0) return clean(text.slice(i + m.length)); }
  return '';
}
