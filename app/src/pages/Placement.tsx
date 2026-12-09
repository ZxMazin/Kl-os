import { useMemo, useRef, useState } from 'react';
import { go, type Store } from '../lib/hooks';
import { BLOCK, BLOCK_PASS, blockItems, nextStep, placementLevels, startLevel, type Results } from '../lib/placement';
import { applyPlacement } from '../lib/lessons';
import { recordAnswer } from '../lib/db';
import { sfx } from '../lib/sfx';
import { CURRICULUM } from '../lib/content';
import type { Exercise, Level } from '../lib/types';
import { ExerciseView } from '../components/ExerciseView';
import { LessonFrame } from '../components/LessonFrame';
import { dateFmt, t } from '../lib/i18n';
import { Icon } from '../components/Icon';
import { subjectId } from '../lib/subject';

const DESC: Record<Level, string> = {
  A1: t('Tu découvres l’allemand : on commence par les bases.', 'Du entdeckst Deutsch: Wir beginnen mit den Grundlagen.'),
  A2: t('Tu connais les bases ; on consolide le datif, le passé et les premières subordonnées.', 'Du kennst die Grundlagen; wir festigen den Dativ, die Vergangenheit und die ersten Nebensätze.'),
  B1: t('Tu te débrouilles : on travaille les verbes, l’ordre des mots, les cas et les connecteurs.', 'Du kommst zurecht: Wir arbeiten an Verben, Satzstellung, Kasus und Konnektoren.'),
  B2: t('Bon niveau : phrases complexes, Konjunktiv, passif et lecture.', 'Gutes Niveau: komplexe Sätze, Konjunktiv, Passiv und Lektüre.'),
  C1: t('Très bon niveau : style écrit, nuances et analyse littéraire.', 'Sehr gutes Niveau: Schreibstil, Nuancen und Textanalyse.'),
  C2: t('Excellent niveau : registre soutenu et perfectionnement.', 'Ausgezeichnetes Niveau: gehobene Sprache und Feinschliff.'),
};

/** Écran proposé au premier lancement. */
export function PlacementOffer({ onSkip }: { onSkip: () => void }) {
  return (
    <div className="auth">
      <div className="auth-card" style={{ textAlign: 'center' }}>
        <div style={{ color: 'var(--primary)' }}><Icon name="target" size={60} stroke={1.4} /></div>
        <h1 style={{ color: 'var(--primary)' }}>{t('Quel est ton niveau ?', 'Welches Niveau hast du?')}</h1>
        <p className="muted" style={{ fontWeight: 700 }}>
          {(() => {
            const ls = placementLevels();
            const a = ls[0];
            const b = ls[ls.length - 1];
            return t(`Un test adaptatif de 10 à 20 questions (5 à 8 minutes) mesure ton niveau de ${a} à ${b} et ouvre le parcours directement au bon endroit.`, `Ein adaptiver Test mit 10 bis 20 Fragen (5 bis 8 Minuten) misst dein Niveau von ${a} bis ${b} und öffnet den Lernpfad direkt an der richtigen Stelle.`, `An adaptive test of 10 to 20 questions (5 to 8 minutes) measures your level from ${a} to ${b} and opens the path at the right place.`);
          })()}
        </p>
        <div className="stack" style={{ marginTop: 22 }}>
          <button className="btn primary lg block" onClick={() => go('/niveau')}>{t('Faire le test de niveau', 'Einstufungstest machen')}</button>
          <button className="btn lg block" onClick={onSkip}>{t(`Je débute : commencer au niveau ${placementLevels()[0]}`, `Ich bin Anfänger: bei ${placementLevels()[0]} beginnen`, `I’m a beginner: start at ${placementLevels()[0]}`)}</button>
        </div>
      </div>
    </div>
  );
}

export function PlacementTest({ store }: { store: Store }) {
  const levels = useMemo(() => placementLevels(), []);
  const START_LEVEL = useMemo(() => startLevel(levels), [levels]);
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
    return b.length > 0;
  };

  const finish = async (lv: Level, res: Results) => {
    setPlaced(lv);
    // on n'abaisse jamais un parcours déjà plus avancé
    await applyPlacement({ level: lv, ts: Date.now(), results: res });
    sfx.win();
    setPhase('done');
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
    const step = nextStep(res, level, levels);
    if ('next' in step) {
      // sécurité : plus de questions disponibles à ce niveau → on s'arrête au niveau actuel
      if (!startBlock(step.next)) await finish(level, res);
    } else await finish(step.placed, res);
  };

  const close = () => go('/');

  if (phase === 'intro')
    return (
      <LessonFrame onClose={close}>
        <div style={{ textAlign: 'center', paddingTop: 20 }}>
          <div style={{ color: 'var(--primary)' }}><Icon name="target" size={52} stroke={1.4} /></div>
          <h1 className="lesson-title">{t('Test de niveau', 'Einstufungstest')}</h1>
          <p style={{ fontWeight: 700 }}>
            {t('Les questions s’adaptent à tes réponses : on commence au niveau', 'Die Fragen passen sich deinen Antworten an: Wir beginnen bei Niveau')} {START_LEVEL}, {t('on monte si tu réussis', 'es geht nach oben, wenn du es schaffst')} ({BLOCK_PASS} {t('sur', 'von')} {BLOCK}), {t('on descend sinon.', 'sonst nach unten.')}
          </p>
          <p className="muted">
            {t('Pas de correction pendant le test et pas d’aide : si tu ne sais pas, touche « Je ne sais pas ». Les questions ratées ne vont pas dans ton carnet d’erreurs.', 'Keine Korrektur und keine Hilfe während des Tests: Wenn du es nicht weisst, tippe auf „Weiss ich nicht“. Falsche Antworten kommen nicht in dein Fehlerheft.')}
          </p>
          {prev && !prev.skipped && <div className="info-box" style={{ margin: '14px 0' }}>{t('Dernier résultat : niveau', 'Letztes Ergebnis: Niveau')} {prev.level} {t('le', 'am')} {dateFmt(prev.ts)}. {t('Refaire le test ne supprime jamais ta progression.', 'Ein neuer Test löscht deinen Fortschritt nie.')}</div>}
        </div>
        <div className="check-actions ex-actions">
          <button className="btn primary lg" autoFocus onClick={() => { startBlock(START_LEVEL); setPhase('run'); }}>{t('Commencer', 'Starten')}</button>
        </div>
      </LessonFrame>
    );

  if (phase === 'done' && placed) {
    const sec = CURRICULUM.find((s) => s.id === placed) ?? CURRICULUM[0];
    return (
      <div className="lesson-screen">
        <div className="lesson-body" style={{ paddingBottom: 140 }}>
          <div className="result">
            <div className="big"><Icon name="level" size={56} stroke={1.4} /></div>
            <p className="muted" style={{ fontWeight: 800, margin: 0 }}>{t('Ton parcours commence au niveau', 'Dein Lernpfad beginnt bei Niveau')}</p>
            <div style={{ fontSize: '4.5rem', fontWeight: 900, color: sec?.color, lineHeight: 1.1 }}>{placed}</div>
            <h2 style={{ marginTop: 6 }}>{sec?.title}</h2>
            {subjectId() === 'de' && <p style={{ fontWeight: 700 }}>{DESC[placed]}</p>}
            <div className="cefr" style={{ margin: '20px 0' }}>
              {levels.map((l) => {
                const r = results[l];
                const s = CURRICULUM.find((x) => x.id === l) ?? sec;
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
              {levels.indexOf(placed) > 0 ? t(`Les niveaux avant ${placed} sont validés dans le parcours. `, `Die Niveaus vor ${placed} sind im Lernpfad abgeschlossen. `, `The levels before ${placed} are complete on the path. `) : ''}
              {t('Résultat sur', 'Ergebnis aus')} {answered} {t('questions. Tu peux refaire le test dans ton profil.', 'Fragen. Du kannst den Test in deinem Profil wiederholen.')}
            </p>
          </div>
        </div>
        <div className="check-bar row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn primary lg" autoFocus onClick={close}>{t('Commencer le parcours', 'Lernpfad starten')}</button>
        </div>
      </div>
    );
  }

  const ex = items[i];
  const testedCount = Object.keys(results).length;
  // estimation : au plus ~4 blocs
  const progress = Math.min(0.95, answered / (BLOCK * Math.max(3, testedCount + 2)));
  if (!ex)
    return (
      <LessonFrame onClose={close}>
        <p style={{ textAlign: 'center', fontWeight: 700, paddingTop: 40 }}>{t('Chargement…', 'Laden…')}</p>
      </LessonFrame>
    );
  return (
    <LessonFrame onClose={() => confirm(t('Quitter le test de niveau ? Il faudra le recommencer.', 'Einstufungstest beenden? Du musst ihn dann neu beginnen.')) && close()} progress={progress}>
      <div className="row between" style={{ marginBottom: 8 }}>
        <span className="badge lvl">{t('Niveau testé', 'Getestetes Niveau')}: {level}</span>
        <span className="muted" style={{ fontWeight: 800 }}>{t('Question', 'Frage')} {i + 1}/{items.length}</span>
      </div>
      <ExerciseView key={`${level}-${i}`} ex={ex} silent onDone={(o) => answer(o.correct, o.given)} />
      <div className="row" style={{ justifyContent: 'center', marginTop: 18 }}>
        <button className="btn ghost small" onClick={() => answer(false, '')}>{t('Je ne sais pas', 'Weiss ich nicht')}</button>
      </div>
    </LessonFrame>
  );
}
