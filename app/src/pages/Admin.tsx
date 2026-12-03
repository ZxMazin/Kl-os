import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { refreshMe, useAuth } from '../lib/auth';

interface AdminUser {
  id: number;
  username: string;
  displayName: string;
  email: string | null;
  role: 'user' | 'admin';
  avatar: string;
  createdAt: number;
  disabled: boolean;
  emailVerified?: boolean;
  lastSeen: number;
  xpTotal: number;
  cefr: string;
  cefrPct: number;
  streak: number;
  syncedAt: number;
}
interface Stats {
  users: number;
  active7: number;
  active1: number;
  xpWeek: number;
  xpTotal: number;
  levels: { cefr: string; n: number }[];
}
interface Ann {
  id: number;
  title: string;
  body: string;
  createdAt: number;
}

const ago = (ts: number) => {
  if (!ts) return 'jamais';
  const d = (Date.now() - ts) / 1000;
  if (d < 120) return 'à l’instant';
  if (d < 3600) return `il y a ${Math.round(d / 60)} min`;
  if (d < 86400) return `il y a ${Math.round(d / 3600)} h`;
  return `il y a ${Math.round(d / 86400)} j`;
};

export function AdminPage() {
  const auth = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [anns, setAnns] = useState<Ann[]>([]);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ann, setAnn] = useState({ title: '', body: '' });

  const load = async () => {
    try {
      const [s, u, a] = await Promise.all([
        api<Stats>('admin/stats'),
        api<{ items: AdminUser[] }>('admin/users', { query: { q } }),
        api<{ items: Ann[] }>('admin/announcements'),
      ]);
      setStats(s);
      setUsers(u.items);
      setAnns(a.items);
      setErr(null);
    } catch (e: any) {
      setErr(e?.message ?? 'Erreur');
    }
  };
  useEffect(() => {
    if (auth?.user.role === 'admin') load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth?.user.id]);

  if (!auth || auth.user.role !== 'admin') return <div className="card empty">Réservé aux administrateurs.</div>;

  const act = async (u: AdminUser, action: string, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return;
    setMsg(null);
    try {
      const r = await api<{ ok: boolean; password?: string }>('admin/user', { method: 'POST', body: { id: u.id, action } });
      if (r.password) setMsg(`Nouveau mot de passe de @${u.username} : ${r.password} — transmets-le à l’élève (il pourra le changer dans son profil).`);
      else setMsg('Action effectuée.');
      load();
    } catch (e: any) {
      setMsg(e?.message ?? 'Erreur');
    }
  };

  return (
    <div>
      <div className="page-head">
        <h1>🛡 Espace admin</h1>
        <p>Comptes, progression des élèves et annonces.</p>
      </div>
      {err && <div className="error-box">{err}</div>}
      {auth.user.email && auth.user.emailVerified === false && (
        <div className="info-box" style={{ marginBottom: 14 }}>
          Ton adresse {auth.user.email} n’est pas encore vérifiée. En tant qu’admin tu n’es pas bloqué : utilise « Test des e-mails » ci-dessous pour trouver ce qui empêche l’envoi.
        </div>
      )}
      <MailTest defaultTo={auth.user.email ?? ''} onVerified={load} />
      {stats && (
        <div className="grid grid-3">
          <div className="stat-tile"><span className="emoji">👥</span><div><div className="v">{stats.users}</div><div className="l">comptes</div></div></div>
          <div className="stat-tile"><span className="emoji">🟢</span><div><div className="v">{stats.active1} / {stats.active7}</div><div className="l">actifs 24 h / 7 j</div></div></div>
          <div className="stat-tile"><span className="emoji">⚡</span><div><div className="v">{stats.xpWeek}</div><div className="l">XP cette semaine</div></div></div>
        </div>
      )}
      {stats && stats.levels.length > 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <h3>Répartition des niveaux</h3>
          <div className="row">
            {['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((l) => (
              <span key={l} className="badge lvl">{l} : {stats.levels.find((x) => x.cefr === l)?.n ?? 0}</span>
            ))}
          </div>
        </div>
      )}

      <div className="section">
        <div className="section-title"><h2>Comptes</h2></div>
        <form className="row" onSubmit={(e) => { e.preventDefault(); load(); }} style={{ marginBottom: 10 }}>
          <input type="search" placeholder="Rechercher (nom, pseudo, e-mail)" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
          <button className="btn">Chercher</button>
        </form>
        {msg && <div className="info-box" style={{ marginBottom: 10 }}>{msg}</div>}
        <div className="card">
          <div className="list">
            {users.map((u) => (
              <div className="list-item" key={u.id} style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <span className="avatar">{u.avatar || '🙂'}</span>
                <div className="grow">
                  <div className="row" style={{ gap: 6 }}>
                    <strong>{u.displayName}</strong>
                    <span className="muted">@{u.username}</span>
                    {u.role === 'admin' && <span className="badge lvl">admin</span>}
                    {u.disabled && <span className="badge bad">désactivé</span>}
                    {u.email && u.emailVerified === false && <span className="badge focus">e-mail non vérifié</span>}
                  </div>
                  <div className="sub">
                    {u.email || 'pas d’e-mail'} · niveau {u.cefr} ({u.cefrPct} %) · {u.xpTotal} XP · 🔥 {u.streak} · vu {ago(u.lastSeen)} · synchro {ago(u.syncedAt)}
                  </div>
                  <div className="row" style={{ gap: 6, marginTop: 6 }}>
                    {u.role === 'user' ? (
                      <button className="btn small" onClick={() => act(u, 'make_admin', `Donner les droits admin à @${u.username} ?`)}>Rendre admin</button>
                    ) : (
                      u.id !== auth.user.id && <button className="btn small" onClick={() => act(u, 'make_user')}>Retirer admin</button>
                    )}
                    {u.email && u.emailVerified === false && (
                      <button className="btn small" onClick={() => act(u, 'verify_email', `Valider à la main l’adresse ${u.email} ?`)}>Valider l’e-mail</button>
                    )}
                    <button className="btn small" onClick={() => act(u, 'reset_password', `Générer un nouveau mot de passe pour @${u.username} ?`)}>Nouveau mot de passe</button>
                    {u.id !== auth.user.id &&
                      (u.disabled ? (
                        <button className="btn small" onClick={() => act(u, 'enable')}>Réactiver</button>
                      ) : (
                        <button className="btn small" onClick={() => act(u, 'disable', `Désactiver @${u.username} ?`)}>Désactiver</button>
                      ))}
                    <button className="btn small danger" onClick={() => act(u, 'reset_progress', `Effacer la progression en ligne de @${u.username} ?`)}>Effacer progression</button>
                    {u.id !== auth.user.id && (
                      <button className="btn small danger" onClick={() => act(u, 'delete', `Supprimer définitivement le compte @${u.username} ?`)}>Supprimer</button>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {users.length === 0 && <div className="empty">Aucun compte.</div>}
          </div>
        </div>
      </div>

      <div className="section">
        <h2>Annonces</h2>
        <p className="muted">Elles apparaissent dans les notifications de tous les élèves (et en notification système s’ils l’ont activée).</p>
        <form
          className="card"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api('admin/announce', { method: 'POST', body: ann });
              setAnn({ title: '', body: '' });
              setMsg('Annonce publiée.');
              load();
            } catch (er: any) {
              setMsg(er?.message);
            }
          }}
        >
          <label className="field">Titre<input type="text" value={ann.title} onChange={(e) => setAnn({ ...ann, title: e.target.value })} maxLength={120} required /></label>
          <label className="field" style={{ marginTop: 10 }}>Message<textarea value={ann.body} onChange={(e) => setAnn({ ...ann, body: e.target.value })} maxLength={2000} /></label>
          <div className="ex-actions"><button className="btn primary">Publier</button></div>
        </form>
        <div className="card">
          <div className="list">
            {anns.map((a) => (
              <div className="list-item" key={a.id}>
                <div className="grow">
                  <strong>{a.title}</strong>
                  <div className="sub">{a.body}</div>
                  <div className="sub">{new Date(a.createdAt).toLocaleString('fr-CH')}</div>
                </div>
                <button className="btn small danger" onClick={async () => { await api('admin/announce-delete', { method: 'POST', body: { id: a.id } }); load(); }}>✕</button>
              </div>
            ))}
            {anns.length === 0 && <div className="empty">Aucune annonce.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

interface MailResult {
  ok: boolean;
  to: string;
  error?: string;
  config: { driver: string; host: string; port: number; secure: string; user: string; from: string; passwordSet: boolean; openssl: boolean; php: string };
  transcript: string[];
}

/** Diagnostic de l'envoi d'e-mails : affiche la conversation avec le serveur SMTP (sans mot de passe). */
function MailTest({ defaultTo, onVerified }: { defaultTo: string; onVerified: () => void }) {
  const auth = useAuth();
  const [to, setTo] = useState(defaultTo);
  const [res, setRes] = useState<MailResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (driver?: 'smtp' | 'mail') => {
    setBusy(true);
    setErr(null);
    setRes(null);
    try {
      setRes(await api<MailResult>('admin/test-mail', { method: 'POST', body: { to, driver } }));
    } catch (e: any) {
      setErr(e?.message ?? 'Erreur');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <h2>✉️ Test des e-mails</h2>
      <p className="muted" style={{ fontWeight: 600 }}>Envoie un e-mail de test et affiche ce que répond le serveur mail. Aucun mot de passe n’est affiché.</p>
      <div className="row">
        <input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="ton.adresse@exemple.ch" style={{ flex: 1, minWidth: 220 }} />
        <button className="btn primary" disabled={busy || !to} onClick={() => run()}>{busy ? 'Envoi…' : 'Tester l’envoi'}</button>
        <button className="btn small" disabled={busy || !to} onClick={() => run('mail')} title="Utilise la fonction mail() de PHP au lieu de SMTP">Essayer avec mail()</button>
      </div>
      {err && <div className="error-box" style={{ marginTop: 10 }}>{err}</div>}
      {res && (
        <div style={{ marginTop: 12 }}>
          {res.ok ? (
            <div className="info-box" style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}>
              ✓ E-mail envoyé à {res.to} avec « {res.config.driver} ». Regarde ta boîte (et les spams).
              {res.config.driver === 'mail' && ' Si ça marche avec mail(), mets \'driver\' => \'mail\' dans config.php.'}
            </div>
          ) : (
            <div className="error-box">✗ {res.error}</div>
          )}
          <p className="muted" style={{ fontSize: '0.85rem', fontWeight: 700, margin: '10px 0 4px' }}>
            Réglages lus : {res.config.driver} · {res.config.host}:{res.config.port} ({res.config.secure}) · identifiant {res.config.user || '(vide)'} · expéditeur {res.config.from || '(vide)'} ·
            mot de passe {res.config.passwordSet ? 'présent' : 'ABSENT'} · OpenSSL {res.config.openssl ? 'oui' : 'NON'} · PHP {res.config.php}
          </p>
          {res.transcript.length > 0 && (
            <pre style={{ background: 'var(--bg-2)', border: '2px solid var(--border)', borderRadius: 12, padding: 12, fontSize: '0.78rem', overflowX: 'auto', whiteSpace: 'pre-wrap', maxHeight: 300 }}>
              {res.transcript.join('\n')}
            </pre>
          )}
          {res.ok && auth?.user.emailVerified === false && (
            <button
              className="btn small"
              onClick={async () => {
                await api('admin/user', { method: 'POST', body: { id: auth.user.id, action: 'verify_email' } });
                await refreshMe();
                onVerified();
              }}
            >
              Marquer mon adresse comme vérifiée
            </button>
          )}
        </div>
      )}
    </div>
  );
}
