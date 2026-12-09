import { useState } from 'react';
import { ALL_GRAMMAR_EXERCISES, ALL_LESSONS, BUILTIN_CARDS, CURRICULUM, TOPICS } from '../lib/content';
import { lang, setLang, t } from '../lib/i18n';
import { subjectId } from '../lib/subject';
import { Icon } from '../components/Icon';

const FEATURES = [
  { icon: 'map', color: '#2f9e5f', title: t('Un parcours guidé', 'Ein geführter Lernpfad'), text: t('Des leçons courtes sur un chemin de A1 à C2 : chaque leçon réussie débloque la suivante, avec un contrôle à la fin de chaque niveau.', 'Kurze Lektionen auf einem Weg von A1 bis C2: Jede bestandene Lektion schaltet die nächste frei, mit einem Test am Ende jedes Niveaus.') },
  { icon: 'grammar', color: '#1f7fd1', title: t('La grammaire, vraiment', 'Grammatik, richtig erklärt'), text: t('Des fiches claires avec tableaux et exemples, puis des exercices variés corrigés immédiatement : la correction rappelle la règle.', 'Klare Lerneinheiten mit Tabellen und Beispielen, dann abwechslungsreiche Übungen mit sofortiger Korrektur, die an die Regel erinnert.') },
  { icon: 'cards', color: '#d4870a', title: t('Du vocabulaire qui reste', 'Wortschatz, der bleibt'), text: t('Des cartes en répétition espacée (comme Anki) avec article, pluriel, formes des verbes et exemple. Tu peux ajouter les mots de tes lectures.', 'Karteikarten mit verteilter Wiederholung (wie Anki) mit Artikel, Plural, Stammformen und Beispiel. Du kannst Wörter aus deiner Lektüre hinzufügen.') },
  { icon: 'feather', color: '#0f7b6c', title: t('Écrire et être corrigé', 'Schreiben mit Korrektur'), text: t('Dissertations, commentaires, essais et écriture créative, avec une grille de critères et, si le serveur est configuré, une correction détaillée par IA (langue, contenu, méthode).', 'Aufsätze, Interpretationen, Essays und kreatives Schreiben, mit Kriterienraster und – wenn der Server eingerichtet ist – einer ausführlichen KI-Korrektur (Sprache, Inhalt, Methode).') },
  { icon: 'mic', color: '#7a4fd0', title: t('L’oral et l’accent (allemand)', 'Sprechen und Aussprache (Deutsch)'), text: t('Écoute le modèle, répète : l’app te dit quels mots elle a compris. Puis réponds à voix haute à des questions de discussion.', 'Hör dir das Vorbild an und sprich nach: Die App zeigt dir, welche Wörter sie verstanden hat. Dann beantwortest du Diskussionsfragen laut.') },
  { icon: 'repeat', color: '#d21f3c', title: t('Tes erreurs reviennent', 'Deine Fehler kommen wieder'), text: t('Chaque erreur va dans un carnet et revient quelques jours plus tard, jusqu’à ce que tu la réussisses plusieurs fois.', 'Jeder Fehler kommt ins Fehlerheft und kehrt einige Tage später zurück, bis du ihn mehrmals richtig machst.') },
  { icon: 'book', color: '#e0680f', title: t('Les œuvres du programme', 'Die Schullektüre'), text: t('Une fiche par œuvre (Bahnwärter Thiel, 1984, Phèdre, Les Fleurs du mal…) : contexte, résumé, personnages, thèmes, citations clés, quiz et sujets d’écriture. Tu peux y coller tes propres extraits.', 'Ein Blatt pro Werk (Bahnwärter Thiel, 1984, Phèdre, Les Fleurs du mal …): Kontext, Zusammenfassung, Figuren, Themen, Schlüsselzitate, Quiz und Schreibaufgaben. Du kannst eigene Auszüge einfügen.') },
  { icon: 'games', color: '#1f7fd1', title: t('Des jeux (allemand)', 'Spiele (Deutsch)'), text: t('Artikel-Blitz, Memory, Konnektor-Sprint… pour automatiser les articles, les connecteurs et l’ordre des mots en s’amusant.', 'Artikel-Blitz, Memory, Konnektor-Sprint … um Artikel, Konnektoren und Wortstellung spielerisch zu automatisieren.') },
  { icon: 'trophy', color: '#ffc93c', title: t('Une ligue entre élèves', 'Eine Liga unter Schülern'), text: t('Gagne de l’XP, garde ta série de jours et compare-toi aux autres dans la ligue de la semaine.', 'Sammle XP, halte deine Serie und vergleiche dich in der Wochenliga mit den anderen.') },
];

const FAQ = [
  [t('Pour qui est Kléos ?', 'Für wen ist Kléos?'), t('Pour les élèves de gymnase francophones, en allemand, en anglais et en français. Chaque langue a sa couleur, son parcours et ses œuvres ; tu passes de l’une à l’autre en un clic, ta progression est suivie séparément.', 'Für französischsprachige Gymnasiastinnen und Gymnasiasten, in Deutsch, Englisch und Französisch. Jedes Fach hat seine Farbe, seinen Lernpfad und seine Werke; du wechselst mit einem Klick, der Fortschritt wird getrennt gespeichert.')],
  [t('Pourquoi faut-il un compte ?', 'Warum braucht man ein Konto?'), t('Ton compte sauvegarde ta progression en ligne, la synchronise entre ton ordinateur et ton téléphone, et te fait participer au classement de ta classe. Si ta classe a un code d’invitation, demande-le à ton enseignant·e ou à l’administrateur du site.', 'Dein Konto speichert deinen Fortschritt online, synchronisiert ihn zwischen Computer und Handy und lässt dich an der Rangliste deiner Klasse teilnehmen. Wenn deine Klasse einen Einladungscode hat, frag deine Lehrperson oder den Administrator der Seite.')],
  [t('À quoi sert mon adresse e-mail ?', 'Wofür ist meine E-Mail-Adresse?'), t('Uniquement à vérifier ton compte et à récupérer ton mot de passe si tu l’oublies. Elle n’est jamais affichée aux autres élèves.', 'Nur, um dein Konto zu bestätigen und dein Passwort wiederherzustellen, falls du es vergisst. Sie wird den anderen Schülern nie angezeigt.')],
  [t('Quelles données sont enregistrées ?', 'Welche Daten werden gespeichert?'), t('Ton pseudo, ton e-mail, ta progression (réponses, scores, cartes) et ton XP. Il n’y a ni publicité ni pisteur. Tu peux supprimer ton compte à tout moment depuis ton profil.', 'Dein Benutzername, deine E-Mail, dein Fortschritt (Antworten, Ergebnisse, Karten) und deine XP. Es gibt weder Werbung noch Tracker. Du kannst dein Konto jederzeit in deinem Profil löschen.')],
  [t('Ça marche sur téléphone ?', 'Funktioniert es auf dem Handy?'), t('Oui : Kléos s’adapte à l’écran et s’installe comme une application, sur téléphone comme sur ordinateur. Une fois installée, elle fonctionne aussi hors ligne.', 'Ja: Kléos passt sich dem Bildschirm an und lässt sich wie eine App installieren, auf dem Handy wie auf dem Computer. Einmal installiert, funktioniert sie auch offline.')],
  [t('Pourquoi l’oral ne marche pas chez moi ?', 'Warum funktioniert das Sprechen bei mir nicht?'), t('La reconnaissance vocale fonctionne dans Chrome, Edge et Safari, pas dans Firefox. Il faut aussi autoriser le micro pour le site. Sans elle, tu peux t’enregistrer et taper tes réponses.', 'Die Spracherkennung funktioniert in Chrome, Edge und Safari, nicht in Firefox. Außerdem musst du das Mikrofon für die Seite erlauben. Ohne sie kannst du dich aufnehmen und deine Antworten tippen.')],
];

/** Contenu de présentation, partagé entre l'écran d'accueil et la page « À propos ». */
function AboutContent({ cta }: { cta?: React.ReactNode }) {
  const [open, setOpen] = useState<number | null>(0);
  const numbers = [
    [3, t('langues : allemand, anglais, français', 'Fächer: Deutsch, Englisch, Französisch')],
    [CURRICULUM.length, t('niveaux dans le parcours', 'Niveaus im Lernpfad')],
    [ALL_LESSONS.length, t('leçons dans le parcours', 'Lektionen im Lernpfad')],
    [ALL_GRAMMAR_EXERCISES.length, t('exercices de grammaire', 'Grammatikübungen')],
    [BUILTIN_CARDS.length, t('cartes de vocabulaire', 'Wortschatzkarten')],
  ];
  return (
    <div className="about">
      <section className="hero">
        <div className="hero-text">
          <h1>{t('Allemand, anglais, français : une leçon à la fois.', 'Deutsch, Englisch, Französisch: eine Lektion nach der anderen.')}</h1>
          <p className="lead">
            {t(
              'Kléos t’aide à progresser au gymnase en allemand, en anglais et en français, comme dans un jeu : un parcours guidé, des fiches claires, des exercices corrigés tout de suite, du vocabulaire qui reste, les œuvres du programme et l’écriture. Quelques minutes par jour suffisent.',
              'Mit Kléos kommst du im Gymnasium in Deutsch, Englisch und Französisch weiter, wie in einem Spiel: ein geführter Lernpfad, klare Lerneinheiten, sofort korrigierte Übungen, Wortschatz, der bleibt, die Schullektüre und das Schreiben. Ein paar Minuten pro Tag genügen.',
            )}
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

      <section className="numbers">
        {numbers.map(([n, l]) => (
          <div key={l as string} className="number">
            <div className="v">{n}</div>
            <div className="l">{l}</div>
          </div>
        ))}
      </section>

      <section className="about-section">
        <h2>{t('Comment ça marche', 'So funktioniert es')}</h2>
        <div className="steps">
          <div className="step"><span className="n">1</span><h3>{t('Test de niveau', 'Einstufungstest')}</h3><p>{t('Une dizaine de questions adaptatives mesurent ton niveau et ouvrent le parcours au bon endroit.', 'Etwa zehn adaptive Fragen messen dein Niveau und öffnen den Lernpfad an der richtigen Stelle.')}</p></div>
          <div className="step"><span className="n">2</span><h3>{t('Une leçon par jour', 'Eine Lektion pro Tag')}</h3><p>{t('Des leçons de 3 à 5 minutes : grammaire, vocabulaire, oral ou jeu. Les questions ratées reviennent à la fin.', 'Lektionen von 3 bis 5 Minuten: Grammatik, Wortschatz, Sprechen oder Spiel. Falsch beantwortete Fragen kommen am Ende wieder.')}</p></div>
          <div className="step"><span className="n">3</span><h3>{t('Révisions automatiques', 'Automatische Wiederholung')}</h3><p>{t('Les cartes et les erreurs reviennent au bon moment. Un test chaque semaine mesure ta progression.', 'Karten und Fehler kommen im richtigen Moment wieder. Ein Wochentest misst deinen Fortschritt.')}</p></div>
        </div>
      </section>

      <section className="about-section">
        <h2>{t('Tout ce qu’il faut pour progresser', 'Alles, was du zum Lernen brauchst')}</h2>
        <div className="grid grid-2">
          {FEATURES.map((f) => (
            <div key={f.title} className="card feature" style={{ borderColor: f.color }}>
              <div className="row" style={{ gap: 12, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                <span className="feature-ic" style={{ color: f.color, background: `color-mix(in srgb, ${f.color} 13%, transparent)` }}><Icon name={f.icon} size={24} /></span>
                <div>
                  <h3 style={{ color: f.color, margin: '0 0 4px' }}>{f.title}</h3>
                  <p className="muted" style={{ margin: 0, fontWeight: 600 }}>{f.text}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="about-section card raised">
        <h2>{t('Le projet', 'Das Projekt')}</h2>
        <p>
          {t(
            'Kléos est né d’un besoin concret : un élève de gymnase francophone en Suisse, au niveau B1–B2, qui voulait viser le C1. En allemand, les points travaillés en priorité viennent de vraies évaluations : ',
            'Kléos entstand aus einem konkreten Bedürfnis: ein französischsprachiger Gymnasiast in der Schweiz auf Niveau B1–B2, der C1 erreichen wollte. In Deutsch stammen die Schwerpunkte aus echten Prüfungen: ',
          )}
          <strong>{t('catégories de connecteurs', 'Kategorien der Konnektoren')}</strong>, <strong>HS-HS / HS-NS</strong>, <strong>Nomengruppe ↔ Nebensatz</strong>,{' '}
          <strong>{t('ordre des mots', 'Wortstellung')}</strong>, <strong>{t('déclinaison des adjectifs', 'Adjektivdeklination')}</strong>, <strong>{t('vocabulaire d’analyse littéraire', 'Wortschatz der Literaturanalyse')}</strong>.
        </p>
        <p>
          {t('Le nom vient du grec ancien ', 'Der Name kommt vom altgriechischen ')}<em>κλέος</em>
          {t(
            ' (kléos), « la renommée » : celle qu’on gagne par ses efforts. Les explications existent en allemand et en français (réglable), l’orthographe suisse (ss au lieu de ß) est acceptée partout.',
            ' (kléos), „der Ruhm“: der Ruhm, den man sich durch Anstrengung verdient. Die Erklärungen gibt es auf Deutsch und auf Französisch (einstellbar); die Schweizer Rechtschreibung (ss statt ß) wird überall akzeptiert.',
          )}
        </p>
        <p className="muted" style={{ margin: 0 }}>
          {TOPICS.length} {t('fiches de grammaire, rédigées dans des fichiers simples : le contenu s’enrichit au fil des lectures et des évaluations.', 'Grammatikeinheiten in einfachen Dateien: Der Inhalt wächst mit jeder Lektüre und jeder Prüfung.')}
        </p>
      </section>

      <section className="about-section">
        <h2>{t('Questions fréquentes', 'Häufige Fragen')}</h2>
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
export function Landing({ onStart }: { onStart: (mode: 'login' | 'register') => void }) {
  const cta = (
    <div className="cta">
      <button className="btn primary lg" onClick={() => onStart('register')}>{t('Commencer', 'Loslegen')}</button>
      <button className="btn lg" onClick={() => onStart('login')}>{t('J’ai déjà un compte', 'Ich habe schon ein Konto')}</button>
    </div>
  );
  return (
    <div className="landing">
      <header className="landing-top">
        <span className="brand" style={{ padding: 0, fontSize: '1.4rem' }}><img src="./icon.svg" alt="" /> kléos</span>
        <span className="row" style={{ gap: 8 }}>
          {subjectId() === 'de' && <button className="btn small ghost" onClick={() => setLang(lang() === 'de' ? 'fr' : 'de')} title={t('Deutsche Version', 'Version française')}>{lang() === 'de' ? 'FR' : 'DE'}</button>}
          {subjectId() === 'en' && <button className="btn small ghost" onClick={() => setLang(lang() === 'en' ? 'fr' : 'en')}>{lang() === 'en' ? 'FR' : 'EN'}</button>}
          <button className="btn small" onClick={() => onStart('login')}>{t('Se connecter', 'Anmelden')}</button>
        </span>
      </header>
      <AboutContent cta={cta} />
      <footer className="landing-foot muted">{t('Kléos · un projet d’élève pour l’allemand, l’anglais et le français · sans publicité', 'Kléos · ein Schülerprojekt für Deutsch, Englisch und Französisch · ohne Werbung')}</footer>
    </div>
  );
}

/** Même présentation, accessible depuis l'app. */
export function AboutPage() {
  return (
    <div>
      <AboutContent cta={<div className="cta"><a className="btn primary lg" href="#/">{t('Continuer mon parcours', 'Weiter im Lernpfad')}</a></div>} />
    </div>
  );
}
