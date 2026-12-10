import { useState, type ChangeEvent } from 'react';
import { motion } from 'motion/react';
import { Download, FileJson, Upload } from 'lucide-react';
import type { Scope } from '@wannalive/care';
import { useI18n } from '../i18n';
import { DEMO_CIRCLE_ID } from '../lib/offline';
import { useSession } from '../lib/session';
import { Page, PageHeader, rise } from '../components/ui';
import { apiGet, apiPost } from '../features/health/shared/api';
import { buildImportBody, firstArray, localKeysFor, type CategoryId } from '../lib/transfer';

/** 匯出／匯入：依權限列出可用的資料項目，可勾選範圍或一次全選。API 金鑰永遠不匯出。 */
const CATS: { id: CategoryId; path?: string; scopes: Scope[] }[] = [
  { id: 'timeline', path: 'timeline', scopes: ['timeline'] },
  { id: 'appointments', path: 'appointments', scopes: ['timeline'] },
  { id: 'medications', path: 'medications', scopes: ['meds'] },
  { id: 'labs', path: 'labs', scopes: ['labs'] },
  { id: 'symptoms', path: 'symptoms', scopes: ['allergy', 'mood'] },
  { id: 'meals', path: 'meals', scopes: ['nutrition'] },
  { id: 'wall', path: 'wall', scopes: ['wall'] },
  { id: 'local', scopes: [] },
];

const T = {
  'zh-TW': {
    title: '匯出與匯入資料',
    lead: '把照護圈的資料存成一個 JSON 檔，可以備份，也能匯入到另一個帳號。只列出你有權限看的項目。',
    pick: '選擇範圍',
    all: '全選',
    none: '全不選',
    names: { timeline: '病程時間軸', appointments: '回診', medications: '用藥清單', labs: '檢驗數值', symptoms: '過敏、症狀與心情', meals: '餐點紀錄', wall: '留言牆', local: '這台裝置上的設定（自訂菜單、治療階段、手動加的檢驗）' } as Record<CategoryId, string>,
    exportBtn: '匯出選取的項目',
    exporting: '匯出中…',
    exported: (n: number) => `已匯出 ${n} 筆資料。`,
    importTitle: '匯入',
    importLead: '選一個 WannaLive 匯出的 JSON 檔。只會匯入上面勾選、而且你有權限寫入的項目；資料會新增進目前的照護圈，不會覆蓋原有資料。',
    importBtn: '選擇檔案並匯入',
    importing: '匯入中…',
    imported: (ok: number, fail: number) => `匯入 ${ok} 筆${fail ? `，${fail} 筆失敗（權限不足或格式不符）` : ''}。`,
    badFile: '這不是 WannaLive 的匯出檔。',
    keyNote: 'AI 金鑰不會被匯出，匯入後請到設定重新填寫。',
    demo: '示範模式的資料每小時重設，匯入的內容也會一起被清掉。',
  },
  en: {
    title: 'Export and import data',
    lead: 'Save the care circle\'s data as one JSON file to back it up or bring it into another account. Only items you are allowed to see are listed.',
    pick: 'Choose what to include',
    all: 'Select all',
    none: 'Clear',
    names: { timeline: 'Journey timeline', appointments: 'Appointments', medications: 'Medicine list', labs: 'Lab results', symptoms: 'Allergies, symptoms and mood', meals: 'Meal logs', wall: 'Message wall', local: 'Settings on this device (custom menus, treatment stage, labs added by hand)' } as Record<CategoryId, string>,
    exportBtn: 'Export selected',
    exporting: 'Exporting…',
    exported: (n: number) => `Exported ${n} records.`,
    importTitle: 'Import',
    importLead: 'Pick a JSON file exported from WannaLive. Only the items ticked above that you are allowed to write are imported; records are added to the current circle and nothing is overwritten.',
    importBtn: 'Choose a file and import',
    importing: 'Importing…',
    imported: (ok: number, fail: number) => `Imported ${ok} records${fail ? `; ${fail} failed (no permission or wrong format)` : ''}.`,
    badFile: 'This is not a WannaLive export file.',
    keyNote: 'AI keys are never exported; add yours again in Settings after importing.',
    demo: 'Demo data resets every hour, so anything you import is cleared too.',
  },
} as const;

export default function DataTransfer() {
  const { lang } = useI18n();
  const t = T[lang];
  const s = useSession();
  const cid = s.circle?.id ?? DEMO_CIRCLE_ID;
  const allowed = CATS.filter((c) => c.scopes.length === 0 || c.scopes.some((sc) => s.can(sc)));
  const [sel, setSel] = useState<Set<CategoryId>>(new Set(allowed.map((c) => c.id)));
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const toggle = (id: CategoryId) => setSel((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  async function doExport() {
    setBusy('export'); setMsg(null);
    const data: Record<string, unknown> = {};
    let n = 0;
    for (const c of allowed.filter((x) => sel.has(x.id))) {
      if (c.id === 'local') {
        const local: Record<string, unknown> = {};
        for (const k of localKeysFor(cid, s.user?.id, Object.keys(localStorage))) local[k] = localStorage.getItem(k);
        data.local = local; n += Object.keys(local).length; continue;
      }
      const rows = firstArray(await apiGet(`/circles/${encodeURIComponent(cid)}/${c.path}?limit=500`));
      data[c.id] = rows; n += rows.length;
    }
    const file = { format: 'wannalive-export', version: 1, exportedAt: new Date().toISOString(), circle: s.circle?.name ?? null, data };
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `wannalive-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setBusy(null); setMsg(t.exported(n));
  }

  async function doImport(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setBusy('import'); setMsg(null);
    let file: { format?: string; data?: Record<string, unknown> };
    try { file = JSON.parse(await f.text()); } catch { setBusy(null); setMsg(t.badFile); return; }
    if (file.format !== 'wannalive-export' || !file.data) { setBusy(null); setMsg(t.badFile); return; }
    let ok = 0, fail = 0;
    for (const c of allowed.filter((x) => sel.has(x.id))) {
      const part = file.data[c.id];
      if (c.id === 'local') {
        if (part && typeof part === 'object') for (const [k, v] of Object.entries(part as Record<string, unknown>)) {
          if (typeof v === 'string' && localKeysFor(cid, s.user?.id, [k]).length) { localStorage.setItem(k, v); ok++; }
        }
        continue;
      }
      if (!Array.isArray(part)) continue;
      for (const row of part) {
        const body = buildImportBody(c.id, row);
        if (!body) { fail++; continue; }
        const res = await apiPost(`/circles/${encodeURIComponent(cid)}/${c.path}`, body);
        if (res === null) fail++; else ok++;
      }
    }
    setBusy(null); setMsg(t.imported(ok, fail));
  }

  return (
    <Page className="wl-transfer">
      <PageHeader title={t.title} lead={t.lead} />
      <motion.section className="wl-card" variants={rise}>
        <div className="wl-transfer-head">
          <h2 className="wl-section-title"><FileJson size={16} aria-hidden="true" /> {t.pick}</h2>
          <span>
            <button type="button" className="wl-chip-btn" onClick={() => setSel(new Set(allowed.map((c) => c.id)))}>{t.all}</button>{' '}
            <button type="button" className="wl-chip-btn" onClick={() => setSel(new Set())}>{t.none}</button>
          </span>
        </div>
        <ul className="wl-transfer-list">
          {allowed.map((c) => (
            <li key={c.id}>
              <label><input type="checkbox" checked={sel.has(c.id)} onChange={() => toggle(c.id)} /> {t.names[c.id]}</label>
            </li>
          ))}
        </ul>
        <button type="button" className="wl-btn wl-btn-primary" onClick={doExport} disabled={busy !== null || sel.size === 0}>
          <Download size={16} aria-hidden="true" /> {busy === 'export' ? t.exporting : t.exportBtn}
        </button>
        <p className="wl-small wl-muted">{t.keyNote}</p>
      </motion.section>

      <motion.section className="wl-card" variants={rise}>
        <h2 className="wl-section-title"><Upload size={16} aria-hidden="true" /> {t.importTitle}</h2>
        <p className="wl-small wl-muted">{t.importLead}</p>
        {s.circle?.id === DEMO_CIRCLE_ID && <p className="wl-small wl-muted">{t.demo}</p>}
        <label className={`wl-btn ${busy ? 'is-disabled' : ''}`}>
          <Upload size={16} aria-hidden="true" /> {busy === 'import' ? t.importing : t.importBtn}
          <input type="file" accept="application/json,.json" onChange={doImport} disabled={busy !== null || sel.size === 0} hidden />
        </label>
      </motion.section>
      {msg && <p role="status" className="wl-perm-msg">{msg}</p>}
    </Page>
  );
}
