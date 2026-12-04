// Scénarios de discussion avec l'IA : bien formés dans les trois langues.
import { describe, expect, it, vi } from 'vitest';

for (const subject of ['de', 'en', 'fr'] as const) {
  describe(`discussions (${subject})`, () => {
    it('scénarios complets, livres et fiches existants', async () => {
      vi.resetModules();
      const store: Record<string, string> = { 'kleos-subject': subject };
      vi.stubGlobal('localStorage', {
        getItem: (k: string) => store[k] ?? null,
        setItem: (k: string, v: string) => void (store[k] = v),
        removeItem: (k: string) => void delete store[k],
      });
      const { DISCUSSIONS, BOOK_BY_ID, TOPIC_BY_ID } = await import('../app/src/lib/content');
      expect(DISCUSSIONS.length).toBeGreaterThanOrEqual(5);
      const ids = new Set<string>();
      for (const d of DISCUSSIONS) {
        expect(ids.has(d.id), d.id).toBe(false);
        ids.add(d.id);
        for (const k of ['title', 'role', 'goal', 'opening'] as const) expect(d[k].trim().length, `${d.id}.${k}`).toBeGreaterThan(10);
        expect(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']).toContain(d.level);
        if (d.book) expect(BOOK_BY_ID.has(d.book), `${d.id} → ${d.book}`).toBe(true);
        for (const f of d.fiches ?? []) expect(TOPIC_BY_ID.has(f), `${d.id} → ${f}`).toBe(true);
      }
      vi.unstubAllGlobals();
    });
  });
}
