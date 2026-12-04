// Atelier d'écriture : brouillons, textes rendus et correction par l'IA (via l'API PHP).
import { api } from './api';
import { emitChange, getKv, setKv } from './db';
import { BUILTIN_CARDS, TOPICS, type WritingTask } from './content';
import { checkWithLanguageTool, mergeLanguage, miniCorrect } from './minicorrect';
import { subjectId } from './subject';

export interface AiPoint {
  point: string;
  conseil: string;
  fiche: string;
}
export interface AiLang {
  extrait: string;
  correction: string;
  explication: string;
  fiche: string;
}
export interface AiCorrection {
  note: number;
  bilan: string;
  points_forts: string[];
  langue: AiLang[];
  contenu: AiPoint[];
  methode: AiPoint[];
  version_corrigee: string;
  /** 'mini' : correcteur automatique Kléos (sans IA) ; absent : IA */
  engine?: 'mini';
}

export interface Submission {
  id: string;
  task?: string;
  title: string;
  kind: string;
  text: string;
  ts: number;
  words: number;
  /** part des critères cochés à l'auto-évaluation (0..1) */
  self?: number;
  ai?: AiCorrection;
}

export const countWords = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

export async function loadDraft(key: string): Promise<string> {
  return (await getKv<string>(`draft:${key}`)) ?? '';
}
export async function saveDraft(key: string, text: string) {
  await setKv(`draft:${key}`, text);
}

export async function submissions(): Promise<Submission[]> {
  return (await getKv<Submission[]>('writings')) ?? [];
}
export async function saveSubmission(s: Submission) {
  const all = (await submissions()).filter((x) => x.id !== s.id);
  all.unshift(s);
  await setKv('writings', all.slice(0, 200));
  emitChange();
}
export async function deleteSubmission(id: string) {
  await setKv('writings', (await submissions()).filter((x) => x.id !== id));
  emitChange();
}

let aiState: Promise<boolean> | null = null;
/** Le serveur a-t-il une clé d'API configurée ? */
export function aiAvailable(): Promise<boolean> {
  aiState ??= api<{ ai?: boolean }>('health')
    .then((r) => !!r.ai)
    .catch(() => false);
  return aiState;
}

export async function correctWithAi(task: Pick<WritingTask, 'kind' | 'prompt' | 'support' | 'criteria'>, text: string): Promise<{ correction: AiCorrection; remaining: number }> {
  return api('ai/correct', {
    method: 'POST',
    body: {
      subject: subjectId(),
      kind: task.kind,
      prompt: task.prompt,
      support: task.support ?? '',
      criteria: task.criteria,
      text,
      fiches: TOPICS.map((t) => ({ id: t.id, title: t.title })),
    },
  });
}

/** Noms allemands à vérifier pour la majuscule (sans les homographes : verbes, adjectifs, infinitifs substantivés). */
function germanNouns(): string[] {
  const other = new Set(BUILTIN_CARDS.filter((c) => c.pos !== 'nom').map((c) => c.de.toLowerCase()));
  return BUILTIN_CARDS.filter((c) => c.pos === 'nom' && /^\p{Lu}[\p{Ll}ß]+$/u.test(c.de) && !(c.article === 'das' && /en$/.test(c.de)) && !other.has(c.de.toLowerCase())).map((c) => c.de);
}

/** Correction automatique gratuite (hors ligne) ; avec `online`, ajoute la vérification de LanguageTool. */
export async function correctMini(task: Pick<WritingTask, 'kind' | 'minWords' | 'book'>, text: string, online = false): Promise<{ correction: AiCorrection; warning?: string }> {
  const subject = subjectId();
  const c = miniCorrect(task, text, { subject, nouns: subject === 'de' ? germanNouns() : undefined });
  if (!online) return { correction: c };
  try {
    return { correction: mergeLanguage(c, await checkWithLanguageTool(text, subject)) };
  } catch (e: any) {
    return { correction: c, warning: `Vérification LanguageTool impossible : ${e?.message ?? 'pas de connexion'}. Seules les règles de Kléos ont été appliquées.` };
  }
}
