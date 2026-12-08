// Test de positionnement adaptatif : on teste un niveau par blocs de 5 questions,
// on monte si le bloc est réussi (4/5), on descend sinon, jusqu'à trouver le niveau de départ.
import { ALL_GRAMMAR_EXERCISES, BUILTIN_CARDS } from './content';
import { shuffle } from './check';
import { makeVocabExercise } from './vocabEx';
import type { Exercise, Level } from './types';
import { LEVELS } from './types';

export const BLOCK = 5;
export const BLOCK_PASS = 4;
export const START_LEVEL: Level = 'B1';

export interface Placement {
  level: Level; // niveau où commence le parcours
  ts: number;
  skipped?: boolean; // l'élève a choisi de commencer à A1 sans test
  results?: Partial<Record<Level, { ok: number; n: number }>>;
}

export type Results = Partial<Record<Level, { ok: number; n: number }>>;

/** Après un bloc : niveau suivant à tester, ou niveau de départ trouvé. */
/** `levels` : niveaux qui existent dans la matière (l'anglais et le français vont de B1 à C1). */
export function nextStep(results: Results, tested: Level, levels: Level[] = LEVELS): { next: Level } | { placed: Level } {
  const r = results[tested]!;
  const i = levels.indexOf(tested);
  const passed = r.ok >= BLOCK_PASS;
  if (passed) {
    if (i === levels.length - 1) return { placed: tested };
    const up = levels[i + 1];
    // le niveau au-dessus a déjà été raté : on commence là
    if (results[up]) return { placed: up };
    return { next: up };
  }
  if (i <= 0) return { placed: levels[0] ?? tested };
  const down = levels[i - 1];
  if (results[down]) return { placed: tested }; // le niveau en dessous est réussi
  return { next: down };
}

/** 5 questions d'un niveau : grammaire (QCM, trous, ordre, erreur) + 1 question de vocabulaire si possible. */
export function blockItems(level: Level, used: Set<string>, rnd: () => number = Math.random): Exercise[] {
  const grammar = shuffle(
    ALL_GRAMMAR_EXERCISES.map((x) => x.ex).filter(
      (e) => e.level === level && !used.has(e.id) && (e.type === 'gap' || e.type === 'mcq' || e.type === 'order' || e.type === 'error'),
    ),
    rnd,
  );
  const cards = BUILTIN_CARDS.filter((c) => c.level === level);
  const out: Exercise[] = [];
  if (cards.length >= 4) {
    const c = shuffle(cards, rnd)[0];
    const ex = makeVocabExercise(c, c.article && c.pos === 'nom' && rnd() < 0.5 ? 'article' : 'meaning', cards, rnd);
    if (!used.has(ex.id)) out.push(ex);
  }
  for (const e of grammar) {
    if (out.length >= BLOCK) break;
    // pas deux questions de la même fiche dans un bloc (meilleure couverture)
    const topic = e.id.split('-')[0];
    if (out.some((o) => o.id.split('-')[0] === topic) && grammar.length > BLOCK * 2) continue;
    out.push(e);
  }
  for (const e of grammar) if (out.length < BLOCK && !out.includes(e)) out.push(e);
  return shuffle(out, rnd);
}
