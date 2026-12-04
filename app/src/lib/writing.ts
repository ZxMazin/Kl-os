// Atelier d'écriture : brouillons, textes rendus et correction par l'IA (via l'API PHP).
import { api } from './api';
import { emitChange, getKv, setKv } from './db';
import { TOPICS, type WritingTask } from './content';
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
