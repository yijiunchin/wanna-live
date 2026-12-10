import { BookOpen } from 'lucide-react';
import { useHashPath } from '../lib/router';
import { useI18n } from '../i18n';

/** App 路由對應的使用者文件（/docs/user/<slug>/），另開新分頁。 */
const DOC: Record<string, string> = {
  '': 'quick-start', today: 'quick-start', more: 'quick-start',
  journey: 'labs-and-journey', history: 'labs-and-journey', labs: 'labs-and-journey',
  meds: 'medication-reminders', nutrition: 'nutrition-planning', allergy: 'allergy-and-symptoms',
  finance: 'care-cost-estimate', ai: 'ai-case-manager', circle: 'care-circle', invite: 'care-circle', wall: 'care-circle',
  settings: 'preferences', permissions: 'care-circle', handoff: 'care-circle', data: 'preferences',
};

export function docHref(slug: string, lang: string) {
  return lang === 'en' ? `/docs/en/user/${slug}/` : `/docs/user/${slug}/`;
}

export default function DocLink({ slug, className }: { slug?: string; className?: string }) {
  const path = useHashPath();
  const { t, lang } = useI18n();
  const key = path.replace(/^\//, '').split('/')[0] ?? '';
  const s = slug ?? DOC[key];
  if (!s) return null;
  return (
    <a className={`wl-doc-link ${className ?? ''}`} href={docHref(s, lang)} target="_blank" rel="noopener" aria-label={`${t('docLink')}（${t('newTab')}）`}>
      <BookOpen size={14} aria-hidden="true" />
      <span>{t('docLink')}</span>
    </a>
  );
}
