import type { AnswerLog, DayStat, Level, TierProgress } from './types';
import { LEVELS } from './types';
import { todayKey } from './db';
import { DAY } from './srs';
import { t } from './i18n';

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
  const out = Object.fromEntries(LEVELS.map((l) => [l, { ok: 0, n: 0 }])) as Record<Level, Acc>;
  for (const a of graded) {
    out[a.level!].n += 1;
    if (a.correct) out[a.level!].ok += 1;
  }
  return out;
}

/** Estimation prudente du niveau : dernier palier réussi à 70 % ou plus (au moins `min` réponses par palier). */
export function estimateLevel(by: Partial<Record<Level, Acc>>, min = 5): string {
  let best: Level | null = null;
  let first: Level | null = null;
  for (const l of LEVELS) {
    const a = by[l];
    if (!a || a.n < min) continue;
    first ??= l;
    if (rate(a) >= 0.7) best = l;
    else break;
  }
  if (!first) return '—';
  return best ?? `${first} (${t('en cours', 'laufend')})`;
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

