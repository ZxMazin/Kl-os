import { describe, expect, it } from 'vitest';
import { ALL_GRAMMAR_EXERCISES, BUILTIN_CARDS, DECKS, MODULES, TOPICS, TOPIC_BY_ID, VOCAB_SETS } from '../app/src/lib/content';
import { checkAnswer, type UserAnswer } from '../app/src/lib/check';
import { kindsFor, makeVocabExercise } from '../app/src/lib/vocabEx';
import { buildWeeklyTest, FIRST_TEST_TOPICS } from '../app/src/lib/weekly';
import { seeded } from '../app/src/lib/drills';
import type { Exercise } from '../app/src/lib/types';

/** La réponse modèle de chaque exercice doit être jugée juste. */
function modelAnswer(ex: Exercise): UserAnswer {
  switch (ex.type) {
    case 'gap': return { kind: 'gaps', values: ex.a.map((a) => a[0]) };
    case 'mcq': return { kind: 'choice', index: ex.a };
    case 'transform':
    case 'error': return { kind: 'text', value: ex.a[0] };
    case 'order': return { kind: 'order', tokens: ex.words };
    case 'classify': return { kind: 'classify', picks: ex.items.map((i) => i[1]) };
  }
}

function validate(ex: Exercise, where: string) {
  const ctx = `${where} › ${ex.id}`;
  expect(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], ctx).toContain(ex.level);
  switch (ex.type) {
    case 'gap':
      expect(ex.q.split('___').length - 1, ctx).toBe(ex.a.length);
      ex.a.forEach((acc) => {
        expect(acc.length, ctx).toBeGreaterThan(0);
        acc.forEach((s) => expect(s.trim(), ctx).not.toBe(''));
      });
      break;
    case 'mcq':
      expect(ex.a, ctx).toBeGreaterThanOrEqual(0);
      expect(ex.a, ctx).toBeLessThan(ex.options.length);
      expect(new Set(ex.options).size, ctx).toBe(ex.options.length);
      break;
    case 'transform':
      expect(ex.a.length, ctx).toBeGreaterThan(0);
      break;
    case 'error':
      expect(ex.a.length, ctx).toBeGreaterThan(0);
      expect(checkAnswer(ex, { kind: 'text', value: ex.q }).verdict, `${ctx} : la phrase fautive est déjà juste`).not.toBe('ok');
      break;
    case 'order':
      expect(ex.words.length, ctx).toBeGreaterThan(1);
      for (const alt of ex.a ?? [])
        expect([...alt.split(' ')].map((w) => w.toLowerCase()).sort(), `${ctx} : variante ≠ mêmes mots`).toEqual(
          ex.words.map((w) => w.toLowerCase()).sort(),
        );
      break;
    case 'classify':
      ex.items.forEach(([, c]) => expect(ex.cats, ctx).toContain(c));
      break;
  }
  expect(checkAnswer(ex, modelAnswer(ex)).verdict, `${ctx} : réponse modèle refusée`).toBe('ok');
}

describe('contenu de grammaire', () => {
  it('chaque fiche appartient à un module et a une règle', () => {
    expect(TOPICS.length).toBeGreaterThanOrEqual(20);
    expect(BUILTIN_CARDS.length).toBeGreaterThanOrEqual(150);
    const mods = new Set(MODULES.map((m) => m.id));
    for (const t of TOPICS) {
      expect(mods, t.id).toContain(t.module);
      expect(t.rule.length, t.id).toBeGreaterThan(0);
      expect(t.exercises.length, t.id).toBeGreaterThanOrEqual(8);
    }
  });
  it('identifiants uniques', () => {
    const ids = [...ALL_GRAMMAR_EXERCISES.map((e) => e.ex.id), ...VOCAB_SETS.flatMap((s) => s.exercises.map((e) => e.id))];
    const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect(dup).toEqual([]);
  });
  it('exercices bien formés et réponses modèles acceptées', () => {
    for (const { ex, topic } of ALL_GRAMMAR_EXERCISES) validate(ex, topic.id);
  });
  it('les points faibles du premier test existent', () => {
    for (const t of FIRST_TEST_TOPICS) expect(TOPIC_BY_ID.has(t), t).toBe(true);
  });
});

describe('contenu de vocabulaire', () => {
  it('cartes valides', () => {
    const ids = new Set<string>();
    for (const c of BUILTIN_CARDS) {
      expect(ids.has(c.id), c.id).toBe(false);
      ids.add(c.id);
      if (c.pos === 'nom') expect(c.article, c.id).toBeTruthy();
      if (c.forms) expect(c.forms.p2 && c.forms.prt, c.id).toBeTruthy();
    }
    for (const d of DECKS) expect(BUILTIN_CARDS.some((c) => c.deck === d.id), d.id).toBe(true);
  });
  it('séries d’exercices valides', () => {
    for (const s of VOCAB_SETS) for (const ex of s.exercises) validate(ex, s.id);
  });
  it('tous les exercices générés à partir des cartes sont corrigeables', () => {
    const rnd = seeded(7);
    for (const c of BUILTIN_CARDS)
      for (const k of kindsFor(c)) validate(makeVocabExercise(c, k, BUILTIN_CARDS, rnd), `carte ${c.id}`);
  });
});

describe('test hebdomadaire', () => {
  it('compose 20 questions sans doublon', () => {
    for (const first of [true, false]) {
      const items = buildWeeklyTest(new Map(), first, [], seeded(first ? 1 : 2));
      expect(items).toHaveLength(20);
      expect(new Set(items.map((i) => i.ex.id)).size).toBe(20);
      if (first) items.filter((i) => i.kind === 'grammar').forEach((i) => expect(FIRST_TEST_TOPICS).toContain(i.topic));
    }
  });
});
