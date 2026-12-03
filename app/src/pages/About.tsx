import { useState } from 'react';
import { ALL_GRAMMAR_EXERCISES, ALL_LESSONS, BUILTIN_CARDS, CURRICULUM, PRONUNCIATION, SCENARIOS, TOPICS } from '../lib/content';
import { GAMES } from './Games';

const FEATURES = [
  { icon: '🗺️', title: 'Un parcours guidé', text: 'Des leçons courtes sur un chemin de A1 à C2 : chaque leçon réussie débloque la suivante, avec un contrôle à la fin de chaque niveau.', color: '#58cc6a' },
  { icon: '📘', title: 'La grammaire, vraiment', text: 'Des fiches claires en français avec tableaux et exemples, puis des exercices variés corrigés immédiatement : la correction rappelle la règle.', color: '#3fb6f0' },
  { icon: '🗂️', title: 'Du vocabulaire qui reste', text: 'Des cartes en répétition espacée (comme Anki) avec article, pluriel, formes des verbes et exemple. Tu peux ajouter les mots de tes lectures.', color: '#ffb020' },
  { icon: '🎙️', title: 'L’oral et l’accent', text: 'Écoute le modèle, répète : l’app te dit quels mots elle a compris. Puis réponds à voix haute à des questions de discussion.', color: '#c27cff' },
  { icon: '🔁', title: 'Tes erreurs reviennent', text: 'Chaque erreur va dans un carnet et revient quelques jours plus tard, jusqu’à ce que tu la réussisses plusieurs fois.', color: '#ff5f5f' },
  { icon: '📖', title: 'Les lectures du cours', text: 'Fiches de lecture (Bahnwärter Thiel), termes d’analyse littéraire et vocabulaire soutenu de Romulus der Große.', color: '#ff9b3c' },
  { icon: '🎮', title: 'Des jeux', text: 'Artikel-Blitz, Memory, Konnektor-Sprint… pour automatiser les articles, les connecteurs et l’ordre des mots en s’amusant.', color: '#3fb6f0' },
  { icon: '🏆', title: 'Une ligue entre élèves', text: 'Gagne de l’XP, garde ta série de jours et compare-toi aux autres dans la ligue de la semaine.', color: '#ffc93c' },
];

const FAQ = [
  ['Pour qui est Kléos ?', 'Pour les francophones qui apprennent l’allemand, en particulier les élèves de gymnase qui veulent passer du niveau B1 au C1. Le parcours commence à A1 et va jusqu’à C2 : le test de niveau te place au bon endroit.'],
  ['Faut-il créer un compte ?', 'Non. Tu peux essayer sans compte : ta progression reste alors sur ton appareil. Avec un compte, elle est sauvegardée en ligne, synchronisée entre ton ordinateur et ton téléphone, et tu participes au classement.'],
  ['À quoi sert mon adresse e-mail ?', 'Uniquement à vérifier ton compte et à récupérer ton mot de passe si tu l’oublies. Elle n’est jamais affichée aux autres élèves.'],
  ['Quelles données sont enregistrées ?', 'Ton pseudo, ton e-mail, ta progression (réponses, scores, cartes) et ton XP. Il n’y a ni publicité ni pisteur. Tu peux supprimer ton compte à tout moment depuis ton profil.'],
  ['Ça marche sur téléphone ?', 'Oui : Kléos s’adapte à l’écran et s’installe comme une application, sur téléphone comme sur ordinateur. Une fois installée, elle fonctionne aussi hors ligne.'],
  ['Pourquoi l’oral ne marche pas chez moi ?', 'La reconnaissance vocale fonctionne dans Chrome, Edge et Safari, pas dans Firefox. Il faut aussi autoriser le micro pour le site. Sans elle, tu peux t’enregistrer et taper tes réponses.'],
];

/** Contenu de présentation, partagé entre l'écran d'accueil et la page « À propos ». */
function AboutContent({ cta }: { cta?: React.ReactNode }) {
  const [open, setOpen] = useState<number | null>(0);
  const numbers = [
    [CURRICULUM.length, 'niveaux, de A1 à C2'],
    [ALL_LESSONS.length, 'leçons dans le parcours'],
    [ALL_GRAMMAR_EXERCISES.length, 'exercices de grammaire'],
    [BUILTIN_CARDS.length, 'cartes de vocabulaire'],
    [PRONUNCIATION.length + SCENARIOS.length, 'activités orales'],
    [GAMES.length, 'jeux'],
  ];
  return (
    <div className="about">
      {/* ---------- En-tête ---------- */}
      <section className="hero">
        <div className="hero-text">
          <h1>L’allemand de A1 à C2, une leçon à la fois.</h1>
          <p className="lead">
            Kléos est une application pour progresser en allemand comme dans un jeu : un parcours guidé, de la grammaire expliquée en français, du vocabulaire
            qui reste, de l’oral et des lectures du cours. Quelques minutes par jour suffisent.
          </p>
          {cta}
        </div>
        <div className="hero-art" aria-hidden="true">
          {CURRICULUM.map((s, i) => (
            <div key={s.id} className="hero-node" style={{ background: s.color, transform: `translateX(${[0, 46, 70, 46, 0, -46][i]}px)`, boxShadow: `0 6px 0 rgba(0,0,0,.35)` }}>
              {s.id}
            </div>
          ))}
        </div>
      </section>

      {/* ---------- Chiffres ---------- */}
      <section className="numbers">
        {numbers.map(([n, l]) => (
          <div key={l as string} className="number">
            <div className="v">{n}</div>
            <div className="l">{l}</div>
          </div>
        ))}
      </section>

      {/* ---------- Comment ça marche ---------- */}
      <section className="about-section">
        <h2>Comment ça marche</h2>
        <div className="steps">
          <div className="step"><span className="n">1</span><h3>Test de niveau</h3><p>Une dizaine de questions adaptatives mesurent ton niveau et ouvrent le parcours au bon endroit.</p></div>
          <div className="step"><span className="n">2</span><h3>Une leçon par jour</h3><p>Des leçons de 3 à 5 minutes : grammaire, vocabulaire, oral ou jeu. Les questions ratées reviennent à la fin.</p></div>
          <div className="step"><span className="n">3</span><h3>Révisions automatiques</h3><p>Les cartes et les erreurs reviennent au bon moment. Un test chaque semaine mesure ta progression.</p></div>
        </div>
      </section>

      {/* ---------- Fonctionnalités ---------- */}
      <section className="about-section">
        <h2>Tout ce qu’il faut pour progresser</h2>
        <div className="grid grid-2">
          {FEATURES.map((f) => (
            <div key={f.title} className="card feature" style={{ borderColor: f.color }}>
              <div className="row" style={{ gap: 12, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                <span style={{ fontSize: '2rem' }}>{f.icon}</span>
                <div>
                  <h3 style={{ color: f.color, margin: '0 0 4px' }}>{f.title}</h3>
                  <p className="muted" style={{ margin: 0, fontWeight: 600 }}>{f.text}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- Le projet ---------- */}
      <section className="about-section card raised">
        <h2>Le projet</h2>
        <p>
          Kléos est né d’un besoin concret : un élève de gymnase francophone en Suisse, au niveau B1–B2, qui voulait viser le C1. Les points travaillés en priorité
          viennent de vraies évaluations : <strong>catégories de connecteurs</strong>, <strong>HS-HS / HS-NS</strong>, transformation <strong>Nomengruppe ↔ Nebensatz</strong>,{' '}
          <strong>ordre des mots</strong>, <strong>déclinaison des adjectifs</strong>, <strong>vocabulaire d’analyse littéraire</strong>.
        </p>
        <p>
          Le nom vient du grec ancien <em>κλέος</em> (kléos), « la renommée » : celle qu’on gagne par ses efforts. Les explications sont en français, les exercices en
          allemand ; l’orthographe suisse (<em>ss</em> au lieu de <em>ß</em>) est acceptée partout.
        </p>
        <p className="muted" style={{ margin: 0 }}>
          {TOPICS.length} fiches de grammaire, rédigées dans des fichiers simples : le contenu s’enrichit au fil des lectures et des évaluations.
        </p>
      </section>

      {/* ---------- FAQ ---------- */}
      <section className="about-section">
        <h2>Questions fréquentes</h2>
        <div className="card">
          {FAQ.map(([q, a], i) => (
            <div key={q} className="faq">
              <button className="faq-q" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                <span>{q}</span>
                <span>{open === i ? '−' : '+'}</span>
              </button>
              {open === i && <p className="faq-a">{a}</p>}
            </div>
          ))}
        </div>
      </section>

      {cta && <section className="about-section final-cta">{cta}</section>}
    </div>
  );
}

/** Page d'accueil publique, avant la connexion. */
export function Landing({ onStart, onGuest }: { onStart: (mode: 'login' | 'register') => void; onGuest: () => void }) {
  const cta = (
    <div className="cta">
      <button className="btn primary lg" onClick={() => onStart('register')}>Commencer</button>
      <button className="btn lg" onClick={() => onStart('login')}>J’ai déjà un compte</button>
      <button className="btn ghost" onClick={onGuest}>Essayer sans compte</button>
    </div>
  );
  return (
    <div className="landing">
      <header className="landing-top">
        <span className="brand" style={{ padding: 0, fontSize: '1.4rem' }}><img src="./icon.svg" alt="" /> kléos</span>
        <button className="btn small" onClick={() => onStart('login')}>Se connecter</button>
      </header>
      <AboutContent cta={cta} />
      <footer className="landing-foot muted">Kléos · un projet d’élève pour apprendre l’allemand · sans publicité</footer>
    </div>
  );
}

/** Même présentation, accessible depuis l'app. */
export function AboutPage() {
  return (
    <div>
      <AboutContent cta={<div className="cta"><a className="btn primary lg" href="#/">Continuer mon parcours</a></div>} />
    </div>
  );
}
