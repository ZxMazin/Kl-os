import { go, useRoute, useStore, useStudyTimer } from './lib/hooks';
import { Home } from './pages/Home';
import { DrillRun, GrammarIndex, GrammarPractice, NotFound, TopicPage } from './pages/Grammar';
import { MyWords, VocabIndex, VocabPractice, VocabReview, VocabSet } from './pages/Vocab';
import { ErrorReview, ErrorsPage } from './pages/Errors';
import { TestPage } from './pages/Test';
import { ProgressPage } from './pages/Progress';
import { SettingsPage } from './pages/Settings';
import type { Level } from './lib/types';

const NAV = [
  { path: '', label: 'Accueil', ico: '⌂' },
  { path: 'grammaire', label: 'Grammaire', ico: '§' },
  { path: 'vocabulaire', label: 'Vocabulaire', ico: 'Aa' },
  { path: 'erreurs', label: 'Erreurs', ico: '↻' },
  { path: 'progres', label: 'Progrès', ico: '↗' },
];

export default function App() {
  const r = useRoute();
  const store = useStore();
  useStudyTimer();
  const section = r[0] === 'drill' ? 'grammaire' : r[0] === 'test' ? 'progres' : (r[0] ?? '');

  let page;
  switch (r[0]) {
    case undefined:
      page = <Home store={store} />;
      break;
    case 'grammaire':
      page = r[2] ? (
        <GrammarPractice id={r[1]} level={r[2] as Level} />
      ) : r[1] ? (
        <TopicPage id={r[1]} store={store} />
      ) : (
        <GrammarIndex store={store} />
      );
      break;
    case 'drill':
      page = store.loaded ? <DrillRun id={r[1]} seconds={store.settings.drillSeconds} /> : null;
      break;
    case 'vocabulaire':
      if (r[1] === 'revision') page = <VocabReview key={r[2]} filter={r[2]} store={store} />;
      else if (r[1] === 'exercices') page = <VocabPractice key={r[2]} filter={r[2]} store={store} />;
      else if (r[1] === 'serie') page = <VocabSet key={r[2]} id={r[2]} />;
      else if (r[1] === 'mots') page = <MyWords store={store} />;
      else page = <VocabIndex store={store} />;
      break;
    case 'erreurs':
      page = r[1] === 'revision' ? <ErrorReview key={r[2] ?? 'due'} store={store} all={r[2] === 'tout'} /> : <ErrorsPage store={store} />;
      break;
    case 'test':
      page = <TestPage store={store} />;
      break;
    case 'progres':
      page = <ProgressPage store={store} />;
      break;
    case 'reglages':
      page = <SettingsPage store={store} />;
      break;
    default:
      page = <NotFound />;
  }

  return (
    <div className="app">
      <nav className="sidebar" aria-label="Navigation principale">
        <a className="brand" href="#/">
          <img src="./icon.svg" alt="" /> Kléos
        </a>
        {NAV.map((n) => (
          <a key={n.path} href={`#/${n.path}`} className={`nav-link ${section === n.path ? 'active' : ''}`}>
            <span className="ico">{n.ico}</span>
            {n.label}
          </a>
        ))}
        <a href="#/test" className={`nav-link ${r[0] === 'test' ? 'active' : ''}`}>
          <span className="ico">✎</span>Test de la semaine
        </a>
        <div className="nav-spacer" />
        <a href="#/reglages" className={`nav-link ${section === 'reglages' ? 'active' : ''}`}>
          <span className="ico">⚙</span>Réglages
        </a>
      </nav>
      <main className="main">
        <div className="row between hide-desktop" style={{ marginBottom: 8 }}>
          <a className="brand" href="#/" style={{ padding: 0, fontSize: '1.15rem' }}>
            <img src="./icon.svg" alt="" style={{ width: 26, height: 26 }} /> Kléos
          </a>
          <button className="btn small ghost" onClick={() => go('/reglages')} aria-label="Réglages">⚙</button>
        </div>
        {page}
      </main>
      <nav className="tabbar" aria-label="Navigation">
        {NAV.map((n) => (
          <a key={n.path} href={`#/${n.path}`} className={section === n.path ? 'active' : ''}>
            <span className="ico">{n.ico}</span>
            {n.label}
          </a>
        ))}
      </nav>
    </div>
  );
}
