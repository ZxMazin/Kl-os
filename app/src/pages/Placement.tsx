import { useRef, useState } from 'react';
import { go, type Store } from '../lib/hooks';
import { BLOCK, BLOCK_PASS, START_LEVEL, blockItems, nextStep, type Results } from '../lib/placement';
import { applyPlacement } from '../lib/lessons';
import { recordAnswer } from '../lib/db';
import { sfx } from '../lib/sfx';
import { CURRICULUM } from '../lib/content';
import type { Exercise, Level } from '../lib/types';
import { LEVELS } from '../lib/types';
import { ExerciseView } from '../components/ExerciseView';
import { LessonFrame } from '../components/LessonFrame';

const DESC: Record<Level, string> = {
  A1: 'Tu découvres l’allemand : on commence par les bases.',
  A2: 'Tu connais les bases ; on consolide le datif, le passé et les premières subordonnées.',
  B1: 'Tu te débrouilles : on travaille les verbes, l’ordre des mots, les cas et les connecteurs.',
  B2: 'Bon niveau : phrases complexes, Konjunktiv, passif et lecture.',
  C1: 'Très bon niveau : style écrit, nuances et analyse littéraire.',
  C2: 'Excellent niveau : registre soutenu et perfectionnement.',
};

/** Écran proposé au premier lancement. */
export function PlacementOffer({ onSkip }: { onSkip: () => void }) {
  return (
    <div className="auth">
      <div className="auth-card" style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '4rem' }}>🎯</div>
        <h1 style={{ color: 'var(--primary)' }}>Quel est ton niveau ?</h1>
        <p className="muted" style={{ fontWeight: 700 }}>
          Un test adaptatif de 10 à 20 questions (5 à 8 minutes) mesure ton niveau de A1 à C2 et ouvre le parcours directement au bon endroit.
        </p>
        <div className="stack" style={{ marginTop: 22 }}>
          <button className="btn primary lg block" onClick={() => go('/niveau')}>Faire le test de niveau</button>
          <button className="btn lg block" onClick={onSkip}>Je débute : commencer au niveau A1</button>
        </div>
      </div>
    </div>
  );
}

export function PlacementTest({ store }: { store: Store }) {
  const [phase, setPhase] = useState<'intro' | 'run' | 'done'>('intro');
  const [level, setLevel] = useState<Level>(START_LEVEL);
  const [items, setItems] = useState<Exercise[]>([]);
  const [i, setI] = useState(0);
  const [blockOk, setBlockOk] = useState(0);
  const [results, setResults] = useState<Results>({});
  const [placed, setPlaced] = useState<Level | null>(null);
  const [answered, setAnswered] = useState(0);
  const used = useRef(new Set<string>());
  const prev = store.placement;

  const startBlock = (l: Level) => {
    const b = blockItems(l, used.current);
    b.forEach((e) => used.current.add(e.id));
    setLevel(l);
    setItems(b);
    setI(0);
    setBlockOk(0);
  };

  const answer = async (correct: boolean, given: string) => {
    const ex = items[i];
    setAnswered((a) => a + 1);
    await recordAnswer({ source: 'test', topic: 'placement', level, ex, correct, given, noErrorLog: true });
    const ok = blockOk + (correct ? 1 : 0);
    if (i + 1 < items.length) {
      setBlockOk(ok);
      setI(i + 1);
      return;
    }
    const res = { ...results, [level]: { ok, n: items.length } };
    setResults(res);
    const step = nextStep(res, level);
    if ('next' in step) startBlock(step.next);
    else {
      setPlaced(step.placed);
      // on n'abaisse jamais un parcours déjà plus avancé
      await applyPlacement({ level: step.placed, ts: Date.now(), results: res });
      sfx.win();
      setPhase('done');
    }
  };

  const close = () => go('/');

  if (phase === 'intro')
    return (
      <LessonFrame onClose={close}>
        <div style={{ textAlign: 'center', paddingTop: 20 }}>
          <div style={{ fontSize: '3.5rem' }}>🎯</div>
          <h1 className="lesson-title">Test de niveau</h1>
          <p style={{ fontWeight: 700 }}>
            Les questions s’adaptent à tes réponses : on commence au niveau {START_LEVEL}, on monte si tu réussis ({BLOCK_PASS} sur {BLOCK}), on descend sinon.
          </p>
          <p className="muted">
            Pas de correction pendant le test et pas d’aide : si tu ne sais pas, touche « Je ne sais pas ». Les questions ratées ne vont pas dans ton carnet d’erreurs.
          </p>
          {prev && !prev.skipped && <div className="info-box" style={{ margin: '14px 0' }}>Dernier résultat : niveau {prev.level} le {new Date(prev.ts).toLocaleDateString('fr-CH')}. Refaire le test ne supprime jamais ta progression.</div>}
        </div>
        <div className="check-actions ex-actions">
          <button className="btn primary lg" autoFocus onClick={() => { startBlock(START_LEVEL); setPhase('run'); }}>Commencer</button>
        </div>
      </LessonFrame>
    );

  if (phase === 'done' && placed) {
    const sec = CURRICULUM.find((s) => s.id === placed)!;
    return (
      <div className="lesson-screen">
        <div className="lesson-body" style={{ paddingBottom: 140 }}>
          <div className="result">
            <div className="big">🎓</div>
            <p className="muted" style={{ fontWeight: 800, margin: 0 }}>Ton parcours commence au niveau</p>
            <div style={{ fontSize: '4.5rem', fontWeight: 900, color: sec.color, lineHeight: 1.1 }}>{placed}</div>
            <h2 style={{ marginTop: 6 }}>{sec.title}</h2>
            <p style={{ fontWeight: 700 }}>{DESC[placed]}</p>
            <div className="cefr" style={{ margin: '20px 0' }}>
              {LEVELS.map((l) => {
                const r = results[l];
                const s = CURRICULUM.find((x) => x.id === l)!;
                const passed = r && r.ok >= BLOCK_PASS;
                return (
                  <div key={l} className={`cefr-step ${passed ? 'done' : ''} ${l === placed ? 'now' : ''}`} style={{ color: passed || l === placed ? s.color : undefined, background: passed ? s.color : undefined }}>
                    {l}
                    <small>{r ? `${r.ok}/${r.n}` : '—'}</small>
                  </div>
                );
              })}
            </div>
            <p className="muted" style={{ fontSize: '0.9rem', fontWeight: 700 }}>
              {LEVELS.indexOf(placed) > 0 ? `Les niveaux avant ${placed} sont validés dans le parcours. ` : ''}
              Résultat sur {answered} questions. Tu peux refaire le test dans ton profil.
            </p>
          </div>
        </div>
        <div className="check-bar row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn primary lg" autoFocus onClick={close}>Commencer le parcours</button>
        </div>
      </div>
    );
  }

  const ex = items[i];
  const testedCount = Object.keys(results).length;
  // estimation : au plus ~4 blocs
  const progress = Math.min(0.95, answered / (BLOCK * Math.max(3, testedCount + 2)));
  if (!ex) return null;
  return (
    <LessonFrame onClose={() => confirm('Quitter le test de niveau ? Il faudra le recommencer.') && close()} progress={progress}>
      <div className="row between" style={{ marginBottom: 8 }}>
        <span className="badge lvl">Niveau testé : {level}</span>
        <span className="muted" style={{ fontWeight: 800 }}>Question {i + 1}/{items.length}</span>
      </div>
      <ExerciseView key={`${level}-${i}`} ex={ex} silent onDone={(o) => answer(o.correct, o.given)} />
      <div className="row" style={{ justifyContent: 'center', marginTop: 18 }}>
        <button className="btn ghost small" onClick={() => answer(false, '')}>Je ne sais pas</button>
      </div>
    </LessonFrame>
  );
}
