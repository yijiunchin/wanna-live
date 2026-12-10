import { useState } from 'react';
import { motion } from 'motion/react';
import { Lock, RotateCcw, ShieldCheck } from 'lucide-react';
import { DEFAULT_SCOPES, type Role, type Scope } from '@wannalive/care';
import { roleKey, scopeKey, useI18n } from '../i18n';
import { api, type Member } from '../lib/api';
import { DEMO_CIRCLE_ID } from '../lib/offline';
import { useAsync, useSession } from '../lib/session';
import { ErrorNote, Loading, Page, PageHeader, RoleAvatar, ROLE_TONE, rise } from '../components/ui';

/** 資料權限：病人一次看清楚「誰可以看哪些資料」，並逐格或依角色調整。寫入沿用 PATCH /circles/:id/members/:userId。 */
const ALL: Scope[] = ['timeline', 'meds', 'labs', 'nutrition', 'allergy', 'mood', 'wall', 'finance'];

const T = {
  'zh-TW': {
    title: '資料權限',
    lead: '照護圈裡每個人能看到哪些資料，由你決定。勾選後馬上生效。',
    readOnly: '只有病人本人可以調整，你看到的是目前的設定。',
    member: '成員',
    you: '你（全部可看）',
    preset: '套用角色預設',
    presetHint: '依角色一次設定：例如醫師預設看病程、用藥、檢驗、過敏，不看費用和心情。',
    none: '照護圈目前只有你。到「照護圈」邀請家人或醫療團隊後，就能在這裡設定他們能看的資料。',
    saved: '已更新',
    failed: '沒有存成功，已還原。',
    desc: {
      timeline: '確診、住院、移植等病程與回診',
      meds: '用藥清單與吃藥紀錄',
      labs: '血球等檢驗數值',
      nutrition: '菜單與吃了多少',
      allergy: '過敏與症狀紀錄',
      mood: '每天的心情',
      wall: '留言牆',
      finance: '醫療費用與收據',
    } as Record<Scope, string>,
  },
  en: {
    title: 'Data access',
    lead: 'You decide what each person in the care circle can see. Changes apply right away.',
    readOnly: 'Only the patient can change this; you are seeing the current settings.',
    member: 'Member',
    you: 'You (sees everything)',
    preset: 'Apply role defaults',
    presetHint: 'Set everyone of a role at once. For example, doctors see the journey, medicines, labs and allergies by default, but not costs or mood.',
    none: 'Only you are in the care circle. Invite family or your care team from the Care circle page, then set what they can see here.',
    saved: 'Saved',
    failed: 'Could not save; change undone.',
    desc: {
      timeline: 'Journey, stays, transplant and appointments',
      meds: 'Medicine list and doses taken',
      labs: 'Blood counts and other lab results',
      nutrition: 'Menus and how much was eaten',
      allergy: 'Allergy and symptom notes',
      mood: 'Daily mood',
      wall: 'Message wall',
      finance: 'Medical costs and receipts',
    } as Record<Scope, string>,
  },
} as const;

export default function Permissions() {
  const { t: ti, lang } = useI18n();
  const t = T[lang];
  const s = useSession();
  const cid = s.circle?.id ?? DEMO_CIRCLE_ID;
  const ms = useAsync(() => api.members(cid), [cid, lang]);
  const isPatient = s.role === 'patient';
  const [msg, setMsg] = useState<string | null>(null);

  if (ms.loading && !ms.data) return <Loading />;
  if (ms.error || !ms.data) return <ErrorNote onRetry={ms.reload} />;
  const others = ms.data.filter((m) => m.role !== 'patient');
  const roles = [...new Set(others.map((m) => m.role))] as Role[];

  const save = async (changes: { m: Member; next: Scope[] }[]) => {
    const prev = ms.data ?? [];
    ms.setData(prev.map((x) => changes.find((c) => c.m.userId === x.userId) ? { ...x, scopes: changes.find((c) => c.m.userId === x.userId)!.next } : x));
    try {
      await Promise.all(changes.map((c) => api.setScopes(cid, c.m.userId, c.next)));
      setMsg(t.saved);
    } catch {
      ms.setData(prev);
      setMsg(t.failed);
    }
    window.setTimeout(() => setMsg(null), 1800);
  };
  const toggle = (m: Member, sc: Scope) => {
    const on = !m.scopes.includes(sc);
    void save([{ m, next: on ? [...new Set([...m.scopes, sc])] : m.scopes.filter((x) => x !== sc) }]);
  };
  const preset = (role: Role) => void save(others.filter((m) => m.role === role).map((m) => ({ m, next: [...DEFAULT_SCOPES[role]] })));

  return (
    <Page className="wl-perm">
      <PageHeader title={t.title} lead={t.lead} />
      {!isPatient && <p className="wl-muted wl-small"><Lock size={14} aria-hidden="true" /> {t.readOnly}</p>}
      {msg && <p role="status" className="wl-perm-msg">{msg}</p>}

      {others.length === 0 ? (
        <motion.p className="wl-card wl-muted" variants={rise}>{t.none}</motion.p>
      ) : (
        <motion.section className="wl-card wl-perm-card" variants={rise}>
          <div className="wl-perm-scroll">
            <table className="wl-perm-table">
              <thead>
                <tr>
                  <th scope="col">{t.member}</th>
                  {ALL.map((sc) => <th key={sc} scope="col" title={t.desc[sc]}>{ti(scopeKey(sc))}</th>)}
                </tr>
              </thead>
              <tbody>
                {others.map((m) => (
                  <tr key={m.userId}>
                    <th scope="row">
                      <span className="wl-perm-who" style={{ ['--tone' as string]: ROLE_TONE[m.role] }}>
                        <RoleAvatar role={m.role} size={28} />
                        <span><strong>{m.displayName}</strong><small>{ti(roleKey(m.role))}</small></span>
                      </span>
                    </th>
                    {ALL.map((sc) => {
                      const on = m.scopes.includes(sc);
                      const label = `${m.displayName} · ${ti(scopeKey(sc))}`;
                      return (
                        <td key={sc}>
                          <input type="checkbox" className="wl-perm-check" checked={on} disabled={!isPatient} aria-label={label} onChange={() => toggle(m, sc)} />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.section>
      )}

      {isPatient && roles.length > 0 && (
        <motion.section className="wl-card" variants={rise}>
          <h2 className="wl-section-title"><RotateCcw size={16} aria-hidden="true" /> {t.preset}</h2>
          <p className="wl-muted wl-small">{t.presetHint}</p>
          <div className="wl-perm-presets">
            {roles.map((r) => (
              <button type="button" key={r} className="wl-chip-btn" onClick={() => preset(r)}>
                {ti(roleKey(r))}：{DEFAULT_SCOPES[r].map((sc) => ti(scopeKey(sc))).join('、')}
              </button>
            ))}
          </div>
        </motion.section>
      )}

      <motion.section className="wl-card" variants={rise}>
        <h2 className="wl-section-title"><ShieldCheck size={16} aria-hidden="true" /> {lang === 'en' ? 'What each item covers' : '每一項包含什麼'}</h2>
        <dl className="wl-perm-desc">
          {ALL.map((sc) => <div key={sc}><dt>{ti(scopeKey(sc))}</dt><dd>{t.desc[sc]}</dd></div>)}
        </dl>
      </motion.section>
    </Page>
  );
}
