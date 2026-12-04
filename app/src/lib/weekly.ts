import type { Exercise, Level, VocabCard } from './types';
import { shuffle } from './check';
import { ALL_GRAMMAR_EXERCISES, BUILTIN_CARDS, DECK_BY_ID, TOPIC_BY_ID } from './content';
import { kindsFor, makeVocabExercise } from './vocabEx';
import { rate, type Acc } from './stats';
import { subjectId } from './subject';
import { TOPICS } from './content';

export interface TestItem {
  ex: Exercise;
  /** fiche de grammaire ou deck de vocabulaire */
  topic: string;
  kind: 'grammar' | 'vocab';
}

export const TEST_SIZE = { grammar: 14, vocab: 6 };
export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Points faibles tirés de tes deux dernières évaluations : base du premier test. */
const DE_FIRST_TEST_TOPICS = [
  'konnektoren',
  'hs-ns',
  'nominalisierung',
  'konsekutiv',
  'praesens',
  'verbzweit',
  'verbletzt',
  'praepositionen',
  'adjektivdeklination',
  'nomen',
];

/** Premier test : en allemand, les points faibles des évaluations ; ailleurs, les fiches marquées « focus ». */
export const FIRST_TEST_TOPICS: string[] = subjectId() === 'de' ? DE_FIRST_TEST_TOPICS : TOPICS.filter((t) => t.focus).map((t) => t.id);

// La transformation libre demande une auto-évaluation : on l'exclut du test.
const testable = (e: Exercise) => e.type !== 'transform';

function pickFrom<T>(arr: T[], n: number, rnd: () => number): T[] {
  return shuffle(arr, rnd).slice(0, n);
}

/**
 * Compose le test hebdomadaire.
 * - 1er test : uniquement tes points faibles connus, un mélange de B1/B2/C1.
 * - ensuite : les fiches sont tirées au sort avec un poids plus grand
 *   quand le score est bas ou que la fiche est un point faible.
 */
export function buildWeeklyTest(
  scores: Map<string, Acc>,
  isFirst: boolean,
  customCards: VocabCard[] = [],
  rnd: () => number = Math.random,
): TestItem[] {
  const pool = ALL_GRAMMAR_EXERCISES.filter(({ ex }) => testable(ex));
  const levelPlan: Level[] = ['B1', 'B1', 'B1', 'B1', 'B1', 'B2', 'B2', 'B2', 'B2', 'B2', 'B2', 'C1', 'C1', 'C1'];

  let topicIds: string[];
  if (isFirst) {
    topicIds = FIRST_TEST_TOPICS;
  } else {
    const weighted: string[] = [];
    for (const t of new Set(pool.map((p) => p.topic.id))) {
      const s = scores.get(t);
      const score = s && s.n >= 3 ? rate(s) : 0.5;
      const w = 1 + Math.round((1 - score) * 4) + (TOPIC_BY_ID.get(t)?.focus ? 1 : 0);
      for (let i = 0; i < w; i++) weighted.push(t);
    }
    topicIds = weighted;
  }

  const items: TestItem[] = [];
  const used = new Set<string>();
  let guard = 0;
  let li = 0;
  while (items.length < TEST_SIZE.grammar && guard++ < 500) {
    const topic = topicIds[Math.floor(rnd() * topicIds.length)];
    const level = levelPlan[li % levelPlan.length];
    let cands = pool.filter((p) => p.topic.id === topic && p.ex.level === level && !used.has(p.ex.id));
    if (!cands.length) cands = pool.filter((p) => p.topic.id === topic && !used.has(p.ex.id));
    if (!cands.length) continue;
    const c = pickFrom(cands, 1, rnd)[0];
    used.add(c.ex.id);
    items.push({ ex: c.ex, topic: c.topic.id, kind: 'grammar' });
    li++;
  }

  const cards = [...BUILTIN_CARDS, ...customCards];
  const vocabPool = isFirst ? cards.filter((c) => DECK_BY_ID.get(c.deck)?.focus) : cards;
  const vcards = pickFrom(vocabPool, TEST_SIZE.vocab, rnd);
  for (const c of vcards) {
    // pas de traduction libre dans le test : QCM, article, pluriel, contexte
    const kinds = kindsFor(c).filter((k) => k !== 'translate' && k !== 'forms');
    const kind = kinds[Math.floor(rnd() * kinds.length)] ?? 'meaning';
    items.push({ ex: makeVocabExercise(c, kind, cards, rnd), topic: c.deck, kind: 'vocab' });
  }
  return items;
}
