import { ALL_LESSONS, CURRICULUM, type Lesson, type Section } from './content';
import type { Level } from './types';
import { LEVELS } from './types';

export interface LessonProgress {
  best: number;
  done: boolean;
  ts: number;
  skipped?: boolean;
}
export type LessonMap = Record<string, LessonProgress>;

export const LESSON_PASS = 0.8;

export type LessonStatus = 'done' | 'current' | 'locked';

/** La première leçon non terminée est la leçon « en cours » ; les suivantes sont verrouillées. */
export function currentLessonIndex(map: LessonMap): number {
  const i = ALL_LESSONS.findIndex((l) => !map[l.id]?.done);
  return i === -1 ? ALL_LESSONS.length : i;
}

export function lessonStatus(lesson: Lesson, map: LessonMap): LessonStatus {
  if (map[lesson.id]?.done) return 'done';
  const idx = ALL_LESSONS.findIndex((l) => l.id === lesson.id);
  return idx === currentLessonIndex(map) ? 'current' : 'locked';
}

export interface CefrProgress {
  level: Level; // niveau en cours
  pct: number; // avancement dans ce niveau (0-100)
  overall: number; // avancement global A1 → C2 (0-100)
  validated: Level | null; // dernier niveau entièrement validé
  done: number;
  total: number;
}

export function cefrProgress(map: LessonMap): CefrProgress {
  let validated: Level | null = null;
  let level: Level = 'A1';
  let pct = 0;
  for (const s of CURRICULUM) {
    const ls = s.units.flatMap((u) => u.lessons);
    const d = ls.filter((l) => map[l.id]?.done).length;
    if (d === ls.length) {
      validated = s.id;
      continue;
    }
    level = s.id;
    pct = Math.round((d / ls.length) * 100);
    break;
  }
  if (validated === 'C2') {
    level = 'C2';
    pct = 100;
  }
  const done = ALL_LESSONS.filter((l) => map[l.id]?.done).length;
  return { level, pct, overall: Math.round((done / ALL_LESSONS.length) * 100), validated, done, total: ALL_LESSONS.length };
}

export function sectionLessons(s: Section): Lesson[] {
  return s.units.flatMap((u) => u.lessons);
}

/** Sections précédentes (pour « sauter ici »). */
export function sectionsBefore(level: Level): Section[] {
  return CURRICULUM.filter((s) => LEVELS.indexOf(s.id) < LEVELS.indexOf(level));
}

/** Marque comme terminées toutes les leçons des sections avant `level`. */
export function skipTo(map: LessonMap, level: Level, now = Date.now()): LessonMap {
  const next = { ...map };
  for (const s of sectionsBefore(level))
    for (const l of sectionLessons(s)) if (!next[l.id]?.done) next[l.id] = { best: LESSON_PASS, done: true, ts: now, skipped: true };
  return next;
}

export function recordLesson(map: LessonMap, id: string, score: number, passed: boolean, now = Date.now()): LessonMap {
  const prev = map[id];
  return {
    ...map,
    [id]: { best: Math.max(prev?.best ?? 0, score), done: (prev?.done ?? false) || passed, ts: now, skipped: prev?.skipped && !passed },
  };
}
