import modulesData from '../content/modules.json';
import decksData from '../content/vocab/decks.json';
import setsData from '../content/vocab/sets.json';
import type {
  Exercise,
  GrammarModule,
  GrammarTopic,
  Level,
  VocabCard,
  VocabDeck,
  VocabExerciseSet,
} from './types';
import { LEVELS } from './types';

// Les fiches sont chargées automatiquement : ajouter un fichier JSON dans
// src/content/grammar/ suffit pour qu'il apparaisse dans l'app.
const grammarFiles = import.meta.glob('../content/grammar/*.json', { eager: true, import: 'default' });
const cardFiles = import.meta.glob('../content/vocab/*.json', { eager: true, import: 'default' });

export const MODULES = modulesData as GrammarModule[];

const MODULE_ORDER = MODULES.map((m) => m.id);
export const TOPICS: GrammarTopic[] = (Object.values(grammarFiles) as GrammarTopic[]).sort(
  (a, b) =>
    MODULE_ORDER.indexOf(a.module) - MODULE_ORDER.indexOf(b.module) ||
    Number(!!b.focus) - Number(!!a.focus) ||
    a.title.localeCompare(b.title, 'fr'),
);
export const TOPIC_BY_ID = new Map(TOPICS.map((t) => [t.id, t]));

export function topicLevels(t: GrammarTopic): Level[] {
  return LEVELS.filter((l) => t.exercises.some((e) => e.level === l));
}

export const DECKS = decksData as VocabDeck[];
export const DECK_BY_ID = new Map(DECKS.map((d) => [d.id, d]));

interface RawCard {
  de: string;
  art?: 'der' | 'die' | 'das';
  pl?: string;
  pos: VocabCard['pos'];
  fr: string;
  ex?: string;
  exFr?: string;
  forms?: string;
  rek?: string;
  syn?: string[];
  ant?: string[];
  lvl?: Level;
}

/** « trifft · traf · hat getroffen » → formes structurées */
export function parseForms(f: string): VocabCard['forms'] {
  const [prs3, prt, perf] = f.split('·').map((s) => s.trim());
  const m = /^(hat|ist)\s+(?:sich\s+)?(.+)$/.exec(perf ?? '');
  return { prs3, prt, p2: m ? m[2] : perf, aux: m?.[1] === 'ist' ? 'sein' : 'haben' };
}

export function rawToCard(r: RawCard, deck: string): VocabCard {
  return {
    id: `${deck}:${r.de}`,
    de: r.de,
    article: r.art,
    plural: r.pl,
    pos: r.pos,
    fr: r.fr,
    ex: r.ex,
    exFr: r.exFr,
    forms: r.forms ? parseForms(r.forms) : undefined,
    rektion: r.rek,
    syn: r.syn,
    ant: r.ant,
    level: r.lvl,
    deck,
  };
}

export const BUILTIN_CARDS: VocabCard[] = DECKS.flatMap((d) => {
  const file = Object.entries(cardFiles).find(([p]) => p.endsWith(`/${d.id}.json`));
  return file ? (file[1] as RawCard[]).map((r) => rawToCard(r, d.id)) : [];
});

export const VOCAB_SETS = setsData as VocabExerciseSet[];

/** Tous les exercices de grammaire, avec leur fiche. */
export const ALL_GRAMMAR_EXERCISES: { ex: Exercise; topic: GrammarTopic }[] = TOPICS.flatMap((t) =>
  t.exercises.map((ex) => ({ ex, topic: t })),
);

export function displayNoun(c: VocabCard): string {
  return c.article ? `${c.article} ${c.de}` : c.de;
}
export function displayPlural(c: VocabCard): string | undefined {
  if (!c.plural) return undefined;
  if (c.plural === '—' || c.plural === '-') return 'pas de pluriel';
  return `die ${c.plural}`;
}
export function displayForms(c: VocabCard): string | undefined {
  if (!c.forms) return undefined;
  const { prs3, prt, p2, aux } = c.forms;
  const refl = c.de.startsWith('sich ') ? 'sich ' : '';
  return `er ${prs3} · ${prt} · ${aux === 'sein' ? 'ist' : 'hat'} ${refl}${p2}`;
}

// ---------- Parcours, lectures, oral ----------
import curriculumData from '../content/curriculum.json';
import speechData from '../content/speech.json';
import bahnwaerter from '../content/books/bahnwaerter.json';
import type { RuleBlock } from './types';

export type LessonKind =
  | 'grammar'
  | 'vocab'
  | 'set'
  | 'drill'
  | 'game'
  | 'speak'
  | 'discuss'
  | 'book'
  | 'bookquiz'
  | 'checkpoint';

export interface Lesson {
  id: string;
  kind: LessonKind;
  title: string;
  topic?: string;
  level?: Level;
  deck?: string;
  set?: string;
  drill?: string;
  game?: string;
  speak?: string;
  scenario?: string;
  book?: string;
  section?: string;
}
export interface Unit {
  id: string;
  title: string;
  desc: string;
  lessons: Lesson[];
}
export interface Section {
  id: Level;
  title: string;
  subtitle: string;
  color: string;
  units: Unit[];
}
export const CURRICULUM = curriculumData as Section[];
export const ALL_LESSONS: (Lesson & { unit: Unit; sec: Section })[] = CURRICULUM.flatMap((s) =>
  s.units.flatMap((u) => u.lessons.map((l) => ({ ...l, unit: u, sec: s }))),
);

export interface PronLesson {
  id: string;
  title: string;
  level: Level;
  blocks: RuleBlock[];
  items: { de: string; tip?: string }[];
}
export interface Scenario {
  id: string;
  title: string;
  level: Level;
  intro: string;
  questions: { q: string; fr: string; minWords: number; keywords?: string[]; connectors?: string[]; model: string }[];
}
export const PRONUNCIATION = (speechData as { pronunciation: PronLesson[] }).pronunciation;
export const SCENARIOS = (speechData as { scenarios: Scenario[] }).scenarios;

export interface Book {
  id: string;
  title: string;
  author: string;
  year: number;
  genre: string;
  epoch: string;
  deck: string;
  intro: RuleBlock[];
  chapters: { n: number; title: string; blocks: RuleBlock[]; keywords: string[] }[];
  characters: { name: string; desc: string }[];
  motifs: { name: string; desc: string }[];
  context: RuleBlock[];
  bausteine: string[];
  quiz: Exercise[];
  prompts: string[];
}
export const BOOKS = [bahnwaerter as unknown as Book];
export const BOOK_BY_ID = new Map(BOOKS.map((b) => [b.id, b]));
