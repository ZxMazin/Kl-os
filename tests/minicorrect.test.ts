import { describe, expect, it } from 'vitest';
import { fromLanguageTool, languageIssues, mergeLanguage, miniCorrect } from '../app/src/lib/minicorrect';

const has = (issues: { extrait: string }[], s: string) => issues.some((i) => i.extrait.toLowerCase().includes(s.toLowerCase()));

describe('mini-correcteur : règles de langue', () => {
  it('français : erreurs fréquentes repérées et corrigées', () => {
    const t = "Il a manger la pomme. Je veux pour mangé. Si j'aurais su. Malgré que Phèdre soit coupable, ça montre le livre que j'ai besoin. Je leurs ai dit.";
    const i = languageIssues(t, { subject: 'fr' });
    for (const s of ['a manger', 'pour mangé', "si j'aurais", 'malgré que', 'ça', "que j'ai besoin", 'leurs ai']) expect(has(i, s), s).toBe(true);
    expect(i.find((x) => x.extrait === 'a manger')?.correction).toBe('a mangé');
  });
  it('français : pas de faux positifs sur des phrases correctes', () => {
    const t = "Il a mangé hier. Elle a premier rang. Le poème parle de liberté, de beauté et de vérité ; à côté de lui, il est resté pour l'été.";
    expect(languageIssues(t, { subject: 'fr' })).toEqual([]);
  });
  it('anglais', () => {
    const t = "He don't like it. I am agree with you. I live here since three years. She didn't went home. You must to go. Explain me the informations. We don't need it.";
    const i = languageIssues(t, { subject: 'en' });
    for (const s of ["he don't", 'i am agree', 'since three years', "didn't went", 'must to go', 'explain me', 'informations']) expect(has(i, s), s).toBe(true);
    expect(has(i, "don't need")).toBe(false);
  });
  it('allemand : verbe à la fin, sein/haben, virgule, majuscules', () => {
    const t = 'Ich bleibe zu Hause weil ich habe keine Zeit. Ich habe nach Berlin gegangen. Ich glaube dass er kommt. Das haus ist gross. Ich komme, wenn ich gehe, und so dass alles klappt.';
    const i = languageIssues(t, { subject: 'de', nouns: ['Haus'] });
    for (const s of ['weil ich habe', 'gegangen', 'glaube dass', 'haus']) expect(has(i, s), s).toBe(true);
    expect(has(i, 'wenn ich gehe')).toBe(false);
    expect(has(i, 'so dass')).toBe(false);
  });
});

describe('mini-correcteur : structure et note', () => {
  const good = `Dès 1677, Racine fait de Phèdre une héroïne déchirée. Phèdre est-elle coupable ou victime ? Nous verrons d'abord sa faute, ensuite la fatalité, enfin sa grandeur tragique.

D'abord, Phèdre semble coupable : elle avoue « je le vis, je rougis, je pâlis ». Cette antithèse souligne son trouble ; en effet, elle sait que son amour est interdit.

Cependant, elle subit la volonté de Vénus : « C'est Vénus tout entière à sa proie attachée ». La métaphore traduit une passion imposée par les dieux, donc elle est aussi victime.

Enfin, sa lucidité lui donne une grandeur : elle avoue tout à Thésée. Ainsi, le spectateur éprouve terreur et pitié, par conséquent la catharsis opère.

En somme, Phèdre n'est ni tout à fait coupable ni tout à fait innocente. Ainsi, la tragédie interroge notre liberté. Ourika ne vit-elle pas une passion semblable ?`;
  it('un devoir structuré obtient une bonne note indicative', () => {
    const c = miniCorrect({ kind: 'dissertation', minWords: 120 }, good, { subject: 'fr' });
    expect(c.engine).toBe('mini');
    expect(c.note).toBeGreaterThanOrEqual(4.5);
    expect(c.methode.every((m) => !/problématique/.test(m.point))).toBe(true);
  });
  it('un texte court, sans paragraphes ni problématique, est signalé', () => {
    const c = miniCorrect({ kind: 'dissertation', minWords: 600 }, 'Phèdre est coupable car elle aime Hippolyte et ça c’est mal.', { subject: 'fr' });
    expect(c.note).toBeLessThanOrEqual(3);
    expect(c.contenu.some((p) => /trop court/.test(p.point))).toBe(true);
    expect(c.methode.some((p) => /problématique/.test(p.point))).toBe(true);
    expect(c.version_corrigee).toContain('cela');
  });
  it('les fiches citées existent', async () => {
    const { TOPIC_BY_ID } = await import('../app/src/lib/content');
    const { RULES } = await import('../app/src/lib/minicorrect');
    // fiches allemandes : contenu chargé par défaut
    for (const r of RULES.de) expect(TOPIC_BY_ID.has(r.fiche), r.fiche).toBe(true);
  });
});

describe('LanguageTool', () => {
  it('convertit et fusionne les remarques', () => {
    const text = 'Il mange des pome.';
    const lt = fromLanguageTool(text, [{ message: 'Faute de frappe possible.', offset: 13, length: 4, replacements: [{ value: 'pommes' }], rule: { category: { id: 'TYPOS' } } }], 'fr');
    expect(lt[0]).toMatchObject({ extrait: 'pome', correction: 'pommes', fiche: 'fr-homophones' });
    const c = mergeLanguage(miniCorrect({ kind: 'answer' }, text, { subject: 'fr' }), lt);
    expect(c.langue.some((l) => l.extrait === 'pome')).toBe(true);
  });
});
