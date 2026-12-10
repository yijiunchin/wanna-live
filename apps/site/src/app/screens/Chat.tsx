import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Bot, ClipboardList, PenLine, Send, Settings2, Square, User } from 'lucide-react';
import { useI18n } from '../i18n';
import { api, streamChat, type ChatMessage, type Overview } from '../lib/api';
import { DEMO_CIRCLE_ID } from '../lib/offline';
import { useHashPath } from '../lib/router';
import { useAsync, useSession } from '../lib/session';
import { AiBadge, Card, Page, PageHeader, Segmented, Sheet, rise } from '../components/ui';
import AiProviderSettings from '../components/AiProvider';
import { MOODS } from './Today';
import { splitDraft } from '../lib/draft';

interface Msg extends ChatMessage { offline?: boolean; error?: boolean }

export default function Chat() {
  const { t, lang } = useI18n();
  const s = useSession();
  const reduce = useReducedMotion();
  const cid = s.circle?.id ?? DEMO_CIRCLE_ID;
  const path = useHashPath();
  const isCM = s.role === 'case_manager';
  const [mode, setMode] = useState<'patient' | 'assist-manager'>(isCM ? 'assist-manager' : 'patient');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftSent, setDraftSent] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const autoRan = useRef(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: msgs is the trigger, scroll to the end whenever a message arrives or streams in
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'end' }); }, [msgs, reduce]);

  const send = async (text: string, m = mode) => {
    if (!text.trim() || busy) return;
    const history: Msg[] = [...msgs, { role: 'user', content: text.trim() }];
    setMsgs([...history, { role: 'assistant', content: '' }]);
    setInput(''); setBusy(true);
    const ctrl = new AbortController(); abort.current = ctrl;
    let acc = '';
    try {
      const r = await streamChat(
        { circleId: cid, messages: history.map(({ role, content }) => ({ role, content })), mode: m, lang },
        (d) => { acc += d; setMsgs((cur) => { const c = [...cur]; c[c.length - 1] = { ...c[c.length - 1]!, content: acc }; return c; }); },
        ctrl.signal,
      );
      setMsgs((cur) => { const c = [...cur]; c[c.length - 1] = { ...c[c.length - 1]!, offline: r.offline }; return c; });
      if (m === 'assist-manager') { const d = splitDraft(acc); if (d) { setDraft(d); setDraftSent(false); } }
    } catch {
      setMsgs((cur) => { const c = [...cur]; c[c.length - 1] = { role: 'assistant', content: t('errorGeneric'), error: true }; return c; });
    }
    setBusy(false);
  };

  const pName = s.circle && s.circle.id !== DEMO_CIRCLE_ID ? s.circle.name.replace(/\s*的照護圈$/, '') : lang === 'en' ? 'Lu' : '小盧';
  const briefingPrompt = lang === 'en'
    ? `Summarise ${pName}'s status this week, list what I should follow up on, and draft a short message for ${pName}.`
    : `整理${pName}這週的近況，列出我該追問的事，並草擬一段給${pName}的話。`;

  // biome-ignore lint/correctness/useExhaustiveDependencies: run the briefing once when the route opens; autoRan guards repeats
  useEffect(() => {
    if (!autoRan.current && path === '/ai/brief' && isCM) { autoRan.current = true; void send(briefingPrompt, 'assist-manager'); }
  }, [path]);

  // AI 標示由下方徽章顯示，串流結束後就不在泡泡裡重複。
  const busyIdx = (i: number) => busy && i === msgs.length - 1;
  const submit = (e: SubmitEvent) => { e.preventDefault(); void send(input); };
  const starters = mode === 'assist-manager'
    ? [briefingPrompt, ...(lang === 'en'
      ? ['Any signs I should flag to the doctor?', 'Which medicines are easiest to miss?']
      : ['有沒有該轉告醫師的徵兆？', '哪些藥最容易漏吃？'])]
    : [t('aiStarter1'), t('aiStarter2'), t('aiStarter3')];

  const confirmDraft = async () => {
    // 以「個管師的話」標註送到留言牆；留言牆也會依作者角色顯示「由個管師確認後送出」。
    const prefix = t('aiDraftPrefix');
    const body = draft.trim().startsWith(prefix.trim()) ? draft.trim() : `${prefix}${draft.trim()}`;
    try { await api.postWall(cid, { body, kind: 'cheer' }); setDraftSent(true); } catch {}
  };

  return (
    <Page className="wl-chat">
      <PageHeader title={t('aiTitle')} lead={t('aiLead')}
        action={<button type="button" className="wl-icon-btn" onClick={() => setSettings(true)} aria-label={t('aiSettings')}><Settings2 size={20} /></button>} />

      {isCM && (
        <motion.div variants={rise} className="wl-chat-mode">
          <Segmented value={mode} onChange={(v) => { setMode(v); setMsgs([]); setDraft(''); }} label={t('aiTitle')}
            options={[{ value: 'patient', label: t('aiModePatient') }, { value: 'assist-manager', label: t('aiModeAssist') }]} />
        </motion.div>
      )}

      {isCM && mode === 'assist-manager' && <Briefing cid={cid} />}

      <motion.section variants={rise} className="wl-chat-box" aria-label={t('aiTitle')}>
        <div className="wl-chat-log" role="log" aria-live="polite" aria-busy={busy}>
          {msgs.length === 0 && (
            <div className="wl-chat-empty">
              <div className="wl-bot-orb" aria-hidden="true"><Bot size={30} /></div>
              <p className="wl-muted">{mode === 'assist-manager' ? t('aiSuggested') : t('aiStarters')}</p>
              <div className="wl-chips">
                {starters.map((q) => <button type="button" key={q} className="wl-chip" onClick={() => send(q)}>{q}</button>)}
              </div>
            </div>
          )}
          <AnimatePresence initial={false}>
            {msgs.map((m, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: messages are only ever appended, so the index is stable
              <motion.div key={i} className={`wl-msg ${m.role}`} data-error={m.error}
                initial={reduce ? false : { opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.3 }}>
                <span className="wl-msg-avatar" aria-hidden="true">{m.role === 'user' ? <User size={16} /> : <Bot size={16} />}</span>
                <div className="wl-msg-bubble">
                  {m.content ? <p>{m.role === 'assistant' && !busyIdx(i) ? m.content.replace(/\s*[（(]\s*AI[^）)]*[）)]\s*$/, '') : m.content}</p> : <span className="wl-typing"><span className="wl-sr">{t('loading')}</span><i /><i /><i /></span>}
                  {m.role === 'assistant' && !m.error && <AiBadge offline={m.offline} />}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          <div ref={endRef} />
        </div>

        {mode === 'assist-manager' && isCM && msgs.length > 0 && (
          <div className="wl-chips wl-chips-inline">
            {starters.slice(1).map((q) => <button type="button" key={q} className="wl-chip" onClick={() => send(q)} disabled={busy}>{q}</button>)}
          </div>
        )}

        <form className="wl-chat-input" onSubmit={submit}>
          <label className="wl-sr" htmlFor="chat-in">{t('aiPlaceholder')}</label>
          <textarea id="chat-in" rows={1} value={input} onChange={(e) => setInput(e.target.value)} placeholder={t('aiPlaceholder')}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(input); } }} />
          {busy
            ? <button type="button" className="wl-send" onClick={() => abort.current?.abort()} aria-label={t('aiStop')}><Square size={18} /></button>
            : <button type="submit" className="wl-send" disabled={!input.trim()} aria-label={t('send')}><Send size={18} /></button>}
        </form>
      </motion.section>

      <AnimatePresence>
        {isCM && mode === 'assist-manager' && draft && (
          <motion.div variants={rise} initial="hidden" animate="show" exit={{ opacity: 0 }}>
            <Card className="wl-draft" tone="var(--wl-rose)" aria-labelledby="draft-h">
              <h2 id="draft-h" className="wl-card-title"><PenLine size={18} aria-hidden="true" />{t('aiDraft')}</h2>
              <p className="wl-small wl-muted">{t('aiDraftHint')}</p>
              <label className="wl-sr" htmlFor="draft-in">{t('aiDraft')}</label>
              <textarea id="draft-in" className="wl-textarea" rows={5} value={draft} onChange={(e) => { setDraft(e.target.value); setDraftSent(false); }} />
              <div className="wl-composer-foot">
                <AiBadge />
                <button type="button" className="wl-btn wl-btn-rose" onClick={confirmDraft} disabled={draftSent || !draft.trim()}>
                  <Send size={16} aria-hidden="true" />{draftSent ? t('aiDraftSent') : t('aiConfirmSend')}
                </button>
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <Sheet open={settings} onClose={() => setSettings(false)} title={t('aiSettings')}>
        <AiProviderSettings onSaved={() => setTimeout(() => setSettings(false), 600)} />
      </Sheet>
    </Page>
  );
}

function Briefing({ cid }: { cid: string }) {
  const { t, lang } = useI18n();
  const ov = useAsync<Overview>(() => api.overview(cid), [cid, lang]);
  const o = ov.data;
  if (!o) return null;
  const meds = o.today?.meds ?? [];
  const mood = o.moodTrend ?? [];
  return (
    <Card className="wl-briefing" tone="var(--wl-sky)" aria-labelledby="br-h">
      <h2 id="br-h" className="wl-card-title"><ClipboardList size={18} aria-hidden="true" />{t('aiBriefing')}</h2>
      <dl className="wl-stats">
        <div><dt>{t('cmMeds')}</dt><dd>{meds.filter((m) => m.status === 'taken').length}/{meds.length}</dd></div>
        <div><dt>{t('cmMood')}</dt><dd className="wl-mood-mini">{mood.slice(-7).map((m, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed seven-day window, read only
          <span key={i}>{MOODS[Math.min(4, Math.max(0, m.severity))]}</span>
        ))}</dd></div>
        {o.latestLabs && <div><dt>{t('cmLabs')}</dt><dd>WBC {o.latestLabs.wbc.toLocaleString()}</dd></div>}
      </dl>
    </Card>
  );
}
