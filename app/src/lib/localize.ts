// Applique les surcouches allemandes (src/content/de/…) au contenu rédigé en français.
// Seuls les textes d'explication changent ; les exercices et le vocabulaire (traduction française) restent identiques.
import type { Exercise, GrammarModule, GrammarTopic, RuleBlock, VocabDeck, VocabExerciseSet } from './types';

export interface ExText {
  why?: string;
  task?: string;
  /** consigne/question traduite (même nombre de « ___ » pour un texte à trous) */
  q?: string;
  /** options traduites d'un QCM (même ordre, même bonne réponse) */
  options?: string[];
  /** catégories traduites d'un classement (même ordre) */
  cats?: string[];
}
export interface TopicDe {
  title?: string;
  summary?: string;
  rule?: RuleBlock[];
  ex?: Record<string, ExText>;
}

/** Remplace why/task (et éventuellement la consigne d'un classement) d'un exercice. */
export function localizeExercise<T extends Exercise>(ex: T, o?: ExText): T {
  if (!o) return ex;
  const out: any = { ...ex };
  if (o.why) out.why = o.why;
  if (o.task) out.task = o.task;
  if (o.q && (ex.type === 'classify' || ex.type === 'mcq' || (ex.type === 'gap' && o.q.split('___').length === ex.q.split('___').length))) out.q = o.q;
  if (o.options && ex.type === 'mcq' && o.options.length === ex.options.length) out.options = o.options;
  if (o.cats && ex.type === 'classify' && o.cats.length === ex.cats.length) {
    // catégories traduites : on traduit aussi les réponses attendues
    const map = new Map(ex.cats.map((c, i) => [c, o.cats![i]]));
    out.cats = o.cats;
    out.items = ex.items.map(([w, c]) => [w, map.get(c) ?? c]);
  }
  return out;
}

export function localizeTopic(t: GrammarTopic, o?: TopicDe): GrammarTopic {
  if (!o) return t;
  return {
    ...t,
    title: o.title ?? t.title,
    summary: o.summary ?? t.summary,
    rule: o.rule ?? t.rule,
    exercises: t.exercises.map((e) => localizeExercise(e, o.ex?.[e.id])),
  };
}

export function localizeList<T extends { id: string }>(list: T[], o?: Record<string, Partial<T>>): T[] {
  if (!o) return list;
  return list.map((x) => ({ ...x, ...(o[x.id] ?? {}) }));
}

export function localizeSets(sets: VocabExerciseSet[], o?: Record<string, { title?: string; summary?: string; ex?: Record<string, ExText> }>): VocabExerciseSet[] {
  if (!o) return sets;
  return sets.map((s) => {
    const d = o[s.id];
    if (!d) return s;
    return { ...s, title: d.title ?? s.title, summary: d.summary ?? s.summary, exercises: s.exercises.map((e) => localizeExercise(e, d.ex?.[e.id])) };
  });
}

export type { GrammarModule, VocabDeck };
