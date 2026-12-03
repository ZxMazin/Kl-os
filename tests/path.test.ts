import { describe, expect, it } from 'vitest';
import { execSync } from 'node:child_process';
import { ALL_LESSONS, BOOK_BY_ID, BOOKS, CURRICULUM, DECK_BY_ID, PRONUNCIATION, SCENARIOS, TOPIC_BY_ID, VOCAB_SETS } from '../app/src/lib/content';
import { DRILLS } from '../app/src/lib/drills';
import { cefrProgress, currentLessonIndex, lessonStatus, recordLesson, sectionLessons, skipTo, type LessonMap } from '../app/src/lib/path';
import { isoWeekId, totalXp, weekStart } from '../app/src/lib/xp';
import { analyzeAnswer, compareSpeech } from '../app/src/lib/speech';
import { LEVELS } from '../app/src/lib/types';

const GAME_IDS = ['artikel', 'memory', 'konnektor', 'anagramm', 'satzbau'];

describe('parcours', () => {
  it('couvre A1 → C2 dans l’ordre', () => {
    expect(CURRICULUM.map((s) => s.id)).toEqual(LEVELS);
  });
  it('chaque leçon pointe vers un contenu existant', () => {
    const ids = new Set<string>();
    for (const l of ALL_LESSONS) {
      expect(ids.has(l.id), l.id).toBe(false);
      ids.add(l.id);
      switch (l.kind) {
        case 'grammar': {
          const t = TOPIC_BY_ID.get(l.topic!);
          expect(t, l.id).toBeTruthy();
          expect(t!.exercises.filter((e) => e.level === l.level).length, `${l.id} : pas d’exercices ${l.level}`).toBeGreaterThanOrEqual(2);
          break;
        }
        case 'vocab':
          expect(DECK_BY_ID.has(l.deck!), l.id).toBe(true);
          break;
        case 'set':
          expect(VOCAB_SETS.some((s) => s.id === l.set), l.id).toBe(true);
          break;
        case 'drill':
          expect(DRILLS.some((d) => d.id === l.drill), l.id).toBe(true);
          break;
        case 'game':
          expect(GAME_IDS, l.id).toContain(l.game);
          break;
        case 'speak':
          expect(PRONUNCIATION.some((p) => p.id === l.speak), l.id).toBe(true);
          break;
        case 'discuss':
          expect(SCENARIOS.some((s) => s.id === l.scenario), l.id).toBe(true);
          break;
        case 'book':
        case 'bookquiz':
          expect(BOOK_BY_ID.has(l.book!), l.id).toBe(true);
          break;
        case 'checkpoint':
          expect(LEVELS, l.id).toContain(l.section);
          break;
      }
    }
  });
  it('chaque section se termine par un contrôle', () => {
    for (const s of CURRICULUM) {
      const ls = s.units.flatMap((u) => u.lessons);
      expect(ls[ls.length - 1].kind, s.id).toBe('checkpoint');
    }
  });
  it('toutes les leçons du niveau en cours sont au choix', () => {
    let map: LessonMap = {};
    const [a, b, c] = ALL_LESSONS;
    expect(lessonStatus(a, map)).toBe('current');
    expect(lessonStatus(b, map)).toBe('open');
    expect(lessonStatus(c, map)).toBe('open');
    map = recordLesson(map, b.id, 0.9, true);
    expect(lessonStatus(b, map)).toBe('done');
    expect(lessonStatus(a, map)).toBe('current');
    map = recordLesson(map, a.id, 0.5, false);
    expect(lessonStatus(a, map)).toBe('current');
    map = recordLesson(map, a.id, 0.9, true);
    expect(lessonStatus(a, map)).toBe('done');
    expect(lessonStatus(c, map)).toBe('current');
  });
  it('niveau suivant et contrôle restent fermés', () => {
    let map: LessonMap = {};
    const a1 = sectionLessons(CURRICULUM[0]);
    const check = a1[a1.length - 1];
    expect(lessonStatus(check, map)).toBe('locked');
    expect(lessonStatus(sectionLessons(CURRICULUM[1])[0], map)).toBe('locked');
    for (const l of a1.slice(0, -1)) map = recordLesson(map, l.id, 1, true);
    expect(lessonStatus(check, map)).toBe('current');
    map = recordLesson(map, check.id, 1, true);
    expect(lessonStatus(sectionLessons(CURRICULUM[1])[0], map)).toBe('current');
  });
  it('« sauter ici » valide les niveaux précédents', () => {
    const map = skipTo({}, 'B1');
    const c = cefrProgress(map);
    expect(c.validated).toBe('A2');
    expect(c.level).toBe('B1');
    expect(c.pct).toBe(0);
    expect(ALL_LESSONS[currentLessonIndex(map)].sec.id).toBe('B1');
  });
  it('niveau C2 à 100 % quand tout est fait', () => {
    const map: LessonMap = Object.fromEntries(ALL_LESSONS.map((l) => [l.id, { best: 1, done: true, ts: 0 }]));
    expect(cefrProgress(map)).toMatchObject({ level: 'C2', pct: 100, overall: 100 });
  });
});

describe('XP', () => {
  it('semaine ISO identique à PHP', () => {
    for (const d of ['2026-01-01', '2026-12-31', '2027-01-03', '2026-06-15', '2024-12-30']) {
      const ts = new Date(`${d}T12:00:00`).getTime();
      const php = execSync(`php -r 'echo date("o-\\\\WW", ${Math.floor(ts / 1000)});'`).toString();
      expect(isoWeekId(ts), d).toBe(php);
    }
  });
  it('compte les réponses et les bonus', () => {
    const now = Date.now();
    const answers = [
      { ts: now, source: 'grammar', topic: 't', exId: 'a', correct: true },
      { ts: now, source: 'grammar', topic: 't', exId: 'b', correct: false },
      { ts: now, source: 'srs', topic: 't', exId: 'c', correct: true },
      { ts: weekStart(now) - 1000, source: 'grammar', topic: 't', exId: 'd', correct: true },
    ] as any;
    const ev = [{ ts: now, amount: 15, reason: 'lesson' }];
    expect(totalXp(answers, ev)).toBe(5 + 1 + 2 + 5 + 15);
    expect(totalXp(answers, ev, weekStart(now))).toBe(5 + 1 + 2 + 15);
  });
});

describe('oral', () => {
  it('compare la phrase dite à la phrase cible', () => {
    const r = compareSpeech('Am Ende hat Odoaker die Macht übernommen.', 'am ende hat odoaker die nacht übernommen');
    expect(r.score).toBe(1);
    expect(r.words.find((w) => w.w === 'Macht')!.ok).toBe(true); // tolérance d'une lettre
    const r2 = compareSpeech('Ich heiße Léa.', 'ich heisse lea');
    expect(r2.words.filter((w) => w.ok).length).toBeGreaterThanOrEqual(2);
    expect(compareSpeech('Der Zug kommt.', 'blabla').score).toBe(0);
  });
  it('analyse une réponse libre', () => {
    const a = analyzeAnswer('Er will das Reich nicht retten, weil er Rom für ungerecht hält.', { minWords: 10, connectors: ['weil', 'denn'], keywords: ['Reich'] });
    expect(a.lengthOk).toBe(true);
    expect(a.usedConnectors).toEqual(['weil']);
    expect(a.usedKeywords).toEqual(['Reich']);
    expect(a.score).toBe(1);
  });
});

import { blockItems, nextStep, BLOCK } from '../app/src/lib/placement';
import { seeded } from '../app/src/lib/drills';

describe('test de niveau', () => {
  const run = (scores: Partial<Record<string, number>>) => {
    // simule un élève qui obtient scores[niveau] bonnes réponses sur 5
    const results: any = {};
    let level: any = 'B1';
    for (let k = 0; k < 10; k++) {
      results[level] = { ok: scores[level] ?? 0, n: 5 };
      const s = nextStep(results, level);
      if ('placed' in s) return { placed: s.placed, blocks: Object.keys(results).length };
      level = s.next;
    }
    throw new Error('boucle');
  };
  it('place correctement selon les réponses', () => {
    expect(run({ A1: 5, A2: 5, B1: 5, B2: 4, C1: 2 }).placed).toBe('C1');
    expect(run({ B1: 4, B2: 1 }).placed).toBe('B2');
    expect(run({ B1: 2, A2: 4 }).placed).toBe('B1');
    expect(run({ B1: 1, A2: 2, A1: 4 }).placed).toBe('A2');
    expect(run({ B1: 0, A2: 0, A1: 1 }).placed).toBe('A1');
    expect(run({ B1: 5, B2: 5, C1: 5, C2: 5 }).placed).toBe('C2');
  });
  it('reste court (4 blocs au plus)', () => {
    expect(run({ B1: 5, B2: 5, C1: 5, C2: 5 }).blocks).toBe(4);
    expect(run({ B1: 0, A2: 0, A1: 0 }).blocks).toBe(3);
  });
  it('a assez de questions à chaque niveau, sans doublon', () => {
    for (const l of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const) {
      const used = new Set<string>();
      const b = blockItems(l, used, seeded(3));
      expect(b, l).toHaveLength(BLOCK);
      expect(new Set(b.map((e) => e.id)).size, l).toBe(BLOCK);
      b.forEach((e) => expect(['gap', 'mcq', 'order', 'error'], `${l} ${e.id}`).toContain(e.type));
    }
  });
});

import { splitRule } from '../app/src/components/Theory';
import { TOPICS } from '../app/src/lib/content';

describe('théorie en pages', () => {
  it('découpe chaque fiche sans perdre de bloc', () => {
    for (const t of TOPICS) {
      const pages = splitRule(t.rule);
      expect(pages.length, t.id).toBeGreaterThanOrEqual(1);
      expect(pages.flat().length, t.id).toBe(t.rule.length);
      for (const p of pages) expect(p.length === 1 && 'h' in p[0], `${t.id} : page vide`).toBe(false);
    }
  });
});

describe('lectures', () => {
  it('six œuvres, quiz cohérents', () => {
    expect(BOOKS.map((b: any) => b.id)).toEqual(['bahnwaerter', 'verwandlung', 'romulus', 'faserland', '22bahnen', 'andorra']);
    for (const b of BOOKS) {
      expect(b.chapters.length, b.id).toBeGreaterThan(1);
      expect(b.characters.length, b.id).toBeGreaterThan(2);
      const ids = new Set();
      for (const e of b.quiz) {
        expect(ids.has(e.id), e.id).toBe(false);
        ids.add(e.id);
        if (e.type === 'mcq') expect(e.a, e.id).toBeLessThan(e.options.length);
        if (e.type === 'gap') expect(e.q.split('___').length - 1, e.id).toBe(e.a.length);
        if (e.type === 'classify') for (const [, c] of e.items) expect(e.cats, e.id).toContain(c);
      }
    }
  });
});
