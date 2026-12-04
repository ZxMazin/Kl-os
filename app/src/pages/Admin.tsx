import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { refreshMe, useAuth } from '../lib/auth';
import { dateTimeFmt, t } from '../lib/i18n';
import { Icon, Avatar } from '../components/Icon';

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
  if (d < 120) return t('à l’instant', 'gerade eben');
  if (d < 3600) return t(`il y a ${Math.round(d / 60)} min`, `vor ${Math.round(d / 60)} Min.`);
  if (d < 86400) return t(`il y a ${Math.round(d / 3600)} h`, `vor ${Math.round(d / 3600)} Std.`);
  return t(`il y a ${Math.round(d / 86400)} j`, `vor ${Math.round(d / 86400)} T.`);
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
      setErr(e?.message ?? t('Erreur', 'Fehler'));
    }
  };
  useEffect(() => {
    if (auth?.user.role === 'admin') load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth?.user.id]);

  if (!auth || auth.user.role !== 'admin') return <div className="card empty">{t('Réservé aux administrateurs.', 'Nur für Administratoren.')}</div>;

  const act = async (u: AdminUser, action: string, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return;
    setMsg(null);
    try {
      const r = await api<{ ok: boolean; password?: string }>('admin/user', { method: 'POST', body: { id: u.id, action } });
      if (r.password) setMsg(t(`Nouveau mot de passe de @${u.username} : ${r.password} — transmets-le à l’élève (il pourra le changer dans son profil).`, `Neues Passwort für @${u.username}: ${r.password} — gib es der Person weiter (sie kann es im Profil ändern).`));
      else setMsg(t('Action effectuée.', 'Aktion ausgeführt.'));
      load();
    } catch (e: any) {
      setMsg(e?.message ?? t('Erreur', 'Fehler'));
    }
  };

  return (
    <div>
      <div className="page-head">
        <h1>{t('Espace admin', 'Admin-Bereich')}</h1>
        <p>{t('Comptes, progression des élèves et annonces.', 'Konten, Fortschritt der Lernenden und Mitteilungen.')}</p>
      </div>
      {err && <div className="error-box">{err}</div>}
      {auth.user.email && auth.user.emailVerified === false && (
        <div className="info-box" style={{ marginBottom: 14 }}>
          Ton adresse {auth.user.email} n’est pas encore vérifiée. En tant qu’admin tu n’es pas bloqué : utilise « Test des e-mails » ci-dessous pour trouver ce qui empêche l’envoi.
        </div>
      )}
      <MailTest defaultTo={auth.user.email ?? ''} onVerified={load} />
      <AiTest />
      {stats && (
        <div className="grid grid-3">
          <div className="stat-tile"><span className="emoji"><Icon name="users" size={24} /></span><div><div className="v">{stats.users}</div><div className="l">{t('comptes', 'Konten')}</div></div></div>
          <div className="stat-tile"><span className="emoji"><Icon name="activity" size={24} /></span><div><div className="v">{stats.active1} / {stats.active7}</div><div className="l">{t('actifs 24 h / 7 j', 'aktiv 24 Std. / 7 T.')}</div></div></div>
          <div className="stat-tile"><span className="emoji"><Icon name="zap" size={24} /></span><div><div className="v">{stats.xpWeek}</div><div className="l">{t('XP cette semaine', 'XP diese Woche')}</div></div></div>
        </div>
      )}
      {stats && stats.levels.length > 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <h3>{t('Répartition des niveaux', 'Verteilung der Niveaus')}</h3>
          <div className="row">
            {['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((l) => (
              <span key={l} className="badge lvl">{l} : {stats.levels.find((x) => x.cefr === l)?.n ?? 0}</span>
            ))}
          </div>
        </div>
      )}

      <div className="section">
        <div className="section-title"><h2>{t('Comptes', 'Konten')}</h2></div>
        <form className="row" onSubmit={(e) => { e.preventDefault(); load(); }} style={{ marginBottom: 10 }}>
          <input type="search" placeholder={t('Rechercher (nom, pseudo, e-mail)', 'Suchen (Name, Benutzername, E-Mail)')} value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
          <button className="btn">{t('Chercher', 'Suchen')}</button>
        </form>
        {msg && <div className="info-box" style={{ marginBottom: 10 }}>{msg}</div>}
        <div className="card">
          <div className="list">
            {users.map((u) => (
              <div className="list-item" key={u.id} style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <Avatar name={u.displayName} avatar={u.avatar} />
                <div className="grow">
                  <div className="row" style={{ gap: 6 }}>
                    <strong>{u.displayName}</strong>
                    <span className="muted">@{u.username}</span>
                    {u.role === 'admin' && <span className="badge lvl">admin</span>}
                    {u.disabled && <span className="badge bad">{t('désactivé', 'deaktiviert')}</span>}
                    {u.email && u.emailVerified === false && <span className="badge focus">{t('e-mail non vérifié', 'E-Mail nicht bestätigt')}</span>}
                  </div>
                  <div className="sub">
                    {u.email || t('pas d’e-mail', 'keine E-Mail')} · {t('niveau', 'Niveau')} {u.cefr} ({u.cefrPct} %) · {u.xpTotal} XP · {t('série', 'Serie')} {u.streak} · {t('vu', 'gesehen')} {ago(u.lastSeen)} · {t('synchro', 'Sync')} {ago(u.syncedAt)}
                  </div>
                  <div className="row" style={{ gap: 6, marginTop: 6 }}>
                    {u.role === 'user' ? (
                      <button className="btn small" onClick={() => act(u, 'make_admin', t(`Donner les droits admin à @${u.username} ?`, `@${u.username} Admin-Rechte geben?`))}>{t('Rendre admin', 'Zum Admin machen')}</button>
                    ) : (
                      u.id !== auth.user.id && <button className="btn small" onClick={() => act(u, 'make_user')}>{t('Retirer admin', 'Admin entfernen')}</button>
                    )}
                    {u.email && u.emailVerified === false && (
                      <button className="btn small" onClick={() => act(u, 'verify_email', t(`Valider à la main l’adresse ${u.email} ?`, `Adresse ${u.email} manuell bestätigen?`))}>{t('Valider l’e-mail', 'E-Mail bestätigen')}</button>
                    )}
                    <button className="btn small" onClick={() => act(u, 'reset_password', t(`Générer un nouveau mot de passe pour @${u.username} ?`, `Neues Passwort für @${u.username} erzeugen?`))}>{t('Nouveau mot de passe', 'Neues Passwort')}</button>
                    {u.id !== auth.user.id &&
                      (u.disabled ? (
                        <button className="btn small" onClick={() => act(u, 'enable')}>{t('Réactiver', 'Reaktivieren')}</button>
                      ) : (
                        <button className="btn small" onClick={() => act(u, 'disable', t(`Désactiver @${u.username} ?`, `@${u.username} deaktivieren?`))}>{t('Désactiver', 'Deaktivieren')}</button>
                      ))}
                    <button className="btn small danger" onClick={() => act(u, 'reset_progress', t(`Effacer la progression en ligne de @${u.username} ?`, `Online-Fortschritt von @${u.username} löschen?`))}>{t('Effacer progression', 'Fortschritt löschen')}</button>
                    {u.id !== auth.user.id && (
                      <button className="btn small danger" onClick={() => act(u, 'delete', t(`Supprimer définitivement le compte @${u.username} ?`, `Konto @${u.username} endgültig löschen?`))}>{t('Supprimer', 'Löschen')}</button>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {users.length === 0 && <div className="empty">{t('Aucun compte.', 'Keine Konten.')}</div>}
          </div>
        </div>
      </div>

      <div className="section">
        <h2>{t('Annonces', 'Mitteilungen')}</h2>
        <p className="muted">{t('Elles apparaissent dans les notifications de tous les élèves (et en notification système s’ils l’ont activée).', 'Sie erscheinen in den Benachrichtigungen aller Lernenden (und als Systembenachrichtigung, falls aktiviert).')}</p>
        <form
          className="card"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api('admin/announce', { method: 'POST', body: ann });
              setAnn({ title: '', body: '' });
              setMsg(t('Annonce publiée.', 'Mitteilung veröffentlicht.'));
              load();
            } catch (er: any) {
              setMsg(er?.message);
            }
          }}
        >
          <label className="field">{t('Titre', 'Titel')}<input type="text" value={ann.title} onChange={(e) => setAnn({ ...ann, title: e.target.value })} maxLength={120} required /></label>
          <label className="field" style={{ marginTop: 10 }}>{t('Message', 'Nachricht')}<textarea value={ann.body} onChange={(e) => setAnn({ ...ann, body: e.target.value })} maxLength={2000} /></label>
          <div className="ex-actions"><button className="btn primary">{t('Publier', 'Veröffentlichen')}</button></div>
        </form>
        <div className="card">
          <div className="list">
            {anns.map((a) => (
              <div className="list-item" key={a.id}>
                <div className="grow">
                  <strong>{a.title}</strong>
                  <div className="sub">{a.body}</div>
                  <div className="sub">{dateTimeFmt(a.createdAt)}</div>
                </div>
                <button className="btn small danger" onClick={async () => { await api('admin/announce-delete', { method: 'POST', body: { id: a.id } }); load(); }}><Icon name="x" size={16} /></button>
              </div>
            ))}
            {anns.length === 0 && <div className="empty">{t('Aucune annonce.', 'Keine Mitteilungen.')}</div>}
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
      setErr(e?.message ?? t('Erreur', 'Fehler'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <h2>{t('Test des e-mails', 'E-Mail-Test')}</h2>
      <p className="muted" style={{ fontWeight: 600 }}>{t('Envoie un e-mail de test et affiche ce que répond le serveur mail. Aucun mot de passe n’est affiché.', 'Sendet eine Test-E-Mail und zeigt die Antwort des Mailservers. Es wird kein Passwort angezeigt.')}</p>
      <div className="row">
        <input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="ton.adresse@exemple.ch" style={{ flex: 1, minWidth: 220 }} />
        <button className="btn primary" disabled={busy || !to} onClick={() => run()}>{busy ? t('Envoi…', 'Wird gesendet …') : t('Tester l’envoi', 'Versand testen')}</button>
        <button className="btn small" disabled={busy || !to} onClick={() => run('mail')} title={t('Utilise la fonction mail() de PHP au lieu de SMTP', 'Verwendet die PHP-Funktion mail() statt SMTP')}>{t('Essayer avec mail()', 'Mit mail() versuchen')}</button>
      </div>
      {err && <div className="error-box" style={{ marginTop: 10 }}>{err}</div>}
      {res && (
        <div style={{ marginTop: 12 }}>
          {res.ok ? (
            <div className="info-box" style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}>
              ✓ {t('E-mail envoyé à', 'E-Mail gesendet an')} {res.to} {t('avec', 'mit')} « {res.config.driver} ». {t('Regarde ta boîte (et les spams).', 'Schau in dein Postfach (und in den Spam).')}
              {res.config.driver === 'mail' && t(' Si ça marche avec mail(), mets \'driver\' => \'mail\' dans config.php.', ' Wenn es mit mail() klappt, setze \'driver\' => \'mail\' in config.php.')}
            </div>
          ) : (
            <div className="error-box">✗ {res.error}</div>
          )}
          <p className="muted" style={{ fontSize: '0.85rem', fontWeight: 700, margin: '10px 0 4px' }}>
            {t('Réglages lus', 'Gelesene Einstellungen')}: {res.config.driver} · {res.config.host}:{res.config.port} ({res.config.secure}) · {t('identifiant', 'Benutzer')} {res.config.user || t('(vide)', '(leer)')} · {t('expéditeur', 'Absender')} {res.config.from || t('(vide)', '(leer)')} ·
            {t('mot de passe', 'Passwort')} {res.config.passwordSet ? t('présent', 'vorhanden') : t('ABSENT', 'FEHLT')} · OpenSSL {res.config.openssl ? t('oui', 'ja') : t('NON', 'NEIN')} · PHP {res.config.php}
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
              {t('Marquer mon adresse comme vérifiée', 'Meine Adresse als bestätigt markieren')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface AiResult {
  ok: boolean;
  status?: number;
  ms?: number;
  model?: string;
  reply?: string;
  error?: string;
  config: { keySet: boolean; keyLooksValid: boolean; keySource: string; keyEnd: string; curl: boolean; model: string; chatModel: string; php: string };
  log: string[];
}

/** Diagnostic de l'IA : envoie une toute petite demande à l'API Claude et affiche la réponse ou l'erreur exacte. */
function AiTest() {
  const [res, setRes] = useState<AiResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setErr(null);
    setRes(null);
    try {
      setRes(await api<AiResult>('admin/test-ai', { method: 'POST', body: {} }));
    } catch (e: any) {
      setErr(e?.message ?? t('Erreur', 'Fehler'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <h2>{t('Test de l’IA', 'KI-Test')}</h2>
      <p className="muted" style={{ fontWeight: 600 }}>{t('Envoie une toute petite demande à l’API Claude et affiche la réponse ou l’erreur exacte (la clé n’est jamais affichée).', 'Sendet eine kleine Anfrage an die Claude-API und zeigt die Antwort oder den genauen Fehler (der Schlüssel wird nie angezeigt).')}</p>
      <button className="btn primary" disabled={busy} onClick={run}>{busy ? t('Test…', 'Test …') : t('Tester l’IA', 'KI testen')}</button>
      {err && <div className="error-box" style={{ marginTop: 10 }}>{err}</div>}
      {res && (
        <div style={{ marginTop: 12 }}>
          {res.ok ? (
            <div className="info-box" style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}>
              ✓ {t('L’IA répond', 'Die KI antwortet')} ({res.model}, {res.ms} ms) : « {res.reply} »
            </div>
          ) : (
            <div className="error-box">✗ {res.error}</div>
          )}
          <p className="muted" style={{ fontSize: '0.85rem', fontWeight: 700, margin: '10px 0 4px' }}>
            {t('Clé', 'Schlüssel')} {res.config.keySet ? `${t('présente', 'vorhanden')} (${res.config.keySource}, ${res.config.keyEnd})` : t('ABSENTE', 'FEHLT')}
            {res.config.keySet && !res.config.keyLooksValid && t(' — ne commence pas par « sk-ant- » : vérifie le copier-coller', ' — beginnt nicht mit „sk-ant-“')}
            {' · '}cURL {res.config.curl ? t('oui', 'ja') : t('NON', 'NEIN')} · {t('correction', 'Korrektur')} {res.config.model} · {t('discussion', 'Gespräch')} {res.config.chatModel} · PHP {res.config.php}
          </p>
          {res.log.length > 0 && (
            <>
              <p className="muted" style={{ fontSize: '0.85rem', fontWeight: 700, margin: '10px 0 4px' }}>{t('Dernières erreurs enregistrées', 'Letzte protokollierte Fehler')}</p>
              <pre style={{ background: 'var(--bg-2)', border: '2px solid var(--border)', borderRadius: 12, padding: 12, fontSize: '0.78rem', overflowX: 'auto', whiteSpace: 'pre-wrap', maxHeight: 300 }}>
                {res.log.join('\n')}
              </pre>
            </>
          )}
        </div>
      )}
    </div>
  );
}
