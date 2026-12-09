import type { SessionItem } from '../components/Session';
import { shuffle } from './check';
import { ALL_LESSONS, BOOK_BY_ID, BUILTIN_CARDS, TOPIC_BY_ID, VOCAB_SETS, type Lesson, type Section } from './content';
import { addXp, emitChange, saveTierResult, setKv } from './db';
import type { Placement } from './placement';
import { loadLessons, saveLessons } from './hooks';
import { logNotif } from './notify';
import { cefrProgress, LESSON_PASS, recordLesson, sectionLessons, skipTo, type LessonMap } from './path';
import { pushStats } from './sync';
import type { Level, VocabCard } from './types';
import { buildVocabSession } from './vocabEx';
import { XP } from './xp';
import { t } from './i18n';

const rule = (t: string) => `#/grammaire/${t}`;
import { levelName } from './subject';

export function grammarItems(topic: string, level: Level, n = 10): SessionItem[] {
  const t = TOPIC_BY_ID.get(topic);
  if (!t) return [];
  return shuffle(t.exercises.filter((e) => e.level === level))
    .slice(0, n)
    .map((ex) => ({ ex, topic, level, source: 'grammar' as const, ruleHref: rule(topic) }));
}

const DAY_MS = 24 * 3600 * 1000;

/**
 * Leçon de grammaire du parcours : les exercices du palier, complétés par des « rappels ».
 * Pédagogie : pratique de récupération espacée et entrelacée — on mélange des questions de fiches
 * déjà travaillées (de préférence anciennes ou mal réussies) au nouveau contenu. Cela évite aussi
 * les leçons de 2 ou 3 questions quand le palier contient peu d'exercices, et varie les essais.
 */
export function lessonGrammarItems(topic: string, level: Level, map: LessonMap, n = 10, now = Date.now()): SessionItem[] {
  const core = grammarItems(topic, level, 8);
  const want = Math.min(n - core.length, Math.max(2, 8 - core.length));
  if (want <= 0) return core;
  const seen = new Set(core.map((c) => c.ex.id));
  const cands: { item: SessionItem; w: number }[] = [];
  const add = (tp: string, lv: Level, w: number) => {
    const top = TOPIC_BY_ID.get(tp);
    if (!top) return;
    for (const ex of top.exercises)
      if (ex.level === lv && !seen.has(ex.id)) {
        seen.add(ex.id);
        cands.push({ item: { ex, topic: tp, level: lv, source: 'grammar', ruleHref: rule(tp), label: t('Rappel', 'Wiederholung') }, w });
      }
  };
  // 1) même fiche, paliers inférieurs (déjà vus) ; 2) fiches des leçons déjà terminées
  const lvls = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as Level[];
  for (const lv of lvls.slice(0, lvls.indexOf(level))) add(topic, lv, 6);
  for (const l of ALL_LESSONS) {
    const p = map[l.id];
    if (l.kind !== 'grammar' || !p?.done || !l.topic || !l.level || (l.topic === topic && l.level === level)) continue;
    const age = Math.min(30, (now - (p.ts ?? now)) / DAY_MS);
    add(l.topic, l.level, 1 + age / 3 + (1 - Math.min(1, p.best ?? 1)) * 8);
  }
  const picked: SessionItem[] = [];
  while (picked.length < want && cands.length) {
    let r = Math.random() * cands.reduce((a, c) => a + c.w, 0);
    let k = 0;
    while (k < cands.length - 1 && (r -= cands[k].w) > 0) k++;
    const [c] = cands.splice(k, 1);
    if (picked.filter((x) => x.topic === c.item.topic).length < 3) picked.push(c.item); // pas plus de 3 rappels par fiche
  }
  // élève débutant sans rien à rappeler : questions « Défi » du palier suivant, hors note
  const nextLv = lvls[lvls.indexOf(level) + 1];
  const top = TOPIC_BY_ID.get(topic);
  if (core.length + picked.length < 6 && nextLv && top)
    for (const ex of shuffle(top.exercises.filter((e) => e.level === nextLv && e.type !== 'transform')).slice(0, 6 - core.length - picked.length))
      picked.push({ ex, topic, level: nextLv, source: 'grammar', ruleHref: rule(topic), label: t('Défi · hors note', 'Challenge · ohne Note'), bonus: true });
  // le premier exercice reste une question du jour ; les rappels sont entrelacés ensuite
  const [first, ...rest] = core;
  return first ? [first, ...shuffle([...rest, ...picked])] : picked;
}

/** Score d'une série sans les questions bonus (« Défi »). */
export function scoreOf(r: { outcomes: { item: SessionItem; outcome: { correct: boolean } }[] }): number {
  const o = r.outcomes.filter((x) => !x.item.bonus);
  return o.length ? o.filter((x) => x.outcome.correct).length / o.length : 0;
}

export function deckItems(deck: string, custom: VocabCard[], level?: Level, n = 10): SessionItem[] {
  return deckSession(deck, custom, level, n).items;
}

/** Série de vocabulaire + les cartes utilisées (pour l'aperçu des mots avant les exercices). */
export function deckSession(deck: string, custom: VocabCard[], level?: Level, n = 10): { items: SessionItem[]; cards: VocabCard[] } {
  let cards = [...BUILTIN_CARDS, ...custom].filter((c) => c.deck === deck);
  if (level) {
    const lv = cards.filter((c) => c.level === level);
    if (lv.length >= 6) cards = lv;
  }
  const s = buildVocabSession(cards, n);
  return { items: s.map(({ ex, card }) => ({ ex, topic: card.deck, source: 'vocab' as const })), cards: s.map((x) => x.card) };
}

export function setItems(setId: string, n = 10): SessionItem[] {
  const set = VOCAB_SETS.find((s) => s.id === setId);
  if (!set) return [];
  return shuffle(set.exercises)
    .slice(0, n)
    .map((ex) => ({ ex, topic: set.deck ?? set.id, source: 'vocab' as const }));
}

export function bookQuizItems(bookId: string): SessionItem[] {
  const b = BOOK_BY_ID.get(bookId);
  if (!b) return [];
  return shuffle(b.quiz).map((ex) => ({ ex, topic: `book:${bookId}`, source: 'grammar' as const, label: b.title }));
}

/** Contrôle d'une ou plusieurs sections : grammaire (sans transformation libre) + vocabulaire. */
export function sectionTestItems(sections: Section[], custom: VocabCard[], n = 16): SessionItem[] {
  const lessons = sections.flatMap(sectionLessons);
  const pool: SessionItem[] = [];
  for (const l of lessons) {
    if (l.kind === 'grammar' && l.topic && l.level) {
      const t = TOPIC_BY_ID.get(l.topic);
      t?.exercises
        .filter((e) => e.level === l.level && e.type !== 'transform')
        .forEach((ex) => pool.push({ ex, topic: l.topic!, level: l.level, source: 'test', ruleHref: rule(l.topic!) }));
    }
  }
  const grammar = shuffle(pool).slice(0, Math.round(n * 0.75));
  const decks = [...new Set(lessons.filter((l) => l.kind === 'vocab' && l.deck).map((l) => l.deck!))];
  const vocab = decks.length
    ? buildVocabSession([...BUILTIN_CARDS, ...custom].filter((c) => decks.includes(c.deck)), n - grammar.length).map(({ ex, card }) => ({
        ex,
        topic: card.deck,
        source: 'test' as const,
      }))
    : [];
  return shuffle([...grammar, ...vocab]);
}

export interface Completion {
  passed: boolean;
  bonus: number;
  levelUp: Level | null;
}

/** Enregistre la fin d'une leçon du parcours : progression, XP bonus, niveau validé. */
export async function completeLesson(lesson: Lesson, score: number, passOverride?: boolean): Promise<Completion> {
  const map = await loadLessons();
  const before = cefrProgress(map);
  const passed = passOverride ?? score >= LESSON_PASS;
  const next = recordLesson(map, lesson.id, score, passed);
  await saveLessons(next);
  if (lesson.kind === 'grammar' && lesson.topic && lesson.level) await saveTierResult(lesson.topic, lesson.level, score);
  const firstTime = !map[lesson.id]?.done;
  let bonus = 0;
  if (passed) bonus = (firstTime ? XP.lesson : 5) + (score >= 0.999 ? XP.perfect : 0) + (lesson.kind === 'checkpoint' && firstTime ? XP.checkpoint : 0);
  if (bonus) await addXp(bonus, `lesson:${lesson.id}`);
  const after = cefrProgress(next);
  const levelUp = after.validated && after.validated !== before.validated ? after.validated : null;
  if (levelUp)
    await logNotif(
      { id: `level-${levelUp}`, icon: 'trophy', title: t(`${levelName(levelUp)} validé !`, `Niveau ${levelUp} geschafft!`, `${levelName(levelUp)} complete!`), body: t('Bravo ! La section suivante du parcours est ouverte.', 'Bravo! Der nächste Abschnitt des Lernpfads ist offen.'), href: '#/', ts: Date.now() },
      true,
    );
  pushStats();
  return { passed, bonus, levelUp };
}

/** « Sauter ici » : réussir le test des sections précédentes valide tout le contenu avant ce niveau. */
export async function applySkip(level: Level) {
  const map = await loadLessons();
  await saveLessons(skipTo(map, level));
  await addXp(XP.checkpoint, `skip:${level}`);
  await logNotif({ id: `skip-${level}`, icon: 'rocket', title: t(`Tu passes directement au niveau ${level}`, `Du springst direkt zu Niveau ${level}`, `You’re jumping straight to level ${level}`), body: t('Les niveaux précédents sont validés.', 'Die vorherigen Niveaus sind abgeschlossen.'), href: '#/', ts: Date.now() });
  pushStats();
}

export const lessonById = (id: string) => ALL_LESSONS.find((l) => l.id === id);

export const KIND_ICON: Record<string, string> = {
  grammar: 'grammar',
  vocab: 'cards',
  set: 'puzzle',
  drill: 'timer',
  game: 'games',
  speak: 'mic',
  discuss: 'message',
  book: 'book',
  bookquiz: 'help',
  checkpoint: 'trophy',
  write: 'feather',
};
export const KIND_LABEL: Record<string, string> = {
  grammar: t('Grammaire', 'Grammatik'),
  vocab: t('Vocabulaire', 'Wortschatz'),
  set: t('Exercices ciblés', 'Gezielte Übungen'),
  drill: t('Drill chronométré', 'Zeit-Drill'),
  game: t('Jeu', 'Spiel'),
  speak: t('Prononciation', 'Aussprache'),
  discuss: t('Discussion orale', 'Gespräch'),
  book: t('Lecture', 'Lektüre'),
  bookquiz: t('Quiz de lecture', 'Lektüre-Quiz'),
  checkpoint: t('Contrôle de niveau', 'Niveautest'),
  write: t('Écriture', 'Schreiben'),
};

/** Enregistre le résultat du test de niveau et ouvre le parcours au bon endroit (ne retire jamais de progression). */
export async function applyPlacement(p: Placement) {
  await setKv('placement', p);
  const map = await loadLessons();
  await saveLessons(p.level === 'A1' ? map : skipTo(map, p.level));
  if (!p.skipped) {
    await addXp(20, 'placement');
    await logNotif({ id: `placement-${p.ts}`, icon: 'target', title: t(`Test de niveau : tu commences en ${p.level}`, `Einstufungstest: Du beginnst bei ${p.level}`, `Placement test: you start at ${p.level}`), body: t('Ton parcours est ouvert à ce niveau. Tu peux refaire le test à tout moment dans ton profil.', 'Dein Lernpfad ist ab diesem Niveau offen. Du kannst den Test jederzeit in deinem Profil wiederholen.'), href: '#/', ts: p.ts });
  }
  emitChange();
  pushStats();
}
