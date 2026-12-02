import { useEffect, useMemo, useState } from 'react';
import type { Store } from '../lib/hooks';
import { BUILTIN_CARDS, TOPICS } from '../lib/content';
import { rate, streak, topicScores } from '../lib/stats';
import { getKv, todayKey } from '../lib/db';
import { Ring } from '../components/Charts';
import { srsQueue } from './Vocab';
import { dueErrors } from './Errors';
import { nextTestDue } from './Test';
import { DRILLS } from '../lib/drills';

export function Home({ store }: { store: Store }) {
  const [introduced, setIntroduced] = useState(0);
  useEffect(() => {
    getKv<{ date: string; n: number }>('newToday').then((r) => setIntroduced(r?.date === todayKey() ? r.n : 0));
  }, [store.srs]);

  const goal = store.settings.dailyGoalMin;
  const today = store.days.find((d) => d.date === todayKey());
  const min = Math.floor((today?.seconds ?? 0) / 60);
  const st = streak(store.days, goal);
  const q = srsQueue([...BUILTIN_CARDS, ...store.cards], store.srs, store.settings.newCardsPerDay - introduced);
  const errs = dueErrors(store.errors);
  const testDue = nextTestDue(store.tests) <= Date.now();
  const scores = useMemo(() => topicScores(store.answers), [store.answers]);

  // Priorités : points faibles d'abord, triés par score (non travaillé = 0)
  const priorities = TOPICS.map((t) => {
    const s = scores.get(t.id);
    return { t, score: s && s.n >= 3 ? rate(s) : null };
  })
    .filter((x) => x.t.focus || (x.score !== null && x.score < 0.7))
    .sort((a, b) => (a.score ?? -1) - (b.score ?? -1) || Number(!!b.t.focus) - Number(!!a.t.focus))
    .slice(0, 5);

  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Guten Morgen' : hour < 18 ? 'Guten Tag' : 'Guten Abend';

  return (
    <div>
      <div className="page-head">
        <h1>{hello} !</h1>
        <p>Objectif du jour : {goal} minutes. Commence par ce qui est en haut.</p>
      </div>

      <div className="card">
        <div className="row" style={{ gap: 20 }}>
          <Ring value={min / goal} label={`${min}`} sub={`/ ${goal} min`} />
          <div className="stat">
            <span className="v">{st} {st > 1 ? 'jours' : 'jour'}</span>
            <span className="l">série d’objectifs atteints{min >= goal ? ' — objectif du jour atteint ✓' : ''}</span>
          </div>
        </div>
      </div>

      <div className="section">
        <h2>Aujourd’hui</h2>
        <div className="grid grid-2">
          {testDue && (
            <a className="card" href="#/test" style={{ color: 'inherit', textDecoration: 'none', borderColor: 'var(--accent)' }}>
              <strong>📝 {store.tests.length ? 'Test de la semaine' : 'Premier test diagnostic'}</strong>
              <div className="muted" style={{ fontSize: '0.9rem' }}>
                20 questions sur tes points faibles · ~10 min
              </div>
            </a>
          )}
          <a className="card" href="#/vocabulaire/revision/tout" style={{ color: 'inherit', textDecoration: 'none' }}>
            <div className="row between">
              <strong>🗂 Cartes de vocabulaire</strong>
              <span className="badge lvl">{q.due.length + q.fresh.length}</span>
            </div>
            <div className="muted" style={{ fontSize: '0.9rem' }}>
              {q.due.length} à revoir · {q.fresh.length} nouvelles
            </div>
          </a>
          <a className="card" href="#/erreurs/revision" style={{ color: 'inherit', textDecoration: 'none' }}>
            <div className="row between">
              <strong>🔁 Carnet d’erreurs</strong>
              <span className={`badge ${errs.length ? 'bad' : 'ok'}`}>{errs.length}</span>
            </div>
            <div className="muted" style={{ fontSize: '0.9rem' }}>
              {errs.length ? 'erreurs à retravailler aujourd’hui' : 'rien à revoir aujourd’hui'}
            </div>
          </a>
          <a className="card" href={`#/drill/${DRILLS[new Date().getDate() % DRILLS.length].id}`} style={{ color: 'inherit', textDecoration: 'none' }}>
            <strong>⏱ Drill du jour : {DRILLS[new Date().getDate() % DRILLS.length].title}</strong>
            <div className="muted" style={{ fontSize: '0.9rem' }}>60 secondes pour automatiser</div>
          </a>
        </div>
      </div>

      <div className="section">
        <div className="section-title">
          <h2>Tes priorités en grammaire</h2>
          <a href="#/grammaire">Tout voir →</a>
        </div>
        <div className="card">
          <div className="list">
            {priorities.map(({ t, score }) => (
              <a className="list-item" key={t.id} href={`#/grammaire/${t.id}`}>
                <div className="grow">
                  <strong>{t.title}</strong>
                  <div className="sub">{t.summary}</div>
                </div>
                {score === null ? (
                  <span className="badge focus">à commencer</span>
                ) : (
                  <span className={`badge ${score >= 0.8 ? 'ok' : score < 0.5 ? 'bad' : ''}`}>{Math.round(score * 100)} %</span>
                )}
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
