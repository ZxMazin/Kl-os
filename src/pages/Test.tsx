import { useMemo, useState } from 'react';
import type { Store } from '../lib/hooks';
import type { TestResult } from '../lib/types';
import { buildWeeklyTest, FIRST_TEST_TOPICS, TEST_SIZE, WEEK_MS } from '../lib/weekly';
import { estimateLevel, levelAccuracy, rate, topicScores } from '../lib/stats';
import { addTest, allAnswers } from '../lib/db';
import { Session, type SessionItem, type SessionResult } from '../components/Session';
import { topicName } from './Errors';
import { ruleHref } from './Grammar';
import { TOPIC_BY_ID } from '../lib/content';

export function nextTestDue(tests: TestResult[]): number {
  if (!tests.length) return 0;
  return Math.max(...tests.map((t) => t.ts)) + WEEK_MS;
}

export function TestPage({ store }: { store: Store }) {
  const [started, setStarted] = useState(false);
  const [saved, setSaved] = useState<TestResult | null>(null);
  const isFirst = store.tests.length === 0;
  const due = nextTestDue(store.tests);
  const items = useMemo<SessionItem[]>(() => {
    if (!started) return [];
    const scores = topicScores(store.answers);
    return buildWeeklyTest(scores, isFirst, store.cards).map((t) => ({
      ex: t.ex,
      topic: t.topic,
      level: t.ex.level,
      source: 'test' as const,
      label: t.kind === 'grammar' ? 'Grammaire' : 'Vocabulaire',
      ruleHref: TOPIC_BY_ID.has(t.topic) ? ruleHref(t.topic) : undefined,
    }));
  }, [started]);

  const finish = async (r: SessionResult) => {
    const byTopic: TestResult['byTopic'] = {};
    const byLevel: TestResult['byLevel'] = {};
    for (const { item, outcome } of r.outcomes) {
      const t = (byTopic[item.topic] ??= { ok: 0, n: 0 });
      t.n++;
      if (outcome.correct) t.ok++;
      if (item.ex.id.startsWith('voc:')) continue;
      const l = (byLevel[item.ex.level] ??= { ok: 0, n: 0 });
      l.n++;
      if (outcome.correct) l.ok++;
    }
    // estimation : toutes les réponses récentes, ce test compris
    const acc = levelAccuracy(await allAnswers());
    const res: TestResult = {
      ts: Date.now(),
      score: r.ok / r.total,
      total: r.total,
      byTopic,
      byLevel,
      estimate: estimateLevel(acc, 4),
    };
    await addTest(res);
    setSaved(res);
  };

  if (!started) {
    const last = store.tests.length ? store.tests[store.tests.length - 1] : null;
    const daysLeft = Math.ceil((due - Date.now()) / 86400000);
    return (
      <div>
        <div className="page-head">
          <h1>Test de la semaine</h1>
          <p>
            {TEST_SIZE.grammar + TEST_SIZE.vocab} questions ({TEST_SIZE.grammar} de grammaire, {TEST_SIZE.vocab} de vocabulaire), environ 10 minutes.
          </p>
        </div>
        <div className="card">
          {isFirst ? (
            <>
              <h2>Premier test diagnostic</h2>
              <p>Il porte sur les points faibles relevés dans tes deux dernières évaluations :</p>
              <ul>
                {FIRST_TEST_TOPICS.map((t) => <li key={t}>{topicName(t)}</li>)}
                <li>Vocabulaire soutenu, termes d’analyse et connecteurs</li>
              </ul>
            </>
          ) : (
            <>
              <p>
                Dernier test : <strong>{Math.round((last?.score ?? 0) * 100)} %</strong>
                {last ? ` le ${new Date(last.ts).toLocaleDateString('fr-CH')}` : ''} · niveau estimé {last?.estimate}.
              </p>
              <p className="muted">
                Les questions sont tirées en priorité dans les fiches où ton score est le plus bas.
                {daysLeft > 0 ? ` Prochain test conseillé dans ${daysLeft} jour${daysLeft > 1 ? 's' : ''} — tu peux quand même le faire maintenant.` : ''}
              </p>
            </>
          )}
          <button className="btn primary" onClick={() => setStarted(true)}>Commencer le test</button>
        </div>
        {store.tests.length > 0 && (
          <div className="section">
            <h2>Historique</h2>
            <div className="card">
              <div className="list">
                {[...store.tests].reverse().map((t) => (
                  <div className="list-item" key={t.id}>
                    <div className="grow">{new Date(t.ts).toLocaleDateString('fr-CH')}</div>
                    <span className="badge lvl">{t.estimate}</span>
                    <strong>{Math.round(t.score * 100)} %</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="page-head">
        <h1>Test de la semaine</h1>
        <p>La correction s’affiche après chaque question. Les erreurs vont dans ton carnet.</p>
      </div>
      <Session
        items={items}
        onFinish={finish}
        summaryExtra={() =>
          saved && (
            <div style={{ marginTop: 14 }}>
              <p>Niveau estimé : <span className="badge lvl">{saved.estimate}</span></p>
              <h3>Par thème</h3>
              <div className="list">
                {Object.entries(saved.byTopic)
                  .sort((a, b) => rate(a[1]) - rate(b[1]))
                  .map(([t, v]) => (
                    <div className="list-item" key={t}>
                      <div className="grow">
                        {TOPIC_BY_ID.has(t) ? <a href={ruleHref(t)}>{topicName(t)}</a> : topicName(t)}
                      </div>
                      <span className={`badge ${rate(v) >= 0.8 ? 'ok' : rate(v) < 0.5 ? 'bad' : ''}`}>{v.ok}/{v.n}</span>
                    </div>
                  ))}
              </div>
            </div>
          )
        }
        actions={
          <>
            <a className="btn primary" href="#/progres">Voir ma progression</a>
            <a className="btn" href="#/erreurs/revision">Réviser mes erreurs</a>
          </>
        }
      />
    </div>
  );
}
