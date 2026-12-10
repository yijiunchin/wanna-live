import { motion, useReducedMotion } from 'motion/react';
import { BookOpen, CalendarSearch, ClipboardList, ChevronRight, ExternalLink, FileJson, KeyRound, FlaskConical, Lock, MessageCircleHeart, ShieldAlert, Wallet, type LucideIcon } from 'lucide-react';
import type { Scope } from '@wannalive/care';
import { useI18n, type DictKey } from '../i18n';
import { href } from '../lib/router';
import { useSession } from '../lib/session';
import { Page, PageHeader, rise, stagger } from '../components/ui';

const ITEMS: { path: string; key: DictKey; desc: DictKey; icon: LucideIcon; tone: string; scope?: Scope }[] = [
  { path: '/data', key: 'nav_data', desc: 'more_data', icon: FileJson, tone: 'var(--wl-sky)' },
  { path: '/permissions', key: 'nav_permissions', desc: 'more_permissions', icon: KeyRound, tone: 'var(--wl-sunrise)' },
  { path: '/handoff', key: 'nav_handoff', desc: 'more_handoff', icon: ClipboardList, tone: 'var(--wl-rose)' },
  { path: '/history', key: 'nav_history', desc: 'more_history', icon: CalendarSearch, tone: 'var(--wl-leaf)', scope: 'timeline' },
  { path: '/labs', key: 'nav_labs', desc: 'more_labs', icon: FlaskConical, tone: 'var(--wl-sky)', scope: 'labs' },
  { path: '/allergy', key: 'nav_allergy', desc: 'more_allergy', icon: ShieldAlert, tone: 'var(--wl-alert)', scope: 'allergy' },
  { path: '/finance', key: 'nav_finance', desc: 'more_finance', icon: Wallet, tone: 'var(--wl-gold)', scope: 'finance' },
  { path: '/wall', key: 'nav_wall', desc: 'more_wall', icon: MessageCircleHeart, tone: 'var(--wl-rose)', scope: 'wall' },
];

export default function More() {
  const { t, lang } = useI18n();
  const s = useSession();
  const reduce = useReducedMotion();
  return (
    <Page className="wl-more">
      <PageHeader title={t('moreTitle')} />
      <motion.ul className="wl-more-list" variants={stagger}>
        {ITEMS.filter((i) => !i.scope || s.can(i.scope)).map((i) => {
          const Icon = i.icon;
          return (
            <motion.li key={i.path} variants={rise}>
              <motion.a href={href(i.path)} className="wl-more-item" style={{ ['--tone' as string]: i.tone }} whileHover={reduce ? undefined : { x: 4 }}>
                <span className="wl-tint-icon"><Icon size={22} aria-hidden="true" /></span>
                <span className="wl-more-text"><span className="wl-strong">{t(i.key)}</span><span className="wl-muted wl-small">{t(i.desc)}</span></span>
                <ChevronRight size={18} aria-hidden="true" />
              </motion.a>
            </motion.li>
          );
        })}
        <motion.li variants={rise}>
          <motion.a href={lang === 'en' ? '/docs/en/user/quick-start/' : '/docs/user/quick-start/'} target="_blank" rel="noopener" className="wl-more-item" style={{ ['--tone' as string]: 'var(--wl-sky)' }} whileHover={reduce ? undefined : { x: 4 }}>
            <span className="wl-tint-icon"><BookOpen size={22} aria-hidden="true" /></span>
            <span className="wl-more-text"><span className="wl-strong">{t('userGuide')}</span><span className="wl-muted wl-small">{t('newTab')}</span></span>
            <ExternalLink size={18} aria-hidden="true" />
          </motion.a>
        </motion.li>
      </motion.ul>
    </Page>
  );
}

export function NoAccess() {
  const { t } = useI18n();
  return (
    <Page>
      <motion.div className="wl-noaccess" variants={rise}>
        <Lock size={32} aria-hidden="true" />
        <p>{t('noAccess')}</p>
        <a className="wl-btn wl-btn-ghost" href={href('/today')}>{t('nav_today')}</a>
      </motion.div>
    </Page>
  );
}
