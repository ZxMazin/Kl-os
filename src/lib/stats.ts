import type { AnswerLog, DayStat, Level, TierProgress } from './types';
import { todayKey } from './db';
import { DAY } from './srs';

export const PASS = 0.8;

export interface Acc {
  ok: number;
  n: number;
}
export const rate = (a?: Acc) => (a && a.n ? a.ok / a.n : 0);

/** Score par fiche/deck : précision sur les 20 dernières réponses. */
export function topicScores(answers: AnswerLog[], last = 20): Map<string, Acc> {
  const by = new Map<string, AnswerLog[]>();
  for (const a of answers) {
    const arr = by.get(a.topic) ?? [];
    arr.push(a);
    by.set(a.topic, arr);
  }
  const out = new Map<string, Acc>();
  for (const [t, arr] of by) {
    const recent = arr.sort((x, y) => x.ts - y.ts).slice(-last);
    out.set(t, { ok: recent.filter((a) => a.correct).length, n: recent.length });
  }
  return out;
}

/** Un palier est ouvert si c'est le premier, ou si le palier précédent est réussi à 80 % ou plus. */
export function isTierUnlocked(topic: string, levels: Level[], level: Level, tiers: TierProgress[]): boolean {
  const i = levels.indexOf(level);
  if (i <= 0) return true;
  const prev = tiers.find((t) => t.topic === topic && t.level === levels[i - 1]);
  return !!prev && prev.best >= PASS;
}

export function levelAccuracy(answers: AnswerLog[], last = 400): Record<Level, Acc> {
  const graded = answers
    .filter((a) => a.level && !a.exId.startsWith('voc:') && (a.source === 'grammar' || a.source === 'test' || a.source === 'review'))
    .sort((a, b) => a.ts - b.ts)
    .slice(-last);
  const out = { B1: { ok: 0, n: 0 }, B2: { ok: 0, n: 0 }, C1: { ok: 0, n: 0 } } as Record<Level, Acc>;
  for (const a of graded) {
    out[a.level!].n += 1;
    if (a.correct) out[a.level!].ok += 1;
  }
  return out;
}

/** Estimation prudente du niveau à partir de la réussite par palier. */
export function estimateLevel(by: Record<Level, Acc>, min = 5): string {
  const s = (l: Level) => (by[l].n >= min ? rate(by[l]) : null);
  const b1 = s('B1'),
    b2 = s('B2'),
    c1 = s('C1');
  if (b1 === null) return '—';
  if (b1 < 0.6) return 'B1 (en cours)';
  if (b2 === null || b2 < 0.6) return b1 >= 0.8 ? 'B1+' : 'B1';
  if (c1 === null || c1 < 0.6 || b2 < 0.75) return b2 >= 0.8 ? 'B2+' : 'B2';
  return 'C1';
}

export function streak(days: DayStat[], goalMin: number, now = Date.now()): number {
  const met = new Set(days.filter((d) => d.seconds >= goalMin * 60).map((d) => d.date));
  let n = 0;
  let t = now;
  if (!met.has(todayKey(t))) t -= DAY; // la journée en cours ne casse pas la série
  while (met.has(todayKey(t))) {
    n += 1;
    t -= DAY;
  }
  return n;
}

/** Précision par semaine (lundi) sur les N dernières semaines. */
export function weeklyAccuracy(answers: AnswerLog[], weeks = 10, now = Date.now()) {
  const monday = (ts: number) => {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d.getTime();
  };
  const start = monday(now) - (weeks - 1) * 7 * DAY;
  const buckets = Array.from({ length: weeks }, (_, i) => ({ week: start + i * 7 * DAY, ok: 0, n: 0 }));
  for (const a of answers) {
    if (a.ts < start) continue;
    const i = Math.round((monday(a.ts) - start) / (7 * DAY));
    if (buckets[i]) {
      buckets[i].n += 1;
      if (a.correct) buckets[i].ok += 1;
    }
  }
  return buckets;
}

