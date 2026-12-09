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
import { t } from '../lib/i18n';
import { Icon } from '../components/Icon';

export function topicName(id: string) {
  return TOPIC_BY_ID.get(id)?.title ?? DECK_BY_ID.get(id)?.title ?? (id === 'perso' ? t('Mes mots', 'Meine Wörter') : id);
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
        <h1>{t('Carnet d’erreurs', 'Fehlerheft')}</h1>
        <p>{t('Chaque erreur revient après 1, 3 puis 7 jours. Elle est acquise après', 'Jeder Fehler kommt nach 1, 3 und 7 Tagen wieder. Er gilt als gelernt nach')} {ERROR_TARGET} {t('réussites de suite.', 'richtigen Antworten in Folge.')}</p>
      </div>
      <div className="card">
        <div className="row between">
          <div className="row" style={{ gap: 28 }}>
            <div className="stat"><span className="v">{due.length}</span><span className="l">{t('à revoir aujourd’hui', 'heute fällig')}</span></div>
            <div className="stat"><span className="v">{active.length}</span><span className="l">{t('en cours', 'offen')}</span></div>
            <div className="stat"><span className="v">{mastered.length}</span><span className="l">{t('acquises', 'gelernt')}</span></div>
          </div>
          <div className="row">
            <a className={`btn ${due.length ? 'primary' : ''}`} href="#/erreurs/revision">
              {t('Réviser', 'Wiederholen')} {due.length ? `(${due.length})` : ''}
            </a>
            {!due.length && active.length > 0 && (
              <a className="btn" href="#/erreurs/revision/tout">{t('Réviser tout maintenant', 'Jetzt alles wiederholen')}</a>
            )}
          </div>
        </div>
      </div>

      {byTopic.length > 0 && (
        <div className="section">
          <h2>{t('Où se trouvent tes erreurs', 'Wo deine Fehler liegen')}</h2>
          <div className="card">
            <div className="list">
              {byTopic.slice(0, 8).map(([tp, n]) => (
                <div className="list-item" key={tp}>
                  <div className="grow">{topicName(tp)}</div>
                  <span className="badge bad">{n}</span>
                  {TOPIC_BY_ID.has(tp) && <a className="btn small" href={ruleHref(tp)}>{t('Fiche', 'Regel')}</a>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="section">
        <h2>{t('Erreurs en cours', 'Offene Fehler')}</h2>
        <div className="card">
          {active.length === 0 ? (
            <div className="empty">{t('Aucune erreur en attente. Bravo — ou alors, il est temps de faire des exercices !', 'Keine offenen Fehler. Bravo — oder Zeit für ein paar Übungen!')}</div>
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
            {showMastered ? '▾' : '▸'} {t('Erreurs acquises', 'Gelernte Fehler')} ({mastered.length})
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
          <span className="badge ok">{t('acquise', 'gelernt')}</span>
        ) : (
          <>
            <div className="badge">{'●'.repeat(e.streak)}{'○'.repeat(ERROR_TARGET - e.streak)}</div>
            <div className="sub">{days <= 0 ? t('à revoir', 'fällig') : t(`dans ${days} j`, `in ${days} T.`, `in ${days} d`)}</div>
          </>
        )}
        <button className="btn small ghost danger" title={t('Retirer du carnet', 'Aus dem Heft entfernen')} onClick={() => deleteError(e.exId)}><Icon name="x" size={16} /></button>
      </div>
    </div>
  );
}

/** Mélange en évitant autant que possible deux éléments consécutifs de la même catégorie. */
export function interleave<T>(arr: T[], key: (x: T) => string, rnd = Math.random): T[] {
  const groups = new Map<string, T[]>();
  for (const x of [...arr].sort(() => rnd() - 0.5)) {
    const k = key(x);
    groups.set(k, [...(groups.get(k) ?? []), x]);
  }
  const out: T[] = [];
  let prev: string | undefined;
  while (out.length < arr.length) {
    // le groupe le plus fourni d'abord (sinon il resterait groupé à la fin), mais jamais le même que le précédent
    const cands = [...groups.entries()].filter(([k, g]) => g.length && k !== prev).sort((a, b) => b[1].length - a[1].length);
    const [k, g] = cands[0] ?? [...groups.entries()].find(([, g]) => g.length)!;
    out.push(g.shift()!);
    prev = k;
  }
  return out;
}

export function ErrorReview({ store, all }: { store: Store; all?: boolean }) {
  const [seed, setSeed] = useState(0);
  const items = useMemo<SessionItem[]>(() => {
    const pool = (all ? store.errors.filter((e) => !e.mastered) : dueErrors(store.errors)).sort((a, b) => a.due - b.due);
    // les 15 plus urgentes, puis entrelacées : on évite deux erreurs de la même fiche à la suite,
    // pour que l'élève doive d'abord reconnaître quelle règle s'applique (pratique entrelacée)
    return interleave(pool.slice(0, 15), (e) => e.topic).map((e) => ({
      ex: e.ex,
      topic: e.topic,
      level: e.ex.level,
      source: 'review' as const,
      label: topicName(e.topic),
      ruleHref: TOPIC_BY_ID.has(e.topic) ? ruleHref(e.topic) : undefined,
    }));
    // on fige la série au chargement
  }, [store.loaded, seed]);
  if (!store.loaded) return <div className="empty">{t('Chargement…', 'Wird geladen …')}</div>;
  return (
    <div>
      <a className="back" href="#/erreurs">← {t('Carnet d’erreurs', 'Fehlerheft')}</a>
      <div className="page-head">
        <h1>{t('Révision des erreurs', 'Fehler wiederholen')}</h1>
        <p>{t('Réussis chaque erreur', 'Beantworte jeden Fehler')} {ERROR_TARGET} {t('fois, à quelques jours d’intervalle, pour l’effacer.', 'Mal richtig, mit ein paar Tagen Abstand, um ihn zu löschen.')}</p>
      </div>
      {items.length === 0 ? (
        <div className="card empty">
          {t('Rien à réviser aujourd’hui.', 'Heute gibt es nichts zu wiederholen.')} <a href="#/erreurs">{t('Retour au carnet', 'Zurück zum Fehlerheft')}</a>
        </div>
      ) : (
        <Session
          key={seed}
          items={items}
          actions={
            <>
              <button className="btn" onClick={() => setSeed((s) => s + 1)}>{t('Encore', 'Nochmal')}</button>
              <a className="btn primary" href="#/erreurs">{t('Retour au carnet', 'Zurück zum Fehlerheft')}</a>
            </>
          }
        />
      )}
    </div>
  );
}
