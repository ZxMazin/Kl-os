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
import { dateFmt, t } from '../lib/i18n';

export function nextTestDue(tests: TestResult[]): number {
  if (!tests.length) return 0;
  return Math.max(...tests.map((t) => t.ts)) + WEEK_MS;
}

export function TestPage({ store }: { store: Store }) {
  const [started, setStarted] = useState(false);
  const [saved, setSaved] = useState<TestResult | null>(null);
  // auto-évaluation : l'élève prédit son score avant le test, puis compare (calibration)
  const [guess, setGuess] = useState<number | null>(null);
  const isFirst = store.tests.length === 0;
  const due = nextTestDue(store.tests);
  const items = useMemo<SessionItem[]>(() => {
    if (!started) return [];
    const scores = topicScores(store.answers);
    return buildWeeklyTest(scores, isFirst, store.cards).map((x) => ({
      ex: x.ex,
      topic: x.topic,
      level: x.ex.level,
      source: 'test' as const,
      label: x.kind === 'grammar' ? t('Grammaire', 'Grammatik') : t('Vocabulaire', 'Wortschatz'),
      ruleHref: TOPIC_BY_ID.has(x.topic) ? ruleHref(x.topic) : undefined,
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
      ...(guess != null ? { predicted: Math.min(1, guess / (TEST_SIZE.grammar + TEST_SIZE.vocab)) } : {}),
    };
    await addTest(res);
    setSaved(res);
  };

  if (!started) {
    const last = store.tests.length ? store.tests[store.tests.length - 1] : null;
    const N = TEST_SIZE.grammar + TEST_SIZE.vocab;
    const daysLeft = Math.ceil((due - Date.now()) / 86400000);
    return (
      <div>
        <div className="page-head">
          <h1>{t('Test de la semaine', 'Wochentest')}</h1>
          <p>
            {TEST_SIZE.grammar + TEST_SIZE.vocab} {t('questions', 'Fragen')} ({TEST_SIZE.grammar} {t('de grammaire', 'Grammatik')}, {TEST_SIZE.vocab} {t('de vocabulaire', 'Wortschatz')}), {t('environ 10 minutes.', 'etwa 10 Minuten.')}
          </p>
        </div>
        <div className="card">
          {isFirst ? (
            <>
              <h2>{t('Premier test diagnostic', 'Erster Diagnosetest')}</h2>
              <p>{t('Il porte sur les points faibles relevés dans tes deux dernières évaluations :', 'Er behandelt die Schwächen aus deinen letzten beiden Prüfungen:')}</p>
              <ul>
                {FIRST_TEST_TOPICS.map((x) => <li key={x}>{topicName(x)}</li>)}
                <li>{t('Vocabulaire soutenu, termes d’analyse et connecteurs', 'Gehobener Wortschatz, Analysebegriffe und Konnektoren')}</li>
              </ul>
            </>
          ) : (
            <>
              <p>
                {t('Dernier test', 'Letzter Test')}: <strong>{Math.round((last?.score ?? 0) * 100)} %</strong>
                {last ? ` ${t('le', 'am')} ${dateFmt(last.ts)}` : ''} · {t('niveau estimé', 'geschätztes Niveau')} {last?.estimate}.
              </p>
              <p className="muted">
                {t('Les questions sont tirées en priorité dans les fiches où ton score est le plus bas.', 'Die Fragen kommen vor allem aus den Themen, in denen dein Wert am tiefsten ist.')}
                {daysLeft > 0 ? t(` Prochain test conseillé dans ${daysLeft} jour${daysLeft > 1 ? 's' : ''} — tu peux quand même le faire maintenant.`, ` Nächster Test empfohlen in ${daysLeft} Tag${daysLeft > 1 ? 'en' : ''} — du kannst ihn aber auch jetzt schon machen.`, ` Next test recommended in ${daysLeft} day${daysLeft > 1 ? 's' : ''} — but you can take it now anyway.`) : ''}
              </p>
            </>
          )}
          <div className="info-box" style={{ margin: '12px 0' }}>
            <strong>{t('Avant de commencer : combien de bonnes réponses penses-tu obtenir ?', 'Bevor du beginnst: Wie viele richtige Antworten erwartest du?')}</strong>
            <div className="row" style={{ gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
              <input type="range" min={0} max={N} value={guess ?? Math.round(N * 0.7)} onChange={(e) => setGuess(Number(e.target.value))} style={{ flex: 1, minWidth: 160 }} aria-label={t('score prévu', 'erwartete Punktzahl')} />
              <strong style={{ minWidth: 60 }}>{guess == null ? t('glisse ↔', 'schieben ↔') : `${guess} / ${N}`}</strong>
            </div>
            <small className="muted">{t('Facultatif. Comparer ta prévision à ton vrai résultat t’apprend à savoir ce que tu sais vraiment, et donc quoi réviser.', 'Freiwillig. Wenn du deine Schätzung mit dem Ergebnis vergleichst, lernst du einzuschätzen, was du wirklich kannst und was du wiederholen musst.')}</small>
          </div>
          <button className="btn primary" onClick={() => setStarted(true)}>{t('Commencer le test', 'Test starten')}</button>
        </div>
        {store.tests.length > 0 && (
          <div className="section">
            <h2>{t('Historique', 'Verlauf')}</h2>
            <div className="card">
              <div className="list">
                {[...store.tests].reverse().map((x) => (
                  <div className="list-item" key={x.id}>
                    <div className="grow">{dateFmt(x.ts)}</div>
                    <span className="badge lvl">{x.estimate}</span>
                    <strong>{Math.round(x.score * 100)} %</strong>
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
        <h1>{t('Test de la semaine', 'Wochentest')}</h1>
        <p>{t('La correction s’affiche après chaque question. Les erreurs vont dans ton carnet.', 'Die Korrektur erscheint nach jeder Frage. Fehler kommen in dein Fehlerheft.')}</p>
      </div>
      <Session
        items={items}
        onFinish={finish}
        summaryExtra={() =>
          saved && (
            <div style={{ marginTop: 14 }}>
              <p>{t('Niveau estimé', 'Geschätztes Niveau')}: <span className="badge lvl">{saved.estimate}</span></p>
              {saved.predicted != null && <Calibration predicted={saved.predicted} actual={saved.score} total={saved.total} />}
              <h3>{t('Par thème', 'Nach Thema')}</h3>
              <div className="list">
                {Object.entries(saved.byTopic)
                  .sort((a, b) => rate(a[1]) - rate(b[1]))
                  .map(([tp, v]) => (
                    <div className="list-item" key={tp}>
                      <div className="grow">
                        {TOPIC_BY_ID.has(tp) ? <a href={ruleHref(tp)}>{topicName(tp)}</a> : topicName(tp)}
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
            <a className="btn primary" href="#/progres">{t('Voir ma progression', 'Meinen Fortschritt ansehen')}</a>
            <a className="btn" href="#/erreurs/revision">{t('Réviser mes erreurs', 'Meine Fehler wiederholen')}</a>
          </>
        }
      />
    </div>
  );
}

/** Prévision de l'élève vs résultat réel. */
function Calibration({ predicted, actual, total }: { predicted: number; actual: number; total: number }) {
  const p = Math.round(predicted * total);
  const a = Math.round(actual * total);
  const d = a - p;
  const msg =
    Math.abs(d) <= 2
      ? t('Bonne estimation : tu sais où tu en es.', 'Gute Einschätzung: Du weisst, wo du stehst.')
      : d < 0
        ? t('Tu t’es surestimé·e : certaines notions te semblent acquises mais ne le sont pas encore. Les erreurs de ce test sont dans ton carnet : ce sont elles à réviser en premier.', 'Du hast dich überschätzt: Manches scheint dir sicher, ist es aber noch nicht. Die Fehler aus diesem Test sind in deinem Fehlerheft: Wiederhole sie zuerst.')
        : t('Tu t’es sous-estimé·e : tu en sais plus que tu ne le penses. Fais-toi confiance et passe à des exercices plus difficiles.', 'Du hast dich unterschätzt: Du kannst mehr, als du denkst. Trau dir schwierigere Übungen zu.');
  return (
    <div className={`info-box`} style={{ margin: '10px 0' }}>
      <strong>{t('Prévu', 'Erwartet')} : {p} / {total} · {t('obtenu', 'erreicht')} : {a} / {total}</strong>
      <div>{msg}</div>
    </div>
  );
}
