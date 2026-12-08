import { describe, expect, it } from 'vitest';
import { ALL_LESSONS, TOPIC_BY_ID } from '../app/src/lib/content';
import { lessonGrammarItems } from '../app/src/lib/lessons';
import { interleave } from '../app/src/pages/Errors';
import type { LessonMap } from '../app/src/lib/path';

const grammar = ALL_LESSONS.filter((l) => l.kind === 'grammar');

describe('rappels espacés dans les leçons', () => {
  it('chaque leçon de grammaire a au moins 6 questions dès qu’on a de l’avance', () => {
    // toutes les leçons précédentes terminées
    const map: LessonMap = {};
    for (const l of ALL_LESSONS) map[l.id] = { best: 0.85, done: true, ts: Date.now() - 5 * 86400000 };
    for (const l of grammar) {
      const items = lessonGrammarItems(l.topic!, l.level!, map);
      const core = TOPIC_BY_ID.get(l.topic!)!.exercises.filter((e) => e.level === l.level).length;
      expect(items.length, l.id).toBeGreaterThanOrEqual(Math.min(8, core + 2));
      expect(new Set(items.map((x) => x.ex.id)).size, l.id).toBe(items.length);
      // la première question porte sur la leçon du jour
      expect(items[0].label, l.id).toBeUndefined();
      // au plus 3 rappels par fiche
      const per = new Map<string, number>();
      for (const x of items.filter((x) => x.label)) per.set(x.topic, (per.get(x.topic) ?? 0) + 1);
      for (const [, n] of per) expect(n).toBeLessThanOrEqual(3);
    }
  });
  it('sans leçon terminée, les rappels ne viennent que des paliers inférieurs de la même fiche', () => {
    for (const l of grammar) for (const x of lessonGrammarItems(l.topic!, l.level!, {}).filter((x) => x.label)) expect(x.topic).toBe(l.topic);
  });
});

describe('révision entrelacée du carnet', () => {
  it('évite deux éléments consécutifs de la même fiche quand c’est possible', () => {
    const arr = [...'aaaabbbcc'].map((k, i) => ({ k, i }));
    for (let r = 0; r < 20; r++) {
      const out = interleave(arr, (x) => x.k);
      expect(out.length).toBe(arr.length);
      for (let i = 1; i < out.length; i++) expect(out[i].k === out[i - 1].k).toBe(false);
    }
  });
});

import { nextStep } from '../app/src/lib/placement';
import type { Level } from '../app/src/lib/types';

describe('test de niveau d’une matière B1 → C1 (anglais, français)', () => {
  const L: Level[] = ['B1', 'B2', 'C1'];
  it('ne descend jamais sous B1 (sinon bloc vide et écran noir)', () => {
    expect(nextStep({ B1: { ok: 1, n: 5 } }, 'B1', L)).toEqual({ placed: 'B1' });
  });
  it('monte jusqu’à C1 et s’y arrête', () => {
    expect(nextStep({ B1: { ok: 5, n: 5 } }, 'B1', L)).toEqual({ next: 'B2' });
    expect(nextStep({ B1: { ok: 5, n: 5 }, B2: { ok: 4, n: 5 } }, 'B2', L)).toEqual({ next: 'C1' });
    expect(nextStep({ B1: { ok: 5, n: 5 }, B2: { ok: 4, n: 5 }, C1: { ok: 5, n: 5 } }, 'C1', L)).toEqual({ placed: 'C1' });
  });
});
