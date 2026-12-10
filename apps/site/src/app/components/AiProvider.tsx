import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { useI18n } from '../i18n';
import { aiSettings, PROVIDERS, saveAiSettings, type Provider } from '../lib/api';

const NAMES: Record<Provider, string> = {
  'workers-ai': 'Workers AI', openrouter: 'OpenRouter', anthropic: 'Anthropic', openai: 'OpenAI', gemini: 'Google Gemini',
};

export default function AiProviderSettings({ onSaved }: { onSaved?: () => void }) {
  const { t } = useI18n();
  const init = aiSettings();
  const [provider, setProvider] = useState<Provider>(init.provider);
  const [key, setKey] = useState(init.key);
  const [saved, setSaved] = useState(false);
  const save = () => {
    saveAiSettings(provider, provider === 'workers-ai' ? '' : key.trim());
    setSaved(true); setTimeout(() => setSaved(false), 1800);
    onSaved?.();
  };
  return (
    <div className="wl-ai-provider">
      <label className="wl-field"><span>{t('aiProvider')}</span>
        <select value={provider} onChange={(e) => setProvider(e.target.value as Provider)}>
          {PROVIDERS.map((p) => <option key={p} value={p}>{p === 'workers-ai' ? t('aiProviderDefault') : NAMES[p]}</option>)}
        </select>
      </label>
      {provider !== 'workers-ai' && (
        <label className="wl-field"><span><KeyRound size={14} aria-hidden="true" /> {t('aiKey')}</span>
          <input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} placeholder="sk-…" />
        </label>
      )}
      <p className="wl-small wl-muted">{t('aiKeyHint')}</p>
      <button type="button" className="wl-btn wl-btn-primary" onClick={save}>{t(saved ? 'saved' : 'save')}</button>
    </div>
  );
}
