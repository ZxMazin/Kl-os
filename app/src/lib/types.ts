// ---------- Contenu (fichiers JSON dans src/content) ----------

export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
export const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/** Bloc d'une fiche de règle. Le texte accepte **gras** et *italique*. */
export type RuleBlock =
  | { h: string } // sous-titre
  | { p: string } // paragraphe
  | { table: { head: string[]; rows: string[][] } }
  | { ex: string[] } // exemples (« Deutsch — français »)
  | { tip: string } // encadré « attention »
  | { list: string[] };

interface ExBase {
  id: string;
  level: Level;
  /** Explication affichée après la réponse (rappel de la règle). */
  why?: string;
  /** Consigne spécifique (sinon consigne par défaut du type). */
  task?: string;
}

/** Texte à trous : chaque « ___ » est un trou ; a[i] = réponses acceptées pour le trou i. */
export interface GapEx extends ExBase {
  type: 'gap';
  q: string;
  a: string[][];
  hint?: string;
}
/** QCM : a = index de la bonne option. */
export interface McqEx extends ExBase {
  type: 'mcq';
  q: string;
  options: string[];
  a: number;
}
/** Transformation libre : a = formulations acceptées (la première est la réponse modèle). */
export interface TransformEx extends ExBase {
  type: 'transform';
  q: string;
  a: string[];
}
/** Mots à remettre dans l'ordre : `words` est donné dans le bon ordre (mélangé à l'affichage).
 *  a = autres ordres acceptés (facultatif). */
export interface OrderEx extends ExBase {
  type: 'order';
  words: string[];
  a?: string[];
  /** Ponctuation finale affichée (« . » par défaut). */
  end?: string;
}
/** Erreur à repérer et corriger : l'élève réécrit la phrase corrigée. */
export interface ErrorEx extends ExBase {
  type: 'error';
  q: string;
  a: string[];
}
/** Classement : chaque item va dans une catégorie. */
export interface ClassifyEx extends ExBase {
  type: 'classify';
  q?: string;
  cats: string[];
  items: [string, string][];
}

export type Exercise = GapEx | McqEx | TransformEx | OrderEx | ErrorEx | ClassifyEx;

export interface GrammarTopic {
  id: string;
  module: string;
  title: string;
  /** Résumé d'une ligne. */
  summary: string;
  /** Point faible identifié dans tes évaluations : passe en priorité. */
  focus?: boolean;
  rule: RuleBlock[];
  exercises: Exercise[];
}

export interface GrammarModule {
  id: string;
  title: string;
  description: string;
}

export type Gender = 'm' | 'f' | 'n' | 'pl';

export interface VocabCard {
  id: string;
  de: string; // lemme sans article
  article?: 'der' | 'die' | 'das';
  plural?: string; // forme complète « die Wörter », « — » si pas de pluriel
  pos: 'nom' | 'verbe' | 'adj' | 'adv' | 'connecteur' | 'expr';
  fr: string;
  ex?: string; // exemple en contexte
  exFr?: string;
  /** Verbes : formes principales */
  forms?: { prs3?: string; prt: string; p2: string; aux: 'haben' | 'sein' };
  /** Préposition / cas régis : « auf + Akk. » */
  rektion?: string;
  syn?: string[];
  ant?: string[];
  level?: Level;
  deck: string;
  /** Mot ajouté par l'élève */
  custom?: boolean;
  list?: string;
}

export interface VocabDeck {
  id: string;
  title: string;
  description: string;
  focus?: boolean;
}

/** Série d'exercices de vocabulaire (collocations, Wortbildung…), même format que la grammaire. */
export interface VocabExerciseSet {
  id: string;
  title: string;
  summary: string;
  deck?: string;
  exercises: Exercise[];
}

// ---------- Données de l'élève (IndexedDB) ----------

export type Source = 'grammar' | 'vocab' | 'drill' | 'test' | 'review' | 'srs';

export interface AnswerLog {
  id?: number;
  ts: number;
  source: Source;
  /** topicId de grammaire, deck de vocabulaire ou id de drill */
  topic: string;
  level?: Level;
  exId: string;
  correct: boolean;
}

export interface TierProgress {
  key: string; // `${topicId}:${level}`
  topic: string;
  level: Level;
  best: number; // 0..1
  last: number;
  attempts: number;
  updated: number;
}

export interface ErrorEntry {
  exId: string;
  ex: Exercise;
  topic: string;
  source: Source;
  lastAnswer: string;
  created: number;
  misses: number;
  /** réussites consécutives en révision */
  streak: number;
  due: number;
  mastered: boolean;
}

export interface SrsState {
  cardId: string;
  ease: number;
  interval: number; // jours
  reps: number;
  lapses: number;
  due: number; // timestamp
  last: number;
}

export interface TestResult {
  id?: number;
  ts: number;
  score: number; // 0..1
  total: number;
  byTopic: Record<string, { ok: number; n: number }>;
  byLevel: Record<string, { ok: number; n: number }>;
  estimate: string;
  /** score prévu par l'élève avant le test (0..1), pour travailler l'auto-évaluation */
  predicted?: number;
}

export interface DayStat {
  date: string; // YYYY-MM-DD
  seconds: number;
  answers: number;
  correct: number;
}

export interface Settings {
  dailyGoalMin: number;
  newCardsPerDay: number;
  cardDirection: 'fr-de' | 'de-fr';
  drillSeconds: number;
  /** Rappels système (notifications du navigateur) */
  reminders: boolean;
  reminderHour: number;
  /** Effets sonores (bonne / mauvaise réponse) */
  sfx: boolean;
  /** Prétest « Devine d'abord » avant la théorie des nouvelles leçons */
  pretest?: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  dailyGoalMin: 15,
  newCardsPerDay: 10,
  cardDirection: 'fr-de',
  drillSeconds: 60,
  reminders: false,
  reminderHour: 18,
  sfx: true,
};
