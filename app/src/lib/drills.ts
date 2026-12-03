import verbsData from '../content/verbs.json';
import type { GapEx } from './types';
import { t } from './i18n';

export interface Verb {
  inf: string;
  fr: string;
  prs: string;
  prt: string;
  p2: string;
  aux: 'haben' | 'sein';
  focus?: boolean;
}
export const VERBS = verbsData as Verb[];

export const PERSONS = ['ich', 'du', 'er/sie/es', 'wir', 'ihr', 'sie/Sie'];

export interface DrillDef {
  id: string;
  title: string;
  description: string;
  /** Fiche de grammaire liée */
  topic: string;
  make: (rnd: () => number) => GapEx;
}

const pick = <T,>(arr: T[], rnd: () => number): T => arr[Math.floor(rnd() * arr.length)];

/** Les verbes marqués « focus » (tes erreurs) sortent deux fois plus souvent. */
function pickVerb(rnd: () => number, filter: (v: Verb) => boolean = () => true): Verb {
  const pool = VERBS.filter(filter).flatMap((v) => (v.focus ? [v, v] : [v]));
  return pick(pool, rnd);
}

// ---------- Présent ----------
export function makePresent(rnd: () => number): GapEx {
  const v = pickVerb(rnd);
  // on insiste sur du / er : c'est là que se trouvent les irrégularités
  const p = pick([0, 1, 1, 2, 2, 2, 4, 3], rnd);
  const form = v.prs.split(' ')[p];
  const subj = p === 2 ? pick(['er', 'sie', 'es', 'man'], rnd) : PERSONS[p].split('/')[0];
  return {
    id: `drill:prs:${v.inf}:${p}`,
    type: 'gap',
    level: 'B1',
    task: t('Conjugue au présent.', 'Konjugiere im Präsens.'),
    q: `${v.inf} → ${subj} ___`,
    a: [[form]],
    why: whyPresent(v, p),
  };
}

function whyPresent(v: Verb, _p: number): string {
  const f = v.prs.split(' ');
  const base = `${v.inf} : ich ${f[0]}, du ${f[1]}, er ${f[2]}, wir ${f[3]}, ihr ${f[4]}, sie ${f[5]}.`;
  const stem = v.inf.replace(/e?n$/, '');
  if (f[2] === stem + 'et')
    return `${base} ${t('Radical en -d/-t (ou consonne + n) : on insère un -e- devant -st/-t (er findet, du findest).', 'Stamm auf -d/-t (oder Konsonant + n): Vor -st/-t kommt ein -e- (er findet, du findest).')}`;
  if (f[2] !== stem + 't')
    return `${base} ${t('Verbe irrégulier : la voyelle change à du/er (e→i/ie, a→ä) ou la forme est spéciale.', 'Unregelmässiges Verb: Bei du/er ändert sich der Vokal (e→i/ie, a→ä) oder die Form ist besonders.')}`;
  return base;
}

// ---------- Formes principales ----------
export function makeStammformen(rnd: () => number): GapEx {
  const v = pickVerb(rnd);
  return {
    id: `drill:stamm:${v.inf}`,
    type: 'gap',
    level: 'B1',
    task: t('Donne le Präteritum (er) puis le Perfekt (er).', 'Gib das Präteritum (er) und dann das Perfekt (er) an.'),
    q: `${v.inf} → Präteritum : er ___ · Perfekt : er ___ ___`,
    a: [[v.prt], [v.aux === 'haben' ? 'hat' : 'ist'], [v.p2]],
    why: `${v.inf} – ${v.prt} – ${v.aux === 'haben' ? 'hat' : 'ist'} ${v.p2}.${
      v.aux === 'sein' ? t(' Auxiliaire sein : déplacement ou changement d’état (ou sein/bleiben/werden).', ' Hilfsverb sein: Bewegung oder Zustandsänderung (oder sein/bleiben/werden).') : ''
    }`,
  };
}

// ---------- Déclinaison des adjectifs ----------
type Case = 'Nom' | 'Akk' | 'Dat' | 'Gen';
type G = 'm' | 'f' | 'n' | 'pl';
type ArtType = 'def' | 'indef' | 'none';

export const CASES: Case[] = ['Nom', 'Akk', 'Dat', 'Gen'];
const GI: Record<G, number> = { m: 0, f: 1, n: 2, pl: 3 };

/** [cas][genre] */
export const DEF_ART: Record<Case, string[]> = {
  Nom: ['der', 'die', 'das', 'die'],
  Akk: ['den', 'die', 'das', 'die'],
  Dat: ['dem', 'der', 'dem', 'den'],
  Gen: ['des', 'der', 'des', 'der'],
};
/** ein / kein / mein — au pluriel on utilise « mein » (ein n'a pas de pluriel). */
const POSS_ART: Record<Case, string[]> = {
  Nom: ['ein', 'eine', 'ein', 'meine'],
  Akk: ['einen', 'eine', 'ein', 'meine'],
  Dat: ['einem', 'einer', 'einem', 'meinen'],
  Gen: ['eines', 'einer', 'eines', 'meiner'],
};
export const WEAK_END: Record<Case, string[]> = {
  Nom: ['e', 'e', 'e', 'en'],
  Akk: ['en', 'e', 'e', 'en'],
  Dat: ['en', 'en', 'en', 'en'],
  Gen: ['en', 'en', 'en', 'en'],
};
export const MIXED_END: Record<Case, string[]> = {
  Nom: ['er', 'e', 'es', 'en'],
  Akk: ['en', 'e', 'es', 'en'],
  Dat: ['en', 'en', 'en', 'en'],
  Gen: ['en', 'en', 'en', 'en'],
};
export const STRONG_END: Record<Case, string[]> = {
  Nom: ['er', 'e', 'es', 'e'],
  Akk: ['en', 'e', 'es', 'e'],
  Dat: ['em', 'er', 'em', 'en'],
  Gen: ['en', 'er', 'en', 'er'],
};

export function declineAdj(adj: string, c: Case, g: G, art: ArtType): string {
  const i = GI[g];
  if (art === 'def') return `${DEF_ART[c][i]} ${adj}${WEAK_END[c][i]}`;
  if (art === 'indef') {
    // ein/mein au pluriel : terminaison « en » (déclinaison faible)
    return `${POSS_ART[c][i]} ${adj}${MIXED_END[c][i]}`;
  }
  return `${adj}${STRONG_END[c][i]}`;
}

const ADJ_NOUNS: { n: string; g: G }[] = [
  { n: 'Mann', g: 'm' },
  { n: 'Roman', g: 'm' },
  { n: 'Kaiser', g: 'm' },
  { n: 'Tisch', g: 'm' },
  { n: 'Frau', g: 'f' },
  { n: 'Stadt', g: 'f' },
  { n: 'Frage', g: 'f' },
  { n: 'Idee', g: 'f' },
  { n: 'Bild', g: 'n' },
  { n: 'Ende', g: 'n' },
  { n: 'Buch', g: 'n' },
  { n: 'Reich', g: 'n' },
  { n: 'Leute', g: 'pl' },
  { n: 'Bücher', g: 'pl' },
  { n: 'Wörter', g: 'pl' },
  { n: 'Ideen', g: 'pl' },
];
const ADJS = ['ander', 'alt', 'neu', 'klein', 'gut', 'schön', 'jung', 'wichtig', 'lang', 'interessant', 'tragisch', 'römisch'];
const CASE_FR: Record<Case, string> = { Nom: t('Nominatif', 'Nominativ'), Akk: t('Accusatif', 'Akkusativ'), Dat: t('Datif', 'Dativ'), Gen: t('Génitif', 'Genitiv') };

export function makeAdjective(rnd: () => number): GapEx {
  const noun = pick(ADJ_NOUNS, rnd);
  const adj = pick(ADJS, rnd);
  const c = pick(CASES, rnd);
  const art = pick<ArtType>(['def', 'indef', 'indef', 'none'], rnd);
  const answer = declineAdj(adj, c, noun.g, art);
  const artLabel = art === 'def' ? 'der' : art === 'indef' ? (noun.g === 'pl' ? 'mein' : 'ein') : '∅';
  const kind = art === 'def' ? t('faible', 'schwache') : art === 'indef' ? t('mixte', 'gemischte') : t('forte', 'starke');
  return {
    id: `drill:adj:${c}:${noun.g}:${art}`,
    type: 'gap',
    level: 'B1',
    task: t('Écris l’article (s’il y en a un) et l’adjectif déclinés.', 'Schreib den Artikel (falls vorhanden) und das Adjektiv dekliniert.'),
    q: `${CASE_FR[c]} · ${artLabel} + ${adj} + ${noun.n} (${noun.g === 'pl' ? 'Pl.' : noun.g}) → ___ ${noun.n}`,
    a: [[answer]],
    why: `${t(`Déclinaison ${kind}`, `${kind[0].toUpperCase() + kind.slice(1)} Deklination`)}: ${answer} ${noun.n}.${
      art === 'none'
        ? t(' Sans article, l’adjectif porte la marque du cas (comme l’article défini : -er, -es, -em…).', ' Ohne Artikel zeigt das Adjektiv den Kasus (wie der bestimmte Artikel: -er, -es, -em …).')
        : art === 'indef' && (c === 'Nom' || (c === 'Akk' && noun.g === 'n'))
          ? t(' Après ein sans terminaison, l’adjectif montre le genre : ein anderer, ein anderes.', ' Nach ein ohne Endung zeigt das Adjektiv das Genus: ein anderer, ein anderes.')
          : ''
    }`,
  };
}

// ---------- Cas après les prépositions ----------
type PrepDef = { p: string; c: Case; q?: string };
const PREPS: PrepDef[] = [
  { p: 'durch', c: 'Akk' },
  { p: 'für', c: 'Akk' },
  { p: 'gegen', c: 'Akk' },
  { p: 'ohne', c: 'Akk' },
  { p: 'um', c: 'Akk' },
  { p: 'aus', c: 'Dat' },
  { p: 'bei', c: 'Dat' },
  { p: 'mit', c: 'Dat' },
  { p: 'mit', c: 'Dat' },
  { p: 'nach', c: 'Dat' },
  { p: 'seit', c: 'Dat' },
  { p: 'von', c: 'Dat' },
  { p: 'zu', c: 'Dat' },
  { p: 'gegenüber', c: 'Dat' },
  { p: 'wegen', c: 'Gen' },
  { p: 'trotz', c: 'Gen' },
  { p: 'während', c: 'Gen' },
  { p: 'statt', c: 'Gen' },
  { p: 'innerhalb', c: 'Gen' },
  { p: 'aufgrund', c: 'Gen' },
  { p: 'in', c: 'Dat', q: 'wo?' },
  { p: 'in', c: 'Akk', q: 'wohin?' },
  { p: 'auf', c: 'Dat', q: 'wo?' },
  { p: 'auf', c: 'Akk', q: 'wohin?' },
  { p: 'an', c: 'Dat', q: 'wo?' },
  { p: 'an', c: 'Akk', q: 'wohin?' },
  { p: 'vor', c: 'Dat', q: 'wann?' },
  { p: 'über', c: 'Akk', q: 'wohin?' },
  { p: 'neben', c: 'Dat', q: 'wo?' },
  { p: 'zwischen', c: 'Dat', q: 'wo?' },
];
const CASE_NOUNS: { n: string; g: G }[] = [
  { n: 'Ende', g: 'n' },
  { n: 'Krieg', g: 'm' },
  { n: 'Kaiser', g: 'm' },
  { n: 'Tisch', g: 'm' },
  { n: 'Prüfung', g: 'f' },
  { n: 'Stadt', g: 'f' },
  { n: 'Familie', g: 'f' },
  { n: 'Theater', g: 'n' },
  { n: 'Reich', g: 'n' },
  { n: 'Ferien', g: 'pl' },
  { n: 'Germanen', g: 'pl' },
];

export function makeCase(rnd: () => number): GapEx {
  const pr = pick(PREPS, rnd);
  let noun = pick(CASE_NOUNS, rnd);
  if (pr.q === 'wann?') noun = pick([{ n: 'Krieg', g: 'm' as G }, { n: 'Prüfung', g: 'f' as G }, { n: 'Ferien', g: 'pl' as G }], rnd);
  const art = DEF_ART[pr.c][GI[noun.g]];
  const caseName = t(CASE_FR[pr.c].toLowerCase(), CASE_FR[pr.c]);
  return {
    id: `drill:case:${pr.p}:${pr.c}`,
    type: 'gap',
    level: 'B1',
    task: t('Complète avec l’article défini au bon cas.', 'Ergänze den bestimmten Artikel im richtigen Kasus.'),
    q: `${pr.q ? `(${pr.q}) ` : ''}${pr.p} ___ ${noun.n} (${noun.g === 'pl' ? 'Pl.' : noun.g})`,
    a: [[art]],
    why: `${pr.p} + ${caseName}${pr.q ? ` (${t('question', 'Frage')} ${pr.q})` : ''} → ${pr.p} ${art} ${noun.n}.`,
  };
}

export const DRILLS: DrillDef[] = [
  {
    id: 'praesens',
    title: t('Présent des verbes', 'Verben im Präsens'),
    description: t('er denkt, er findet, du nimmst… surtout du / er.', 'er denkt, er findet, du nimmst … vor allem du / er.'),
    topic: 'praesens',
    make: makePresent,
  },
  {
    id: 'stammformen',
    title: t('Formes principales', 'Stammformen'),
    description: t('Präteritum, auxiliaire et Partizip II.', 'Präteritum, Hilfsverb und Partizip II.'),
    topic: 'perfekt',
    make: makeStammformen,
  },
  {
    id: 'adjektive',
    title: t('Terminaisons d’adjectifs', 'Adjektivendungen'),
    description: t('Déclinaison faible, mixte et forte aux 4 cas.', 'Schwache, gemischte und starke Deklination in allen 4 Fällen.'),
    topic: 'adjektivdeklination',
    make: makeAdjective,
  },
  {
    id: 'kasus',
    title: t('Cas après préposition', 'Kasus nach Präpositionen'),
    description: 'mit dem Ende, wegen des Krieges, in die Stadt…',
    topic: 'praepositionen',
    make: makeCase,
  },
];

/** Générateur pseudo-aléatoire reproductible (pour les tests). */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
