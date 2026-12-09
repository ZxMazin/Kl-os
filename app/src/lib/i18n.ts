// Langue de l'interface : celle du cours (allemand → allemand, anglais → anglais, français → français),
// le français restant disponible en option dans les réglages. Les réglages eux-mêmes sont toujours en français.
// Les traductions du vocabulaire (champ « fr » des cartes) restent toujours en français.
import EN_UI from './en-ui.json';

export type Lang = 'de' | 'fr' | 'en';
const KEY = 'kleos-lang';
const KEY_EN = 'kleos-lang-en';

function readLang(): Lang {
  try {
    if (typeof localStorage === 'undefined') return 'de';
    const subj = localStorage.getItem('kleos-subject');
    if (subj === 'fr') return 'fr';
    // Anglais : interface en anglais, sauf si l'élève a choisi le français dans les réglages
    if (subj === 'en') return localStorage.getItem(KEY_EN) === 'fr' ? 'fr' : 'en';
    const saved = localStorage.getItem(KEY);
    if (saved === 'fr' || saved === 'de') return saved;
    // aucune langue encore choisie (page d’accueil, choix de la matière) : français
    return subj === 'de' ? 'de' : 'fr';
  } catch {
    return 'de';
  }
}

let current: Lang = readLang();
if (typeof document !== 'undefined') document.documentElement.lang = current;

export const lang = (): Lang => current;
export const isDe = () => current === 'de';

const EN_DICT = EN_UI as Record<string, string>;

/**
 * Texte selon la langue : t('Continuer', 'Weiter') ou t(`${n} cartes`, `${n} Karten`, `${n} cards`).
 * En anglais, sans 3e argument, la traduction vient du dictionnaire en-ui.json (clé = texte français).
 */
export function t(fr: string, de: string, en?: string): string {
  if (current === 'de') return de;
  if (current === 'en') return en ?? EN_DICT[fr] ?? fr;
  return fr;
}

/** Texte toujours en français (pages de réglages). */
export const tFr = (fr: string, _de?: string, _en?: string) => fr;

/** Change la langue (recharge l'app pour tout retraduire, contenu compris). */
export function setLang(l: Lang) {
  try {
    if (l === 'en' || (l === 'fr' && localStorage.getItem('kleos-subject') === 'en')) localStorage.setItem(KEY_EN, l);
    else localStorage.setItem(KEY, l);
  } catch {
    /* */
  }
  current = l;
  if (typeof window !== 'undefined') window.location.reload();
}

/** Pour les tests : changer la langue sans recharger. */
export function _setLangForTests(l: Lang) {
  current = l;
}

/** Format de date selon la langue. */
const LOCALE: Record<Lang, string> = { de: 'de-CH', fr: 'fr-CH', en: 'en-GB' };
export const dateFmt = (ts: number, opts?: Intl.DateTimeFormatOptions) => new Date(ts).toLocaleDateString(LOCALE[current], opts);
export const dateTimeFmt = (ts: number) => new Date(ts).toLocaleString(LOCALE[current]);

/** Texte des pages qui n'existent qu'en français et en anglais (l'interface allemande garde le français). */
export const tEn = (fr: string, en: string) => (current === 'en' ? en : fr);

/** Titre de contenu (parcours, fiches, paquets…) traduit pour l'interface anglaise s'il est dans le dictionnaire. */
export const enText = <T extends string | undefined>(s: T): T => (current === 'en' && s ? ((EN_DICT[s] ?? s) as T) : s);
