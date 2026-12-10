import { useId, useState } from 'react';
import { BookOpen, ExternalLink, KeyRound, RefreshCw } from 'lucide-react';
import { useI18n } from '../i18n';
import { aiModelFor, aiSettings, ApiError, fetchAiModels, PROVIDERS, saveAiSettings, SUGGESTED_MODELS, type ModelInfo, type Provider } from '../lib/api';

const NAMES: Record<Provider, string> = {
  'workers-ai': 'Workers AI', openrouter: 'OpenRouter', anthropic: 'Anthropic', openai: 'OpenAI', gemini: 'Google Gemini',
};

export default function AiProviderSettings({ onSaved }: { onSaved?: () => void }) {
  const { t, lang } = useI18n();
  const listId = useId();
  const init = aiSettings();
  const [provider, setProvider] = useState<Provider>(init.provider);
  const [key, setKey] = useState(init.key);
  const [model, setModel] = useState(init.model);
  const [models, setModels] = useState<ModelInfo[] | null>(null);
  const [test, setTest] = useState<{ state: 'idle' | 'busy' | 'ok' | 'fail'; msg?: string }>({ state: 'idle' });
  const [saved, setSaved] = useState(false);

  const pickProvider = (p: Provider) => { setProvider(p); setModel(aiModelFor(p)); setModels(null); setTest({ state: 'idle' }); };
  const load = async () => {
    if (provider !== 'workers-ai' && provider !== 'openrouter' && !key.trim()) { setTest({ state: 'fail', msg: t('aiNeedKey') }); return; }
    setTest({ state: 'busy' });
    try {
      const list = await fetchAiModels(provider, key.trim());
      setModels(list);
      setTest({ state: 'ok', msg: t('aiModelsOk', { n: list.length }) });
    } catch (e) {
      const why = e instanceof ApiError ? `${e.status}${e.status === 401 || e.status === 403 ? ' · key' : ''}` : 'network';
      setTest({ state: 'fail', msg: t('aiModelsFail', { why }) });
    }
  };
  const save = () => {
    saveAiSettings(provider, provider === 'workers-ai' ? '' : key.trim(), model);
    setSaved(true); setTimeout(() => setSaved(false), 1800);
    onSaved?.();
  };
  const options: ModelInfo[] = models ?? SUGGESTED_MODELS[provider].map((id) => ({ id }));

  return (
    <div className="wl-ai-provider">
      <a className="wl-ai-help" href={lang === 'en' ? '/docs/en/user/ai-api-key/' : '/docs/user/ai-api-key/'} target="_blank" rel="noopener">
        <BookOpen size={18} aria-hidden="true" />
        <span><strong>{t('aiHelpTitle')}</strong><small>{t('aiHelpSub')}</small></span>
        <ExternalLink size={14} aria-hidden="true" />
      </a>
      <label className="wl-field"><span>{t('aiProvider')}</span>
        <select value={provider} onChange={(e) => pickProvider(e.target.value as Provider)}>
          {PROVIDERS.map((p) => <option key={p} value={p}>{p === 'workers-ai' ? t('aiProviderDefault') : NAMES[p]}</option>)}
        </select>
      </label>
      {provider !== 'workers-ai' && (
        <label className="wl-field"><span><KeyRound size={14} aria-hidden="true" /> {t('aiKey')}</span>
          <input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} placeholder="sk-…" />
        </label>
      )}
      <label className="wl-field"><span>{t('aiModel')}</span>
        <input list={listId} value={model} onChange={(e) => setModel(e.target.value)} autoComplete="off" spellCheck={false}
          placeholder={t('aiModelPh')} inputMode="url" />
        <datalist id={listId}>
          {options.map((m) => <option key={m.id} value={m.id}>{m.name && m.name !== m.id ? m.name : undefined}</option>)}
        </datalist>
      </label>
      <div className="wl-ai-actions">
        <button type="button" className="wl-btn wl-btn-ghost" onClick={load} disabled={test.state === 'busy'}>
          <RefreshCw size={16} aria-hidden="true" className={test.state === 'busy' ? 'wl-spin' : undefined} />
          {test.state === 'busy' ? t('aiTesting') : t('aiLoadModels')}
        </button>
        <button type="button" className="wl-btn wl-btn-primary" onClick={save}>{t(saved ? 'saved' : 'save')}</button>
      </div>
      {test.msg && <p className={`wl-small ${test.state === 'fail' ? 'wl-form-err' : 'wl-ok'}`} role="status">{test.msg}</p>}
      {models && models.length > 0 && (
        <div className="wl-model-chips">
          <span className="wl-sr">{t('aiModel')}</span>
          {models.slice(0, 12).map((m) => (
            <button type="button" key={m.id} aria-pressed={m.id === model} className={`wl-model-chip${m.id === model ? ' on' : ''}`} onClick={() => setModel(m.id)} title={m.name ?? m.id}>{m.id}</button>
          ))}
        </div>
      )}
      <p className="wl-small wl-muted">{t('aiModelHint')}</p>
      <p className="wl-small wl-muted">{t('aiKeyHint')}</p>
    </div>
  );
}
