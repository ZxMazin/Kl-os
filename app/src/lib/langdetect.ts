// Vérifie qu'un texte est écrit dans la langue de la section (allemand, anglais, français).
// Méthode simple et hors ligne : on compte les mots très fréquents propres à chaque langue
// (liste partagée avec l'API : api/langwords.json) et les lettres typiques (ä ö ü ß / é è ç…).
// Un texte trop court ou mélangé (citations) n'est jamais bloqué.
import WORDS from '../../../api/langwords.json';
import type { SubjectId } from './subject';

const LISTS: Record<SubjectId, Set<string>> = {
  de: new Set(WORDS.de),
  en: new Set(WORDS.en),
  fr: new Set(WORDS.fr),
};
const LANGS: SubjectId[] = ['de', 'en', 'fr'];
export const LANG_NAMES: Record<SubjectId, string> = { de: 'allemand', en: 'anglais', fr: 'français' };

/** Nombre minimal d'indices avant de se prononcer. */
const MIN_HITS = 4;
/** La langue attendue doit peser au moins cette part de la langue dominante. */
const RATIO = 0.5;

export function langScores(text: string): Record<SubjectId, number> {
  const s: Record<SubjectId, number> = { de: 0, en: 0, fr: 0 };
  const words = text.toLowerCase().normalize('NFC').split(/[^\p{L}]+/u).filter(Boolean);
  for (const w of words) {
    for (const l of LANGS) if (LISTS[l].has(w)) s[l] += 1;
    if (/[äöüß]/.test(w)) s.de += 0.5;
    else if (/[éèêëàâçùûîïôœ]/.test(w)) s.fr += 0.5;
  }
  return s;
}

/** Langue dominante du texte, ou null si le texte est trop court pour en juger. */
export function detectLang(text: string): SubjectId | null {
  const s = langScores(text);
  const best = LANGS.reduce((a, b) => (s[b] > s[a] ? b : a));
  return s.de + s.en + s.fr >= MIN_HITS && s[best] > 0 ? best : null;
}

/**
 * Le texte est-il dans une des langues permises ? Renvoie null si oui (ou si on ne peut pas le dire),
 * sinon un message d'erreur à afficher.
 */
export function wrongLanguage(text: string, allowed: SubjectId | SubjectId[]): string | null {
  const ok = Array.isArray(allowed) ? allowed : [allowed];
  const s = langScores(text);
  if (s.de + s.en + s.fr < MIN_HITS) return null;
  const best = LANGS.reduce((a, b) => (s[b] > s[a] ? b : a));
  if (ok.includes(best)) return null;
  if (ok.some((l) => s[l] >= s[best] * RATIO)) return null;
  const want = ok.map((l) => LANG_NAMES[l]).join(' ou ');
  return `Ce texte semble écrit en ${LANG_NAMES[best]}. Ici, il faut écrire en ${want}.`;
}
