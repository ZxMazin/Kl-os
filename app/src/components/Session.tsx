import { useEffect, useState, type ReactNode } from 'react';
import type { Exercise, Level, Source } from '../lib/types';
import { recordAnswer } from '../lib/db';
import { expectedText } from '../lib/check';
import { ExerciseView, type Outcome } from './ExerciseView';
import { Rich } from './Rich';
import { t } from '../lib/i18n';
import { Icon } from './Icon';

export interface SessionItem {
  ex: Exercise;
  topic: string;
  level?: Level;
  source: Source;
  /** Lien vers la fiche de règle */
  ruleHref?: string;
  /** Petit libellé affiché au-dessus de l'exercice */
  label?: string;
  /** question bonus, hors note (ex. « Défi » du palier suivant) */
  bonus?: boolean;
}

export interface SessionResult {
  ok: number;
  total: number;
  outcomes: { item: SessionItem; outcome: Outcome }[];
  ms: number;
}

interface Props {
  items: SessionItem[];
  /** Appelé une fois la série terminée (avant l'écran de bilan). */
  onFinish?: (r: SessionResult) => void | Promise<void>;
  /** Contenu supplémentaire de l'écran de bilan. */
  summaryExtra?: (r: SessionResult) => ReactNode;
  actions?: ReactNode;
  noErrorLog?: boolean;
  /** Mode leçon : plein écran, les erreurs reviennent en fin de série, pas d'écran de bilan intégré. */
  lesson?: { title?: string; onClose: () => void };
  /** Théorie consultable pendant la leçon (bouton théorie). */
  theory?: ReactNode;
}

export function Session({ items, onFinish, summaryExtra, actions, noErrorLog, lesson, theory }: Props) {
  const [showTheory, setShowTheory] = useState(false);
  const [queue, setQueue] = useState<{ item: SessionItem; retry: boolean }[]>(() => items.map((item) => ({ item, retry: false })));
  const [i, setI] = useState(0);
  const [outcomes, setOutcomes] = useState<SessionResult['outcomes']>([]);
  const [result, setResult] = useState<SessionResult | null>(null);
  const [t0] = useState(Date.now());

  useEffect(() => {
    if (!lesson) return;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [lesson]);

  if (!items.length) return <div className="card empty">{t('Aucun exercice disponible ici pour l’instant.', 'Hier gibt es im Moment keine Übungen.')}</div>;

  if (result && !lesson) {
    const pct = Math.round((result.ok / result.total) * 100);
    const missed = result.outcomes.filter((o) => !o.outcome.correct);
    return (
      <div className="stack">
        <div className="card raised">
          <div className="row between">
            <div className="stat">
              <span className="v">{pct} %</span>
              <span className="l">{result.ok} / {result.total} {t('justes', 'richtig')}</span>
            </div>
            <div className={`bar ${pct >= 80 ? 'ok' : pct >= 50 ? 'warn' : 'bad'}`} style={{ flex: 1, maxWidth: 360 }}>
              <span style={{ width: `${pct}%` }} />
            </div>
          </div>
          {summaryExtra?.(result)}
        </div>
        {missed.length > 0 && <Missed missed={missed} />}
        <div className="row">{actions}</div>
      </div>
    );
  }
  if (result && lesson) return null;

  const cur = queue[i];
  const done = async (o: Outcome) => {
    const item = cur.item;
    let next = outcomes;
    if (!cur.retry) {
      await recordAnswer({
        source: item.source,
        topic: item.topic,
        level: item.level ?? item.ex.level,
        ex: item.ex,
        correct: o.correct,
        given: o.given,
        noErrorLog: noErrorLog || item.bonus,
      });
      next = [...outcomes, { item, outcome: o }];
      setOutcomes(next);
    }
    let q = queue;
    // en mode leçon, une question ratée revient une fois à la fin
    if (lesson && !o.correct && !cur.retry && !item.bonus) {
      q = [...queue, { item, retry: true }];
      setQueue(q);
    }
    if (i + 1 < q.length) setI(i + 1);
    else {
      const r = { ok: next.filter((x) => x.outcome.correct).length, total: next.length, outcomes: next, ms: Date.now() - t0 };
      await onFinish?.(r);
      setResult(r);
    }
  };

  const view = (
    <>
      {(cur.item.label || cur.retry) && (
        <div className="row" style={{ marginBottom: 8 }}>
          {cur.retry && <span className="badge bad">↻ {t('Erreur précédente', 'Früherer Fehler')}</span>}
          {cur.item.label && <span className="badge">{cur.item.label}</span>}
          <span className="badge lvl">{cur.item.ex.level}</span>
        </div>
      )}
      <ExerciseView key={i} ex={cur.item.ex} onDone={done} ruleHref={cur.item.ruleHref} />
    </>
  );

  if (lesson)
    return (
      <div className="lesson-screen">
        <div className="lesson-top">
          <button className="close" aria-label={t('Quitter la leçon', 'Lektion beenden')} onClick={() => (outcomes.length === 0 || confirm(t('Quitter la leçon ? Ta progression dans cette leçon sera perdue.', 'Lektion beenden? Dein Fortschritt in dieser Lektion geht verloren.'))) && lesson.onClose()}>
            ✕
          </button>
          <div className="bar">
            <span style={{ width: `${(i / queue.length) * 100}%` }} />
          </div>
          {theory && (
            <button className="theory-btn" title={t('Revoir la théorie', 'Theorie ansehen')} aria-label={t('Revoir la théorie', 'Theorie ansehen')} onClick={() => setShowTheory(true)}><Icon name="book" size={18} /></button>
          )}
        </div>
        {showTheory && (
          <div className="theory-overlay" onClick={(e) => e.target === e.currentTarget && setShowTheory(false)}>
            <div className="inner">
              <div className="row between" style={{ marginBottom: 8 }}>
                <strong className="row" style={{ gap: 8 }}><Icon name="book" size={18} /> {t('Théorie', 'Theorie')}</strong>
                <button className="btn small" onClick={() => setShowTheory(false)}>{t('Fermer', 'Schliessen')}</button>
              </div>
              {theory}
            </div>
          </div>
        )}
        <div className="lesson-body">
          {lesson.title && i === 0 && <div className="muted" style={{ fontWeight: 800, marginBottom: 6 }}>{lesson.title}</div>}
          {view}
        </div>
      </div>
    );

  return (
    <div>
      <div className="progress-top">
        <span className="muted" style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 800 }}>{i + 1} / {queue.length}</span>
        <div className="bar"><span style={{ width: `${(i / queue.length) * 100}%` }} /></div>
      </div>
      <div className="card">{view}</div>
    </div>
  );
}

export function Missed({ missed }: { missed: SessionResult['outcomes'] }) {
  return (
    <div className="card">
      <h2>{t('À retravailler', 'Nochmal üben')}</h2>
      <p className="muted">{t('Ces erreurs sont dans ton carnet : elles reviendront en révision.', 'Diese Fehler stehen in deinem Fehlerheft: Sie kommen in der Wiederholung wieder.')}</p>
      <div className="list">
        {missed.map(({ item, outcome }, k) => (
          <div className="list-item" key={k}>
            <div className="grow">
              <div><del>{outcome.given || '—'}</del></div>
              <div><strong>{expectedText(item.ex)}</strong></div>
              {item.ex.why && <div className="sub"><Rich text={item.ex.why} /></div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
