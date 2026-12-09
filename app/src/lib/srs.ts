import type { ErrorEntry, SrsState } from './types';
import { t } from './i18n';

export const DAY = 24 * 60 * 60 * 1000;

/** 0 = à revoir, 1 = difficile, 2 = bien, 3 = facile */
export type Grade = 0 | 1 | 2 | 3;

export function newSrs(cardId: string, now = Date.now()): SrsState {
  return { cardId, ease: 2.5, interval: 0, reps: 0, lapses: 0, due: now, last: 0 };
}

/** Variante simplifiée de SM-2 (algorithme d'Anki). */
export function review(s: SrsState, g: Grade, now = Date.now()): SrsState {
  const n = { ...s, last: now };
  if (g === 0) {
    n.reps = 0;
    n.lapses += 1;
    n.ease = Math.max(1.3, n.ease - 0.2);
    n.interval = 0;
    n.due = now + 10 * 60 * 1000; // revient dans la séance (10 min)
    return n;
  }
  n.ease = Math.max(1.3, n.ease + (g === 1 ? -0.15 : g === 3 ? 0.15 : 0));
  if (n.reps === 0) n.interval = g === 3 ? 4 : 1;
  else if (n.reps === 1) n.interval = g === 1 ? 2 : g === 3 ? 6 : 3;
  else n.interval = Math.round(n.interval * (g === 1 ? 1.2 : g === 3 ? n.ease * 1.3 : n.ease));
  n.interval = Math.max(1, n.interval);
  n.reps += 1;
  n.due = startOfDay(now) + n.interval * DAY;
  return n;
}

/** Libellé de l'intervalle obtenu avec chaque note (pour les boutons). */
export function previewInterval(s: SrsState, g: Grade): string {
  const r = review(s, g, Date.now());
  if (g === 0) return '10 min';
  return r.interval === 1 ? t('1 j', '1 T.') : t(`${r.interval} j`, `${r.interval} T.`, `${r.interval} d`);
}

export function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// ---------- Carnet d'erreurs ----------

/** Une erreur est « acquise » après 3 réussites espacées : 1, 3 puis 7 jours. */
export const ERROR_STEPS = [1, 3, 7];
export const ERROR_TARGET = 3;

export function errorMissed(e: ErrorEntry, given: string, now = Date.now()): ErrorEntry {
  return {
    ...e,
    lastAnswer: given,
    misses: e.misses + 1,
    streak: 0,
    mastered: false,
    due: startOfDay(now) + DAY,
  };
}

export function errorSucceeded(e: ErrorEntry, now = Date.now()): ErrorEntry {
  const streak = e.streak + 1;
  const mastered = streak >= ERROR_TARGET;
  const step = ERROR_STEPS[Math.min(streak, ERROR_STEPS.length - 1)];
  return { ...e, streak, mastered, due: startOfDay(now) + step * DAY };
}
