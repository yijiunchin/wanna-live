import { describe, expect, it } from 'vitest';
import { splitDraft } from './draft';

describe('splitDraft', () => {
  it('取出「## 給病人的訊息草稿」標題下的內容，去掉確認提示與 AI 標示', () => {
    const text = [
      '## 近況摘要',
      '1. 狀況穩定。',
      '## 給病人的訊息草稿',
      '草稿，需個管師確認後才送出：小盧，你好！最近有沒有不舒服？（AI 產生，不取代醫療判斷）',
    ].join('\n');
    expect(splitDraft(text)).toBe('小盧，你好！最近有沒有不舒服？');
  });

  it('草稿段落後面還有標題時只取到下一個標題前', () => {
    const text = '## Draft message for the patient\nHi Lu, how are you?\n## Notes\nignore';
    expect(splitDraft(text)).toBe('Hi Lu, how are you?');
  });

  it('沒有草稿時回傳空字串', () => {
    expect(splitDraft('抱歉，暫時連不上。（AI 產生，不取代醫療判斷）')).toBe('');
  });
});
