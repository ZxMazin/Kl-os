import { useEffect, useMemo, useRef, useState } from 'react';
import type { Store } from '../lib/hooks';
import { MODULES, TOPICS, TOPIC_BY_ID, topicLevels } from '../lib/content';
import { isTierUnlocked, PASS, rate, topicScores } from '../lib/stats';
import { saveTierResult, getKv, setKv, recordAnswer } from '../lib/db';
import { shuffle } from '../lib/check';
import { RuleSheet } from '../components/Rich';
import { TheoryPager } from '../components/Theory';
import { Session, type SessionItem } from '../components/Session';
import { ExerciseView, type Outcome } from '../components/ExerciseView';
import { DRILLS } from '../lib/drills';
import type { GapEx, Level } from '../lib/types';
import type { Finish } from './Lesson';
import { addXp } from '../lib/db';
import { t as tr } from '../lib/i18n';
import { Icon } from '../components/Icon';
import { levelShort, subject } from '../lib/subject';

export const ruleHref = (topic: string) => `#/grammaire/${topic}`;

export function GrammarIndex({ store }: { store: Store }) {
  const scores = useMemo(() => topicScores(store.answers), [store.answers]);
  return (
    <div>
      <div className="page-head">
        <h1>{subject().id === 'de' ? tr('Grammaire', 'Grammatik') : 'Fiches de cours'}</h1>
        <p>{tr('Chaque fiche : la règle, puis des exercices par palier. Le palier suivant s’ouvre à 80 %.', 'Jede Regel: zuerst die Erklärung, dann Übungen nach Stufen. Die nächste Stufe öffnet sich bei 80 %.')}</p>
      </div>
      <DrillList />
      {MODULES.map((m) => (
        <div className="section" key={m.id}>
          <div className="section-title">
            <h2>{m.title}</h2>
          </div>
          <div className="card">
            <div className="list">
              {TOPICS.filter((t) => t.module === m.id).map((t) => {
                const levels = topicLevels(t);
                const s = scores.get(t.id);
                return (
                  <a className="list-item" href={`#/grammaire/${t.id}`} key={t.id}>
                    <div className="grow">
                      <div className="row" style={{ gap: 6 }}>
                        <strong>{t.title}</strong>
                        {t.focus && <span className="badge focus">{tr('point faible', 'Schwäche')}</span>}
                      </div>
                      <div className="sub">{t.summary}</div>
                    </div>
                    <div className="row hide-mobile" style={{ gap: 4 }}>
                      {levels.map((l) => {
                        const tier = store.tiers.find((x) => x.topic === t.id && x.level === l);
                        const open = isTierUnlocked(t.id, levels, l, store.tiers);
                        return (
                          <span key={l} className={`badge ${tier && tier.best >= PASS ? 'ok' : open ? 'lvl' : ''}`}>
                            {open ? null : <Icon name="lock" size={13} />} {levelShort(l)}
                          </span>
                        );
                      })}
                    </div>
                    {s && s.n >= 3 && <span className={`badge ${rate(s) >= 0.8 ? 'ok' : rate(s) < 0.5 ? 'bad' : ''}`}>{Math.round(rate(s) * 100)} %</span>}
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function DrillList() {
  if (!subject().drills) return null;
  return <DrillListInner />;
}
function DrillListInner() {
  const [best, setBest] = useState<Record<string, number>>({});
  useEffect(() => {
    Promise.all(DRILLS.map((d) => getKv<{ best: number }>(`drill:${d.id}`))).then((r) =>
      setBest(Object.fromEntries(DRILLS.map((d, i) => [d.id, r[i]?.best ?? 0]))),
    );
  }, []);
  return (
    <div className="section" style={{ marginTop: 0 }}>
      <div className="section-title">
        <h2>{tr('Drills chronométrés', 'Zeit-Drills')}</h2>
        <small>{tr('pour automatiser', 'zum Automatisieren')}</small>
      </div>
      <div className="grid grid-2">
        {DRILLS.map((d) => (
          <a className="card" href={`#/drill/${d.id}`} key={d.id} style={{ color: 'inherit', textDecoration: 'none' }}>
            <div className="row between">
              <strong className="row" style={{ gap: 8 }}><Icon name="timer" size={18} /> {d.title}</strong>
              {best[d.id] ? <span className="badge">record : {best[d.id]}</span> : null}
            </div>
            <div className="muted" style={{ fontSize: '0.9rem' }}>{d.description}</div>
          </a>
        ))}
      </div>
    </div>
  );
}

export function TopicPage({ id, store }: { id: string; store: Store }) {
  const t = TOPIC_BY_ID.get(id);
  if (!t) return <NotFound />;
  const levels = topicLevels(t);
  const mod = MODULES.find((m) => m.id === t.module);
  return (
    <div>
      <a className="back" href="#/grammaire">← {tr('Grammaire', 'Grammatik')}{mod ? ` · ${mod.title}` : ''}</a>
      <div className="page-head">
        <div className="row" style={{ gap: 8 }}>
          <h1 style={{ margin: 0 }}>{t.title}</h1>
          {t.focus && <span className="badge focus">{tr('point faible', 'Schwäche')}</span>}
        </div>
        <p>{t.summary}</p>
      </div>
      <div className="card">
        <h2>{tr('Exercices', 'Übungen')}</h2>
        <div className="grid grid-3">
          {levels.map((l) => {
            const tier = store.tiers.find((x) => x.topic === t.id && x.level === l);
            const open = isTierUnlocked(t.id, levels, l, store.tiers);
            const n = t.exercises.filter((e) => e.level === l).length;
            const prev = levels[levels.indexOf(l) - 1];
            return (
              <div key={l} className="card" style={{ boxShadow: 'none' }}>
                <div className="row between">
                  <strong>{tr('Palier', 'Stufe')} {l}</strong>
                  {tier && <span className={`badge ${tier.best >= PASS ? 'ok' : ''}`}>{tr('meilleur', 'Bestwert')}: {Math.round(tier.best * 100)} %</span>}
                </div>
                <div className="muted" style={{ fontSize: '0.88rem', margin: '4px 0 10px' }}>
                  {n} {tr('exercices', 'Übungen')}{!open && prev ? tr(` · s’ouvre à 80 % en ${prev}`, ` · öffnet sich bei 80 % in ${prev}`, ` · opens at 80% in ${prev}`) : ''}
                </div>
                {open ? (
                  <a className={`btn ${tier && tier.best >= PASS ? '' : 'primary'} block`} href={`#/grammaire/${t.id}/${l}`}>
                    {tier ? tr('Refaire', 'Wiederholen') : tr('Commencer', 'Starten')}
                  </a>
                ) : (
                  <button className="btn block" disabled><Icon name="lock" size={16} /> {tr('Verrouillé', 'Gesperrt')}</button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className="card">
        <h2>{tr('La règle', 'Die Regel')}</h2>
        <RuleSheet blocks={t.rule} />
      </div>
    </div>
  );
}

export function GrammarPractice({ id, level }: { id: string; level: Level }) {
  const t = TOPIC_BY_ID.get(id);
  const [seed, setSeed] = useState(0);
  // théorie d'abord (une fois par visite)
  const [learn, setLearn] = useState(true);
  const items = useMemo<SessionItem[]>(() => {
    if (!t) return [];
    return shuffle(t.exercises.filter((e) => e.level === level))
      .slice(0, 12)
      .map((ex) => ({ ex, topic: t.id, level, source: 'grammar' as const, ruleHref: ruleHref(t.id) }));
    // seed : recommencer = nouveau tirage
  }, [t, level, seed]);
  if (!t) return <NotFound />;
  const levels = topicLevels(t);
  const next = levels[levels.indexOf(level) + 1];
  if (learn)
    return (
      <div>
        <a className="back" href={`#/grammaire/${t.id}`}>← {t.title}</a>
        <TheoryPager topic={t} onDone={() => setLearn(false)} intro={`${t.summary} — ${tr('palier', 'Stufe')} ${levelShort(level)}`} />
      </div>
    );
  return (
    <div>
      <a className="back" href={`#/grammaire/${t.id}`}>← {t.title}</a>
      <div className="page-head">
        <h1>{t.title} · {levelShort(level)}</h1>
      </div>
      <Session
        key={seed}
        items={items}
        onFinish={(r) => saveTierResult(t.id, level, r.ok / r.total)}
        summaryExtra={(r) =>
          r.ok / r.total >= PASS ? (
            <p style={{ marginTop: 12 }}>
              <strong>{tr('Palier réussi.', 'Stufe geschafft.')}</strong> {next ? tr(`Le palier ${next} est ouvert.`, `Stufe ${next} ist offen.`, `Stage ${next} is open.`) : tr('Tu as terminé tous les paliers de cette fiche.', 'Du hast alle Stufen dieser Regel abgeschlossen.')}
            </p>
          ) : (
            <p style={{ marginTop: 12 }}>
              {tr('Il faut 80 % pour valider ce palier. Relis la fiche, puis recommence.', 'Du brauchst 80 %, um diese Stufe zu bestehen. Lies die Regel nochmal und versuch es erneut.')}
            </p>
          )
        }
        actions={
          <>
            <button className="btn" onClick={() => setSeed((s) => s + 1)}>{tr('Recommencer', 'Nochmal')}</button>
            {next && <a className="btn primary" href={`#/grammaire/${t.id}/${next}`}>{tr('Palier', 'Stufe')} {next}</a>}
            <a className="btn" href={`#/grammaire/${t.id}`}>{tr('Retour à la fiche', 'Zurück zur Regel')}</a>
          </>
        }
      />
    </div>
  );
}

export function DrillRun({ id, seconds, embedded, onComplete }: { id: string; seconds: number; embedded?: boolean; onComplete?: Finish }) {
  const d = DRILLS.find((x) => x.id === id);
  const [phase, setPhase] = useState<'ready' | 'run' | 'end'>('ready');
  const [left, setLeft] = useState(seconds);
  const [ex, setEx] = useState<GapEx | null>(null);
  const [n, setN] = useState(0);
  const [stats, setStats] = useState({ ok: 0, total: 0 });
  const [best, setBest] = useState(0);
  const [isRecord, setIsRecord] = useState(false);
  const statsRef = useRef(stats);
  statsRef.current = stats;
  const misses = useRef<{ q: string; a: string; why?: string }[]>([]);

  useEffect(() => {
    getKv<{ best: number }>(`drill:${id}`).then((r) => setBest(r?.best ?? 0));
  }, [id]);

  useEffect(() => {
    if (phase !== 'run') return;
    const t = setInterval(() => setLeft((l) => l - 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => {
    if (phase === 'run' && left <= 0) {
      setPhase('end');
      const ok = statsRef.current.ok;
      if (ok > best) {
        setIsRecord(true);
        setBest(ok);
      }
      setKv(`drill:${id}`, { best: Math.max(best, ok), last: ok, ts: Date.now() });
      if (ok > 0) addXp(Math.min(ok, 30), `drill:${id}`);
    }
  }, [left, phase, best, id]);

  if (!d) return <NotFound />;

  const start = () => {
    misses.current = [];
    setStats({ ok: 0, total: 0 });
    setLeft(seconds);
    setIsRecord(false);
    setEx(d.make(Math.random));
    setN((x) => x + 1);
    setPhase('run');
  };

  const done = (o: Outcome) => {
    if (!ex) return;
    recordAnswer({ source: 'drill', topic: d.topic, level: 'B1', ex, correct: o.correct, given: o.given });
    if (!o.correct) {
      let i = 0;
      misses.current.push({ q: ex.q, a: ex.q.replace(/___/g, () => ex.a[i++][0]), why: ex.why });
    }
    setStats((s) => ({ ok: s.ok + (o.correct ? 1 : 0), total: s.total + 1 }));
    if (phase === 'run') {
      setEx(d.make(Math.random));
      setN((x) => x + 1);
    }
  };

  return (
    <div>
      {!embedded && <a className="back" href="#/pratique">{tr('← Pratique', '← Üben')}</a>}
      <div className="page-head">
        <h1>{d.title}</h1>
        <p>{d.description} {tr('Réponds le plus vite possible :', 'Antworte so schnell wie möglich:')} {seconds} {tr('secondes.', 'Sekunden.')}</p>
      </div>
      {phase === 'ready' && (
        <div className="card">
          <p>{tr('Record actuel', 'Aktueller Rekord')}: <strong>{best}</strong> {tr('bonnes réponses.', 'richtige Antworten.')}</p>
          <p className="muted">{tr('Astuce : tape ta réponse puis Entrée. Les erreurs vont dans ton carnet.', 'Tipp: Antwort eintippen und Enter drücken. Fehler kommen in dein Fehlerheft.')}</p>
          <button className="btn primary" onClick={start} autoFocus>{tr('Démarrer', 'Starten')}</button>
          {!embedded && <a className="btn ghost" href={`#/grammaire/${d.topic}`}>{tr('Voir la fiche', 'Regel ansehen')}</a>}
        </div>
      )}
      {phase === 'run' && ex && (
        <div>
          <div className="progress-top">
            <span className={`timer ${left <= 10 ? 'low' : ''}`}>{Math.max(0, left)} s</span>
            <div className="bar"><span style={{ width: `${(left / seconds) * 100}%` }} /></div>
            <span className="badge ok">{stats.ok} ✓</span>
          </div>
          <div className="card">
            <ExerciseView key={n} ex={ex} onDone={done} autoAdvance ruleHref={`#/grammaire/${d.topic}`} />
          </div>
        </div>
      )}
      {phase === 'end' && (
        <div className="stack">
          <div className="card">
            <div className="row between">
              <div className="stat">
                <span className="v">{stats.ok}</span>
                <span className="l">{tr('bonnes réponses sur', 'richtige Antworten von')} {stats.total}</span>
              </div>
              {isRecord ? <span className="badge ok">{tr('Nouveau record !', 'Neuer Rekord!')}</span> : <span className="badge">{tr('record', 'Rekord')}: {best}</span>}
            </div>
          </div>
          {misses.current.length > 0 && (
            <div className="card">
              <h2>{tr('Erreurs', 'Fehler')}</h2>
              <div className="list">
                {misses.current.map((m, i) => (
                  <div className="list-item" key={i}>
                    <div className="grow">
                      <strong>{m.a}</strong>
                      {m.why && <div className="sub">{m.why}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="row">
            {onComplete ? (
              <>
                <button className="btn" onClick={start}>{tr('Rejouer', 'Nochmal spielen')}</button>
                <button
                  className="btn primary lg"
                  onClick={() =>
                    onComplete({
                      score: stats.total ? stats.ok / stats.total : 0,
                      xp: stats.ok * 5 + Math.min(stats.ok, 30),
                      ms: seconds * 1000,
                      passed: stats.ok >= 8 && stats.ok / Math.max(1, stats.total) >= 0.7,
                      detail: tr(`${stats.ok} bonnes réponses — il en faut 8 (70 % de réussite) pour valider.`, `${stats.ok} richtige Antworten — du brauchst 8 (70 % richtig), um zu bestehen.`, `${stats.ok} correct answers — you need 8 (70% success) to pass.`),
                    })
                  }
                >
                  {tr('Terminer', 'Beenden')}
                </button>
              </>
            ) : (
              <>
                <button className="btn primary" onClick={start}>{tr('Rejouer', 'Nochmal spielen')}</button>
                <a className="btn" href="#/pratique">{tr('Retour', 'Zurück')}</a>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function NotFound() {
  return (
    <div className="card empty">
      {tr('Page introuvable.', 'Seite nicht gefunden.')} <a href="#/">{tr('Retour à l’accueil', 'Zurück zur Startseite')}</a>
    </div>
  );
}
