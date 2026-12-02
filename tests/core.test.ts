import { describe, expect, it } from 'vitest';
import { checkAnswer, matchAny, normalize } from '../app/src/lib/check';
import { newSrs, review, errorMissed, errorSucceeded, DAY } from '../app/src/lib/srs';
import { declineAdj, DRILLS, seeded, VERBS } from '../app/src/lib/drills';
import { estimateLevel, isTierUnlocked, streak } from '../app/src/lib/stats';
import type { ErrorEntry, GapEx, TierProgress } from '../app/src/lib/types';

describe('correction des réponses', () => {
  it('ignore espaces et ponctuation finale, garde la casse', () => {
    expect(normalize('  Er  findet  das. ')).toBe('Er findet das');
    expect(matchAny('er findet', ['er findet'])).toBe('ok');
    expect(matchAny('Am ende', ['Am Ende'])).toBe('case');
    expect(matchAny('Am Anfang', ['Am Ende'])).toBe('wrong');
  });
  it('ß et ss sont équivalents (orthographe suisse)', () => {
    expect(matchAny('weiss', ['weiß'])).toBe('ok');
    expect(matchAny('Strasse', ['Straße'])).toBe('ok');
  });
  it('corrige un texte à trous trou par trou', () => {
    const ex: GapEx = { id: 'x', type: 'gap', level: 'B1', q: 'Er ___ und ___.', a: [['denkt'], ['findet']] };
    const r = checkAnswer(ex, { kind: 'gaps', values: ['denkt', 'findt'] });
    expect(r.verdict).toBe('wrong');
    expect(r.parts).toEqual(['ok', 'wrong']);
    expect(r.expected).toBe('Er denkt und findet.');
  });
});

describe('répétition espacée', () => {
  it('allonge les intervalles quand on réussit', () => {
    const t0 = new Date('2026-01-05T10:00:00').getTime();
    let s = newSrs('c', t0);
    s = review(s, 2, t0);
    expect(s.interval).toBe(1);
    s = review(s, 2, t0);
    expect(s.interval).toBe(3);
    s = review(s, 2, t0);
    expect(s.interval).toBeGreaterThan(6);
    const lapse = review(s, 0, t0);
    expect(lapse.reps).toBe(0);
    expect(lapse.due - t0).toBe(10 * 60 * 1000);
  });
  it('une erreur est acquise après 3 réussites', () => {
    let e: ErrorEntry = { exId: 'e', ex: {} as never, topic: 't', source: 'grammar', lastAnswer: '', created: 0, misses: 0, streak: 0, due: 0, mastered: false };
    e = errorMissed(e, 'x', 0);
    expect(e.misses).toBe(1);
    e = errorSucceeded(e);
    e = errorSucceeded(e);
    expect(e.mastered).toBe(false);
    e = errorSucceeded(e);
    expect(e.mastered).toBe(true);
    expect(errorMissed(e, 'y').streak).toBe(0);
  });
});

describe('déclinaison des adjectifs', () => {
  it.each([
    ['ander', 'Akk', 'n', 'indef', 'ein anderes'],
    ['ander', 'Nom', 'm', 'indef', 'ein anderer'],
    ['alt', 'Dat', 'f', 'def', 'der alten'],
    ['alt', 'Nom', 'f', 'def', 'die alte'],
    ['alt', 'Akk', 'm', 'def', 'den alten'],
    ['kalt', 'Dat', 'm', 'none', 'kaltem'],
    ['kalt', 'Gen', 'n', 'none', 'kalten'],
    ['kalt', 'Gen', 'pl', 'none', 'kalter'],
    ['neu', 'Dat', 'pl', 'indef', 'meinen neuen'],
    ['gut', 'Akk', 'pl', 'none', 'gute'],
  ] as const)('%s %s %s %s → %s', (adj, c, g, art, want) => {
    expect(declineAdj(adj, c, g, art)).toBe(want);
  });
});

describe('drills', () => {
  it('les verbes ont 6 formes au présent', () => {
    for (const v of VERBS) expect(v.prs.split(' ')).toHaveLength(6);
  });
  it('génèrent des exercices cohérents', () => {
    const rnd = seeded(42);
    for (const d of DRILLS)
      for (let i = 0; i < 300; i++) {
        const ex = d.make(rnd);
        expect(ex.q.split('___').length - 1).toBe(ex.a.length);
        ex.a.forEach((acc) => expect(acc[0]).toBeTruthy());
        const r = checkAnswer(ex, { kind: 'gaps', values: ex.a.map((a) => a[0]) });
        expect(r.verdict).toBe('ok');
      }
  });
  it('er denkt / er findet / es bedeutet', () => {
    const f = (inf: string) => VERBS.find((v) => v.inf === inf)!.prs.split(' ')[2];
    expect([f('denken'), f('finden'), f('bedeuten')]).toEqual(['denkt', 'findet', 'bedeutet']);
  });
});

describe('suivi', () => {
  it('ouvre le palier suivant à 80 %', () => {
    const tiers: TierProgress[] = [{ key: 'a:B1', topic: 'a', level: 'B1', best: 0.75, last: 0.75, attempts: 1, updated: 0 }];
    expect(isTierUnlocked('a', ['B1', 'B2'], 'B1', tiers)).toBe(true);
    expect(isTierUnlocked('a', ['B1', 'B2'], 'B2', tiers)).toBe(false);
    tiers[0].best = 0.8;
    expect(isTierUnlocked('a', ['B1', 'B2'], 'B2', tiers)).toBe(true);
  });
  it('estime le niveau', () => {
    expect(estimateLevel({ B1: { ok: 9, n: 10 }, B2: { ok: 3, n: 10 } })).toBe('B1');
    expect(estimateLevel({ B1: { ok: 9, n: 10 }, B2: { ok: 8, n: 10 }, C1: { ok: 7, n: 10 } })).toBe('C1');
    expect(estimateLevel({ B1: { ok: 2, n: 10 } })).toBe('B1 (en cours)');
    expect(estimateLevel({ B1: { ok: 0, n: 2 } })).toBe('—');
  });
  it('compte la série de jours', () => {
    const now = new Date('2026-03-10T12:00:00').getTime();
    const key = (d: number) => {
      const x = new Date(now - d * DAY);
      return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    };
    const days = [1, 2, 3, 5].map((d) => ({ date: key(d), seconds: 20 * 60, answers: 0, correct: 0 }));
    expect(streak(days, 15, now)).toBe(3);
  });
});
