// Vérifie le contenu de l'anglais et du français avec le même moteur que l'allemand.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Exercise } from '../app/src/lib/types';

type Content = typeof import('../app/src/lib/content');
type Check = typeof import('../app/src/lib/check');

async function load(subject: 'en' | 'fr') {
  vi.resetModules();
  const store: Record<string, string> = { 'kleos-subject': subject };
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => void (store[k] = v),
    removeItem: (k: string) => void delete store[k],
  });
  const content: Content = await import('../app/src/lib/content');
  const check: Check = await import('../app/src/lib/check');
  const vocabEx = await import('../app/src/lib/vocabEx');
  const drills = await import('../app/src/lib/drills');
  const weekly = await import('../app/src/lib/weekly');
  const path = await import('../app/src/lib/path');
  const placement = await import('../app/src/lib/placement');
  const i18n = await import('../app/src/lib/i18n');
  return { content, check, vocabEx, seeded: drills.seeded, weekly, path, placement, i18n };
}

function modelAnswer(ex: Exercise): any {
  switch (ex.type) {
    case 'gap': return { kind: 'gaps', values: ex.a.map((a) => a[0]) };
    case 'mcq': return { kind: 'choice', index: ex.a };
    case 'transform':
    case 'error': return { kind: 'text', value: ex.a[0] };
    case 'order': return { kind: 'order', tokens: ex.words };
    case 'classify': return { kind: 'classify', picks: ex.items.map((i) => i[1]) };
  }
}

for (const subject of ['en', 'fr'] as const) {
  describe(`contenu ${subject === 'en' ? 'anglais' : 'français'}`, () => {
    let L: Awaited<ReturnType<typeof load>>;
    beforeAll(async () => {
      L = await load(subject);
    });
    const validate = (ex: Exercise, where: string) => {
      const ctx = `${where} › ${ex.id}`;
      expect(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], ctx).toContain(ex.level);
      if (ex.type === 'gap') {
        expect(ex.q.split('___').length - 1, ctx).toBe(ex.a.length);
        ex.a.forEach((acc) => acc.forEach((s) => expect(s.trim(), ctx).not.toBe('')));
      }
      if (ex.type === 'mcq') {
        expect(ex.a, ctx).toBeLessThan(ex.options.length);
        expect(new Set(ex.options).size, ctx).toBe(ex.options.length);
      }
      if (ex.type === 'error') expect(L.check.checkAnswer(ex, { kind: 'text', value: ex.q }).verdict, `${ctx} : déjà juste`).not.toBe('ok');
      if (ex.type === 'classify') ex.items.forEach(([, c]) => expect(ex.cats, ctx).toContain(c));
      expect(L.check.checkAnswer(ex, modelAnswer(ex)).verdict, `${ctx} : réponse modèle refusée`).toBe('ok');
    };

    it('fiches, modules et exercices valides', () => {
      const { TOPICS, MODULES, ALL_GRAMMAR_EXERCISES, VOCAB_SETS } = L.content;
      expect(TOPICS.length).toBeGreaterThanOrEqual(12);
      const mods = new Set(MODULES.map((m) => m.id));
      for (const t of TOPICS) {
        expect(mods, t.id).toContain(t.module);
        expect(t.rule.length, t.id).toBeGreaterThan(0);
        expect(t.exercises.length, t.id).toBeGreaterThanOrEqual(8);
      }
      const ids = [...ALL_GRAMMAR_EXERCISES.map((e) => e.ex.id), ...VOCAB_SETS.flatMap((s) => s.exercises.map((e) => e.id)), ...L.content.BOOKS.flatMap((b) => b.quiz.map((q) => q.id))];
      expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
      for (const { ex, topic } of ALL_GRAMMAR_EXERCISES) validate(ex, topic.id);
      for (const s of VOCAB_SETS) for (const ex of s.exercises) validate(ex, s.id);
    });

    it('vocabulaire : cartes et exercices générés corrigeables', () => {
      const { BUILTIN_CARDS, DECKS } = L.content;
      expect(BUILTIN_CARDS.length).toBeGreaterThanOrEqual(100);
      const ids = new Set<string>();
      for (const c of BUILTIN_CARDS) {
        expect(ids.has(c.id), c.id).toBe(false);
        ids.add(c.id);
        expect(c.de && c.fr, c.id).toBeTruthy();
      }
      for (const d of DECKS) expect(BUILTIN_CARDS.some((c) => c.deck === d.id), d.id).toBe(true);
      const rnd = L.seeded(3);
      for (const c of BUILTIN_CARDS) for (const k of L.vocabEx.kindsFor(c)) validate(L.vocabEx.makeVocabExercise(c, k, BUILTIN_CARDS, rnd), `carte ${c.id}`);
    });

    it('œuvres complètes et quiz valides', () => {
      const { BOOKS, WRITING_BY_ID, DECK_BY_ID } = L.content;
      expect(BOOKS.length).toBeGreaterThanOrEqual(4);
      for (const b of BOOKS) {
        expect(b.intro.length && b.chapters.length && b.characters.length && b.motifs.length, b.id).toBeTruthy();
        expect(b.quiz.length, b.id).toBeGreaterThanOrEqual(5);
        for (const q of b.quiz) validate(q, b.id);
        for (const w of b.writing ?? []) expect(WRITING_BY_ID.has(w), `${b.id} → ${w}`).toBe(true);
        if (b.deck) expect(DECK_BY_ID.has(b.deck), b.id).toBe(true);
        for (const l of b.links ?? []) expect(BOOKS.some((x) => x.id === l.book), `${b.id} lien ${l.book}`).toBe(true);
      }
    });

    it('sujets d’écriture bien formés', () => {
      const { WRITING, TOPIC_BY_ID, BOOK_BY_ID } = L.content;
      expect(WRITING.length).toBeGreaterThanOrEqual(10);
      const ids = new Set<string>();
      for (const w of WRITING) {
        expect(ids.has(w.id), w.id).toBe(false);
        ids.add(w.id);
        expect(w.criteria.length, w.id).toBeGreaterThanOrEqual(2);
        for (const f of w.fiches ?? []) expect(TOPIC_BY_ID.has(f), `${w.id} → fiche ${f}`).toBe(true);
        if (w.book) expect(BOOK_BY_ID.has(w.book), `${w.id} → ${w.book}`).toBe(true);
      }
    });

    it('chaque leçon du parcours pointe vers un contenu existant', () => {
      const { ALL_LESSONS, TOPIC_BY_ID, DECK_BY_ID, VOCAB_SETS, BOOK_BY_ID, WRITING_BY_ID, CURRICULUM } = L.content;
      expect(CURRICULUM.length).toBeGreaterThanOrEqual(3);
      const ids = new Set<string>();
      for (const l of ALL_LESSONS) {
        expect(ids.has(l.id), l.id).toBe(false);
        ids.add(l.id);
        switch (l.kind) {
          case 'grammar':
            expect(TOPIC_BY_ID.get(l.topic!)?.exercises.filter((e) => e.level === l.level).length ?? 0, `${l.id} (${l.topic} ${l.level})`).toBeGreaterThanOrEqual(3);
            break;
          case 'vocab':
            expect(DECK_BY_ID.has(l.deck!), l.id).toBe(true);
            break;
          case 'set':
            expect(VOCAB_SETS.some((s) => s.id === l.set), l.id).toBe(true);
            break;
          case 'book':
          case 'bookquiz':
            expect(BOOK_BY_ID.has(l.book!), l.id).toBe(true);
            break;
          case 'write':
            expect(WRITING_BY_ID.has(l.write!), l.id).toBe(true);
            break;
          case 'checkpoint':
            expect(CURRICULUM.some((s) => s.id === l.section), l.id).toBe(true);
            break;
          default:
            throw new Error(`${l.id} : type de leçon ${l.kind} non prévu pour cette langue`);
        }
      }
      // parcours terminé → dernier niveau à 100 %
      const all = Object.fromEntries(ALL_LESSONS.map((l) => [l.id, { best: 1, done: true, ts: 0 }]));
      const c = L.path.cefrProgress(all);
      expect(c.level).toBe(CURRICULUM[CURRICULUM.length - 1].id);
      expect(c.pct).toBe(100);
    });

    it('interface dans la langue du cours', () => {
      const { lang, t } = L.i18n;
      expect(lang()).toBe(subject);
      if (subject === 'en') {
        expect(t('Continuer', 'Weiter')).toBe('Continue');
        expect(t(`3 cartes`, `3 Karten`, `3 cards`)).toBe('3 cards');
        expect(L.content.CURRICULUM[0].title).toBe('Consolidate');
        expect(L.content.MODULES.every((m) => !/[éèàç]/.test(m.title)), 'modules').toBe(true);
      } else expect(t('Continuer', 'Weiter')).toBe('Continuer');
    });

    it('test de niveau : ne propose que des niveaux qui ont des questions', () => {
      const P = L.placement;
      const levels = P.placementLevels();
      const inPath = L.content.CURRICULUM.map((s) => s.id);
      for (const l of levels) {
        expect(inPath, l).toContain(l);
        expect(P.blockItems(l, new Set(), L.seeded(2)), l).toHaveLength(P.BLOCK);
      }
      // tout raté / tout réussi : on reste dans les niveaux disponibles (plus d'écran vide)
      for (const score of [0, 5]) {
        const results: any = {};
        let level = P.startLevel(levels);
        for (let k = 0; k < 10; k++) {
          expect(levels, `niveau testé ${level}`).toContain(level);
          results[level] = { ok: score, n: 5 };
          const st = P.nextStep(results, level, levels);
          if ('placed' in st) {
            expect(levels).toContain(st.placed);
            expect(st.placed).toBe(score ? levels[levels.length - 1] : levels[0]);
            break;
          }
          level = st.next;
        }
      }
    });

    it('assez de questions par leçon de grammaire pour ne pas les apprendre par cœur', () => {
      if (subject !== 'en') return;
      for (const l of L.content.ALL_LESSONS)
        if (l.kind === 'grammar')
          expect(L.content.TOPIC_BY_ID.get(l.topic!)!.exercises.filter((e) => e.level === l.level).length, `${l.id} (${l.topic} ${l.level})`).toBeGreaterThanOrEqual(15);
    });

    it('premier test : les fiches prioritaires', () => {
      expect(L.weekly.FIRST_TEST_TOPICS.length).toBeGreaterThanOrEqual(3);
      const items = L.weekly.buildWeeklyTest(new Map(), true, [], L.seeded(5));
      expect(items.length).toBeGreaterThanOrEqual(15);
      expect(new Set(items.map((i) => i.ex.id)).size).toBe(items.length);
    });
  });
}
