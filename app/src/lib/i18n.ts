// Langue de l'interface et des explications : allemand par défaut, français en option.
// Les traductions du vocabulaire (champ « fr » des cartes) restent toujours en français.

export type Lang = 'de' | 'fr';
const KEY = 'kleos-lang';

function readLang(): Lang {
  try {
    if (typeof localStorage === 'undefined') return 'de';
    // Anglais et Français : explications toujours en français
    const subj = localStorage.getItem('kleos-subject');
    if (subj === 'en' || subj === 'fr') return 'fr';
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

/** Texte selon la langue : t('Continuer', 'Weiter'). */
export function t(fr: string, de: string): string {
  return current === 'de' ? de : fr;
}

/** Change la langue (recharge l'app pour tout retraduire, contenu compris). */
export function setLang(l: Lang) {
  try {
    localStorage.setItem(KEY, l);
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
export const dateFmt = (ts: number, opts?: Intl.DateTimeFormatOptions) => new Date(ts).toLocaleDateString(current === 'de' ? 'de-CH' : 'fr-CH', opts);
export const dateTimeFmt = (ts: number) => new Date(ts).toLocaleString(current === 'de' ? 'de-CH' : 'fr-CH');
