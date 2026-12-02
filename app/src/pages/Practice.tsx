import type { Store } from '../lib/hooks';
import { DrillList } from './Grammar';

const TILES = [
  { href: '#/grammaire', icon: '📘', title: 'Grammaire', desc: 'Toutes les fiches de règle et leurs exercices par palier.', color: '#3fb6f0' },
  { href: '#/vocabulaire', icon: '🗂', title: 'Vocabulaire', desc: 'Cartes en répétition espacée, exercices, tes propres mots.', color: '#58cc6a' },
  { href: '#/erreurs', icon: '🔁', title: 'Carnet d’erreurs', desc: 'Tes erreurs reviennent jusqu’à ce qu’elles soient acquises.', color: '#ff5f5f' },
  { href: '#/test', icon: '📝', title: 'Test de la semaine', desc: '20 questions ciblées sur tes points faibles.', color: '#ffb020' },
  { href: '#/lectures', icon: '📖', title: 'Lectures', desc: 'Bahnwärter Thiel, Romulus der Große.', color: '#ff9b3c' },
  { href: '#/oral', icon: '🎙', title: 'Oral', desc: 'Prononciation et discussions avec reconnaissance vocale.', color: '#c27cff' },
];

export function PracticePage({ store }: { store: Store }) {
  const due = store.srs.filter((x) => x.due <= Date.now()).length;
  const errs = store.errors.filter((e) => !e.mastered && e.due <= Date.now()).length;
  return (
    <div>
      <div className="page-head">
        <h1>Pratique libre</h1>
        <p>En dehors du parcours : révise ce que tu veux, quand tu veux.</p>
      </div>
      <div className="grid grid-2">
        {TILES.map((t) => (
          <a key={t.href} className="card" href={t.href} style={{ borderColor: t.color }}>
            <div className="row between">
              <span style={{ fontSize: '2rem' }}>{t.icon}</span>
              {t.href === '#/vocabulaire' && due > 0 && <span className="badge lvl">{due} à revoir</span>}
              {t.href === '#/erreurs' && errs > 0 && <span className="badge bad">{errs}</span>}
            </div>
            <h3 style={{ margin: '6px 0 2px', color: t.color }}>{t.title}</h3>
            <div className="muted" style={{ fontWeight: 700, fontSize: '0.92rem' }}>{t.desc}</div>
          </a>
        ))}
      </div>
      <div className="section">
        <DrillList />
      </div>
    </div>
  );
}
