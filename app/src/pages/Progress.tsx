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
import { t } from '../lib/i18n';
import { Icon } from '../components/Icon';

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
        <h1>{t('Progression', 'Fortschritt')}</h1>
        <p>{t('Scores par fiche et par thème, évolution dans le temps et niveau estimé.', 'Werte nach Regel und Thema, Entwicklung über die Zeit und geschätztes Niveau.')}</p>
      </div>

      <div className="card raised">
        <div className="row between" style={{ marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>{t('Parcours A1 → C2', 'Lernpfad A1 → C2')}</h2>
          <span className="badge lvl">{sum.cefr.level} · {sum.cefr.pct} %</span>
        </div>
        <CefrLadder map={store.lessons} />
        <p className="muted" style={{ margin: '10px 0 0', fontWeight: 700, fontSize: '0.9rem' }}>
          {sum.cefr.done}/{sum.cefr.total} {t('leçons', 'Lektionen')} · {sum.cefr.overall} % {t('du parcours. Un niveau est validé quand toutes ses leçons et son contrôle sont réussis.', 'des Lernpfads. Ein Niveau ist geschafft, wenn alle Lektionen und der Niveautest bestanden sind.')}
        </p>
      </div>

      <div className="grid grid-3" style={{ marginTop: 14 }}>
        <div className="stat-tile"><span className="emoji"><Icon name="zap" size={24} /></span><div><div className="v">{sum.xpTotal}</div><div className="l">{t('XP au total', 'XP insgesamt')} · {sum.xpWeek} {t('cette semaine', 'diese Woche')}</div></div></div>
        <div className="stat-tile"><span className="emoji"><Icon name="flame" size={24} /></span><div><div className="v">{sum.streak} {t('j', 'T.')}</div><div className="l">{t('série en cours', 'aktuelle Serie')}</div></div></div>
        <div className="stat-tile"><span className="emoji"><Icon name="chart" size={24} /></span><div><div className="v">{estimateLevel(lvl)}</div><div className="l">{t('niveau mesuré aux exercices', 'in Übungen gemessenes Niveau')} · {totalAnswers} {t('réponses', 'Antworten')}</div></div></div>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <h2>{t('XP des 7 derniers jours', 'XP der letzten 7 Tage')}</h2>
        <BarChart points={xpDays} goal={50} />
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <h2>{t('Réussite par palier', 'Erfolg nach Stufe')}</h2>
        <p className="muted" style={{ fontSize: '0.9rem' }}>
          {t('Estimation : B1 solide à partir de 75–80 % en B1, B2 quand les exercices B2 passent à 60–75 %, C1 au-delà. Il faut au moins 5 réponses par palier.', 'Schätzung: solides B1 ab 75–80 % in B1, B2 wenn die B2-Übungen bei 60–75 % liegen, darüber C1. Mindestens 5 Antworten pro Stufe nötig.')}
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
          <h2>{t('Réussite par semaine', 'Erfolg pro Woche')}</h2>
          <LineChart
            points={weeks.map((w) => {
              const d = new Date(w.week);
              return { label: `${d.getDate()}.${d.getMonth() + 1}`, value: w.n ? w.ok / w.n : null };
            })}
          />
        </div>
        <div className="card">
          <h2>{t('Tests hebdomadaires', 'Wochentests')}</h2>
          {store.tests.length === 0 ? (
            <div className="empty">{t('Pas encore de test.', 'Noch kein Test.')} <a href="#/test">{t('Faire le premier', 'Den ersten machen')}</a></div>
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
        <h2>{t('Minutes d’étude (14 jours)', 'Lernminuten (14 Tage)')}</h2>
        <BarChart points={minutes} goal={store.settings.dailyGoalMin} />
      </div>

      <div className="section">
        <h2>{t('Grammaire : score par fiche', 'Grammatik: Wert pro Regel')}</h2>
        <p className="muted" style={{ fontSize: '0.9rem' }}>{t('Précision sur tes 20 dernières réponses dans chaque fiche (exercices, drills, tests, révisions).', 'Genauigkeit deiner letzten 20 Antworten pro Regel (Übungen, Drills, Tests, Wiederholungen).')}</p>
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
        <h2>{t('Vocabulaire : score par thème', 'Wortschatz: Wert pro Thema')}</h2>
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
          <p className="muted" style={{ fontSize: '0.85rem', margin: '8px 0 0' }}>{t('★ = point faible repéré dans tes évaluations.', '★ = Schwäche aus deinen Prüfungen.')}</p>
        </div>
      </div>
    </div>
  );
}
