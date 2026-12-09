import type { Store } from '../lib/hooks';
import { DrillList } from './Grammar';
import { t, tEn } from '../lib/i18n';
import { Icon } from '../components/Icon';
import { subject } from '../lib/subject';

const S = subject();
const BOOKS_DESC: Record<string, string> = {
  de: 'Kafka, Dürrenmatt, Frisch, Hauptmann, Kracht, Wahl.',
  en: 'The Giver, 1984, Born a Crime, Sherlock Holmes.',
  fr: 'Phèdre, Ourika, Les Fleurs du mal, L’Étranger, Réparer les vivants, Deux secondes d’air qui brûle.',
};
const ALL_TILES = [
  { href: '#/grammaire', icon: 'grammar', title: S.id === 'de' ? t('Grammaire', 'Grammatik') : tEn('Fiches de cours', 'Grammar sheets'), desc: t('Toutes les fiches de règle et leurs exercices par palier.', 'Alle Regelblätter und ihre Übungen nach Stufen.'), color: '#1f7fd1' },
  { href: '#/vocabulaire', icon: 'cards', title: t('Vocabulaire', 'Wortschatz'), desc: t('Cartes en répétition espacée, exercices, tes propres mots.', 'Karteikarten mit verteilter Wiederholung, Übungen, eigene Wörter.'), color: '#2f9e5f' },
  { href: '#/erreurs', icon: 'repeat', title: t('Carnet d’erreurs', 'Fehlerheft'), desc: t('Tes erreurs reviennent jusqu’à ce qu’elles soient acquises.', 'Deine Fehler kommen wieder, bis du sie beherrschst.'), color: '#d21f3c' },
  { href: '#/test', icon: 'test', title: t('Test de la semaine', 'Wochentest'), desc: t('20 questions ciblées sur tes points faibles.', '20 Fragen gezielt zu deinen Schwächen.'), color: '#d4870a' },
  { href: '#/lectures', icon: 'book', title: S.id === 'de' ? t('Lectures', 'Lektüre') : tEn('Œuvres', 'Books'), desc: BOOKS_DESC[S.id], color: '#e0680f' },
  { href: '#/ecrire', icon: 'feather', title: t('Écrire', 'Schreiben'), desc: t('Réponses rédigées, textes créatifs, dissertations, correction par IA.', 'Schreibaufgaben mit Raster und KI-Korrektur.'), color: '#0f7b6c' },
  { href: '#/discussion', icon: 'message', title: t('Discuter avec l’IA', 'Mit der KI sprechen'), desc: t('Une vraie conversation, à l’oral ou à l’écrit : l’IA joue un rôle, te relance, puis fait le bilan.', 'Ein echtes Gespräch, mündlich oder schriftlich: Die KI spielt eine Rolle, fragt nach und gibt dir ein Feedback.'), color: '#c2185b' },
  { href: '#/oral', icon: 'mic', title: t('Oral', 'Sprechen'), desc: t('Prononciation et discussions avec reconnaissance vocale.', 'Aussprache und Gespräche mit Spracherkennung.'), color: '#7a4fd0' },
];
const TILES = ALL_TILES.filter((x) => x.href !== '#/oral' || S.oral);

export function PracticePage({ store }: { store: Store }) {
  const due = store.srs.filter((x) => x.due <= Date.now()).length;
  const errs = store.errors.filter((e) => !e.mastered && e.due <= Date.now()).length;
  return (
    <div>
      <div className="page-head">
        <h1>{t('Pratique libre', 'Freies Üben')}</h1>
        <p>{t('En dehors du parcours : révise ce que tu veux, quand tu veux.', 'Ausserhalb des Lernpfads: Wiederhole, was du willst, wann du willst.')}</p>
      </div>
      <div className="grid grid-2">
        {TILES.map((x) => (
          <a key={x.href} className="card" href={x.href} style={{ borderColor: x.color }}>
            <div className="row between">
              <span className="feature-ic" style={{ color: x.color, background: `color-mix(in srgb, ${x.color} 13%, transparent)` }}><Icon name={x.icon} size={24} /></span>
              {x.href === '#/vocabulaire' && due > 0 && <span className="badge lvl">{due} {t('à revoir', 'fällig')}</span>}
              {x.href === '#/erreurs' && errs > 0 && <span className="badge bad">{errs}</span>}
            </div>
            <h3 style={{ margin: '6px 0 2px', color: x.color }}>{x.title}</h3>
            <div className="muted" style={{ fontWeight: 700, fontSize: '0.92rem' }}>{x.desc}</div>
          </a>
        ))}
      </div>
      <div className="section">
        <DrillList />
      </div>
    </div>
  );
}
