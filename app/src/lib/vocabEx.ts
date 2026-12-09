import type { Exercise, VocabCard } from './types';
import { shuffle } from './check';
import { displayNoun } from './content';
import { t, tEn } from './i18n';
import { subjectId } from './subject';

const SUBJ = subjectId();
const TO_LANG: Record<string, string> = { de: 'allemand', en: 'anglais', fr: 'français' };

export type VocabExKind = 'article' | 'plural' | 'meaning' | 'translate' | 'context' | 'forms';

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Exercices possibles pour une carte. */
export function kindsFor(c: VocabCard): VocabExKind[] {
  const k: VocabExKind[] = ['meaning', 'translate'];
  if (c.article && c.pos === 'nom') k.push('article');
  if (SUBJ === 'de' && c.plural && c.plural !== '—' && c.plural !== '-') k.push('plural');
  if (c.forms) k.push('forms');
  if (contextGap(c)) k.push('context');
  return k;
}

function contextGap(c: VocabCard): { q: string; a: string } | null {
  if (!c.ex || c.pos === 'connecteur' || c.pos === 'expr') return null;
  const lemma = c.de.replace(/^sich\s+/, '');
  const re = new RegExp(`(^|[^\\p{L}])(${escapeRe(lemma)})(?=[^\\p{L}]|$)`, 'iu');
  const m = re.exec(c.ex);
  if (!m) return null;
  const start = m.index + m[1].length;
  return { q: c.ex.slice(0, start) + '___' + c.ex.slice(start + m[2].length), a: m[2] };
}

export function makeVocabExercise(c: VocabCard, kind: VocabExKind, pool: VocabCard[], rnd = Math.random): Exercise {
  const id = `voc:${kind}:${c.id}`;
  const level = c.level ?? 'B2';
  switch (kind) {
    case 'article':
      return {
        id,
        type: 'mcq',
        level,
        task: t('Quel est l’article ?', 'Welcher Artikel?'),
        q: `___ ${c.de} (${c.fr})`,
        options: ['der', 'die', 'das'],
        a: ['der', 'die', 'das'].indexOf(c.article!),
        why: `${displayNoun(c)}${c.plural && c.plural !== '—' ? `, die ${c.plural}` : ''}.`,
      };
    case 'plural':
      return {
        id,
        type: 'gap',
        level,
        task: t('Écris le pluriel (avec majuscule).', 'Schreib den Plural (mit Grossbuchstaben).'),
        q: `${displayNoun(c)} → die ___`,
        a: [[c.plural!]],
        why: `${displayNoun(c)} → die ${c.plural}.`,
      };
    case 'meaning': {
      const others = shuffle(
        pool.filter((p) => p.id !== c.id && p.fr !== c.fr && p.pos === c.pos),
        rnd,
      ).slice(0, 3);
      const fill = others.length < 3 ? shuffle(pool.filter((p) => p.id !== c.id && !others.includes(p)), rnd).slice(0, 3 - others.length) : [];
      const options = shuffle([c.fr, ...[...others, ...fill].map((o) => o.fr)], rnd);
      return {
        id,
        type: 'mcq',
        level,
        task: SUBJ === 'fr' ? tEn('Quelle est la bonne définition ?', 'Which is the right definition?') : t('Que signifie ce mot ?', 'Was bedeutet dieses Wort? (Französisch)'),
        q: displayNoun(c),
        options,
        a: options.indexOf(c.fr),
        why: `${displayNoun(c)} = ${c.fr}.${c.ex ? ` — ${c.ex}` : ''}`,
      };
    }
    case 'translate': {
      const answer = c.article ? `${c.article} ${c.de}` : c.de;
      return {
        id,
        type: 'gap',
        level,
        task: SUBJ === 'fr' ? tEn('Quel est le mot défini ?', 'Which word is defined?') : c.article ? t('Traduis en allemand (avec l’article).', 'Übersetze ins Deutsche (mit Artikel).') : t(`Traduis en ${TO_LANG[SUBJ]}.`, 'Übersetze ins Deutsche.', `Translate into ${SUBJ === 'de' ? 'German' : 'English'}.`),
        q: SUBJ === 'fr' ? `${c.fr} → ___` : `${c.fr} → ___`,
        a: [[answer]],
        why: `${answer}${c.plural && c.plural !== '—' ? `, die ${c.plural}` : ''}.${c.ex ? ` — ${c.ex}` : ''}`,
      };
    }
    case 'context': {
      const g = contextGap(c)!;
      return {
        id,
        type: 'gap',
        level,
        task: t(`Complète avec le mot qui signifie « ${c.fr} ».`, `Ergänze mit dem Wort für « ${c.fr} ».`, `Fill in the word that means “${c.fr}”.`),
        q: g.q,
        a: [[g.a]],
        why: c.ex,
      };
    }
    case 'forms': {
      const f = c.forms!;
      const strip = (s: string) => s.replace(/\s+sich\b/, '');
      return {
        id,
        type: 'gap',
        level,
        task: t('Donne le Präteritum puis le Perfekt (3e pers. sg.).', 'Gib das Präteritum und das Perfekt an (3. Pers. Sg.).'),
        q: `${c.de} → Präteritum : er ___ · Perfekt : er ___ ${c.de.startsWith('sich ') ? 'sich ' : ''}___`,
        a: [[strip(f.prt)], [f.aux === 'sein' ? 'ist' : 'hat'], [f.p2]],
        why: `${c.de} : er ${f.prs3} – ${f.prt} – ${f.aux === 'sein' ? 'ist' : 'hat'} ${f.p2}.${c.rektion ? ` (${c.rektion})` : ''}`,
      };
    }
  }
}

/** Série d'exercices variés à partir d'un ensemble de cartes. */
export function buildVocabSession(cards: VocabCard[], n = 12, rnd = Math.random): { ex: Exercise; card: VocabCard }[] {
  const chosen = shuffle(cards, rnd).slice(0, n);
  return chosen.map((c) => {
    const kinds = kindsFor(c);
    const kind = kinds[Math.floor(rnd() * kinds.length)];
    return { ex: makeVocabExercise(c, kind, cards, rnd), card: c };
  });
}
