import type { AnswerLog, DayStat } from './types';
import type { XpEvent } from './db';
import { DAY } from './srs';

/** Barème d'XP (affiché dans l'aide). */
export const XP = {
  correct: 5,
  wrong: 1,
  srsCorrect: 2,
  lesson: 15,
  perfect: 10,
  checkpoint: 50,
  test: 30,
  speakItem: 3,
  discussAnswer: 6,
};

export function answerXp(a: AnswerLog): number {
  if (a.source === 'srs') return a.correct ? XP.srsCorrect : 0;
  return a.correct ? XP.correct : XP.wrong;
}

export function totalXp(answers: AnswerLog[], events: XpEvent[], since = 0): number {
  let t = 0;
  for (const a of answers) if (a.ts >= since) t += answerXp(a);
  for (const e of events) if (e.ts >= since) t += e.amount;
  return t;
}

/** Lundi 00:00 de la semaine en cours (heure locale). */
export function weekStart(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** Semaine ISO « 2026-W49 » — même format que PHP date('o-\WW'). */
export function isoWeekId(now = Date.now()): string {
  const d = new Date(now);
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / DAY + 1) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}

export function todayXp(answers: AnswerLog[], events: XpEvent[], now = Date.now()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return totalXp(answers, events, d.getTime());
}

export function xpByDay(answers: AnswerLog[], events: XpEvent[], days: DayStat[], n = 7, now = Date.now()) {
  void days;
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now - (n - 1 - i) * DAY);
    d.setHours(0, 0, 0, 0);
    const start = d.getTime();
    const end = start + DAY;
    let v = 0;
    for (const a of answers) if (a.ts >= start && a.ts < end) v += answerXp(a);
    for (const e of events) if (e.ts >= start && e.ts < end) v += e.amount;
    return { label: ['di', 'lu', 'ma', 'me', 'je', 've', 'sa'][d.getDay()], value: v };
  });
}
