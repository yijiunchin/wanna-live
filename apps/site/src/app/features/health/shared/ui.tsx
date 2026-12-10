import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CloudOff, Info } from 'lucide-react';
import s from './ui.module.css';
import DocLink from '../../../components/DocLink';
import type { Lang } from './api';

export type Tone = 'sunrise' | 'sky' | 'leaf' | 'rose' | 'gold';

export function PageHero(props: { icon: ReactNode; eyebrow: string; title: string; lead: ReactNode; tone?: Tone; children?: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <header className={`${s.hero} ${s[`tone_${props.tone ?? 'sunrise'}`]}`}>
      <div className={s.heroGlow} aria-hidden />
      <motion.div
        className={s.heroIcon}
        aria-hidden
        initial={reduce ? false : { scale: 0.6, opacity: 0, rotate: -12 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 220, damping: 16 }}
      >
        {props.icon}
      </motion.div>
      <p className={s.eyebrow}>{props.eyebrow}</p>
      <h1 className={s.title}>{props.title}</h1>
      <p className={s.lead}>{props.lead}</p>
      <DocLink className="wl-doc-link--hero" />
      {props.children}
    </header>
  );
}

export function Card(props: { children: ReactNode; className?: string; delay?: number; id?: string; 'aria-label'?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.section
      id={props.id}
      aria-label={props['aria-label']}
      className={`${s.card} ${props.className ?? ''}`}
      initial={reduce ? false : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1], delay: props.delay ?? 0 }}
    >
      {props.children}
    </motion.section>
  );
}

export function SectionTitle(props: { icon?: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className={s.sectionTitle}>
      <h2>
        {props.icon && <span className={s.sectionIcon} aria-hidden>{props.icon}</span>}
        {props.children}
      </h2>
      {props.hint && <p className={s.hint}>{props.hint}</p>}
    </div>
  );
}

export function OfflineNote({ lang, show }: { lang: Lang; show: boolean }) {
  if (!show) return null;
  return (
    <p className={s.offline} role="status">
      <CloudOff size={14} aria-hidden />
      {lang === 'zh-TW' ? '目前用示範資料顯示，離線也能看' : 'Showing demo data (works offline)'}
    </p>
  );
}

export function SourceTag({ children }: { children: ReactNode }) {
  return (
    <span className={s.source}>
      <Info size={12} aria-hidden />
      {children}
    </span>
  );
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`${s.page} ${className ?? ''}`}>{children}</div>;
}

export { s as ui };
