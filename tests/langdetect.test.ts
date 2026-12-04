import { describe, expect, it } from 'vitest';
import { detectLang, wrongLanguage } from '../app/src/lib/langdetect';
import WORDS from '../api/langwords.json';

const DE = 'Ich denke, dass die Partei die Menschen kontrolliert, weil sie keine Freiheit haben und immer überwacht werden.';
const EN = 'I think that the Party controls people because they have no freedom and they are always watched by the state.';
const FR = 'Je pense que le Parti contrôle les gens parce qu’ils n’ont pas de liberté et qu’ils sont toujours surveillés.';

describe('détection de la langue', () => {
  it('reconnaît les trois langues', () => {
    expect(detectLang(DE)).toBe('de');
    expect(detectLang(EN)).toBe('en');
    expect(detectLang(FR)).toBe('fr');
  });

  it('bloque un texte allemand dans une autre section', () => {
    expect(wrongLanguage(DE, 'en')).toMatch(/allemand.*anglais/);
    expect(wrongLanguage(DE, 'fr')).toMatch(/allemand.*français/);
    expect(wrongLanguage(EN, 'de')).toMatch(/anglais/);
    expect(wrongLanguage(FR, 'en')).toMatch(/français/);
  });

  it('accepte la bonne langue, les textes courts et les citations', () => {
    expect(wrongLanguage(DE, 'de')).toBeNull();
    expect(wrongLanguage(EN, 'en')).toBeNull();
    expect(wrongLanguage(FR, 'fr')).toBeNull();
    expect(wrongLanguage('Ja, genau.', 'en')).toBeNull();
    expect(wrongLanguage('OK', 'fr')).toBeNull();
    // commentaire en français qui cite un vers anglais
    expect(wrongLanguage(`${FR} Comme le dit Winston : « the Party told you to reject the evidence of your eyes ».`, 'fr')).toBeNull();
    // notes en français permises en allemand quand on le dit
    expect(wrongLanguage(FR, ['de', 'fr'])).toBeNull();
  });

  it('aucun mot n’appartient à deux listes', () => {
    const all = [...WORDS.de, ...WORDS.en, ...WORDS.fr];
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('le contenu de l’app passe le contrôle de langue', () => {
  const files = [
    ['en', '../app/src/content/english/writing.json', '../app/src/content/english/discussions.json'],
    ['fr', '../app/src/content/francais/writing.json', '../app/src/content/francais/discussions.json'],
    ['de', null, '../app/src/content/discussions.json'],
  ] as const;
  for (const [lang, writing, discussions] of files) {
    it(`modèles et répliques (${lang})`, async () => {
      const texts: string[] = [];
      if (writing) for (const w of (await import(writing)).default as { model?: string }[]) if (w.model) texts.push(w.model);
      for (const d of (await import(discussions)).default as { opening: string }[]) texts.push(d.opening);
      expect(texts.length).toBeGreaterThan(0);
      for (const x of texts) expect(wrongLanguage(x, lang), x.slice(0, 80)).toBeNull();
    });
  }
});
