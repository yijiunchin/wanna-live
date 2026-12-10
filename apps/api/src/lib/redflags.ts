import { seed } from '@wannalive/care';

export type RedFlagLevel = 'er' | 'tell-doctor';

export interface RedFlagHit {
  level: RedFlagLevel;
  zh: string;
  en: string;
  matched: string;
}

/** 每個種子 redFlag 的關鍵字（含常見口語同義詞）。順序對應 seed.redFlags。 */
const KEYWORDS: string[][] = [
  ['發燒', '發冷', '畏寒', '寒顫', '發抖發冷', 'fever', 'chills', 'feverish'],
  ['呼吸急促', '喘鳴', '呼吸困難', '喘不過氣', '很喘', '好喘', 'short of breath', 'shortness of breath', 'wheez', "can't breathe", 'cannot breathe'],
  ['癲癇', '抽搐', '抽筋失去意識', 'seizure', 'convulsion'],
  ['血便', '血尿', '流血不止', '大範圍瘀青', '瘀青', '黑便', '吐血', 'blood in stool', 'blood in urine', 'bloody stool', "bleeding that won't stop", 'bleeding won’t stop', 'bruis'],
  ['手抖', '牙齦發炎', '牙齦腫', '牙齦痛', 'tremor', 'shaky hands', 'gums'],
];

const NEGATIONS = ['沒有', '沒', '不會', '不', '無', '未', 'no ', 'not ', "don't have ", 'without '];

function negated(text: string, idx: number): boolean {
  const before = text.slice(Math.max(0, idx - 8), idx);
  return NEGATIONS.some((n) => before.endsWith(n) || before.endsWith(`${n} `));
}

/** 體溫 ≥ 38 度：直接視為發燒紅旗。 */
const TEMP_RE = /(3[89]|4[0-2])(\.\d)?\s*(度|°c|℃|°|c\b)/i;

/** 決定式紅旗偵測：在呼叫模型前先跑，結果不依賴 AI。 */
export function detectRedFlags(message: string): RedFlagHit[] {
  const text = message.toLowerCase();
  const hits: RedFlagHit[] = [];
  seed.redFlags.forEach((flag, i) => {
    for (const kw of KEYWORDS[i] ?? []) {
      const k = kw.toLowerCase();
      let from = 0;
      for (let idx = text.indexOf(k, from); idx !== -1; idx = text.indexOf(k, from)) {
        if (!negated(text, idx)) {
          hits.push({ level: flag.level as RedFlagLevel, zh: flag.zh, en: flag.en, matched: kw });
          return;
        }
        from = idx + k.length;
      }
    }
  });
  const t = TEMP_RE.exec(text);
  if (t && !hits.some((h) => h.zh === seed.redFlags[0]!.zh)) {
    const f = seed.redFlags[0]!;
    hits.push({ level: f.level as RedFlagLevel, zh: f.zh, en: f.en, matched: t[0] });
  }
  return hits;
}

export function hasEmergency(hits: RedFlagHit[]): boolean {
  return hits.some((h) => h.level === 'er');
}

/** 紅旗時放在回覆最前面的固定文字。 */
export function redFlagPreamble(hits: RedFlagHit[], locale: 'zh-TW' | 'en' = 'zh-TW'): string {
  if (hits.length === 0) return '';
  const er = hits.filter((h) => h.level === 'er');
  if (locale === 'en') {
    if (er.length > 0) return `⚠️ You mentioned ${er.map((h) => h.en.toLowerCase()).join(', ')}. Please go to the emergency room or call your ward right now — don't wait for this chat.\n\n`;
    return `ℹ️ You mentioned ${hits.map((h) => h.en.toLowerCase()).join(', ')}. Please tell your doctor at your next contact, or call the ward if it gets worse.\n\n`;
  }
  if (er.length > 0) return `⚠️ 你提到「${er.map((h) => h.zh).join('、')}」。請立刻到急診或打電話給病房，不要等這裡的回覆。\n\n`;
  return `ℹ️ 你提到「${hits.map((h) => h.zh).join('、')}」。請在下次聯絡時告訴醫師；如果變嚴重，直接打電話給病房。\n\n`;
}
