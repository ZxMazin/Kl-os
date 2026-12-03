import { useEffect, useState } from 'react';
import { acceptGuest, forgotPassword, login, logout, register, resendCode, resetPassword, updateMe, useAuth, verifyEmail } from '../lib/auth';
import { api, apiInfo, type ApiInfo } from '../lib/api';
import { afterLogin, getSyncStatus, onSyncStatus, push, pushStats } from '../lib/sync';
import { go, type Store } from '../lib/hooks';
import { CefrLadder, useSummary } from '../components/Widgets';
import { logNotif } from '../lib/notify';
import { getKv, setKv } from '../lib/db';
import { isoWeekId } from '../lib/xp';

const AVATARS = ['🦊', '🦉', '🐻', '🐼', '🦁', '🐯', '🐸', '🐧', '🦄', '🐙', '🐝', '🐳', '🐢', '🦜', '🐺', '🐨', '🦖', '🐲', '🚂', '🐔'];

const askCopy = async () => confirm('Tu as déjà une progression sur cet appareil (mode sans compte). La transférer dans ce compte ?');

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
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const needEmail = !!info?.emailVerification;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      if (mode === 'login') await login(f.username.trim(), f.password);
      else {
        const r = await register({ username: f.username.trim(), password: f.password, displayName: f.displayName.trim() || f.username.trim(), email: f.email.trim() || undefined, invite: f.invite.trim() || undefined });
        if (r.firstAdmin) await logNotif({ id: 'first-admin', icon: '🛡', title: 'Tu es administrateur', body: 'Premier compte créé : tu as accès à l’espace admin.', href: '#/admin', ts: Date.now() });
        if (r.mailError) sessionStorage.setItem('kleos-mail-error', r.mailError);
      }
      await afterLogin(askCopy);
      onDone?.();
    } catch (e: any) {
      setErr(e?.message ?? 'Erreur');
    } finally {
      setBusy(false);
    }
  };
  if (mode === 'forgot') return <ForgotForm onBack={() => setMode('login')} onDone={onDone} />;
  return (
    <div>
      <div className="tabs">
        <button className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')} type="button">Connexion</button>
        <button className={mode === 'register' ? 'on' : ''} onClick={() => setMode('register')} type="button">Créer un compte</button>
      </div>
      <form onSubmit={submit} className="stack">
        {mode === 'register' && (
          <label className="field">Prénom ou pseudo affiché
            <input type="text" value={f.displayName} onChange={set('displayName')} maxLength={60} autoComplete="nickname" />
          </label>
        )}
        <label className="field">{mode === 'login' ? 'Nom d’utilisateur ou e-mail' : 'Nom d’utilisateur'}
          <input type="text" value={f.username} onChange={set('username')} required autoCapitalize="off" autoComplete="username" maxLength={mode === 'login' ? 190 : 24} />
          {mode === 'register' && <span className="hint">3 à 24 caractères : lettres, chiffres, . _ -</span>}
        </label>
        {mode === 'register' && (
          <label className="field">E-mail {needEmail ? <span className="hint">(un code de vérification y sera envoyé)</span> : <span className="hint">(facultatif)</span>}
            <input type="email" value={f.email} onChange={set('email')} autoComplete="email" required={needEmail} />
          </label>
        )}
        <label className="field">Mot de passe
          <input type="password" value={f.password} onChange={set('password')} required minLength={mode === 'register' ? 8 : 1} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          {mode === 'register' && <span className="hint">au moins 8 caractères</span>}
        </label>
        {mode === 'register' && (
          <label className="field">Code d’invitation <span className="hint">(si ta classe en a un)</span>
            <input type="text" value={f.invite} onChange={set('invite')} autoCapitalize="off" />
          </label>
        )}
        {err && <div className="error-box">{err}</div>}
        <button className="btn primary block lg" disabled={busy}>{busy ? '…' : mode === 'login' ? 'Se connecter' : 'Créer mon compte'}</button>
        {mode === 'login' && info?.mail && (
          <button type="button" className="btn ghost block small" onClick={() => setMode('forgot')}>Mot de passe oublié ?</button>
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
      setErr(e?.message ?? 'Erreur');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <h2 style={{ marginTop: 0 }}>Mot de passe oublié</h2>
      {step === 'ask' ? (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await forgotPassword(login.trim()); setStep('reset'); }); }}>
          <p className="muted" style={{ fontWeight: 700 }}>Entre ton nom d’utilisateur ou ton e-mail : si un compte existe, un code y sera envoyé.</p>
          <label className="field">Nom d’utilisateur ou e-mail
            <input type="text" value={login} onChange={(e) => setLogin(e.target.value)} required autoCapitalize="off" autoComplete="username" />
          </label>
          {err && <div className="error-box">{err}</div>}
          <button className="btn primary block lg" disabled={busy}>Recevoir un code</button>
        </form>
      ) : (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await resetPassword(login.trim(), code, pw); await afterLogin(askCopy); onDone?.(); }); }}>
          <div className="info-box">Si ce compte existe, un code à 6 chiffres vient d’être envoyé par e-mail (pense aux spams).</div>
          <label className="field">Code reçu
            <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} required style={{ letterSpacing: '0.3em', fontSize: '1.3rem', textAlign: 'center' }} />
          </label>
          <label className="field">Nouveau mot de passe <span className="hint">(8 caractères ou plus)</span>
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={8} autoComplete="new-password" />
          </label>
          {err && <div className="error-box">{err}</div>}
          <button className="btn primary block lg" disabled={busy}>Changer le mot de passe</button>
        </form>
      )}
      <button type="button" className="btn ghost block small" style={{ marginTop: 10 }} onClick={onBack}>← Retour à la connexion</button>
    </div>
  );
}

/** Écran bloquant tant que l'adresse e-mail n'est pas vérifiée. */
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
      setErr(e?.message ?? 'Erreur');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth">
      <div className="auth-card">
        <div className="auth-logo">
          <div style={{ fontSize: '3.5rem' }}>📬</div>
          <h1 style={{ fontSize: '1.8rem' }}>Vérifie ton e-mail</h1>
          <p className="muted" style={{ fontWeight: 700 }}>
            Un code à 6 chiffres a été envoyé à <strong style={{ color: 'var(--text)' }}>{auth.user.email}</strong>. Entre-le ici, ou clique sur le lien de l’e-mail. Pense à regarder dans les spams.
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
                aria-label="Code de vérification"
                autoFocus
                style={{ letterSpacing: '0.4em', fontSize: '1.6rem', textAlign: 'center', fontWeight: 900 }}
              />
              {err && <div className="error-box">{err}</div>}
              {msg && <div className="info-box">{msg}</div>}
              <button className="btn primary block lg" disabled={busy || code.replace(/\D/g, '').length !== 6}>Vérifier</button>
              <div className="row" style={{ justifyContent: 'center' }}>
                <button type="button" className="btn ghost small" disabled={busy || wait > 0} onClick={() => run(async () => { await resendCode(); setWait(60); setMsg('Nouveau code envoyé.'); })}>
                  {wait > 0 ? `Renvoyer (${wait} s)` : 'Renvoyer le code'}
                </button>
                <button type="button" className="btn ghost small" onClick={() => setEditing(true)}>Changer d’adresse</button>
              </div>
            </form>
          ) : (
            <form className="stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await updateMe({ email: email.trim() }); setEditing(false); setWait(60); setMsg('Code envoyé à la nouvelle adresse.'); }); }}>
              <label className="field">Nouvelle adresse e-mail
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
              </label>
              {err && <div className="error-box">{err}</div>}
              <button className="btn primary block" disabled={busy}>Envoyer le code</button>
              <button type="button" className="btn ghost small" onClick={() => setEditing(false)}>Annuler</button>
            </form>
          )}
        </div>
        <button className="btn ghost block" style={{ marginTop: 12 }} onClick={() => logout()}>Se déconnecter</button>
      </div>
    </div>
  );
}

/** Connexion, inscription ou mode sans compte (après la page de présentation). */
export function Welcome({ onGuest, onBack, initial = 'login' }: { onGuest: () => void; onBack?: () => void; initial?: 'login' | 'register' }) {
  const up = useApiUp();
  return (
    <div className="auth">
      <div className="auth-card">
        <div className="auth-logo">
          <img src="./icon.svg" alt="" />
          <h1>Kléos</h1>
          <p className="muted" style={{ fontWeight: 700 }}>L’allemand de A1 à C2 — leçons courtes, jeux, oral et classement.</p>
        </div>
        <div className="card raised">
          {up === null ? (
            <div className="empty">Connexion au serveur…</div>
          ) : up ? (
            <AuthForms initial={initial} />
          ) : (
            <div className="info-box">Les comptes ne sont pas disponibles sur ce serveur (API PHP absente). Tu peux utiliser Kléos sans compte : ta progression reste sur cet appareil.</div>
          )}
        </div>
        <button
          className="btn ghost block"
          style={{ marginTop: 12 }}
          onClick={() => {
            acceptGuest();
            onGuest();
          }}
        >
          Continuer sans compte
        </button>
        {onBack && (
          <button className="btn ghost block small" onClick={onBack}>← Découvrir Kléos</button>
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
      setMsg(e?.message ?? 'Erreur');
    }
  };
  return (
    <div>
      <div className="page-head row" style={{ gap: 16 }}>
        <div className="avatar lg">{auth?.user.avatar || '🙂'}</div>
        <div>
          <h1 style={{ margin: 0 }}>{auth ? auth.user.displayName : 'Mode sans compte'}</h1>
          <p>{auth ? `@${auth.user.username}${auth.user.role === 'admin' ? ' · administrateur' : ''}` : 'Ta progression reste sur cet appareil.'}</p>
        </div>
      </div>

      <div className="grid grid-3">
        <div className="stat-tile"><span className="emoji">🔥</span><div><div className="v">{s.streak}</div><div className="l">jours de série</div></div></div>
        <div className="stat-tile"><span className="emoji">⚡</span><div><div className="v">{s.xpTotal}</div><div className="l">XP au total</div></div></div>
        <div className="stat-tile"><span className="emoji">🎓</span><div><div className="v">{s.cefr.level} · {s.cefr.pct}%</div><div className="l">niveau du parcours</div></div></div>
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <h3>Progression A1 → C2</h3>
        <CefrLadder map={store.lessons} />
        <p className="muted" style={{ margin: '10px 0 0', fontSize: '0.9rem', fontWeight: 700 }}>
          {s.cefr.done} leçons terminées sur {s.cefr.total} · {s.cefr.overall} % du parcours complet
          {store.placement && !store.placement.skipped ? ` · test de niveau : ${store.placement.level} (${new Date(store.placement.ts).toLocaleDateString('fr-CH')})` : ''}
        </p>
        <div className="ex-actions">
          <a className="btn blue small" href="#/niveau">{store.placement && !store.placement.skipped ? 'Refaire le test de niveau' : 'Faire le test de niveau'}</a>
        </div>
      </div>

      {!auth ? (
        <div className="card" style={{ marginTop: 14 }}>
          <h2>Créer un compte</h2>
          <p className="muted">Avec un compte : progression sauvegardée en ligne, sur tous tes appareils, et classement avec les autres élèves.</p>
          {up ? <AuthForms initial="register" onDone={() => go('/')} /> : <div className="info-box">Comptes indisponibles sur ce serveur.</div>}
        </div>
      ) : (
        <>
          <div className="card" style={{ marginTop: 14 }}>
            <h2>Avatar</h2>
            <div className="row" style={{ gap: 6 }}>
              {AVATARS.map((a) => (
                <button key={a} className={`chip ${auth.user.avatar === a ? 'on' : ''}`} style={{ fontSize: '1.4rem', padding: '4px 8px' }} onClick={() => run(() => updateMe({ avatar: a }), 'Avatar mis à jour.')}>
                  {a}
                </button>
              ))}
            </div>
          </div>
          <div className="card">
            <h2>Profil</h2>
            <div className="form-grid">
              <label className="field">Nom affiché<input type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></label>
              <label className="field">E-mail {auth.user.email ? (auth.user.emailVerified === false ? <span className="badge bad">non vérifié</span> : <span className="badge ok">vérifié</span>) : null}
                <input type="email" value={email ?? ''} onChange={(e) => setEmail(e.target.value)} />
                <span className="hint">Si tu changes d’adresse, un code de vérification y sera envoyé.</span>
              </label>
            </div>
            <div className="ex-actions">
              <button className="btn primary" onClick={() => run(() => updateMe({ displayName: name, email: email ?? '' }), 'Profil enregistré.')}>Enregistrer</button>
            </div>
          </div>
          <div className="card">
            <h2>Mot de passe</h2>
            <div className="form-grid">
              <label className="field">Actuel<input type="password" value={pw.old} onChange={(e) => setPw({ ...pw, old: e.target.value })} autoComplete="current-password" /></label>
              <label className="field">Nouveau (8+)<input type="password" value={pw.new} onChange={(e) => setPw({ ...pw, new: e.target.value })} autoComplete="new-password" /></label>
            </div>
            <div className="ex-actions">
              <button className="btn" disabled={!pw.old || pw.new.length < 8} onClick={() => run(async () => { await updateMe({ oldPassword: pw.old, newPassword: pw.new }); setPw({ old: '', new: '' }); }, 'Mot de passe modifié.')}>Changer</button>
            </div>
          </div>
          <div className="card">
            <h2>Synchronisation</h2>
            <p className="muted">
              État : {sync === 'syncing' ? 'synchronisation…' : sync === 'offline' ? 'hors ligne (sera envoyé plus tard)' : sync === 'error' ? 'erreur' : 'à jour'}
            </p>
            <div className="row">
              <button className="btn" onClick={() => run(push, 'Progression envoyée.')}>Synchroniser maintenant</button>
              {auth.user.role === 'admin' && <a className="btn blue" href="#/admin">Espace admin</a>}
              <button className="btn danger" onClick={() => run(async () => { await push(); await logout(); go('/'); }, 'Déconnecté.')}>Se déconnecter</button>
            </div>
          </div>
          <div className="card">
            <h2>Supprimer mon compte</h2>
            <p className="muted">Supprime le compte et la progression en ligne. Les données de cet appareil restent jusqu’à « Effacer ma progression » dans Réglages.</p>
            <button
              className="btn danger"
              onClick={() => {
                const p = prompt('Pour confirmer, tape ton mot de passe :');
                if (p) run(async () => { await api('me', { method: 'DELETE', body: { password: p } }); await logout(); go('/'); }, 'Compte supprimé.');
              }}
            >
              Supprimer le compte
            </button>
          </div>
        </>
      )}
      {msg && <div className="info-box" style={{ marginTop: 14 }}>{msg}</div>}
      <div className="row" style={{ marginTop: 14 }}>
        <a className="btn" href="#/reglages">⚙ Réglages</a>
        <a className="btn" href="#/progres">📈 Statistiques</a>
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
            await logNotif({ id: `overtaken-${isoWeekId()}-${r.me.rank}`, icon: '⚔️', title: 'Tu as été dépassé·e !', body: `${above ? above.name : 'Quelqu’un'} est passé devant toi. Tu es ${r.me.rank}e cette semaine.`, href: '#/ligue', ts: Date.now() });
          }
          await setKv(key, r.me.rank);
        }
      } catch (e: any) {
        if (alive) setErr(e?.message ?? 'Erreur');
      }
    })();
    return () => {
      alive = false;
    };
  }, [auth?.user.id, scope]);

  if (!auth)
    return (
      <div>
        <div className="league-head"><div className="trophy">🏆</div><h1>Ligue</h1></div>
        <div className="card raised">
          <p style={{ fontWeight: 700 }}>Crée un compte pour comparer ton XP avec les autres élèves chaque semaine.</p>
          <a className="btn primary" href="#/profil">Créer un compte</a>
        </div>
      </div>
    );
  return (
    <div>
      <div className="league-head">
        <div className="trophy">{scope === 'week' ? '🏆' : '👑'}</div>
        <h1 style={{ marginBottom: 4 }}>{scope === 'week' ? 'Ligue de la semaine' : 'Classement général'}</h1>
        <p className="muted" style={{ fontWeight: 700 }}>
          {scope === 'week' ? 'Le classement repart à zéro chaque lundi. Gagne de l’XP en faisant des leçons, des jeux et des révisions.' : 'XP total depuis l’inscription.'}
        </p>
      </div>
      <div className="tabs">
        <button className={scope === 'week' ? 'on' : ''} onClick={() => setScope('week')}>Semaine</button>
        <button className={scope === 'all' ? 'on' : ''} onClick={() => setScope('all')}>Général</button>
      </div>
      {err && <div className="error-box">{err}</div>}
      {!data ? (
        <div className="empty">Chargement…</div>
      ) : (
        <div className="card">
          {data.items.map((it) => (
            <div key={it.id}>
              <div className={`rank-row ${it.id === auth.user.id ? 'me' : ''}`}>
                <span className={`rk ${it.rank <= 3 ? `top${it.rank}` : ''}`}>{it.rank <= 3 ? ['🥇', '🥈', '🥉'][it.rank - 1] : it.rank}</span>
                <span className="avatar">{it.avatar || '🙂'}</span>
                <span className="nm">
                  {it.name}
                  <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 700 }}>{it.cefr} · 🔥 {it.streak}</div>
                </span>
                <span className="xp">{it.id === auth.user.id ? (scope === 'week' ? s.xpWeek : s.xpTotal) : it.xp} XP</span>
              </div>
              {scope === 'week' && it.rank === 3 && data.items.length > 3 && <div className="zone up">▲ Podium de la semaine ▲</div>}
            </div>
          ))}
          {data.me && data.me.rank > data.items.length && (
            <div className="rank-row me" style={{ marginTop: 8 }}>
              <span className="rk">{data.me.rank}</span>
              <span className="avatar">{data.me.avatar}</span>
              <span className="nm">{data.me.name}</span>
              <span className="xp">{data.me.xp} XP</span>
            </div>
          )}
          <p className="muted" style={{ textAlign: 'center', margin: '10px 0 0', fontSize: '0.85rem', fontWeight: 700 }}>{data.total} participant{data.total > 1 ? 's' : ''}</p>
        </div>
      )}
    </div>
  );
}
