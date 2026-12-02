import { useState, type ReactNode } from 'react';
import type { Exercise, Level, Source } from '../lib/types';
import { recordAnswer } from '../lib/db';
import { expectedText } from '../lib/check';
import { ExerciseView, type Outcome } from './ExerciseView';
import { Rich } from './Rich';

export interface SessionItem {
  ex: Exercise;
  topic: string;
  level?: Level;
  source: Source;
  /** Lien vers la fiche de règle */
  ruleHref?: string;
  /** Petit libellé affiché au-dessus de l'exercice */
  label?: string;
}

export interface SessionResult {
  ok: number;
  total: number;
  outcomes: { item: SessionItem; outcome: Outcome }[];
}

interface Props {
  items: SessionItem[];
  /** Appelé une fois la série terminée (avant l'écran de bilan). */
  onFinish?: (r: SessionResult) => void | Promise<void>;
  /** Contenu supplémentaire de l'écran de bilan. */
  summaryExtra?: (r: SessionResult) => ReactNode;
  actions?: ReactNode;
  noErrorLog?: boolean;
}

export function Session({ items, onFinish, summaryExtra, actions, noErrorLog }: Props) {
  const [i, setI] = useState(0);
  const [outcomes, setOutcomes] = useState<SessionResult['outcomes']>([]);
  const [result, setResult] = useState<SessionResult | null>(null);

  if (!items.length) return <div className="card empty">Aucun exercice disponible ici pour l’instant.</div>;

  if (result) {
    const pct = Math.round((result.ok / result.total) * 100);
    const missed = result.outcomes.filter((o) => !o.outcome.correct);
    return (
      <div className="stack">
        <div className="card">
          <div className="row between">
            <div className="stat">
              <span className="v">{pct} %</span>
              <span className="l">{result.ok} / {result.total} justes</span>
            </div>
            <div className={`bar ${pct >= 80 ? 'ok' : pct >= 50 ? 'warn' : 'bad'}`} style={{ flex: 1, maxWidth: 360 }}>
              <span style={{ width: `${pct}%` }} />
            </div>
          </div>
          {summaryExtra?.(result)}
        </div>
        {missed.length > 0 && (
          <div className="card">
            <h2>À retravailler</h2>
            <p className="muted">Ces erreurs sont dans ton carnet : elles reviendront en révision.</p>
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
        )}
        <div className="row">{actions}</div>
      </div>
    );
  }

  const item = items[i];
  const done = async (o: Outcome) => {
    await recordAnswer({
      source: item.source,
      topic: item.topic,
      level: item.level ?? item.ex.level,
      ex: item.ex,
      correct: o.correct,
      given: o.given,
      noErrorLog,
    });
    const next = [...outcomes, { item, outcome: o }];
    setOutcomes(next);
    if (i + 1 < items.length) setI(i + 1);
    else {
      const r = { ok: next.filter((x) => x.outcome.correct).length, total: next.length, outcomes: next };
      await onFinish?.(r);
      setResult(r);
    }
  };

  return (
    <div>
      <div className="progress-top">
        <span className="muted" style={{ fontVariantNumeric: 'tabular-nums' }}>{i + 1} / {items.length}</span>
        <div className="bar"><span style={{ width: `${(i / items.length) * 100}%` }} /></div>
      </div>
      <div className="card">
        {(item.label || item.ex.level) && (
          <div className="row" style={{ marginBottom: 8 }}>
            {item.label && <span className="badge">{item.label}</span>}
            <span className="badge lvl">{item.ex.level}</span>
          </div>
        )}
        <ExerciseView key={i} ex={item.ex} onDone={done} ruleHref={item.ruleHref} />
      </div>
    </div>
  );
}
