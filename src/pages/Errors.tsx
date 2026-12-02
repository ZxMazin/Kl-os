import { useMemo, useState } from 'react';
import type { Store } from '../lib/hooks';
import type { ErrorEntry } from '../lib/types';
import { TOPIC_BY_ID, DECK_BY_ID } from '../lib/content';
import { expectedText } from '../lib/check';
import { deleteError } from '../lib/db';
import { ERROR_TARGET } from '../lib/srs';
import { Session, type SessionItem } from '../components/Session';
import { Rich } from '../components/Rich';
import { ruleHref } from './Grammar';

export function topicName(id: string) {
  return TOPIC_BY_ID.get(id)?.title ?? DECK_BY_ID.get(id)?.title ?? (id === 'perso' ? 'Mes mots' : id);
}

export function dueErrors(errors: ErrorEntry[], now = Date.now()) {
  return errors.filter((e) => !e.mastered && e.due <= now);
}

export function ErrorsPage({ store }: { store: Store }) {
  const [showMastered, setShowMastered] = useState(false);
  const active = store.errors.filter((e) => !e.mastered).sort((a, b) => a.due - b.due);
  const mastered = store.errors.filter((e) => e.mastered);
  const due = dueErrors(store.errors);
  const byTopic = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of active) m.set(e.topic, (m.get(e.topic) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [active]);

  return (
    <div>
      <div className="page-head">
        <h1>Carnet d’erreurs</h1>
        <p>Chaque erreur revient après 1, 3 puis 7 jours. Elle est acquise après {ERROR_TARGET} réussites de suite.</p>
      </div>
      <div className="card">
        <div className="row between">
          <div className="row" style={{ gap: 28 }}>
            <div className="stat"><span className="v">{due.length}</span><span className="l">à revoir aujourd’hui</span></div>
            <div className="stat"><span className="v">{active.length}</span><span className="l">en cours</span></div>
            <div className="stat"><span className="v">{mastered.length}</span><span className="l">acquises</span></div>
          </div>
          <div className="row">
            <a className={`btn ${due.length ? 'primary' : ''}`} href="#/erreurs/revision">
              Réviser {due.length ? `(${due.length})` : ''}
            </a>
            {!due.length && active.length > 0 && (
              <a className="btn" href="#/erreurs/revision/tout">Réviser tout maintenant</a>
            )}
          </div>
        </div>
      </div>

      {byTopic.length > 0 && (
        <div className="section">
          <h2>Où se trouvent tes erreurs</h2>
          <div className="card">
            <div className="list">
              {byTopic.slice(0, 8).map(([t, n]) => (
                <div className="list-item" key={t}>
                  <div className="grow">{topicName(t)}</div>
                  <span className="badge bad">{n}</span>
                  {TOPIC_BY_ID.has(t) && <a className="btn small" href={ruleHref(t)}>Fiche</a>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="section">
        <h2>Erreurs en cours</h2>
        <div className="card">
          {active.length === 0 ? (
            <div className="empty">Aucune erreur en attente. Bravo — ou alors, il est temps de faire des exercices !</div>
          ) : (
            <div className="list">
              {active.map((e) => <ErrorRow key={e.exId} e={e} />)}
            </div>
          )}
        </div>
      </div>

      {mastered.length > 0 && (
        <div className="section">
          <button className="btn ghost" onClick={() => setShowMastered((s) => !s)}>
            {showMastered ? '▾' : '▸'} Erreurs acquises ({mastered.length})
          </button>
          {showMastered && (
            <div className="card">
              <div className="list">{mastered.map((e) => <ErrorRow key={e.exId} e={e} />)}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ErrorRow({ e }: { e: ErrorEntry }) {
  const days = Math.ceil((e.due - Date.now()) / 86400000);
  return (
    <div className="list-item">
      <div className="grow">
        <div className="sub">{topicName(e.topic)}</div>
        <div><del>{e.lastAnswer || '—'}</del></div>
        <div><strong>{expectedText(e.ex)}</strong></div>
        {e.ex.why && <div className="sub"><Rich text={e.ex.why} /></div>}
      </div>
      <div style={{ textAlign: 'right', minWidth: 90 }}>
        {e.mastered ? (
          <span className="badge ok">acquise</span>
        ) : (
          <>
            <div className="badge">{'●'.repeat(e.streak)}{'○'.repeat(ERROR_TARGET - e.streak)}</div>
            <div className="sub">{days <= 0 ? 'à revoir' : `dans ${days} j`}</div>
          </>
        )}
        <button className="btn small ghost danger" title="Retirer du carnet" onClick={() => deleteError(e.exId)}>✕</button>
      </div>
    </div>
  );
}

export function ErrorReview({ store, all }: { store: Store; all?: boolean }) {
  const [seed, setSeed] = useState(0);
  const items = useMemo<SessionItem[]>(() => {
    const pool = (all ? store.errors.filter((e) => !e.mastered) : dueErrors(store.errors)).sort((a, b) => a.due - b.due);
    return pool.slice(0, 15).map((e) => ({
      ex: e.ex,
      topic: e.topic,
      level: e.ex.level,
      source: 'review' as const,
      label: topicName(e.topic),
      ruleHref: TOPIC_BY_ID.has(e.topic) ? ruleHref(e.topic) : undefined,
    }));
    // on fige la série au chargement
  }, [store.loaded, seed]);
  if (!store.loaded) return <div className="empty">Chargement…</div>;
  return (
    <div>
      <a className="back" href="#/erreurs">← Carnet d’erreurs</a>
      <div className="page-head">
        <h1>Révision des erreurs</h1>
        <p>Réussis chaque erreur {ERROR_TARGET} fois, à quelques jours d’intervalle, pour l’effacer.</p>
      </div>
      {items.length === 0 ? (
        <div className="card empty">
          Rien à réviser aujourd’hui. <a href="#/erreurs">Retour au carnet</a>
        </div>
      ) : (
        <Session
          key={seed}
          items={items}
          actions={
            <>
              <button className="btn" onClick={() => setSeed((s) => s + 1)}>Encore</button>
              <a className="btn primary" href="#/erreurs">Retour au carnet</a>
            </>
          }
        />
      )}
    </div>
  );
}
