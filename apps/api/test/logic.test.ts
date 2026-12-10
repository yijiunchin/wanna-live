import { describe, expect, it } from 'vitest';
import { hashPassword, PBKDF2_ITERATIONS, randomToken, sha256Hex, verifyPassword } from '../src/lib/crypto';
import { buildSchedule, doseTimesFor, baseDoseTimes } from '../src/lib/schedule';
import { buildNutritionPlan, phaseOn } from '../src/lib/nutrition';
import { detectRedFlags, hasEmergency, redFlagPreamble } from '../src/lib/redflags';
import { filterOverview, filterSymptoms, parseScopes, sanitizeScopes } from '../src/lib/scopes';
import { buildAllergySummary } from '../src/lib/allergy';
import { remindersForDay, familyNudges, type CircleSnapshot } from '../src/lib/reminders';
import { sanitizePreferences } from '../src/lib/preferences';
import { taipeiToIso, taipeiDate } from '../src/lib/time';
import { cleanModel, extractDelta, sseData } from '../src/ai/providers';
import { buildSystemPrompt } from '../src/ai/prompt';
import { DEFAULT_SCOPES, seed } from '@wannalive/care';

describe('password hashing', () => {
  it('round-trips with PBKDF2 at 100k iterations and random salt', async () => {
    const h1 = await hashPassword('correct horse battery');
    const h2 = await hashPassword('correct horse battery');
    expect(h1.startsWith(`pbkdf2-sha256$${PBKDF2_ITERATIONS}$`)).toBe(true);
    expect(h1).not.toBe(h2);
    expect(await verifyPassword('correct horse battery', h1)).toBe(true);
    expect(await verifyPassword('wrong', h1)).toBe(false);
  });
  it('rejects malformed or over-limit hashes', async () => {
    expect(await verifyPassword('x', 'garbage')).toBe(false);
    expect(await verifyPassword('x', 'pbkdf2-sha256$999999$AAAA$AAAA')).toBe(false);
  });
  it('makes 32-byte tokens and sha256 hex ids', async () => {
    expect(randomToken(32)).toHaveLength(43);
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('time', () => {
  it('converts Taipei local time to UTC', () => {
    expect(taipeiToIso('2026-03-11', '09:00')).toBe('2026-03-11T01:00:00.000Z');
    expect(taipeiDate(new Date('2026-03-10T17:00:00Z'))).toBe('2026-03-11');
  });
});

describe('schedule expansion', () => {
  const meds = [
    { id: 'a', name: 'Iclusig', dose: '15mg', frequency: 'QD' },
    { id: 'b', name: 'Neoral', dose: '100mg', frequency: 'Q12H' },
    { id: 'c', name: 'MgO', frequency: 'TID' },
    { id: 'd', name: 'Kedifen', frequency: 'BID' },
    { id: 'e', name: 'Zyprexa', frequency: 'PRN BID' },
  ];
  it('maps frequencies to default times', () => {
    expect(baseDoseTimes('QD')).toEqual(['09:00']);
    expect(baseDoseTimes('BID')).toEqual(['09:00', '21:00']);
    expect(baseDoseTimes('Q12H')).toEqual(['09:00', '21:00']);
    expect(baseDoseTimes('TID')).toEqual(['08:00', '13:00', '19:00']);
    expect(baseDoseTimes('PRN BID')).toEqual([]);
  });
  it('merges meds, meals and appointments sorted by time', () => {
    const s = buildSchedule('2026-04-07', meds, [{ id: 'ap', date: '2026-04-07', dept: '血液腫瘤部' }], {});
    const meds0900 = s.items.filter((i) => i.time === '09:00');
    expect(meds0900[0]!.kind).toBe('appointment');
    expect(s.items.filter((i) => i.kind === 'med')).toHaveLength(1 + 2 + 3 + 2);
    expect(s.items.filter((i) => i.kind === 'meal')).toHaveLength(4);
    expect(s.prn.map((p) => p.medicationId)).toEqual(['e']);
    const times = s.items.map((i) => i.time);
    expect([...times].sort()).toEqual(times);
  });
  it('shifts with wake time, keeps 12h spacing', () => {
    expect(doseTimesFor(meds[1]!, { wakeTime: '08:30' })).toEqual(['10:30', '22:30']);
    expect(doseTimesFor(meds[2]!, { wakeTime: '06:00' })).toEqual(['07:00', '12:00', '18:00']);
  });
  it('custom times override and inactive meds drop out', () => {
    expect(doseTimesFor({ id: 'x', name: 'x', frequency: 'QD', timesJson: '["22:00"]' }, { wakeTime: '09:00' })).toEqual(['22:00']);
    const s = buildSchedule('2026-04-10', [{ id: 'x', name: 'x', frequency: 'QD', startDate: '2026-04-01', days: 8 }], [], {});
    expect(s.items.filter((i) => i.kind === 'med')).toHaveLength(0);
    const s2 = buildSchedule('2026-04-08', [{ id: 'x', name: 'x', frequency: 'QD', startDate: '2026-04-01', days: 8 }], [], {});
    expect(s2.items.filter((i) => i.kind === 'med')).toHaveLength(1);
  });
  it('inpatient mode uses hospital meal times', () => {
    const s = buildSchedule('2026-04-07', [], [], { inpatient: true });
    expect(s.items.find((i) => i.slot === 'breakfast')!.time).toBe('07:00');
  });
});

describe('nutrition plan', () => {
  const ids = (p: ReturnType<typeof buildNutritionPlan>) => p.meals.flatMap((m) => m.items.map((i) => i.id));
  it('is deterministic per date and excludes seed avoid items', () => {
    const a = buildNutritionPlan({ date: '2026-04-07', phase: 'maintenance', prefs: {} });
    const b = buildNutritionPlan({ date: '2026-04-07', phase: 'maintenance', prefs: {} });
    expect(a).toEqual(b);
    const all = ids(a);
    for (const banned of ['pomelo', 'grapefruit-juice', 'sashimi', 'salad', 'sesame-chicken', 'herbal-ribs', 'half-boiled-egg'])
      expect(all).not.toContain(banned);
    expect(a.excluded.map((e) => e.id)).toContain('pomelo');
    expect(a.meals.filter((m) => m.slot !== 'snack')).toHaveLength(3);
    for (const m of a.meals) for (const i of m.items) expect(i.reasonZh.length).toBeGreaterThan(0);
  });
  it('neutropenic phase: low-microbial, 3 snacks, only cooked or peelable', () => {
    const p = buildNutritionPlan({ date: '2026-03-12', phase: 'transplant', prefs: {} });
    expect(p.rules.map((r) => r.id)).toContain('low-microbial');
    expect(p.meals.filter((m) => m.slot === 'snack')).toHaveLength(3);
    expect(ids(p)).not.toContain('bubble-tea');
  });
  it('recovery phase puts protein in every main meal', () => {
    const p = buildNutritionPlan({ date: '2026-04-07', phase: 'maintenance', prefs: {} });
    expect(p.rules.map((r) => r.id)).toContain('protein');
    for (const m of p.meals.filter((x) => x.slot !== 'snack')) expect(m.items[0]!.reasonZh).toContain('蛋白質');
  });
  it('honours vegetarian, likes and dislikes', () => {
    const p = buildNutritionPlan({ date: '2026-04-07', phase: 'maintenance', prefs: { diet: { vegetarian: true, likes: ['豆腐'], dislikes: ['蒸蛋'] } } });
    expect(ids(p)).not.toContain('chicken-rice');
    expect(ids(p)).not.toContain('steamed-egg');
    expect(ids(p)).toContain('tofu-veg');
  });
  it('inpatient mode adds meal/hydration reminders; hydration target only from prefs', () => {
    const p = buildNutritionPlan({ date: '2026-03-12', phase: 'transplant', prefs: { inpatient: true } });
    expect(p.inpatientReminders.length).toBeGreaterThanOrEqual(5);
    expect(p.hydration.reminders.length).toBeGreaterThan(3);
    expect(p.hydration.targetMl).toBeNull();
    expect(buildNutritionPlan({ date: '2026-03-12', phase: 'transplant', prefs: { hydrationTargetMl: 2000 } }).hydration.targetMl).toBe(2000);
  });
  it('finds the phase from the timeline, ignoring events', () => {
    const tl = seed.timeline.map((t) => ({ date: t.date, phase: t.phase }));
    expect(phaseOn('2026-03-15', tl)).toBe('transplant');
    expect(phaseOn('2025-10-05', tl)).toBe('consolidation');
    expect(phaseOn('2026-12-10', tl)).toBe('maintenance');
  });
});

describe('red-flag detection', () => {
  it('catches seed red flags in zh and en', () => {
    expect(hasEmergency(detectRedFlags('他今天晚上開始發燒，還有點發冷'))).toBe(true);
    expect(hasEmergency(detectRedFlags('體溫 38.5 度'))).toBe(true);
    expect(hasEmergency(detectRedFlags('I have chills and feel awful'))).toBe(true);
    expect(hasEmergency(detectRedFlags('早上發現血便'))).toBe(true);
    expect(detectRedFlags('最近手抖')[0]!.level).toBe('tell-doctor');
  });
  it('ignores negated mentions and normal chat', () => {
    expect(detectRedFlags('今天沒有發燒，胃口不錯')).toHaveLength(0);
    expect(detectRedFlags('晚餐可以吃什麼？')).toHaveLength(0);
    expect(detectRedFlags('體溫 36.8 度')).toHaveLength(0);
  });
  it('puts the ER instruction first', () => {
    expect(redFlagPreamble(detectRedFlags('呼吸困難'))).toMatch(/^⚠️.*急診/);
  });
});

describe('scope filtering', () => {
  const overview = { patient: { id: 'p' }, today: { meds: [1], meals: [2], appointments: [3] }, latestLabs: { wbc: 1 }, moodTrend: [4], wallHighlights: [5], nudges: [] };
  it('friend sees only mood and wall', () => {
    const o = filterOverview(overview, DEFAULT_SCOPES.friend);
    expect(o.today.meds).toEqual([]);
    expect(o.latestLabs).toBeNull();
    expect(o.moodTrend).toEqual([4]);
    expect(o.wallHighlights).toEqual([5]);
    expect(o.hidden).toContain('latestLabs');
  });
  it('doctor sees labs but not wall', () => {
    const o = filterOverview(overview, DEFAULT_SCOPES.doctor);
    expect(o.latestLabs).toEqual({ wbc: 1 });
    expect(o.wallHighlights).toEqual([]);
  });
  it('filters symptom kinds and validates scope lists', () => {
    const rows = [{ kind: 'mood' }, { kind: 'allergy' }];
    expect(filterSymptoms(rows, ['mood'])).toEqual([{ kind: 'mood' }]);
    expect(sanitizeScopes(['meds', 'labs', 'meds'])).toEqual(['meds', 'labs']);
    expect(sanitizeScopes(['admin'])).toBeNull();
    expect(parseScopes('not json')).toEqual([]);
  });
});

describe('allergy summary', () => {
  it('detects the day-after long-acting G-CSF pattern from the seed (twice)', () => {
    const rows = seed.allergyEvents.map((e, i) => ({
      id: String(i),
      loggedAt: taipeiToIso(e.date, '09:00'),
      kind: 'trigger' in e ? 'trigger' : 'allergy',
      severity: null,
      note: ('trigger' in e ? e.trigger : (e as { symptomsZh: string }).symptomsZh) ?? null,
    }));
    const s = buildAllergySummary(rows);
    expect(s.patterns).toHaveLength(1);
    expect(s.patterns[0]!.occurrences).toBe(2);
    expect(s.patterns[0]!.lagDays).toBe(1);
    expect(s.zh).toContain('隔天');
    expect(s.en).toContain('the day after');
  });
});

describe('reminders', () => {
  const snap: CircleSnapshot = {
    circleId: 'c',
    patientUserId: 'p',
    patientName: '小盧',
    members: [
      { userId: 'p', role: 'patient' },
      { userId: 'f', role: 'family' },
      { userId: 'cg', role: 'caregiver' },
    ],
    meds: [{ id: 'm', name: 'Neoral', frequency: 'Q12H' }],
    appointments: [{ id: 'a', date: '2026-01-04' }],
    timeline: [{ date: '2026-01-01', phase: 'induction', title: '誘導化療' }],
    lastWallPostAt: '2026-01-02T00:00:00Z',
    wallDeliveries: [],
    prefs: {},
  };
  it('creates med reminders for patient and caregiver, meals, appointment eve and family nudges', () => {
    const r = remindersForDay('2026-01-03', snap);
    expect(r.filter((x) => x.kind === 'med')).toHaveLength(4);
    expect(r.filter((x) => x.kind === 'meal')).toHaveLength(4);
    expect(r.filter((x) => x.kind === 'appointment').map((x) => x.targetUserId).sort()).toEqual(['cg', 'f', 'p']);
    const nudges = r.filter((x) => x.kind === 'family-nudge');
    expect(nudges.every((n) => n.targetUserId === 'f')).toBe(true);
    expect(nudges.some((n) => n.id.includes('chemo-d3'))).toBe(true);
    expect(new Set(r.map((x) => x.id)).size).toBe(r.length);
  });
  it('nudges when the wall has been quiet for three days', () => {
    expect(familyNudges('2026-01-10', snap).some((n) => n.key.startsWith('quiet-wall'))).toBe(true);
  });
});

describe('preferences', () => {
  it('keeps only known, valid fields', () => {
    expect(sanitizePreferences({ wakeTime: '25:00', tone: 'gentle', evil: 1 })).toEqual({ tone: 'gentle' });
    expect(sanitizePreferences([])).toBeNull();
  });
});

describe('AI plumbing', () => {
  it('parses SSE and provider deltas', async () => {
    const body = new Response('data: {"response":"你好"}\n\ndata: {"response":"！"}\n\ndata: [DONE]\n\n').body!;
    const out: string[] = [];
    for await (const d of sseData(body)) out.push(d);
    expect(out).toEqual(['{"response":"你好"}', '{"response":"！"}', '[DONE]']);
    expect(extractDelta('anthropic', { type: 'content_block_delta', delta: { text: 'hi' } })).toBe('hi');
    expect(extractDelta('openrouter', { choices: [{ delta: { content: 'x' } }] })).toBe('x');
    expect(extractDelta('gemini', { candidates: [{ content: { parts: [{ text: 'g' }] } }] })).toBe('g');
  });
  it('system prompt respects scopes and principles', () => {
    const p = buildSystemPrompt({ mode: 'patient', role: 'friend', scopes: ['mood', 'wall'], locale: 'zh-TW', patientName: '小盧', prefs: { tone: 'gentle' }, labs: [{ date: 'x', dayOffset: 0, wbc: 20, hb: 1, plt: 1 }], redFlagHits: [], today: '2026-12-10' });
    expect(p).toContain('WannaLive 個管師');
    expect(p).toContain('不是真人');
    expect(p).toContain('AI 產生，不取代醫療判斷');
    expect(p).not.toContain('WBC 20');
    const m = buildSystemPrompt({ mode: 'assist-manager', role: 'case_manager', scopes: DEFAULT_SCOPES.case_manager, locale: 'zh-TW', patientName: '小盧', prefs: {}, redFlagHits: [], today: '2026-12-10' });
    expect(m).toContain('給病人的訊息草稿');
  });
});

describe('cleanModel', () => {
  it('keeps real model ids and rejects junk', () => {
    expect(cleanModel(' anthropic/claude-haiku-5-5 ')).toBe('anthropic/claude-haiku-5-5');
    expect(cleanModel('meta-llama/llama-3.3-70b-instruct:free')).toBe('meta-llama/llama-3.3-70b-instruct:free');
    expect(cleanModel('@cf/qwen/qwen3-30b-a3b-fp8')).toBe('@cf/qwen/qwen3-30b-a3b-fp8');
    expect(cleanModel('')).toBeUndefined();
    expect(cleanModel('a b')).toBeUndefined();
    expect(cleanModel('x'.repeat(121))).toBeUndefined();
  });
});
