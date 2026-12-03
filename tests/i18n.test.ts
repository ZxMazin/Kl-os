import { describe, expect, it } from 'vitest';
import { BOOKS, CURRICULUM, DECKS, MODULES, SCENARIOS, TOPICS, VOCAB_SETS } from '../app/src/lib/content';
import { lang } from '../app/src/lib/i18n';
import type { Exercise, RuleBlock } from '../app/src/lib/types';

// Mots ou signes typiquement français (absents d'un texte allemand normal)
const FR = /[éèêàçù]|(?<![\p{L}*\-])(le|la|les|une|est|pas|avec|pour|dans|qui|que|ou|et|au|aux|ce|cette|sont|on|il|elle|verbe|phrase|sujet|exemple|toujours)(?![\p{L}*])/iu;

function texts(blocks: RuleBlock[]): string[] {
  return blocks.flatMap((b) => {
    if ('p' in b) return [b.p];
    if ('h' in b) return [b.h];
    if ('tip' in b) return [b.tip];
    if ('list' in b) return b.list;
    if ('ex' in b) return b.ex;
    return [...b.table.head, ...b.table.rows.flat()];
  });
}
function exTexts(e: Exercise): string[] {
  const out = [e.why ?? '', e.task ?? ''];
  if (e.type === 'mcq') out.push(e.q, ...e.options);
  if (e.type === 'classify') out.push(e.q ?? '', ...e.cats);
  if (e.type === 'gap') out.push(e.q);
  return out;
}
const bad = (list: [string, string][]) => list.filter(([, t]) => FR.test(t.replace(/„[^“]*“|«[^»]*»|Charité|Kléos|au → äu/g, '')));

describe('contenu en allemand', () => {
  it('la langue par défaut est l’allemand', () => {
    expect(lang()).toBe('de');
  });
  it('fiches de grammaire entièrement en allemand', () => {
    const found: [string, string][] = [];
    for (const t of TOPICS) {
      for (const s of [t.title, t.summary, ...texts(t.rule)]) found.push([t.id, s]);
      for (const e of t.exercises) for (const s of exTexts(e)) found.push([e.id, s]);
    }
    expect(bad(found)).toEqual([]);
  });
  it('séries, paquets, modules, parcours, lecture en allemand', () => {
    const found: [string, string][] = [];
    for (const s of VOCAB_SETS) {
      found.push([s.id, s.title], [s.id, s.summary]);
      for (const e of s.exercises) for (const x of exTexts(e)) found.push([e.id, x]);
    }
    for (const d of DECKS) found.push([d.id, d.title], [d.id, d.description]);
    for (const m of MODULES) found.push([m.id, m.title], [m.id, m.description]);
    for (const s of CURRICULUM) {
      found.push([s.id, s.title], [s.id, s.subtitle]);
      for (const u of s.units) {
        found.push([u.id, u.title], [u.id, u.desc]);
        for (const l of u.lessons) found.push([l.id, l.title]);
      }
    }
    for (const sc of SCENARIOS) found.push([sc.id, sc.title], [sc.id, sc.intro]);
    for (const b of BOOKS) {
      for (const s of texts(b.intro)) found.push([b.id, s]);
      for (const c of b.chapters) for (const s of [c.title, ...texts(c.blocks)]) found.push([b.id, s]);
      for (const c of [...b.characters, ...b.motifs]) found.push([b.id, c.name], [b.id, c.desc]);
      for (const e of b.quiz) for (const s of exTexts(e)) found.push([e.id, s]);
    }
    expect(bad(found)).toEqual([]);
  });
});

describe('consignes', () => {
  it('chaque exercice de grammaire (hors classement) a une consigne précise', () => {
    for (const t of TOPICS)
      for (const e of t.exercises) if (e.type !== 'classify') expect(e.task, `${t.id} ${e.id}`).toBeTruthy();
  });
});
