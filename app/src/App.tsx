import { useEffect, useState } from 'react';
import { useRoute, useStore, useStudyTimer, type Store } from './lib/hooks';
import { refreshMe, useAuth } from './lib/auth';
import { api } from './lib/api';
import { pull, push, startSync } from './lib/sync';
import { setSfx } from './lib/sfx';
import { logNotif, maybeRemind, syncReminderConfig } from './lib/notify';
import { getKv, setKv } from './lib/db';
import { DrillRun, GrammarIndex, GrammarPractice, NotFound, TopicPage } from './pages/Grammar';
import { MyWords, VocabIndex, VocabPractice, VocabReview, VocabSet } from './pages/Vocab';
import { ErrorReview, ErrorsPage } from './pages/Errors';
import { TestPage } from './pages/Test';
import { ProgressPage } from './pages/Progress';
import { SettingsPage } from './pages/Settings';
import { Learn } from './pages/Learn';
import { JumpTest, LessonRunner } from './pages/Lesson';
import { PracticePage } from './pages/Practice';
import { GamePage, GamesIndex } from './pages/Games';
import { OralIndex, OralPage } from './pages/Oral';
import { BookPage, BooksIndex } from './pages/Book';
import { LeaguePage, ProfilePage, VerifyEmail, Welcome } from './pages/Account';
import { AboutPage, Landing } from './pages/About';
import { AdminPage } from './pages/Admin';
import { PlacementOffer, PlacementTest } from './pages/Placement';
import { applyPlacement } from './lib/lessons';
import { CURRICULUM } from './lib/content';
const CURRICULUM_FIRST = () => CURRICULUM[0]?.id ?? 'A1';
import { CefrLadder, DailyCard, StatPills, TodayLinks, useSummary } from './components/Widgets';
import { NotifPanel, useNotifs } from './components/Notifications';
import { Session } from './components/Session';
import { bookQuizItems } from './lib/lessons';
import type { Level } from './lib/types';
import { lang, t, tEn } from './lib/i18n';
import { Icon, Avatar } from './components/Icon';
import { Hub } from './pages/Hub';
import { SubmissionPage, WritingIndex, WritingPage } from './pages/Write';
import { ChatIndex, ChatPage, ChatReview } from './pages/Chat';
import { levelName, subject, subjectChosen } from './lib/subject';

// Navigation selon la langue : l'oral et les jeux n'existent (pour l'instant) qu'en allemand.
const SUBJ = subject();
const NAV = [
  { path: '', label: t('Apprendre', 'Lernen'), ico: 'home', tab: true },
  { path: 'pratique', label: t('Pratique', 'Üben'), ico: 'practice', tab: true },
  { path: 'ecrire', label: t('Écrire', 'Schreiben'), ico: 'feather', tab: !SUBJ.oral },
  ...(SUBJ.oral ? [{ path: 'oral', label: t('Oral', 'Sprechen'), ico: 'mic', tab: true }] : []),
  ...(SUBJ.games ? [{ path: 'jeux', label: t('Jeux', 'Spiele'), ico: 'games', tab: true }] : []),
  { path: 'lectures', label: SUBJ.id === 'de' ? t('Lectures', 'Lektüre') : tEn('Œuvres', 'Books'), ico: 'book', tab: !SUBJ.games },
  { path: 'ligue', label: t('Ligue', 'Liga'), ico: 'trophy', tab: true },
  { path: 'profil', label: t('Profil', 'Profil', 'Profile'), ico: 'user', tab: false },
];

/** Section active de la navigation pour une route. */
function sectionOf(r: string[]): string {
  const a = r[0] ?? '';
  if (['grammaire', 'vocabulaire', 'erreurs', 'test', 'drill'].includes(a)) return 'pratique';
  if (a === 'oral' && !SUBJ.oral) return 'pratique';
  if (a === 'progres') return 'profil';
  return a;
}

export default function App() {
  const r = useRoute();
  const store = useStore();
  const auth = useAuth();
  // page de présentation → connexion / inscription
  const [gate, setGate] = useState<'landing' | 'login' | 'register'>('landing');
  const [bell, setBell] = useState(false);
  const sum = useSummary(store);
  const notifs = useNotifs(store);
  useStudyTimer();

  // Synchronisation du compte
  useEffect(() => {
    startSync();
    refreshMe();
    // retour du lien de vérification reçu par e-mail
    const m = /verifie=(\d)/.exec(window.location.hash);
    if (m) {
      history.replaceState(null, '', window.location.pathname + '#/');
      logNotif({ id: `verify-${Date.now()}`, icon: m[1] === '1' ? 'check' : 'warning', title: m[1] === '1' ? t('Adresse e-mail vérifiée', 'E-Mail-Adresse bestätigt') : t('Lien de vérification expiré', 'Bestätigungslink abgelaufen'), body: m[1] === '1' ? t('Ton compte est activé. Bon apprentissage !', 'Dein Konto ist aktiviert. Viel Erfolg beim Lernen!') : t('Connecte-toi et demande un nouveau code.', 'Melde dich an und fordere einen neuen Code an.'), href: '#/', ts: Date.now() });
    }
  }, []);
  // progression du compte récupérée ? (évite de proposer le test à un élève qui a déjà un parcours)
  const [pulled, setPulled] = useState(false);
  useEffect(() => {
    if (!auth) return;
    setPulled(false);
    pull()
      .then(() => push())
      .catch(() => undefined)
      .finally(() => setPulled(true));
  }, [auth?.user.id]);

  // Français (langue maternelle) : pas de test de départ, le parcours commence au premier palier
  useEffect(() => {
    if (store.loaded && pulled && !store.placement && !subject().placement)
      applyPlacement({ level: CURRICULUM_FIRST(), ts: Date.now(), skipped: true });
  }, [store.loaded, pulled, store.placement]);

  // Réglages : sons, rappels
  useEffect(() => setSfx(store.settings.sfx), [store.settings.sfx]);
  // iPhone (app installée) : après le clavier ou un sélecteur, la barre d'onglets fixée en bas
  // restait coincée au milieu de l'écran. On la cache pendant la saisie et on force iOS à se recaler ensuite.
  useEffect(() => {
    const root = document.documentElement;
    const isField = (el: EventTarget | null) => el instanceof HTMLElement && el.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]), select, textarea');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const recalc = () => {
      root.classList.remove('kb-open');
      // un défilement nul suffit à faire recalculer la position des éléments fixes
      window.scrollTo(window.scrollX, window.scrollY);
      window.dispatchEvent(new Event('resize'));
    };
    const onIn = (e: FocusEvent) => {
      if (!isField(e.target)) return;
      clearTimeout(timer);
      root.classList.add('kb-open');
    };
    const onOut = (e: FocusEvent) => {
      if (!isField(e.target)) return;
      clearTimeout(timer);
      // le focus passe peut-être à un autre champ : on attend un instant
      timer = setTimeout(() => {
        if (!isField(document.activeElement)) recalc();
      }, 150);
    };
    const vv = window.visualViewport;
    const onVv = () => {
      if (!vv) return;
      // clavier refermé alors qu'un champ garde le focus (iOS « Terminé ») : on recale aussi
      if (vv.height > window.innerHeight - 80 && !isField(document.activeElement)) root.classList.remove('kb-open');
    };
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    vv?.addEventListener('resize', onVv);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
      vv?.removeEventListener('resize', onVv);
    };
  }, []);
  useEffect(() => {
    if (store.loaded) syncReminderConfig(store.settings);
  }, [store.loaded, store.settings]);
  useEffect(() => {
    if (!store.loaded) return;
    const check = () => maybeRemind(store.settings, sum.goalMet, sum.streak);
    check();
    const t = setInterval(check, 60_000);
    return () => clearInterval(t);
  }, [store.loaded, store.settings, sum.goalMet, sum.streak]);

  // Annonces de l'administration → notifications
  useEffect(() => {
    if (!auth) return;
    const poll = async () => {
      try {
        const since = (await getKv<number>('annSince')) ?? 0;
        const res = await api<{ items: { id: number; title: string; body: string; createdAt: number }[] }>('announcements', { query: { since: String(since) } });
        for (const a of res.items.reverse())
          await logNotif({ id: `ann-${a.id}`, icon: 'megaphone', title: a.title, body: a.body, href: '#/', ts: a.createdAt }, since > 0);
        if (res.items.length) await setKv('annSince', Math.max(...res.items.map((a) => a.createdAt)));
      } catch {
        /* hors ligne */
      }
    };
    poll();
    const t = setInterval(poll, 5 * 60_000);
    return () => clearInterval(t);
  }, [auth?.user.id]);

  // Connexion obligatoire : page de présentation, puis connexion / inscription
  if (!auth)
    return gate === 'landing' ? (
      <Landing
        onStart={(m) => {
          setGate(m);
          window.scrollTo(0, 0);
        }}
      />
    ) : (
      <Welcome key={gate} initial={gate} onBack={() => setGate('landing')} />
    );
  // les administrateurs ne sont pas bloqués (pour pouvoir réparer l'envoi d'e-mails depuis l'admin)
  if (auth.user.emailVerified === false && auth.user.role !== 'admin') return <VerifyEmail />;
  // Nouveau profil : on propose d'abord le test de niveau
  // Première visite : choisir la langue ; ensuite la page des langues reste accessible
  if (!subjectChosen() || r[0] === 'langues')
    return (
      <div className="hub-wrap">
        {subjectChosen() && <a className="back" href="#/" style={{ display: 'inline-block', margin: '16px 16px 0' }}>← {subject().name}</a>}
        <Hub />
      </div>
    );
  // Nouveau profil : test de départ (sauf en français, langue maternelle)
  if (store.loaded && pulled && !store.placement && subject().placement && r[0] !== 'niveau' && Object.keys(store.lessons).length === 0 && store.answers.length === 0)
    return <PlacementOffer onSkip={() => applyPlacement({ level: 'A1', ts: Date.now(), skipped: true })} />;

  const section = sectionOf(r);
  const isAdmin = auth?.user.role === 'admin';
  const page = renderPage(r, store);

  return (
    <div className="app">
      <nav className="sidebar" aria-label={t('Navigation principale', 'Hauptnavigation')}>
        <a className="brand" href="#/">
          <img src="./icon.svg" alt="" /> kléos
        </a>
        <a className="subject-chip" href="#/langues" title={t('Changer de langue', 'Sprache wechseln')} style={{ margin: '0 0 12px 8px', alignSelf: 'flex-start' }}>
          <Icon name="globe" size={16} /> {lang() === 'en' ? SUBJ.native : SUBJ.name}
        </a>
        {NAV.map((n) => (
          <a key={n.path} href={`#/${n.path}`} className={`nav-link ${section === n.path ? 'active' : ''}`}>
            <span className="ico"><Icon name={n.ico} /></span>
            {n.label}
          </a>
        ))}
        {isAdmin && (
          <a href="#/admin" className={`nav-link ${r[0] === 'admin' ? 'active' : ''}`}>
            <span className="ico"><Icon name="shield" /></span>Admin
          </a>
        )}
        <div className="nav-spacer" />
        <a href="#/a-propos" className={`nav-link ${r[0] === 'a-propos' ? 'active' : ''}`}>
          <span className="ico"><Icon name="info" /></span>{t('À propos', 'Über Kléos')}
        </a>
        <a href="#/reglages" className={`nav-link ${r[0] === 'reglages' ? 'active' : ''}`}>
          <span className="ico"><Icon name="settings" /></span>{t('Réglages', 'Einstellungen')}
        </a>
      </nav>

      <div style={{ flex: 1, minWidth: 0 }}>
        <header className="topbar">
          <a className="subject-chip" href="#/langues" title={t('Changer de langue', 'Sprache wechseln')}><Icon name="globe" size={15} /> {lang() === 'en' ? SUBJ.native : SUBJ.name}</a>
          <a href="#/profil" aria-label={t('Profil', 'Profil', 'Profile')} className="avatar-link"><Avatar name={auth?.user.displayName ?? '?'} avatar={auth?.user.avatar} /></a>
          <StatPills store={store} onBell={() => setBell((b) => !b)} unread={notifs.unread} />
        </header>
        <main className="main">{page}</main>
      </div>

      <aside className="rail">
        <div className="row between" style={{ marginBottom: 14 }}>
          <StatPills store={store} onBell={() => setBell((b) => !b)} unread={notifs.unread} />
          <a href="#/profil" aria-label={t('Profil', 'Profil', 'Profile')} className="avatar-link"><Avatar name={auth?.user.displayName ?? '?'} avatar={auth?.user.avatar} /></a>
        </div>
        <RailCards store={store} />
      </aside>

      {bell && <NotifPanel store={store} onClose={() => setBell(false)} />}

      <nav className="tabbar" aria-label="Navigation">
        {NAV.filter((n) => n.tab).map((n) => (
          <a key={n.path} href={`#/${n.path}`} className={section === n.path ? 'active' : ''}>
            <span className="ico"><Icon name={n.ico} /></span>
            {n.label}
          </a>
        ))}
      </nav>
    </div>
  );
}

function RailCards({ store }: { store: Store }) {
  const auth = useAuth();
  const s = useSummary(store);
  return (
    <>
      <div className="card">
        <div className="row between" style={{ marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>{subject().levelNames ? levelName(s.cefr.level) : `${t('Niveau', 'Niveau', 'Level')} ${s.cefr.level}`}</h3>
          <span className="badge lvl">{s.cefr.pct} %</span>
        </div>
        <CefrLadder map={store.lessons} />
      </div>
      <DailyCard store={store} />
      <TodayLinks store={store} />
      {!auth && (
        <div className="card">
          <h3>{t('Crée ton profil', 'Erstelle dein Profil')}</h3>
          <p className="muted" style={{ fontWeight: 700, fontSize: '0.9rem' }}>{t('Sauvegarde en ligne, plusieurs appareils et classement avec tes amis.', 'Online-Speicherung, mehrere Geräte und Rangliste mit deinen Freunden.')}</p>
          <a className="btn primary block" href="#/profil">{t('Créer un compte', 'Konto erstellen')}</a>
        </div>
      )}
    </>
  );
}

function renderPage(r: string[], store: Store) {
  switch (r[0]) {
    case undefined:
      return <Learn store={store} />;
    case 'lecon':
      return <LessonRunner key={r[1]} id={r[1]} store={store} />;
    case 'a-propos':
      return <AboutPage />;
    case 'niveau':
      return <PlacementTest store={store} />;
    case 'saut':
      return <JumpTest key={r[1]} level={r[1] as Level} store={store} />;
    case 'pratique':
      return <PracticePage store={store} />;
    case 'grammaire':
      return r[2] ? <GrammarPractice key={r[1] + r[2]} id={r[1]} level={r[2] as Level} /> : r[1] ? <TopicPage id={r[1]} store={store} /> : <GrammarIndex store={store} />;
    case 'drill':
      return store.loaded ? <DrillRun key={r[1]} id={r[1]} seconds={store.settings.drillSeconds} /> : null;
    case 'vocabulaire':
      if (r[1] === 'revision') return <VocabReview key={r[2]} filter={r[2]} store={store} />;
      if (r[1] === 'exercices') return <VocabPractice key={r[2]} filter={r[2]} store={store} />;
      if (r[1] === 'serie') return <VocabSet key={r[2]} id={r[2]} />;
      if (r[1] === 'mots') return <MyWords store={store} />;
      return <VocabIndex store={store} />;
    case 'erreurs':
      return r[1] === 'revision' ? <ErrorReview key={r[2] ?? 'due'} store={store} all={r[2] === 'tout'} /> : <ErrorsPage store={store} />;
    case 'test':
      return <TestPage store={store} />;
    case 'progres':
      return <ProgressPage store={store} />;
    case 'reglages':
      return <SettingsPage store={store} />;
    case 'oral':
      return r[2] ? <OralPage key={r[2]} kind={r[1] as 'p' | 'd'} id={r[2]} /> : <OralIndex />;
    case 'jeux':
      return r[1] ? <GamePage key={r[1]} id={r[1]} store={store} /> : <GamesIndex />;
    case 'lectures':
      if (r[1] && r[2] === 'quiz')
        return (
          <div>
            <a className="back" href={`#/lectures/${r[1]}`}>← {t('Fiche de lecture', 'Lektüreblatt')}</a>
            <div className="page-head"><h1>Quiz</h1></div>
            <Session items={bookQuizItems(r[1])} actions={<a className="btn primary" href={`#/lectures/${r[1]}`}>{t('Retour', 'Zurück')}</a>} />
          </div>
        );
      return r[1] ? <BookPage key={r[1]} id={r[1]} /> : <BooksIndex />;
    case 'ligue':
      return <LeaguePage store={store} />;
    case 'discussion':
      if (r[1] === 'bilan' && r[2]) return <ChatReview key={r[2]} id={r[2]} />;
      return r[1] ? <ChatPage key={r[1]} id={r[1]} /> : <ChatIndex />;
    case 'ecrire':
      if (r[1] === 'texte' && r[2]) return <SubmissionPage key={r[2]} id={r[2]} />;
      return r[1] ? <WritingPage key={r[1]} id={r[1]} /> : <WritingIndex />;
    case 'profil':
      return <ProfilePage store={store} />;
    case 'admin':
      return <AdminPage />;
    default:
      return <NotFound />;
  }
}
