import type { Exercise } from './types';

/**
 * Normalise une réponse tapée : espaces, guillemets, ponctuation finale.
 * « ß » et « ss » sont équivalents (orthographe suisse).
 * La casse est conservée : les majuscules des noms comptent.
 */
export function normalize(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[‘’‚`´]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/ß/g, 'ss')
    .replace(/\s+/g, ' ')
    .replace(/\s*([,;:!?.])\s*/g, '$1 ')
    .trim()
    .replace(/[.!?]+$/, '')
    .trim();
}

export function same(a: string, b: string): boolean {
  return normalize(a) === normalize(b);
}

/** Identique sauf la casse → on le signale à part (erreur de majuscule). */
export function sameIgnoringCase(a: string, b: string): boolean {
  return normalize(a).toLowerCase() === normalize(b).toLowerCase();
}

export type Verdict = 'ok' | 'case' | 'wrong';

export function matchAny(input: string, accepted: string[]): Verdict {
  if (accepted.some((a) => same(input, a))) return 'ok';
  if (accepted.some((a) => sameIgnoringCase(input, a))) return 'case';
  return 'wrong';
}

/** Réponse de l'élève, selon le type d'exercice. */
export type UserAnswer =
  | { kind: 'gaps'; values: string[] }
  | { kind: 'choice'; index: number }
  | { kind: 'text'; value: string }
  | { kind: 'order'; tokens: string[] }
  | { kind: 'classify'; picks: string[] };

export interface CheckResult {
  verdict: Verdict;
  /** Pour les trous et le classement : verdict de chaque élément. */
  parts?: Verdict[];
  /** Réponse attendue lisible. */
  expected: string;
  /** Réponse de l'élève lisible (pour le carnet d'erreurs). */
  given: string;
}

export function expectedText(ex: Exercise): string {
  switch (ex.type) {
    case 'gap': {
      let i = 0;
      // l'indice « (nehmen) » collé au trou disparaît de la correction
      return ex.q.replace(/___(\s\([^)]*\))?/g, () => ex.a[i++]?.[0] ?? '?');
    }
    case 'mcq':
      return ex.options[ex.a];
    case 'transform':
    case 'error':
      return ex.a[0];
    case 'order':
      return ex.words.join(' ') + (ex.end ?? '.');
    case 'classify':
      return ex.items.map(([w, c]) => `${w} → ${c}`).join(' · ');
  }
}

export function checkAnswer(ex: Exercise, ans: UserAnswer): CheckResult {
  const expected = expectedText(ex);
  switch (ex.type) {
    case 'gap': {
      const values = ans.kind === 'gaps' ? ans.values : [];
      const parts = ex.a.map((acc, i) => matchAny(values[i] ?? '', acc));
      const verdict: Verdict = parts.every((p) => p === 'ok')
        ? 'ok'
        : parts.every((p) => p !== 'wrong')
          ? 'case'
          : 'wrong';
      let i = 0;
      const given = ex.q.replace(/___/g, () => `[${values[i++] ?? ''}]`);
      return { verdict, parts, expected, given };
    }
    case 'mcq': {
      const idx = ans.kind === 'choice' ? ans.index : -1;
      return {
        verdict: idx === ex.a ? 'ok' : 'wrong',
        expected,
        given: ex.options[idx] ?? '',
      };
    }
    case 'transform':
    case 'error': {
      const v = ans.kind === 'text' ? ans.value : '';
      return { verdict: matchAny(v, ex.a), expected, given: v };
    }
    case 'order': {
      const v = ans.kind === 'order' ? ans.tokens.join(' ') : '';
      const ok = [ex.words.join(' '), ...(ex.a ?? [])].some((a) => normalize(a).toLowerCase() === normalize(v).toLowerCase());
      return { verdict: ok ? 'ok' : 'wrong', expected, given: v };
    }
    case 'classify': {
      const picks = ans.kind === 'classify' ? ans.picks : [];
      const parts: Verdict[] = ex.items.map(([, c], i) => (picks[i] === c ? 'ok' : 'wrong'));
      return {
        verdict: parts.every((p) => p === 'ok') ? 'ok' : 'wrong',
        parts,
        expected,
        given: ex.items.map(([w], i) => `${w} → ${picks[i] ?? '?'}`).join(' · '),
      };
    }
  }
}

export function shuffle<T>(arr: T[], rnd: () => number = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
