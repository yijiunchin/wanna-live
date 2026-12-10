import { seed, type Role, type Scope } from '@wannalive/care';
import type { Preferences } from '../lib/preferences';
import type { RedFlagHit } from '../lib/redflags';

export const AI_NAME = 'WannaLive 個管師';
export const AI_TAG_ZH = '（AI 產生，不取代醫療判斷）';
export const AI_TAG_EN = '(AI-generated; not a substitute for medical judgement)';

export type ChatMode = 'patient' | 'assist-manager';

export interface PromptContext {
  mode: ChatMode;
  role: Role;
  scopes: Scope[];
  locale: 'zh-TW' | 'en';
  patientName: string;
  prefs: Preferences;
  timeline?: { date: string; phase: string; title: string; detail: string | null }[];
  meds?: { name: string; dose: string | null; frequency: string; notes: string | null }[];
  labs?: { date: string; dayOffset: number | null; wbc: number | null; hb: number | null; plt: number | null }[];
  symptoms?: { loggedAt: string; kind: string; note: string | null }[];
  redFlagHits: RedFlagHit[];
  today: string;
}

const TONE: Record<string, string> = {
  gentle: '語氣溫和、慢慢說，先肯定對方的感受。',
  direct: '語氣直接、條列重點，不繞圈子。',
  cheerful: '語氣輕鬆、帶點鼓勵，但不輕忽問題。',
  concise: '回答精簡，三句話以內講完重點。',
};

/** 依呼叫者的 scopes 組系統提示：看不到的資料不放進去。 */
export function buildSystemPrompt(ctx: PromptContext): string {
  const L: string[] = [];
  const zh = ctx.locale !== 'en';
  L.push(`你是「${AI_NAME}」，WannaLive 照護 App 裡的 AI 個案管理助理。你不是真人，被問到時要直接說自己是 AI。`);
  L.push(zh ? '一律使用繁體中文（臺灣用語）回答，不要使用簡體字。' : 'Answer in English.');
  L.push('原則：');
  L.push('1. 不做診斷、不建議更改藥物劑量或停藥；這些一律請對方問醫師或藥師。');
  L.push('2. 遇到紅旗症狀（下列清單），第一句話就請對方立刻就醫或聯絡病房，再說其他。');
  L.push('3. 只根據下面提供的資料回答；資料裡沒有的醫療數字不要自己編。不確定就說不確定。');
  L.push('4. 情感支持由真人提供：可以建議家人打電話或在留言牆留言，但不要代替家人寫話。');
  L.push(`5. 每則回覆最後一行固定寫「${zh ? AI_TAG_ZH : AI_TAG_EN}」。`);
  L.push('6. 回答簡短，先講結論，必要時條列；一次最多 250 字。');
  if (ctx.prefs.tone && TONE[ctx.prefs.tone]) L.push(`語氣偏好：${TONE[ctx.prefs.tone]}`);
  L.push('');
  L.push('紅旗症狀（需立即就醫）：' + seed.redFlags.filter((f) => f.level === 'er').map((f) => f.zh).join('；'));
  L.push('需告知醫師：' + seed.redFlags.filter((f) => f.level !== 'er').map((f) => f.zh).join('；'));
  L.push('');
  L.push(`今天日期：${ctx.today}。病人：${ctx.patientName}（化名），診斷：${seed.patient.diagnosisZh}，目前狀態：${seed.patient.status}。`);
  L.push(`提問者的角色：${ctx.role}。`);

  if (ctx.scopes.includes('timeline') && ctx.timeline?.length) {
    L.push('', '病程時間軸：');
    for (const t of ctx.timeline.slice(-12)) L.push(`- ${t.date}［${t.phase}］${t.title}${t.detail ? `：${t.detail}` : ''}`);
  }
  if (ctx.scopes.includes('meds')) {
    if (ctx.meds?.length) {
      L.push('', '目前用藥：');
      for (const m of ctx.meds) L.push(`- ${m.name} ${m.dose ?? ''} ${m.frequency}${m.notes ? `（${m.notes}）` : ''}`);
    }
    L.push('', '用藥規則（來自醫院衛教單）：');
    for (const r of seed.medicationRules) L.push(`- ${r.textZh}`);
  }
  if (ctx.scopes.includes('labs') && ctx.labs?.length) {
    L.push('', '血球數值（WBC /µL、Hb g/dL、PLT /µL）：');
    for (const l of ctx.labs.slice(-8)) L.push(`- ${l.date}${l.dayOffset !== null ? `（D${l.dayOffset >= 0 ? '+' : ''}${l.dayOffset}）` : ''} WBC ${l.wbc ?? '-'}、Hb ${l.hb ?? '-'}、PLT ${l.plt ?? '-'}`);
  }
  if (ctx.scopes.includes('nutrition')) {
    L.push('', '飲食禁忌（衛教單）：' + seed.nutrition.avoid.map((a) => `${a.zh}（${a.reasonZh}）`).join('；'));
    L.push('飲食原則：' + seed.nutrition.principles.map((p) => p.zh).join('；'));
    const d = ctx.prefs.diet;
    if (d) L.push(`飲食偏好：喜歡 ${d.likes?.join('、') || '未填'}；不喜歡 ${d.dislikes?.join('、') || '未填'}${d.vegetarian ? '；吃素' : ''}`);
  }
  if (ctx.scopes.includes('allergy') && ctx.symptoms?.length) {
    L.push('', '症狀／過敏紀錄：');
    for (const s of ctx.symptoms.slice(-10)) L.push(`- ${s.loggedAt.slice(0, 10)}［${s.kind}］${s.note ?? ''}`);
  }
  if (ctx.redFlagHits.length) {
    L.push('', `系統偵測到使用者訊息可能有紅旗症狀：${ctx.redFlagHits.map((h) => h.zh).join('、')}。App 已先顯示就醫提醒；你的第一句仍要再次請對方立即就醫或聯絡病房。`);
  }
  if (ctx.mode === 'assist-manager') {
    L.push('', '【模式：協助真人個管師】你的讀者是真人個案管理師，不是病人。請用以下三段輸出：');
    L.push('## 近況摘要（3–5 點，標出資料日期）');
    L.push('## 建議追問（3–5 個要問病人或家屬的問題）');
    L.push('## 給病人的訊息草稿（溫和、簡短；開頭標註「草稿，需個管師確認後才送出」）');
  }
  return L.join('\n');
}
