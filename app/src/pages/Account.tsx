import { useEffect, useState } from 'react';
import { forgotPassword, login, logout, register, resendCode, resendLoginCode, resetPassword, setTwoFactor, updateMe, useAuth, verifyEmail, verifyLogin, type TwoFactorChallenge } from '../lib/auth';
import { api, apiInfo, type ApiInfo } from '../lib/api';
import { afterLogin, getSyncStatus, onSyncStatus, push, pushStats } from '../lib/sync';
import { go, type Store } from '../lib/hooks';
import { CefrLadder, useSummary } from '../components/Widgets';
import { logNotif } from '../lib/notify';
import { getKv, setKv } from '../lib/db';
import { isoWeekId } from '../lib/xp';
import { dateFmt, t } from '../lib/i18n';
import { AVATAR_COLORS, Avatar, Icon } from '../components/Icon';

const AVATARS = AVATAR_COLORS.map((_, i) => `c${i}`);

const askCopy = async () => confirm(t('Tu as déjà une progression sur cet appareil (mode sans compte). La transférer dans ce compte ?', 'Auf diesem Gerät gibt es schon einen Fortschritt (ohne Konto). In dieses Konto übernehmen?'));

export function useApiUp() {
  const info = useApiInfo();
  return info === null ? null : info.up;
}
export function useApiInfo() {
  const [info, setInfo] = useState<ApiInfo | null>(null);
  useEffect(() => {
    apiInfo().then(setInfo);
  }, []);
  return info;
}

/** Formulaires de connexion / inscription / mot de passe oublié. */
export function AuthForms({ onDone, initial = 'login' }: { onDone?: () => void; initial?: 'login' | 'register' }) {
  const info = useApiInfo();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(initial);
  const [f, setF] = useState({ username: '', password: '', displayName: '', email: '', invite: '' });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<TwoFactorChallenge | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const needEmail = !!info?.emailVerification;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        const r = await login(f.username.trim(), f.password);
        if ('ticket' in r) {
          setChallenge(r);
          return;
        }
      } else {
        const r = await register({ username: f.username.trim(), password: f.password, displayName: f.displayName.trim() || f.username.trim(), email: f.email.trim() || undefined, invite: f.invite.trim() || undefined });
        if (r.firstAdmin) await logNotif({ id: 'first-admin', icon: 'shield', title: t('Tu es administrateur', 'Du bist Administrator'), body: t('Premier compte créé : tu as accès à l’espace admin.', 'Erstes Konto erstellt: Du hast Zugang zum Admin-Bereich.'), href: '#/admin', ts: Date.now() });
        if (r.mailError) sessionStorage.setItem('kleos-mail-error', r.mailError);
      }
      await afterLogin(askCopy);
      onDone?.();
    } catch (e: any) {
      setErr(e?.message ?? t('Erreur', 'Fehler'));
    } finally {
      setBusy(false);
    }
  };
  if (mode === 'forgot') return <ForgotForm onBack={() => setMode('login')} onDone={onDone} />;
  if (challenge) return <TwoFactorForm challenge={challenge} onBack={() => setChallenge(null)} onDone={onDone} />;
  return (
    <div>
      <div className="tabs">
        <button className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')} type="button">{t('Connexion', 'Anmelden')}</button>
        <button className={mode === 'register' ? 'on' : ''} onClick={() => setMode('register')} type="button">{t('Créer un compte', 'Registrieren')}</button>
      </div>
      <form onSubmit={submit} className="stack">
        {mode === 'register' && (
          <label className="field">{t('Prénom ou pseudo affiché', 'Vorname oder angezeigter Name')}
            <input type="text" value={f.displayName} onChange={set('displayName')} maxLength={60} autoComplete="nickname" />
          </label>
        )}
        <label className="field">{mode === 'login' ? t('Nom d’utilisateur ou e-mail', 'Benutzername oder E-Mail') : t('Nom d’utilisateur', 'Benutzername')}
          <input type="text" value={f.username} onChange={set('username')} required autoCapitalize="off" autoComplete="username" maxLength={mode === 'login' ? 190 : 24} />
          {mode === 'register' && <span className="hint">{t('3 à 24 caractères : lettres, chiffres, . _ -', '3 bis 24 Zeichen: Buchstaben, Ziffern, . _ -')}</span>}
        </label>
        {mode === 'register' && (
          <label className="field">E-mail {needEmail ? <span className="hint">{t('(un code de vérification y sera envoyé)', '(du bekommst einen Bestätigungscode)')}</span> : <span className="hint">{t('(facultatif)', '(freiwillig)')}</span>}
            <input type="email" value={f.email} onChange={set('email')} autoComplete="email" required={needEmail} />
          </label>
        )}
        <label className="field">{t('Mot de passe', 'Passwort')}
          <input type="password" value={f.password} onChange={set('password')} required minLength={mode === 'register' ? 8 : 1} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          {mode === 'register' && <span className="hint">{t('au moins 8 caractères', 'mindestens 8 Zeichen')}</span>}
        </label>
        {mode === 'register' && (
          <label className="field">{t('Code d’invitation', 'Einladungscode')} <span className="hint">{t('(si ta classe en a un)', '(falls deine Klasse einen hat)')}</span>
            <input type="text" value={f.invite} onChange={set('invite')} autoCapitalize="off" />
          </label>
        )}
        {err && <div className="error-box">{err}</div>}
        <button className="btn primary block lg" disabled={busy}>{busy ? '…' : mode === 'login' ? t('Se connecter', 'Anmelden') : t('Créer mon compte', 'Konto erstellen')}</button>
        {mode === 'login' && info?.mail && (
          <button type="button" className="btn ghost block small" onClick={() => setMode('forgot')}>{t('Mot de passe oublié ?', 'Passwort vergessen?')}</button>
        )}
      </form>
    </div>
  );
}

function ForgotForm({ onBack, onDone }: { onBack: () => void; onDone?: () => void }) {
  const [step, setStep] = useState<'ask' | 'reset'>('ask');
  const [login, setLogin] = useState('');
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<void>) => {
    setErr(null);
    setBusy(true);
    try {
      await f();
    } catch (e: any) {
      setErr(e?.message ?? t('Erreur', 'Fehler'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <h2 style={{ marginTop: 0 }}>{t('Mot de passe oublié', 'Passwort vergessen')}</h2>
      {step === 'ask' ? (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await forgotPassword(login.trim()); setStep('reset'); }); }}>
          <p className="muted" style={{ fontWeight: 700 }}>{t('Entre ton nom d’utilisateur ou ton e-mail : si un compte existe, un code y sera envoyé.', 'Gib deinen Benutzernamen oder deine E-Mail ein: Wenn ein Konto existiert, bekommst du einen Code.')}</p>
          <label className="field">{t('Nom d’utilisateur ou e-mail', 'Benutzername oder E-Mail')}
            <input type="text" value={login} onChange={(e) => setLogin(e.target.value)} required autoCapitalize="off" autoComplete="username" />
          </label>
          {err && <div className="error-box">{err}</div>}
          <button className="btn primary block lg" disabled={busy}>{t('Recevoir un code', 'Code anfordern')}</button>
        </form>
      ) : (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await resetPassword(login.trim(), code, pw); await afterLogin(askCopy); onDone?.(); }); }}>
          <div className="info-box">{t('Si ce compte existe, un code à 6 chiffres vient d’être envoyé par e-mail (pense aux spams).', 'Wenn dieses Konto existiert, wurde gerade ein 6-stelliger Code per E-Mail verschickt (schau auch im Spam nach).')}</div>
          <label className="field">{t('Code reçu', 'Erhaltener Code')}
            <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} required style={{ letterSpacing: '0.3em', fontSize: '1.3rem', textAlign: 'center' }} />
          </label>
          <label className="field">{t('Nouveau mot de passe', 'Neues Passwort')} <span className="hint">{t('(8 caractères ou plus)', '(8 Zeichen oder mehr)')}</span>
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={8} autoComplete="new-password" />
          </label>
          {err && <div className="error-box">{err}</div>}
          <button className="btn primary block lg" disabled={busy}>{t('Changer le mot de passe', 'Passwort ändern')}</button>
        </form>
      )}
      <button type="button" className="btn ghost block small" style={{ marginTop: 10 }} onClick={onBack}>← {t('Retour à la connexion', 'Zurück zur Anmeldung')}</button>
    </div>
  );
}

/** Écran bloquant tant que l'adresse e-mail n'est pas vérifiée. */
/** 2e étape de connexion : code reçu par e-mail sur un nouvel appareil. */
function TwoFactorForm({ challenge, onBack, onDone }: { challenge: TwoFactorChallenge; onBack: () => void; onDone?: () => void }) {
  const [ch, setCh] = useState(challenge);
  const [code, setCode] = useState('');
  const [remember, setRemember] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(30);
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);
  const run = async (fn: () => Promise<void>) => {
    setErr(null);
    setMsg(null);
    setBusy(true);
    try {
      await fn();
    } catch (e: any) {
      setErr(e?.message ?? t('Erreur', 'Fehler'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="stack">
      <div style={{ textAlign: 'center' }}>
        <span className="feature-ic" style={{ color: 'var(--primary)', background: 'var(--primary-soft)', width: 56, height: 56, borderRadius: 16 }}>
          <Icon name="shield" size={28} />
        </span>
        <h2 style={{ margin: '12px 0 4px' }}>{t('Vérification en deux étapes', 'Bestätigung in zwei Schritten')}</h2>
        <p className="muted" style={{ margin: 0 }}>
          {t('Nouvel appareil : nous avons envoyé un code à 6 chiffres à', 'Neues Gerät: Wir haben einen 6-stelligen Code gesendet an')} <strong style={{ color: 'var(--text)' }}>{ch.email}</strong>. {t('Il est valable 10 minutes.', 'Er ist 10 Minuten gültig.')}
        </p>
      </div>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            await verifyLogin(ch.ticket, code, remember);
            await afterLogin(askCopy);
            onDone?.();
          });
        }}
      >
        <input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          placeholder="123456"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          aria-label={t('Code de connexion', 'Anmeldecode')}
          autoFocus
          style={{ letterSpacing: '0.4em', fontSize: '1.6rem', textAlign: 'center', fontWeight: 700 }}
        />
        <label className="switch" style={{ padding: 0 }}>
          <span>{t('Se souvenir de cet appareil pendant 90 jours', 'Dieses Gerät 90 Tage lang merken')}</span>
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        </label>
        {err && <div className="error-box">{err}</div>}
        {msg && <div className="info-box">{msg}</div>}
        <button className="btn primary block lg" disabled={busy || code.replace(/\D/g, '').length !== 6}>{t('Se connecter', 'Anmelden')}</button>
      </form>
      <div className="row" style={{ justifyContent: 'center' }}>
        <button
          type="button"
          className="btn ghost small"
          disabled={busy || wait > 0}
          onClick={() =>
            run(async () => {
              setCh(await resendLoginCode(ch.ticket));
              setWait(60);
              setMsg(t('Nouveau code envoyé.', 'Neuer Code gesendet.'));
            })
          }
        >
          {wait > 0 ? t(`Renvoyer (${wait} s)`, `Erneut senden (${wait} s)`, `Resend (${wait} s)`) : t('Renvoyer le code', 'Code erneut senden')}
        </button>
        <button type="button" className="btn ghost small" onClick={onBack}>{t('Retour', 'Zurück')}</button>
      </div>
      <p className="muted" style={{ fontSize: '0.85rem', textAlign: 'center', margin: 0 }}>
        {t('Pas de mail ? Regarde dans les spams. Ce n’est pas toi qui te connectes ? Change ton mot de passe.', 'Keine E-Mail? Schau im Spam-Ordner nach. Du meldest dich gar nicht an? Ändere dein Passwort.')}
      </p>
    </div>
  );
}

/** Profil : double authentification et appareils de confiance. */
function SecurityCard() {
  const auth = useAuth();
  const [info, setInfo] = useState<{ items: { label: string; createdAt: number; expiresAt: number }[]; available: boolean } | null>(null);
  const [pw, setPw] = useState('');
  const [asking, setAsking] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => api<{ items: { label: string; createdAt: number; expiresAt: number }[]; available: boolean }>('me/devices').then(setInfo).catch(() => setInfo(null));
  useEffect(() => {
    load();
  }, []);
  if (!auth || !info?.available) return null;
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setErr(null);
    setMsg(null);
    try {
      await fn();
      setMsg(ok);
      load();
    } catch (e: any) {
      setErr(e?.message ?? t('Erreur', 'Fehler'));
    }
  };
  const on = auth.user.twoFactor !== false;
  const usable = !!auth.user.email && auth.user.emailVerified !== false;
  return (
    <div className="card">
      <h2 className="row" style={{ gap: 8 }}><Icon name="shield" size={20} /> {t('Sécurité', 'Sicherheit')}</h2>
      <div className="switch" style={{ alignItems: 'flex-start' }}>
        <div>
          <strong>{t('Double authentification par e-mail', 'Zwei-Faktor-Authentifizierung per E-Mail')}</strong>
          <div className="muted" style={{ fontSize: '0.9rem' }}>
            {usable
              ? t('Sur un nouvel appareil, un code est envoyé à ton adresse en plus du mot de passe.', 'Auf einem neuen Gerät wird zusätzlich zum Passwort ein Code an deine Adresse gesendet.')
              : t('Ajoute et confirme une adresse e-mail pour l’activer.', 'Füge eine E-Mail-Adresse hinzu und bestätige sie, um sie zu aktivieren.')}
          </div>
        </div>
        <span className={`badge ${on && usable ? 'ok' : ''}`}>{on && usable ? t('active', 'aktiv') : t('inactive', 'inaktiv')}</span>
      </div>
      {usable && (on ? (
        asking ? (
          <form className="row" onSubmit={(e) => { e.preventDefault(); run(async () => { await setTwoFactor(false, pw); setAsking(false); setPw(''); }, t('Double authentification désactivée.', 'Zwei-Faktor-Authentifizierung deaktiviert.')); }}>
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder={t('Ton mot de passe', 'Dein Passwort')} autoComplete="current-password" style={{ flex: 1, minWidth: 180 }} autoFocus />
            <button className="btn danger" disabled={!pw}>{t('Désactiver', 'Deaktivieren')}</button>
            <button type="button" className="btn ghost" onClick={() => setAsking(false)}>{t('Annuler', 'Abbrechen')}</button>
          </form>
        ) : (
          <button className="btn small" onClick={() => setAsking(true)}>{t('Désactiver…', 'Deaktivieren …')}</button>
        )
      ) : (
        <button className="btn primary small" onClick={() => run(() => setTwoFactor(true), t('Double authentification activée.', 'Zwei-Faktor-Authentifizierung aktiviert.'))}>{t('Activer', 'Aktivieren')}</button>
      ))}
      {on && usable && (
        <>
          <h3 style={{ marginTop: 18 }}>{t('Appareils de confiance', 'Vertrauenswürdige Geräte')}</h3>
          {info.items.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>{t('Aucun appareil mémorisé : le code sera demandé à chaque nouvelle connexion.', 'Keine gespeicherten Geräte: Der Code wird bei jeder neuen Anmeldung verlangt.')}</p>
          ) : (
            <>
              <div className="list">
                {info.items.map((d, i) => (
                  <div className="list-item" key={i}>
                    <Icon name="device" size={18} />
                    <div className="grow">
                      <div>{d.label}</div>
                      <div className="sub">{t('ajouté le', 'hinzugefügt am')} {dateFmt(d.createdAt)} · {t('expire le', 'läuft ab am')} {dateFmt(d.expiresAt)}</div>
                    </div>
                  </div>
                ))}
              </div>
              <button className="btn small danger" style={{ marginTop: 8 }} onClick={() => run(() => api('me/devices-revoke', { method: 'POST' }), t('Tous les appareils devront redonner un code.', 'Alle Geräte müssen wieder einen Code eingeben.'))}>
                {t('Oublier tous les appareils', 'Alle Geräte vergessen')}
              </button>
            </>
          )}
        </>
      )}
      {err && <div className="error-box" style={{ marginTop: 10 }}>{err}</div>}
      {msg && <div className="info-box" style={{ marginTop: 10 }}>{msg}</div>}
    </div>
  );
}

export function VerifyEmail() {
  const auth = useAuth();
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<string | null>(() => sessionStorage.getItem('kleos-mail-error'));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState(auth?.user.email ?? '');
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  if (!auth) return null;
  const run = async (f: () => Promise<void>) => {
    setErr(null);
    setMsg(null);
    sessionStorage.removeItem('kleos-mail-error');
    setBusy(true);
    try {
      await f();
    } catch (e: any) {
      setErr(e?.message ?? t('Erreur', 'Fehler'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth">
      <div className="auth-card">
        <div className="auth-logo">
          <Icon name="mail" size={52} stroke={1.5} />
          <h1 style={{ fontSize: '1.8rem' }}>{t('Vérifie ton e-mail', 'Bestätige deine E-Mail')}</h1>
          <p className="muted" style={{ fontWeight: 700 }}>
            {t('Un code à 6 chiffres a été envoyé à', 'Ein 6-stelliger Code wurde gesendet an')} <strong style={{ color: 'var(--text)' }}>{auth.user.email}</strong>. {t('Entre-le ici, ou clique sur le lien de l’e-mail. Pense à regarder dans les spams.', 'Gib ihn hier ein oder klicke auf den Link in der E-Mail. Schau auch im Spam-Ordner nach.')}
          </p>
        </div>
        <div className="card raised stack">
          {!editing ? (
            <form className="stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await verifyEmail(code); pushStats(); }); }}>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={7}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                aria-label={t('Code de vérification', 'Bestätigungscode')}
                autoFocus
                style={{ letterSpacing: '0.4em', fontSize: '1.6rem', textAlign: 'center', fontWeight: 900 }}
              />
              {err && <div className="error-box">{err}</div>}
              {msg && <div className="info-box">{msg}</div>}
              <button className="btn primary block lg" disabled={busy || code.replace(/\D/g, '').length !== 6}>{t('Vérifier', 'Bestätigen')}</button>
              <div className="row" style={{ justifyContent: 'center' }}>
                <button type="button" className="btn ghost small" disabled={busy || wait > 0} onClick={() => run(async () => { await resendCode(); setWait(60); setMsg(t('Nouveau code envoyé.', 'Neuer Code gesendet.')); })}>
                  {wait > 0 ? t(`Renvoyer (${wait} s)`, `Erneut senden (${wait} s)`, `Resend (${wait} s)`) : t('Renvoyer le code', 'Code erneut senden')}
                </button>
                <button type="button" className="btn ghost small" onClick={() => setEditing(true)}>{t('Changer d’adresse', 'Adresse ändern')}</button>
              </div>
            </form>
          ) : (
            <form className="stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await updateMe({ email: email.trim() }); setEditing(false); setWait(60); setMsg(t('Code envoyé à la nouvelle adresse.', 'Code an die neue Adresse gesendet.')); }); }}>
              <label className="field">{t('Nouvelle adresse e-mail', 'Neue E-Mail-Adresse')}
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
              </label>
              {err && <div className="error-box">{err}</div>}
              <button className="btn primary block" disabled={busy}>{t('Envoyer le code', 'Code senden')}</button>
              <button type="button" className="btn ghost small" onClick={() => setEditing(false)}>{t('Annuler', 'Abbrechen')}</button>
            </form>
          )}
        </div>
        <button className="btn ghost block" style={{ marginTop: 12 }} onClick={() => logout()}>{t('Se déconnecter', 'Abmelden')}</button>
      </div>
    </div>
  );
}

/** Connexion ou inscription (après la page de présentation). */
export function Welcome({ onBack, initial = 'login' }: { onBack?: () => void; initial?: 'login' | 'register' }) {
  const up = useApiUp();
  return (
    <div className="auth">
      <div className="auth-card">
        <div className="auth-logo">
          <img src="./icon.svg" alt="" />
          <h1>Kléos</h1>
          <p className="muted" style={{ fontWeight: 700 }}>{t('Allemand, anglais, français — leçons courtes, œuvres, écriture et classement.', 'Deutsch, Englisch, Französisch — kurze Lektionen, Lektüre, Schreiben und Rangliste.')}</p>
        </div>
        <div className="card raised">
          {up === null ? (
            <div className="empty">{t('Connexion au serveur…', 'Verbindung zum Server …')}</div>
          ) : up ? (
            <AuthForms initial={initial} />
          ) : (
            <div className="error-box">{t('Le serveur ne répond pas. Vérifie ta connexion Internet et réessaie dans un instant.', 'Der Server antwortet nicht. Prüfe deine Internetverbindung und versuche es gleich noch einmal.')}</div>
          )}
        </div>
        {onBack && (
          <button className="btn ghost block small" style={{ marginTop: 12 }} onClick={onBack}>← {t('Découvrir Kléos', 'Kléos entdecken')}</button>
        )}
      </div>
    </div>
  );
}

export function ProfilePage({ store }: { store: Store }) {
  const auth = useAuth();
  const s = useSummary(store);
  const up = useApiUp();
  const [name, setName] = useState(auth?.user.displayName ?? '');
  const [email, setEmail] = useState(auth?.user.email ?? '');
  const [pw, setPw] = useState({ old: '', new: '' });
  const [msg, setMsg] = useState<string | null>(null);
  const [sync, setSync] = useState(getSyncStatus());
  useEffect(() => onSyncStatus(setSync), []);
  useEffect(() => {
    setName(auth?.user.displayName ?? '');
    setEmail(auth?.user.email ?? '');
  }, [auth?.user.id]);
  const run = async (f: () => Promise<unknown>, ok: string) => {
    setMsg(null);
    try {
      await f();
      setMsg(ok);
    } catch (e: any) {
      setMsg(e?.message ?? t('Erreur', 'Fehler'));
    }
  };
  return (
    <div>
      <div className="page-head row" style={{ gap: 16 }}>
        <Avatar name={auth?.user.displayName ?? '?'} avatar={auth?.user.avatar} size="lg" />
        <div>
          <h1 style={{ margin: 0 }}>{auth ? auth.user.displayName : t('Mode sans compte', 'Ohne Konto')}</h1>
          <p>{auth ? `@${auth.user.username}${auth.user.role === 'admin' ? t(' · administrateur', ' · Administrator') : ''}` : t('Ta progression reste sur cet appareil.', 'Dein Fortschritt bleibt auf diesem Gerät.')}</p>
        </div>
      </div>

      <div className="grid grid-3">
        <div className="stat-tile"><span className="emoji"><Icon name="flame" size={24} /></span><div><div className="v">{s.streak}</div><div className="l">{t('jours de série', 'Tage Serie')}</div></div></div>
        <div className="stat-tile"><span className="emoji"><Icon name="zap" size={24} /></span><div><div className="v">{s.xpTotal}</div><div className="l">{t('XP au total', 'XP insgesamt')}</div></div></div>
        <div className="stat-tile"><span className="emoji"><Icon name="level" size={24} /></span><div><div className="v">{s.cefr.level} · {s.cefr.pct}%</div><div className="l">{t('niveau du parcours', 'Niveau im Lernpfad')}</div></div></div>
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <h3>{t('Progression A1 → C2', 'Fortschritt A1 → C2')}</h3>
        <CefrLadder map={store.lessons} />
        <p className="muted" style={{ margin: '10px 0 0', fontSize: '0.9rem', fontWeight: 700 }}>
          {s.cefr.done} {t('leçons terminées sur', 'Lektionen abgeschlossen von')} {s.cefr.total} · {s.cefr.overall} % {t('du parcours complet', 'des gesamten Lernpfads')}
          {store.placement && !store.placement.skipped ? ` · ${t('test de niveau', 'Einstufungstest')}: ${store.placement.level} (${dateFmt(store.placement.ts)})` : ''}
        </p>
        <div className="ex-actions">
          <a className="btn blue small" href="#/niveau">{store.placement && !store.placement.skipped ? t('Refaire le test de niveau', 'Einstufungstest wiederholen') : t('Faire le test de niveau', 'Einstufungstest machen')}</a>
        </div>
      </div>

      {!auth ? (
        <div className="card" style={{ marginTop: 14 }}>
          <h2>{t('Créer un compte', 'Konto erstellen')}</h2>
          <p className="muted">{t('Avec un compte : progression sauvegardée en ligne, sur tous tes appareils, et classement avec les autres élèves.', 'Mit einem Konto: Fortschritt online gespeichert, auf all deinen Geräten, und Rangliste mit den anderen.')}</p>
          {up ? <AuthForms initial="register" onDone={() => go('/')} /> : <div className="info-box">{t('Comptes indisponibles sur ce serveur.', 'Konten sind auf diesem Server nicht verfügbar.')}</div>}
        </div>
      ) : (
        <>
          <div className="card" style={{ marginTop: 14 }}>
            <h2>{t('Couleur de l’avatar', 'Farbe des Avatars')}</h2>
            <div className="row" style={{ gap: 10 }}>
              {AVATARS.map((a) => (
                <button key={a} className={`avatar-pick ${auth.user.avatar === a ? 'on' : ''}`} aria-label={a} onClick={() => run(() => updateMe({ avatar: a }), t('Avatar mis à jour.', 'Avatar aktualisiert.'))}>
                  <Avatar name={auth.user.displayName} avatar={a} />
                </button>
              ))}
            </div>
          </div>
          <div className="card">
            <h2>Profil</h2>
            <div className="form-grid">
              <label className="field">{t('Nom affiché', 'Angezeigter Name')}<input type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></label>
              <label className="field">E-mail {auth.user.email ? (auth.user.emailVerified === false ? <span className="badge bad">{t('non vérifié', 'nicht bestätigt')}</span> : <span className="badge ok">{t('vérifié', 'bestätigt')}</span>) : null}
                <input type="email" value={email ?? ''} onChange={(e) => setEmail(e.target.value)} />
                <span className="hint">{t('Si tu changes d’adresse, un code de vérification y sera envoyé.', 'Wenn du die Adresse änderst, bekommst du dort einen Bestätigungscode.')}</span>
              </label>
            </div>
            <div className="ex-actions">
              <button className="btn primary" onClick={() => run(() => updateMe({ displayName: name, email: email ?? '' }), t('Profil enregistré.', 'Profil gespeichert.'))}>{t('Enregistrer', 'Speichern')}</button>
            </div>
          </div>
          <div className="card">
            <h2>{t('Mot de passe', 'Passwort')}</h2>
            <div className="form-grid">
              <label className="field">{t('Actuel', 'Aktuell')}<input type="password" value={pw.old} onChange={(e) => setPw({ ...pw, old: e.target.value })} autoComplete="current-password" /></label>
              <label className="field">{t('Nouveau (8+)', 'Neu (8+)')}<input type="password" value={pw.new} onChange={(e) => setPw({ ...pw, new: e.target.value })} autoComplete="new-password" /></label>
            </div>
            <div className="ex-actions">
              <button className="btn" disabled={!pw.old || pw.new.length < 8} onClick={() => run(async () => { await updateMe({ oldPassword: pw.old, newPassword: pw.new }); setPw({ old: '', new: '' }); }, t('Mot de passe modifié.', 'Passwort geändert.'))}>{t('Changer', 'Ändern')}</button>
            </div>
          </div>
          <SecurityCard />
          <div className="card">
            <h2>{t('Synchronisation', 'Synchronisierung')}</h2>
            <p className="muted">
              {t('État', 'Status')}: {sync === 'syncing' ? t('synchronisation…', 'wird synchronisiert …') : sync === 'offline' ? t('hors ligne (sera envoyé plus tard)', 'offline (wird später gesendet)') : sync === 'error' ? t('erreur', 'Fehler') : t('à jour', 'aktuell')}
            </p>
            <div className="row">
              <button className="btn" onClick={() => run(push, t('Progression envoyée.', 'Fortschritt gesendet.'))}>{t('Synchroniser maintenant', 'Jetzt synchronisieren')}</button>
              {auth.user.role === 'admin' && <a className="btn blue" href="#/admin">{t('Espace admin', 'Admin-Bereich')}</a>}
              <button className="btn danger" onClick={() => run(async () => { await push(); await logout(); go('/'); }, t('Déconnecté.', 'Abgemeldet.'))}>{t('Se déconnecter', 'Abmelden')}</button>
            </div>
          </div>
          <div className="card">
            <h2>{t('Supprimer mon compte', 'Mein Konto löschen')}</h2>
            <p className="muted">{t('Supprime le compte et la progression en ligne. Les données de cet appareil restent jusqu’à « Effacer ma progression » dans Réglages.', 'Löscht das Konto und den Online-Fortschritt. Die Daten auf diesem Gerät bleiben, bis du in den Einstellungen „Fortschritt löschen“ wählst.')}</p>
            <button
              className="btn danger"
              onClick={() => {
                const p = prompt(t('Pour confirmer, tape ton mot de passe :', 'Gib zur Bestätigung dein Passwort ein:'));
                if (p) run(async () => { await api('me', { method: 'DELETE', body: { password: p } }); await logout(); go('/'); }, t('Compte supprimé.', 'Konto gelöscht.'));
              }}
            >
              {t('Supprimer le compte', 'Konto löschen')}
            </button>
          </div>
        </>
      )}
      {msg && <div className="info-box" style={{ marginTop: 14 }}>{msg}</div>}
      <div className="row" style={{ marginTop: 14 }}>
        <a className="btn" href="#/reglages"><Icon name="settings" size={17} /> {t('Réglages', 'Einstellungen')}</a>
        <a className="btn" href="#/progres"><Icon name="chart" size={17} /> {t('Statistiques', 'Statistik')}</a>
      </div>
    </div>
  );
}

interface LbItem {
  rank: number;
  id: number;
  name: string;
  username: string;
  avatar: string;
  xp: number;
  cefr: string;
  cefrPct: number;
  streak: number;
}

export function LeaguePage({ store }: { store: Store }) {
  const auth = useAuth();
  const [scope, setScope] = useState<'week' | 'all'>('week');
  const [data, setData] = useState<{ items: LbItem[]; me: LbItem | null; total: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const s = useSummary(store);
  useEffect(() => {
    if (!auth) return;
    let alive = true;
    setErr(null);
    (async () => {
      await pushStats();
      try {
        const r = await api<{ items: LbItem[]; me: LbItem | null; total: number }>('leaderboard', { query: { scope } });
        if (!alive) return;
        setData(r);
        if (scope === 'week' && r.me) {
          const key = `rank:${isoWeekId()}`;
          const prev = await getKv<number>(key);
          if (prev && r.me.rank > prev) {
            const above = r.items[r.me.rank - 2];
            await logNotif({ id: `overtaken-${isoWeekId()}-${r.me.rank}`, icon: 'swords', title: t('Tu as été dépassé·e !', 'Du wurdest überholt!'), body: t(`${above ? above.name : 'Quelqu’un'} est passé devant toi. Tu es ${r.me.rank}e cette semaine.`, `${above ? above.name : 'Jemand'} hat dich überholt. Du bist diese Woche auf Platz ${r.me.rank}.`, `${above ? above.name : 'Someone'} has overtaken you. You’re number ${r.me.rank} this week.`), href: '#/ligue', ts: Date.now() });
          }
          await setKv(key, r.me.rank);
        }
      } catch (e: any) {
        if (alive) setErr(e?.message ?? t('Erreur', 'Fehler'));
      }
    })();
    return () => {
      alive = false;
    };
  }, [auth?.user.id, scope]);

  if (!auth)
    return (
      <div>
        <div className="league-head"><div className="trophy"><Icon name="trophy" size={44} stroke={1.5} /></div><h1>{t('Ligue', 'Liga')}</h1></div>
        <div className="card raised">
          <p style={{ fontWeight: 700 }}>{t('Crée un compte pour comparer ton XP avec les autres élèves chaque semaine.', 'Erstelle ein Konto, um deine XP jede Woche mit den anderen zu vergleichen.')}</p>
          <a className="btn primary" href="#/profil">{t('Créer un compte', 'Konto erstellen')}</a>
        </div>
      </div>
    );
  return (
    <div>
      <div className="league-head">
        <div className="trophy"><Icon name={scope === 'week' ? 'trophy' : 'crown'} size={44} stroke={1.5} /></div>
        <h1 style={{ marginBottom: 4 }}>{scope === 'week' ? t('Ligue de la semaine', 'Liga der Woche') : t('Classement général', 'Gesamtrangliste')}</h1>
        <p className="muted" style={{ fontWeight: 700 }}>
          {scope === 'week' ? t('Le classement repart à zéro chaque lundi. Gagne de l’XP en faisant des leçons, des jeux et des révisions.', 'Die Rangliste beginnt jeden Montag bei null. Sammle XP mit Lektionen, Spielen und Wiederholungen.') : t('XP total depuis l’inscription.', 'Alle XP seit der Registrierung.')}
        </p>
      </div>
      <div className="tabs">
        <button className={scope === 'week' ? 'on' : ''} onClick={() => setScope('week')}>{t('Semaine', 'Woche')}</button>
        <button className={scope === 'all' ? 'on' : ''} onClick={() => setScope('all')}>{t('Général', 'Gesamt')}</button>
      </div>
      {err && <div className="error-box">{err}</div>}
      {!data ? (
        <div className="empty">{t('Chargement…', 'Wird geladen …')}</div>
      ) : (
        <div className="card">
          {data.items.map((it) => (
            <div key={it.id}>
              <div className={`rank-row ${it.id === auth.user.id ? 'me' : ''}`}>
                <span className={`rk ${it.rank <= 3 ? `top${it.rank}` : ''}`}>{it.rank <= 3 ? <Icon name="medal" size={20} /> : it.rank}</span>
                <Avatar name={it.name} avatar={it.avatar} />
                <span className="nm">
                  {it.name}
                  <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 700 }}>{it.cefr} · <Icon name="flame" size={12} /> {it.streak}</div>
                </span>
                <span className="xp">{it.id === auth.user.id ? (scope === 'week' ? s.xpWeek : s.xpTotal) : it.xp} XP</span>
              </div>
              {scope === 'week' && it.rank === 3 && data.items.length > 3 && <div className="zone up">▲ {t('Podium de la semaine', 'Podest der Woche')} ▲</div>}
            </div>
          ))}
          {auth.user.role === 'admin' && <p className="muted" style={{ fontSize: '0.88rem', fontWeight: 700 }}>{t('Les comptes admin n’apparaissent pas dans le classement.', 'Admin-Konten erscheinen nicht in der Rangliste.')}</p>}
          {data.me && data.me.rank > data.items.length && (
            <div className="rank-row me" style={{ marginTop: 8 }}>
              <span className="rk">{data.me.rank}</span>
              <span className="avatar">{data.me.avatar}</span>
              <span className="nm">{data.me.name}</span>
              <span className="xp">{data.me.xp} XP</span>
            </div>
          )}
          <p className="muted" style={{ textAlign: 'center', margin: '10px 0 0', fontSize: '0.85rem', fontWeight: 700 }}>{data.total} {t(data.total > 1 ? 'participants' : 'participant', data.total > 1 ? 'Teilnehmende' : 'Teilnehmer:in', data.total > 1 ? 'participants' : 'participant')}</p>
        </div>
      )}
    </div>
  );
}
