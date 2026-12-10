import { useEffect, useId, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion, type Variants } from 'motion/react';
import { ClipboardList, HandHeart, HeartPulse, Home, Smile, Stethoscope, X, type LucideIcon } from 'lucide-react';
import type { Role } from '@wannalive/care';
import DocLink from './DocLink';
import { useI18n } from '../i18n';
import { radioKeys } from '../lib/a11y';

export function Logo({ size = 36 }: { size?: number }) {
  const gid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="wl-logo">
      <defs>
        <linearGradient id={`s${gid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFD66E" />
          <stop offset="1" stopColor="#F59E2A" />
        </linearGradient>
        <clipPath id={`c${gid}`}><rect x="0" y="0" width="64" height="44" /></clipPath>
      </defs>
      <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="15" fill="#0E1630" stroke="#2E3B6B" strokeWidth="1.5" />
      <circle cx="36" cy="38" r="15" fill={`url(#s${gid})`} clipPath={`url(#c${gid})`} />
      <path d="M6 44H14L18 37L22 50L26 30L30 44H58" fill="none" stroke="#0E1630" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 44H14L18 37L22 50L26 30L30 44H58" fill="none" stroke="#FFF8F1" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export const ROLE_ICON: Record<Role, LucideIcon> = {
  patient: HeartPulse, family: Home, case_manager: ClipboardList, doctor: Stethoscope, caregiver: HandHeart, friend: Smile,
};
export const ROLE_TONE: Record<Role, string> = {
  patient: 'var(--wl-sunrise)', family: 'var(--wl-rose)', case_manager: 'var(--wl-sky)',
  doctor: 'var(--wl-leaf)', caregiver: 'var(--wl-gold)', friend: 'var(--wl-rose)',
};

export function RoleAvatar({ role, size = 44 }: { role: Role; size?: number }) {
  const Icon = ROLE_ICON[role];
  return (
    <span className="wl-avatar" style={{ width: size, height: size, ['--tone' as string]: ROLE_TONE[role] }} aria-hidden="true">
      <Icon size={size * 0.48} strokeWidth={2} />
    </span>
  );
}

export const stagger: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } } };
export const rise: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] } },
};

/** 頁面容器：統一的進場動畫（尊重 reduced motion）。 */
export function Page({ children, className = '' }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className={`wl-page ${className}`} variants={stagger} initial={reduce ? false : 'hidden'} animate="show">
      {children}
    </motion.div>
  );
}

export function PageHeader({ title, lead, eyebrow, action }: { title: string; lead?: string; eyebrow?: string; action?: ReactNode }) {
  return (
    <motion.header className="wl-page-header" variants={rise}>
      <div>
        {eyebrow && <p className="wl-eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {lead && <p className="wl-lead">{lead}</p>}
        <DocLink />
      </div>
      {action}
    </motion.header>
  );
}

export function Card({ children, className = '', tone, as = 'section', ...rest }: {
  children: ReactNode; className?: string; tone?: string; as?: 'section' | 'article' | 'div'; 'aria-labelledby'?: string;
}) {
  const C = motion[as];
  return (
    <C className={`wl-card ${className}`} variants={rise} style={tone ? { ['--tone' as string]: tone } : undefined} {...rest}>
      {children}
    </C>
  );
}

export function Sheet({ open, onClose, title, children, tone }: { open: boolean; onClose: () => void; title: string; children: ReactNode; tone?: string }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="wl-sheet-backdrop" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div
            ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
            className="wl-sheet" style={tone ? { ['--tone' as string]: tone } : undefined}
            onClick={(e) => e.stopPropagation()}
            initial={reduce ? { opacity: 0 } : { y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={reduce ? { opacity: 0 } : { y: 60, opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="wl-sheet-head">
              <h2>{title}</h2>
              <button type="button" className="wl-icon-btn" onClick={onClose} aria-label={t('close')}><X size={20} /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
      className="wl-switch" data-on={checked} onClick={() => onChange(!checked)}>
      <motion.span className="wl-switch-knob" layout transition={{ type: 'spring', stiffness: 500, damping: 32 }} />
    </button>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string;
}) {
  const id = useId();
  return (
    <div className="wl-seg" role="radiogroup" onKeyDown={radioKeys} aria-label={label}>
      {options.map((o) => (
        // biome-ignore lint/a11y/useSemanticElements: styled ARIA radio group; radioKeys adds the arrow-key behaviour of native radios
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className="wl-seg-btn" onClick={() => onChange(o.value)}>
          {value === o.value && <motion.span layoutId={`seg-${id}`} className="wl-seg-pill" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
          <span className="wl-seg-label">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Loading() {
  const { t } = useI18n();
  return (
    <div className="wl-loading" role="status">
      <span className="wl-sunspin" aria-hidden="true" />
      <span>{t('loading')}</span>
    </div>
  );
}

export function ErrorNote({ onRetry }: { onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="wl-error" role="alert">
      <p>{t('errorGeneric')}</p>
      {onRetry && <button type="button" className="wl-btn wl-btn-ghost" onClick={onRetry}>{t('retry')}</button>}
    </div>
  );
}

export function AiBadge({ offline }: { offline?: boolean }) {
  const { t } = useI18n();
  return (
    <span className="wl-ai-badge">
      {t('aiLabel')}
      {offline && <span className="wl-ai-offline"> · {t('aiOfflineLabel')}</span>}
    </span>
  );
}
