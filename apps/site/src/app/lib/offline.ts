// 離線示範資料：後端不可用時，在瀏覽器內用 achen.json 模擬 CONTRACT.md 的 API。
// 寫入（心情、留言、服藥紀錄、偏好、成員權限）只存在這台裝置的 localStorage。
import { seed, DEFAULT_SCOPES, type Role, type Scope } from '@wannalive/care';

export const DEMO_CIRCLE_ID = 'demo-achen';
export const DIAGNOSED_ON = seed.timeline[0]?.date ?? '2025-08-27';

const STORE_KEY = 'wl-offline-store';

interface DemoMember { userId: string; displayName: string; displayNameEn: string; role: Role; relation: string; relationEn: string }
const MEMBERS: DemoMember[] = [
  { userId: 'demo-patient', displayName: '阿辰', displayNameEn: 'Chen', role: 'patient', relation: '本人', relationEn: 'Self' },
  { userId: 'demo-family', displayName: '阿辰媽媽', displayNameEn: "Chen's mum", role: 'family', relation: '媽媽', relationEn: 'Mother' },
  { userId: 'demo-case_manager', displayName: '小安個管師', displayNameEn: 'An (case manager)', role: 'case_manager', relation: '移植個管師', relationEn: 'Transplant case manager' },
  { userId: 'demo-doctor', displayName: '血液科主治醫師', displayNameEn: 'Haematologist', role: 'doctor', relation: '主治醫師', relationEn: 'Attending physician' },
  { userId: 'demo-caregiver', displayName: '阿梅', displayNameEn: 'Mei', role: 'caregiver', relation: '居家照護員', relationEn: 'Home caregiver' },
  { userId: 'demo-friend', displayName: '阿哲', displayNameEn: 'Jay', role: 'friend', relation: '大學室友', relationEn: 'College roommate' },
];

interface Store {
  scopes: Record<string, Scope[]>;
  symptoms: { id: string; loggedAt: string; kind: string; severity: number; note?: string }[];
  wall: { id: string; authorUserId: string; authorName: string; authorRole: Role; body: string; kind: string; deliverOn: string | null; createdAt: string }[];
  doses: Record<string, string>;
  prefs: Record<string, unknown>;
  extraMembers: DemoMember[];
}

const daysAgo = (n: number, h = 9) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(h, 0, 0, 0); return d.toISOString(); };

function freshStore(): Store {
  return {
    scopes: Object.fromEntries(MEMBERS.map((m) => [m.userId, [...DEFAULT_SCOPES[m.role]]])),
    symptoms: [3, 2, 2, 1, 2, 1, 1].map((sev, i) => ({ id: `m${i}`, loggedAt: daysAgo(7 - i, 20), kind: 'mood', severity: sev })),
    wall: [
      { id: 'w1', authorUserId: 'demo-family', authorName: '阿辰媽媽', authorRole: 'family', kind: 'cheer', deliverOn: null, createdAt: daysAgo(1, 21),
        body: '今天煮了你愛的南瓜粥，冰箱有一盒。吃不下也沒關係，媽媽在。' },
      { id: 'w2', authorUserId: 'demo-friend', authorName: '阿哲', authorRole: 'friend', kind: 'cheer', deliverOn: null, createdAt: daysAgo(2, 19),
        body: '寢室群組大家都在等你回來打球。慢慢來，我們等得起。' },
      { id: 'w3', authorUserId: 'demo-patient', authorName: '阿辰', authorRole: 'patient', kind: 'milestone', deliverOn: null, createdAt: daysAgo(4, 10),
        body: '移植後第一次回診，醫師說血球很穩。給自己拍拍手。' },
      { id: 'w4', authorUserId: 'demo-patient', authorName: '阿辰', authorRole: 'patient', kind: 'diary', deliverOn: null, createdAt: daysAgo(6, 22),
        body: '給剛確診的人：過敏的時間點一定要記下來。我自己畫了一張時序圖，才發現每次都是打長效白血球生長激素的隔天。' },
    ],
    doses: {},
    prefs: {},
    extraMembers: [],
  };
}

function load(): Store {
  try { const s = localStorage.getItem(STORE_KEY); if (s) return { ...freshStore(), ...(JSON.parse(s) as Store) }; } catch {}
  return freshStore();
}
function persist(s: Store) { try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch {} }

const lang = () => { try { return localStorage.getItem('wl-lang') === 'en' ? 'en' : 'zh-TW'; } catch { return 'zh-TW'; } };
const currentRole = (): Role => { try { return (localStorage.getItem('wl-demo-role') as Role) || 'patient'; } catch { return 'patient'; } };
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const TIMES: Record<string, string[]> = {
  QD: ['09:00'], Q12H: ['08:00', '20:00'], BID: ['09:00', '21:00'], TID: ['08:00', '13:00', '19:00'],
};

function schedule(date: string, store: Store) {
  const en = lang() === 'en';
  const items: Record<string, unknown>[] = [];
  for (const m of seed.medications) {
    for (const t of TIMES[m.frequency] ?? []) {
      const scheduledAt = `${date}T${t}:00`;
      const key = `${m.id}@${scheduledAt}`;
      items.push({ id: key, time: t, kind: 'med', title: `${m.generic} ${m.dose}`, detail: en ? m.purposeEn : m.purposeZh,
        medicationId: m.id, scheduledAt, status: store.doses[key] ?? null });
    }
  }
  const meals: [string, string, string, string][] = [
    ['07:30', 'breakfast', '早餐：地瓜粥、蒸蛋（全熟）', 'Breakfast: sweet-potato congee, steamed egg (fully cooked)'],
    ['12:00', 'lunch', '午餐：清蒸魚、燙青菜、白飯半碗', 'Lunch: steamed fish, blanched greens, half bowl of rice'],
    ['15:30', 'snack', '點心：香蕉一根', 'Snack: a banana'],
    ['18:00', 'dinner', '晚餐：雞肉蔬菜湯麵', 'Dinner: chicken and vegetable noodle soup'],
  ];
  for (const [t, slot, zh, enT] of meals) items.push({ id: `meal-${slot}`, time: t, kind: 'meal', title: en ? enT : zh });
  const appt = seed.appointments.find((a) => a.date === date);
  if (appt) items.push({ id: `appt-${date}`, time: '10:00', kind: 'appointment', title: en ? appt.deptEn : appt.dept, detail: appt.note });
  items.sort((a, b) => String(a.time).localeCompare(String(b.time)));
  return { date, items };
}

function visibleWall(store: Store) {
  const today = todayStr();
  const role = currentRole();
  return store.wall
    .filter((p) => !p.deliverOn || p.authorUserId === `demo-${role}` || (/^\d{4}-\d{2}-\d{2}$/.test(p.deliverOn) && p.deliverOn <= today))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function members(store: Store) {
  const en = lang() === 'en';
  return [...MEMBERS, ...store.extraMembers].map((m) => ({
    userId: m.userId, displayName: en ? m.displayNameEn : m.displayName, role: m.role,
    relation: en ? m.relationEn : m.relation, scopes: store.scopes[m.userId] ?? DEFAULT_SCOPES[m.role],
  }));
}

function demoUser(role: Role) {
  const m = MEMBERS.find((x) => x.role === role) ?? MEMBERS[0]!;
  return { id: m.userId, email: `${role}@demo.wannalive`, displayName: lang() === 'en' ? m.displayNameEn : m.displayName, role, locale: lang() };
}

const fail = (status: number, code: string, message: string) => { throw Object.assign(new Error(message), { status, code }); };
const uid = () => Math.random().toString(36).slice(2, 10);

export async function offlineHandle(method: string, fullPath: string, body: unknown): Promise<unknown> {
  await new Promise((r) => setTimeout(r, 120));
  const store = load();
  const [path, query = ''] = fullPath.split('?');
  const qs = new URLSearchParams(query);
  const seg = path!.split('/').filter(Boolean);
  const role = currentRole();
  const b = (body ?? {}) as Record<string, unknown>;
  const en = lang() === 'en';

  if (seg[0] === 'demo' && seg[1] === 'login') {
    const r = (b.role as Role) || 'patient';
    try { localStorage.setItem('wl-demo-role', r); } catch {}
    return { user: demoUser(r) };
  }
  if (seg[0] === 'auth') {
    if (seg[1] === 'me') {
      const me = `demo-${role}`;
      return { user: demoUser(role), circles: [{ id: DEMO_CIRCLE_ID, name: en ? "Chen's care circle" : '阿辰的照護圈', role, scopes: store.scopes[me] ?? DEFAULT_SCOPES[role] }] };
    }
    if (seg[1] === 'logout') return {};
    return fail(503, 'offline', 'offline');
  }
  if (seg[0] === 'me' && seg[1] === 'preferences') {
    if (method === 'PUT') { store.prefs = { ...store.prefs, ...b }; persist(store); return { preferences: store.prefs }; }
    return { preferences: store.prefs };
  }
  if (seg[0] === 'medications' && seg[2] === 'doses') {
    store.doses[`${seg[1]}@${String(b.scheduledAt)}`] = String(b.status);
    persist(store);
    return { ok: true };
  }
  if (seg[0] === 'invites' && seg[2] === 'accept') {
    if (!seg[1] || seg[1].length < 4) return fail(404, 'invite_not_found', 'invalid');
    return { circleId: DEMO_CIRCLE_ID };
  }
  if (seg[0] === 'circles') {
    const res = seg[2];
    if (res === 'overview') {
      const s = schedule(todayStr(), store);
      const latest = seed.bloodCounts.series[seed.bloodCounts.series.length - 1]!;
      return {
        patient: { alias: seed.patient.alias, aliasEn: seed.patient.aliasEn, diagnosis: seed.patient.diagnosis, status: seed.patient.status, diagnosedOn: DIAGNOSED_ON },
        today: {
          meds: s.items.filter((i) => i.kind === 'med'),
          meals: s.items.filter((i) => i.kind === 'meal'),
          appointments: s.items.filter((i) => i.kind === 'appointment'),
        },
        latestLabs: { dayOffset: latest.day, wbc: latest.wbc, hb: latest.hb, plt: latest.plt },
        moodTrend: store.symptoms.filter((x) => x.kind === 'mood').slice(-7).map((x) => ({ date: x.loggedAt, severity: x.severity })),
        wallHighlights: visibleWall(store).slice(0, 3),
        nudges: [{ kind: 'family-nudge', text: en ? 'Chen has had a quieter few days. A short message could help.' : '阿辰這幾天比較安靜，傳一句話給他吧。' }],
      };
    }
    if (res === 'timeline') {
      return seed.timeline.map((e, i) => ({ ...e, id: `t${i}`, title: en ? e.titleEn : e.titleZh, detail: en ? e.detailEn : e.detailZh }));
    }
    if (res === 'schedule') return schedule(qs.get('date') ?? todayStr(), store);
    if (res === 'symptoms') {
      if (method === 'POST') {
        const row = { id: uid(), loggedAt: new Date().toISOString(), kind: String(b.kind), severity: Number(b.severity), note: b.note as string | undefined };
        store.symptoms.push(row); persist(store); return row;
      }
      return store.symptoms;
    }
    if (res === 'wall') {
      if (method === 'POST') {
        const me = MEMBERS.find((m) => m.role === role)!;
        const row = { id: uid(), authorUserId: me.userId, authorName: en ? me.displayNameEn : me.displayName, authorRole: role,
          body: String(b.body), kind: String(b.kind), deliverOn: (b.deliverOn as string) ?? null, createdAt: new Date().toISOString() };
        store.wall.push(row); persist(store); return row;
      }
      return visibleWall(store);
    }
    if (res === 'members') {
      if (method === 'PATCH' && seg[3]) {
        if (role !== 'patient') return fail(403, 'forbidden', 'only patient');
        store.scopes[seg[3]] = b.scopes as Scope[]; persist(store); return { ok: true };
      }
      return members(store);
    }
    if (res === 'invites') return { code: Math.random().toString(36).slice(2, 8).toUpperCase() };
    if (res === 'labs') return seed.bloodCounts.series.map((p) => ({ dayOffset: p.day, wbc: p.wbc, hb: p.hb, plt: p.plt }));
    if (res === 'medications') return seed.medications;
    if (res === 'allergy-summary') return { events: seed.allergyEvents };
  }
  return fail(404, 'not_found', fullPath);
}

// ---- 離線 AI：固定的示範回覆，依關鍵字挑選，逐字串流 ----
function cannedReply(text: string, mode: string, en: boolean): string {
  const t = text.toLowerCase();
  const er = seed.redFlags.filter((r) => r.level === 'er');
  if (er.some((r) => r.zh.split(/[、，]/).some((w) => w && text.includes(w))) || /fever|bleed|breath|seizure|發燒|喘|流血/.test(t)) {
    return en
      ? 'Please go to the ER or call the ward right now. Fever, breathing trouble, seizures or bleeding after a transplant need a doctor today, not tomorrow.\n\nWhile you get ready: bring your medicine list and note when the symptom started.'
      : '請現在就去急診，或打電話給病房。移植後發燒、喘、抽搐或流血不止，都要今天就讓醫師看，不能等。\n\n出門前帶著藥單，記下症狀從幾點開始。';
  }
  if (mode === 'assist-manager') {
    return en
      ? "Summary: Chen is in post-transplant maintenance on ponatinib 15 mg daily. Mood over the past week has improved from “not good” to “okay”. Latest WBC 5,100/µL (D+12).\n\nAsk about:\n1. Any missed cyclosporine doses this week?\n2. Hand tremor or sore gums (tell-doctor signs)?\n3. Has he avoided grapefruit and pomelo?\n\nDraft for Chen:\nHi Chen, your counts look steady. Keep taking cyclosporine every 12 hours at the same times, and skip grapefruit and pomelo for now. If you get a fever or chills, call the ward straight away."
      : '近況：阿辰在移植後維持期，每天服用 Ponatinib 15mg。這週心情從「不太好」慢慢回到「還不錯」。最近一次白血球 5,100/µL（D+12）。\n\n建議追問：\n1. 這週有沒有漏吃 Cyclosporine？\n2. 有沒有手抖或牙齦發炎（要告訴醫師的徵兆）？\n3. 有沒有避開葡萄柚和柚子？\n\n給阿辰的草稿：\n阿辰你好，最近血球很穩。Cyclosporine 記得每 12 小時固定時間吃，葡萄柚和柚子先不要碰。如果發燒或發冷，直接打電話給病房。';
  }
  if (/cyclosporine|忘|漏|missed|forgot/.test(t)) {
    const rule = seed.medicationRules.find((r) => r.id === 'missed-dose')!;
    return en ? `From your hospital leaflet: ${rule.textEn}\n\nIf you're unsure how long it's been, call the ward before taking it.` : `醫院用藥教育單這樣寫：${rule.textZh}\n\n如果不確定過了多久，先打電話問病房再吃。`;
  }
  if (/吃|食|飯|eat|food|meal/.test(t)) {
    const avoid = seed.nutrition.avoid.map((a) => (en ? a.en : a.zh)).join(en ? '; ' : '、');
    return en
      ? `Light, small, frequent meals work best right now: congee, steamed fish, well-cooked eggs, blanched greens.\n\nStill avoid: ${avoid}.`
      : `現在適合少量多餐、清淡一點：粥、清蒸魚、全熟的蛋、燙青菜都不錯。\n\n還是要避開：${avoid}。`;
  }
  if (/回診|門診|appointment|visit/.test(t)) {
    return en
      ? 'For your next visit, bring: your medicine bag, this week\'s mood and symptom log, any photos of rashes, and your questions written down. If it\'s a fasting blood test, no food for 8 hours; plain water is fine.'
      : '回診前準備：整袋藥、這週的心情和症狀紀錄、紅疹的照片，還有想問的問題先寫下來。如果要空腹抽血，8 小時內不要吃東西，白開水可以喝。';
  }
  return en
    ? "I can help with medicines, food, appointment prep and keeping track of symptoms. What's on your mind today?"
    : '我可以幫你整理用藥、飲食、回診準備，或記錄身體的變化。今天想先聊哪一個？';
}

export async function offlineChat(
  b: { messages: { role: string; content: string }[]; mode: string; lang: string },
  onDelta: (s: string) => void,
  signal?: AbortSignal,
) {
  const last = [...b.messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  const reply = cannedReply(last, b.mode, b.lang === 'en');
  const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const step = b.lang === 'en' ? 4 : 2;
  for (let i = 0; i < reply.length; i += step) {
    if (signal?.aborted) return;
    onDelta(reply.slice(i, i + step));
    if (!reduce) await new Promise((r) => setTimeout(r, 18));
  }
}
