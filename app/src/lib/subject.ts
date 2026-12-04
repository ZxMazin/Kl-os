// Les trois interfaces de Kléos (allemand, anglais, français) partagent le même moteur.
// La langue travaillée (« matière ») est choisie sur la page d'accueil et mémorisée sur l'appareil.
// Changer de matière recharge l'app : le contenu et la base locale changent ensemble.
import type { Level } from './types';

export type SubjectId = 'de' | 'en' | 'fr';
export const SUBJECT_KEY = 'kleos-subject';

export interface SubjectConf {
  id: SubjectId;
  name: string;
  /** nom dans la langue elle-même */
  native: string;
  tagline: string;
  /** couleur principale de l'interface (clair / sombre) */
  color: string;
  colorDark: string;
  /** langue BCP-47 du contenu (synthèse vocale, tri) */
  locale: string;
  /** dossier de contenu sous src/content (« » = racine, pour l'allemand historique) */
  dir: string;
  /** fonctionnalités propres à la langue */
  oral: boolean;
  games: boolean;
  drills: boolean;
  /** test de départ pour situer le niveau */
  placement: boolean;
  /** Le français est la langue maternelle : pas de niveaux CECR, mais des paliers. */
  levelNames?: Partial<Record<Level, string>>;
  /** Nom de la colonne « traduction » des cartes de vocabulaire */
  glossLabel: string;
}

export const SUBJECTS: Record<SubjectId, SubjectConf> = {
  de: {
    id: 'de',
    name: 'Allemand',
    native: 'Deutsch',
    tagline: 'Grammaire, vocabulaire, écriture · B1 → C1',
    color: '#1f4fd8',
    colorDark: '#5b8cff',
    locale: 'de-DE',
    dir: '',
    oral: true,
    games: true,
    drills: true,
    placement: true,
    glossLabel: 'Traduction',
  },
  en: {
    id: 'en',
    name: 'Anglais',
    native: 'English',
    tagline: 'Grammar, vocabulary, creative writing · B1 → C1',
    color: '#c2185b',
    colorDark: '#f06292',
    locale: 'en-GB',
    dir: 'english',
    oral: false,
    games: false,
    drills: false,
    placement: true,
    glossLabel: 'Traduction',
  },
  fr: {
    id: 'fr',
    name: 'Français',
    native: 'Français',
    tagline: 'Dissertation, commentaire, figures de style, langue',
    color: '#0f7b6c',
    colorDark: '#3cc7b3',
    locale: 'fr-CH',
    dir: 'francais',
    oral: false,
    games: false,
    drills: false,
    placement: false,
    // le contenu de français utilise B1 / B2 / C1 comme paliers 1 à 3
    levelNames: { A1: 'Bases 1', A2: 'Bases 2', B1: 'Palier 1', B2: 'Palier 2', C1: 'Palier 3', C2: 'Palier 4' },
    glossLabel: 'Définition',
  },
};

function read(): SubjectId | null {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(SUBJECT_KEY) : null;
    return v === 'de' || v === 'en' || v === 'fr' ? v : null;
  } catch {
    return null;
  }
}

const chosen = read();
let current: SubjectId = chosen ?? 'de';

/** Langue choisie (allemand par défaut, pour les élèves qui utilisaient déjà Kléos). */
export const subjectId = (): SubjectId => current;
export const subject = (): SubjectConf => SUBJECTS[current];
/** L'élève n'a encore jamais choisi de langue sur cet appareil. */
export const subjectChosen = () => chosen !== null;

/** Nom d'un niveau dans la langue courante (« B1 » ou « Palier 3 »). */
export function levelName(l: Level | string): string {
  return SUBJECTS[current].levelNames?.[l as Level] ?? l;
}

/** Version courte (« B1 » ou « P3 ») pour les badges. */
export function levelShort(l: Level | string): string {
  const n = levelName(l);
  return n.startsWith('Palier ') ? 'P' + n.slice(7) : n;
}

/** Suffixe de base locale : l'allemand garde la base historique, les autres ont la leur. */
export const dbSuffix = (s: SubjectId = current) => (s === 'de' ? '' : `-${s}`);

let beforeSwitch: (() => Promise<void>) | null = null;
/** Action à faire avant de changer de langue (ex. envoyer la progression au serveur). */
export function onBeforeSubjectSwitch(f: () => Promise<void>) {
  beforeSwitch = f;
}

export async function setSubject(s: SubjectId) {
  try {
    await beforeSwitch?.();
  } catch {
    /* hors ligne : la synchro reprendra plus tard */
  }
  try {
    localStorage.setItem(SUBJECT_KEY, s);
  } catch {
    /* */
  }
  current = s;
  if (typeof window !== 'undefined') {
    window.location.hash = '#/';
    window.location.reload();
  }
}

/** Pour les tests : changer de matière sans recharger. */
export function _setSubjectForTests(s: SubjectId) {
  current = s;
}

/** Applique la couleur de la langue à toute l'interface. */
export function applyTheme() {
  if (typeof document === 'undefined') return;
  const c = subject();
  const r = document.documentElement;
  r.dataset.subject = c.id;
  r.style.setProperty('--subject', c.color);
  r.style.setProperty('--subject-dark', c.colorDark);
}
