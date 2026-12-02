import { useMemo } from 'react';
import type { Store } from '../lib/hooks';
import { DECKS, MODULES, TOPICS } from '../lib/content';
import { estimateLevel, levelAccuracy, rate, topicScores, weeklyAccuracy } from '../lib/stats';
import { todayKey } from '../lib/db';
import { DAY } from '../lib/srs';
import { BarChart, LineChart } from '../components/Charts';
import { LEVELS } from '../lib/types';
import { CefrLadder, useSummary } from '../components/Widgets';
import { xpByDay } from '../lib/xp';

export function ProgressPage({ store }: { store: Store }) {
  const scores = useMemo(() => topicScores(store.answers), [store.answers]);
  const vocabScores = useMemo(
    () => topicScores(store.answers.filter((a) => a.source === 'srs' || a.source === 'vocab' || (a.source === 'test' && a.exId.startsWith('voc:')))),
    [store.answers],
  );
  const lvl = useMemo(() => levelAccuracy(store.answers), [store.answers]);
  const weeks = useMemo(() => weeklyAccuracy(store.answers, 10), [store.answers]);
  const minutes = useMemo(() => {
    const map = new Map(store.days.map((d) => [d.date, d.seconds / 60]));
    return Array.from({ length: 14 }, (_, i) => {
      const ts = Date.now() - (13 - i) * DAY;
      const d = new Date(ts);
      return { label: `${d.getDate()}.${d.getMonth() + 1}`, value: map.get(todayKey(ts)) ?? 0 };
    });
  }, [store.days]);
  const totalAnswers = store.answers.length;
  const sum = useSummary(store);
  const xpDays = useMemo(() => xpByDay(store.answers, store.xp, store.days, 7), [store.answers, store.xp, store.days]);

  return (
    <div>
      <div className="page-head">
        <h1>Progression</h1>
        <p>Scores par fiche et par thème, évolution dans le temps et niveau estimé.</p>
      </div>

      <div className="card raised">
        <div className="row between" style={{ marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>Parcours A1 → C2</h2>
          <span className="badge lvl">{sum.cefr.level} · {sum.cefr.pct} %</span>
        </div>
        <CefrLadder map={store.lessons} />
        <p className="muted" style={{ margin: '10px 0 0', fontWeight: 700, fontSize: '0.9rem' }}>
          {sum.cefr.done}/{sum.cefr.total} leçons · {sum.cefr.overall} % du parcours. Un niveau est validé quand toutes ses leçons et son contrôle sont réussis.
        </p>
      </div>

      <div className="grid grid-3" style={{ marginTop: 14 }}>
        <div className="stat-tile"><span className="emoji">⚡</span><div><div className="v">{sum.xpTotal}</div><div className="l">XP au total · {sum.xpWeek} cette semaine</div></div></div>
        <div className="stat-tile"><span className="emoji">🔥</span><div><div className="v">{sum.streak} j</div><div className="l">série en cours</div></div></div>
        <div className="stat-tile"><span className="emoji">📊</span><div><div className="v">{estimateLevel(lvl)}</div><div className="l">niveau mesuré aux exercices · {totalAnswers} réponses</div></div></div>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <h2>XP des 7 derniers jours</h2>
        <BarChart points={xpDays} goal={50} />
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <h2>Réussite par palier</h2>
        <p className="muted" style={{ fontSize: '0.9rem' }}>
          Estimation : B1 solide à partir de 75–80 % en B1, B2 quand les exercices B2 passent à 60–75 %, C1 au-delà. Il faut au moins 5 réponses par palier.
        </p>
        {LEVELS.filter((l) => lvl[l].n > 0 || ['B1', 'B2', 'C1'].includes(l)).map((l) => (
          <div key={l} className="row" style={{ margin: '8px 0' }}>
            <span className="badge lvl" style={{ width: 36, textAlign: 'center' }}>{l}</span>
            <div className={`bar ${rate(lvl[l]) >= 0.75 ? 'ok' : rate(lvl[l]) >= 0.5 ? 'warn' : 'bad'}`} style={{ flex: 1 }}>
              <span style={{ width: `${rate(lvl[l]) * 100}%` }} />
            </div>
            <span className="muted" style={{ width: 90, textAlign: 'right', fontSize: '0.88rem' }}>
              {lvl[l].n ? `${Math.round(rate(lvl[l]) * 100)} % (${lvl[l].n})` : '—'}
            </span>
          </div>
        ))}
      </div>

      <div className="grid grid-2" style={{ marginTop: 14 }}>
        <div className="card">
          <h2>Réussite par semaine</h2>
          <LineChart
            points={weeks.map((w) => {
              const d = new Date(w.week);
              return { label: `${d.getDate()}.${d.getMonth() + 1}`, value: w.n ? w.ok / w.n : null };
            })}
          />
        </div>
        <div className="card">
          <h2>Tests hebdomadaires</h2>
          {store.tests.length === 0 ? (
            <div className="empty">Pas encore de test. <a href="#/test">Faire le premier</a></div>
          ) : (
            <LineChart
              points={store.tests.slice(-10).map((t) => {
                const d = new Date(t.ts);
                return { label: `${d.getDate()}.${d.getMonth() + 1}`, value: t.score };
              })}
            />
          )}
        </div>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <h2>Minutes d’étude (14 jours)</h2>
        <BarChart points={minutes} goal={store.settings.dailyGoalMin} />
      </div>

      <div className="section">
        <h2>Grammaire : score par fiche</h2>
        <p className="muted" style={{ fontSize: '0.9rem' }}>Précision sur tes 20 dernières réponses dans chaque fiche (exercices, drills, tests, révisions).</p>
        {MODULES.map((m) => (
          <div className="card" key={m.id}>
            <h3>{m.title}</h3>
            {TOPICS.filter((t) => t.module === m.id).map((t) => {
              const s = scores.get(t.id);
              const v = s && s.n ? rate(s) : 0;
              return (
                <a key={t.id} href={`#/grammaire/${t.id}`} className="row" style={{ margin: '8px 0', color: 'inherit' }}>
                  <span style={{ flex: '0 0 46%', minWidth: 0, fontSize: '0.92rem' }}>
                    {t.focus ? '★ ' : ''}{t.title}
                  </span>
                  <div className={`bar ${v >= 0.8 ? 'ok' : v >= 0.5 ? 'warn' : 'bad'}`} style={{ flex: 1 }}>
                    <span style={{ width: `${v * 100}%` }} />
                  </div>
                  <span className="muted" style={{ width: 48, textAlign: 'right', fontSize: '0.88rem' }}>
                    {s?.n ? `${Math.round(v * 100)}%` : '—'}
                  </span>
                </a>
              );
            })}
          </div>
        ))}
      </div>

      <div className="section">
        <h2>Vocabulaire : score par thème</h2>
        <div className="card">
          {DECKS.map((d) => {
            const s = vocabScores.get(d.id);
            const v = s && s.n ? rate(s) : 0;
            return (
              <div key={d.id} className="row" style={{ margin: '8px 0' }}>
                <span style={{ flex: '0 0 46%', fontSize: '0.92rem' }}>{d.focus ? '★ ' : ''}{d.title}</span>
                <div className={`bar ${v >= 0.8 ? 'ok' : v >= 0.5 ? 'warn' : 'bad'}`} style={{ flex: 1 }}>
                  <span style={{ width: `${v * 100}%` }} />
                </div>
                <span className="muted" style={{ width: 48, textAlign: 'right', fontSize: '0.88rem' }}>
                  {s?.n ? `${Math.round(v * 100)}%` : '—'}
                </span>
              </div>
            );
          })}
          <p className="muted" style={{ fontSize: '0.85rem', margin: '8px 0 0' }}>★ = point faible repéré dans tes évaluations.</p>
        </div>
      </div>
    </div>
  );
}
