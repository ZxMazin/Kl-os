import modulesDeBase from '../content/modules.json';
import decksDeBase from '../content/vocab/decks.json';
import setsDeBase from '../content/vocab/sets.json';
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
import { enText, isDe, t as tr } from './i18n';
import { localizeExercise, localizeList, localizeSets, localizeTopic, type TopicDe } from './localize';
import { subject, subjectId, type SubjectId } from './subject';
import modulesDe from '../content/de/modules.json';
import decksDe from '../content/de/decks.json';
import setsDe from '../content/de/sets.json';
import curriculumDe from '../content/de/curriculum.json';
import speechDe from '../content/de/speech.json';
import bahnwaerterDe from '../content/de/books/bahnwaerter.json';

// Contenu de chaque langue (fichiers JSON) — ajouter un fichier suffit pour qu'il apparaisse dans l'app :
//   Allemand : src/content/grammar, vocab, books (+ surcouches d'interface allemande dans content/de)
//   Anglais  : src/content/english/…   Français : src/content/francais/…
const ALL_JSON = import.meta.glob(
  ['../content/grammar/*.json', '../content/vocab/*.json', '../content/books/*.json', '../content/curriculum.json', '../content/discussions.json', '../content/english/**/*.json', '../content/francais/**/*.json'],
  { eager: true, import: 'default' },
) as Record<string, unknown>;

const SUBJ: SubjectId = subjectId();
const ROOT = subject().dir ? `../content/${subject().dir}/` : '../content/';
/** Fichiers d'un dossier de la langue courante, triés par nom. */
function filesIn(folder: string): [string, unknown][] {
  const pre = ROOT + folder + '/';
  return Object.entries(ALL_JSON)
    .filter(([p]) => p.startsWith(pre) && !p.slice(pre.length).includes('/'))
    .sort(([a], [b]) => a.localeCompare(b));
}
function fileAt<T>(path: string, fallback: T): T {
  return (ALL_JSON[ROOT + path] as T) ?? fallback;
}

const grammarFiles = Object.fromEntries(filesIn('grammar'));
const cardFiles = Object.fromEntries(filesIn('vocab').filter(([p]) => !/\/(decks|sets)\.json$/.test(p)));
const modulesData = SUBJ === 'de' ? modulesDeBase : fileAt('modules.json', [] as GrammarModule[]);
const decksData = SUBJ === 'de' ? decksDeBase : fileAt('vocab/decks.json', [] as VocabDeck[]);
const setsData = SUBJ === 'de' ? setsDeBase : fileAt('vocab/sets.json', [] as VocabExerciseSet[]);
// Surcouches allemandes (explications, titres, corrections) — interface allemande seulement
const grammarDe = import.meta.glob('../content/de/grammar/*.json', { eager: true, import: 'default' }) as Record<string, TopicDe>;
const DE = isDe() && SUBJ === 'de';
const deFor = (id: string) => (DE ? grammarDe[`../content/de/grammar/${id}.json`] : undefined);

export const MODULES = DE ? localizeList(modulesData as GrammarModule[], modulesDe as any) : (modulesData as GrammarModule[]).map((m) => ({ ...m, title: enText(m.title), description: enText(m.description) }));

const MODULE_ORDER = MODULES.map((m) => m.id);
export const TOPICS: GrammarTopic[] = (Object.values(grammarFiles) as GrammarTopic[])
  .map((t) => localizeTopic(t, deFor(t.id)))
  .map((t) => (DE ? t : { ...t, title: enText(t.title), summary: enText(t.summary) }))
  .sort(
    (a, b) =>
      MODULE_ORDER.indexOf(a.module) - MODULE_ORDER.indexOf(b.module) ||
      Number(!!b.focus) - Number(!!a.focus) ||
      a.title.localeCompare(b.title, DE ? 'de' : subject().locale),
  );
export const TOPIC_BY_ID = new Map(TOPICS.map((t) => [t.id, t]));

export function topicLevels(t: GrammarTopic): Level[] {
  return LEVELS.filter((l) => t.exercises.some((e) => e.level === l));
}

export const DECKS = DE ? localizeList(decksData as VocabDeck[], decksDe as any) : (decksData as VocabDeck[]).map((d) => ({ ...d, title: enText(d.title), description: enText(d.description) }));
export const DECK_BY_ID = new Map(DECKS.map((d) => [d.id, d]));

interface RawCard {
  /** le mot (« de » pour l'allemand historique, « w » pour l'anglais et le français) */
  de?: string;
  w?: string;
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
  const w = r.de ?? r.w ?? '';
  return {
    id: `${deck}:${w}`,
    de: w,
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

export const VOCAB_SETS = DE ? localizeSets(setsData as VocabExerciseSet[], setsDe as any) : (setsData as VocabExerciseSet[]).map((x) => ({ ...x, title: enText(x.title), summary: enText(x.summary) }));

/** Tous les exercices de grammaire, avec leur fiche. */
export const ALL_GRAMMAR_EXERCISES: { ex: Exercise; topic: GrammarTopic }[] = TOPICS.flatMap((t) =>
  t.exercises.map((ex) => ({ ex, topic: t })),
);

export function displayNoun(c: VocabCard): string {
  return c.article ? `${c.article} ${c.de}` : c.de;
}
export function displayPlural(c: VocabCard): string | undefined {
  if (!c.plural) return undefined;
  if (c.plural === '—' || c.plural === '-') return tr('pas de pluriel', 'kein Plural');
  return SUBJ === 'de' ? `die ${c.plural}` : c.plural;
}
export function displayForms(c: VocabCard): string | undefined {
  if (!c.forms) return undefined;
  const { prs3, prt, p2, aux } = c.forms;
  const refl = c.de.startsWith('sich ') ? 'sich ' : '';
  return `er ${prs3} · ${prt} · ${aux === 'sein' ? 'ist' : 'hat'} ${refl}${p2}`;
}

// ---------- Parcours, lectures, oral ----------
import speechDeBase from '../content/speech.json';
import type { RuleBlock } from './types';
const curriculumData = fileAt('curriculum.json', [] as Section[]);
const speechData = SUBJ === 'de' ? speechDeBase : { pronunciation: [], scenarios: [] };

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
  | 'checkpoint'
  | 'write';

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
  /** atelier d'écriture : id du sujet (content/<langue>/writing.json) */
  write?: string;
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
interface CurriculumDe {
  sections: Record<string, { title?: string; subtitle?: string }>;
  units: Record<string, { title?: string; desc?: string }>;
  lessons: Record<string, string>;
}
function localizeCurriculum(c: Section[], o: CurriculumDe): Section[] {
  return c.map((s) => ({
    ...s,
    ...(o.sections[s.id] ?? {}),
    units: s.units.map((u) => ({
      ...u,
      ...(o.units[u.id] ?? {}),
      lessons: u.lessons.map((l) => ({ ...l, title: o.lessons[l.id] ?? l.title })),
    })),
  }));
}
export const CURRICULUM: Section[] = DE
  ? localizeCurriculum(curriculumData as Section[], curriculumDe as CurriculumDe)
  : (curriculumData as Section[]).map((s) => ({
      ...s,
      title: enText(s.title),
      subtitle: enText(s.subtitle),
      units: s.units.map((u) => ({ ...u, title: enText(u.title), desc: enText(u.desc), lessons: u.lessons.map((l) => ({ ...l, title: enText(l.title) })) })),
    }));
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
interface SpeechDe {
  pronunciation: Record<string, { title?: string; blocks?: RuleBlock[]; tips?: string[] }>;
  scenarios: Record<string, { title?: string; intro?: string }>;
}
const SD = speechDe as SpeechDe;
export const PRONUNCIATION = (speechData as { pronunciation: PronLesson[] }).pronunciation.map((p) => {
  const o = DE ? SD.pronunciation[p.id] : undefined;
  if (!o) return p;
  return { ...p, title: o.title ?? p.title, blocks: o.blocks ?? p.blocks, items: p.items.map((it, i) => ({ ...it, tip: o.tips?.[i] ?? it.tip })) };
});
export const SCENARIOS = (speechData as { scenarios: Scenario[] }).scenarios.map((s) => {
  const o = DE ? SD.scenarios[s.id] : undefined;
  return o ? { ...s, title: o.title ?? s.title, intro: o.intro ?? s.intro } : s;
});

export interface Book {
  id: string;
  title: string;
  author: string;
  year: number;
  genre: string;
  epoch: string;
  deck?: string;
  /** langue du texte de base : 'de' (nouvelles fiches) ou 'fr' (Bahnwärter Thiel) */
  lang?: 'de' | 'fr';
  order?: number;
  icon?: string;
  color?: string;
  surprise?: boolean;
  scenario?: string;
  intro: RuleBlock[];
  chapters: { n: number; title: string; blocks: RuleBlock[]; keywords: string[] }[];
  characters: { name: string; desc: string }[];
  motifs: { name: string; desc: string }[];
  context: RuleBlock[];
  bausteine: string[];
  quiz: Exercise[];
  prompts: string[];
  /** Citations clés (courtes pour les œuvres protégées). */
  quotes?: { text: string; ref?: string; note?: string }[];
  /** Extraits à commenter (domaine public seulement). */
  extracts?: { title: string; text: string; source?: string; questions?: string[] }[];
  /** Sujets d'écriture (dissertation, creative writing…) : ids de content/<langue>/writing.json */
  writing?: string[];
  /** Liens avec les autres œuvres du programme */
  links?: { book: string; text: string }[];
  /** Points à vérifier dans ton exemplaire */
  verify?: string;
  /** Langue de l'œuvre (synthèse vocale) */
  textLang?: string;
}
interface BookDe {
  title?: string;
  epoch?: string;
  genre?: string;
  intro?: RuleBlock[];
  chapters?: { title: string; blocks: RuleBlock[] }[];
  characters?: { name: string; desc: string }[];
  motifs?: { name: string; desc: string }[];
  context?: RuleBlock[];
  quiz?: Record<string, { why?: string; task?: string; q?: string; cats?: string[] }>;
}
function localizeBook(b: Book, o: BookDe): Book {
  return {
    ...b,
    title: o.title ?? b.title,
    genre: o.genre ?? b.genre,
    epoch: o.epoch ?? b.epoch,
    intro: o.intro ?? b.intro,
    chapters: b.chapters.map((c, i) => ({ ...c, title: o.chapters?.[i]?.title ?? c.title, blocks: o.chapters?.[i]?.blocks ?? c.blocks })),
    characters: b.characters.map((c, i) => ({ name: o.characters?.[i]?.name ?? c.name, desc: o.characters?.[i]?.desc ?? c.desc })),
    motifs: b.motifs.map((m, i) => ({ name: o.motifs?.[i]?.name ?? m.name, desc: o.motifs?.[i]?.desc ?? m.desc })),
    context: o.context ?? b.context,
    quiz: b.quiz.map((e) => localizeExercise(e, o.quiz?.[e.id])),
  };
}
// Fiches de lecture : base allemande + traduction française (content/fr/books), sauf Bahnwärter Thiel (base française + overlay allemand).
const BOOK_FILES = Object.fromEntries(filesIn('books')) as Record<string, Book>;
const BOOK_FR = import.meta.glob('../content/fr/books/*.json', { eager: true, import: 'default' }) as Record<string, BookDe>;
const BOOK_DE: Record<string, BookDe> = { bahnwaerter: bahnwaerterDe as BookDe };
const fileId = (path: string) => path.split('/').pop()!.replace('.json', '');
const frOverlay = Object.fromEntries(Object.entries(BOOK_FR).map(([k, v]) => [fileId(k), v]));
export const BOOKS: Book[] = Object.values(BOOK_FILES)
  .map((b) => {
    if (b.id === 'bahnwaerter') return { ...b, order: 1, icon: 'train', color: '#5b6b7a', scenario: 'd-bahnwaerter' };
    return b;
  })
  .map((b) => {
    if (SUBJ !== 'de') return b;
    if ((b.lang ?? 'fr') === 'fr') return DE && BOOK_DE[b.id] ? localizeBook(b, BOOK_DE[b.id]) : b;
    return !DE && frOverlay[b.id] ? localizeBook(b, frOverlay[b.id]) : b;
  })
  .map((b) => (SUBJ === 'en' ? { ...b, genre: enText(b.genre), epoch: enText(b.epoch) } : b))
  .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
export const BOOK_BY_ID = new Map(BOOKS.map((b) => [b.id, b]));

// ---------- Atelier d'écriture (réponses rédigées, creative writing, dissertation…) ----------
export interface WritingTask {
  id: string;
  title: string;
  /** type de travail : sert au regroupement et à la consigne donnée au correcteur */
  kind: 'creative' | 'essay' | 'dissertation' | 'commentaire' | 'step' | 'answer' | 'mystery' | 'roleplay';
  level?: Level;
  /** œuvre liée */
  book?: string;
  /** consigne */
  prompt: string;
  /** texte support (extrait, indices d'une enquête…) */
  support?: string;
  /** conseils de méthode */
  tips?: string[];
  minWords?: number;
  /** grille d'auto-évaluation */
  criteria: string[];
  /** exemple de réponse (ou d'amorce) */
  model?: string;
  /** fiches de cours liées (ids de grammar/) */
  fiches?: string[];
}
export const WRITING: WritingTask[] = fileAt('writing.json', [] as WritingTask[]).map((w) => ({ ...w, title: enText(w.title) }));
export const WRITING_BY_ID = new Map(WRITING.map((w) => [w.id, w]));

/** Discussion avec l'IA : l'IA joue un rôle (partenaire, examinateur, personnage) dans la langue travaillée. */
export interface Discussion {
  id: string;
  title: string;
  level: Level;
  icon?: string;
  /** rôle joué par l'IA (envoyé au serveur) */
  role: string;
  /** objectif pour l'élève */
  goal: string;
  /** première réplique de l'IA, dans la langue travaillée */
  opening: string;
  hint?: string;
  book?: string;
  fiches?: string[];
}
export const DISCUSSIONS: Discussion[] = fileAt('discussions.json', [] as Discussion[]).map((d) => ({ ...d, title: enText(d.title), goal: enText(d.goal) }));
export const DISCUSSION_BY_ID = new Map(DISCUSSIONS.map((d) => [d.id, d]));
