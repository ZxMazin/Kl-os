import { describe, expect, it } from 'vitest';
import { execSync } from 'node:child_process';
import { ALL_LESSONS, BOOK_BY_ID, CURRICULUM, DECK_BY_ID, PRONUNCIATION, SCENARIOS, TOPIC_BY_ID, VOCAB_SETS } from '../app/src/lib/content';
import { DRILLS } from '../app/src/lib/drills';
import { cefrProgress, currentLessonIndex, lessonStatus, recordLesson, skipTo, type LessonMap } from '../app/src/lib/path';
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
  it('déverrouille les leçons une par une', () => {
    let map: LessonMap = {};
    const [a, b, c] = ALL_LESSONS;
    expect(lessonStatus(a, map)).toBe('current');
    expect(lessonStatus(b, map)).toBe('locked');
    map = recordLesson(map, a.id, 0.5, false);
    expect(lessonStatus(a, map)).toBe('current');
    map = recordLesson(map, a.id, 0.9, true);
    expect(lessonStatus(a, map)).toBe('done');
    expect(lessonStatus(b, map)).toBe('current');
    expect(lessonStatus(c, map)).toBe('locked');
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
