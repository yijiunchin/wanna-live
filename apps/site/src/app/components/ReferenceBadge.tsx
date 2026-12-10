// 一般帳號看到小盧的種子資料時，標明那是參考數據而不是自己的紀錄。示範模式不顯示。
// 文字刻意不放進 i18n 字典：PatientNameI18n 會把字典裡的「小盧」換成照護圈病人的稱呼，這裡必須保留「小盧」。
import { BookOpen } from 'lucide-react';
import { useI18n } from '../i18n';
import { isDemo } from '../lib/api';

const TEXT = {
  'zh-TW': '參考數據：小盧（化名）的真實病程，不是你的資料',
  en: 'Reference data: Lu’s (pseudonym) real journey, not your data',
} as const;

export default function ReferenceBadge({ show = true }: { show?: boolean }) {
  const { lang } = useI18n();
  if (!show || isDemo()) return null;
  return (
    <p
      className="wl-refbadge" role="note"
      style={{
        display: 'flex', alignItems: 'center', gap: '0.45rem', margin: 0, padding: '0.45rem 0.8rem',
        borderRadius: '999px', width: 'fit-content', maxWidth: '100%', fontSize: '0.85rem', fontWeight: 650, lineHeight: 1.4,
        color: 'var(--wl-text)', border: '1.5px dashed color-mix(in srgb, var(--wl-sky) 55%, transparent)',
        background: 'color-mix(in srgb, var(--wl-sky) 10%, transparent)',
      }}
    >
      <BookOpen size={15} aria-hidden="true" style={{ flex: 'none', color: 'var(--wl-sky)' }} />
      <span>{TEXT[lang === 'en' ? 'en' : 'zh-TW']}</span>
    </p>
  );
}
