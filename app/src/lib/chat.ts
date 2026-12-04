// Discussion avec l'IA : l'IA joue un rôle dans la langue travaillée ; bilan à la fin
// (langue / contenu / communication), erreurs envoyées dans le carnet.
import { api } from './api';
import { addXp, emitChange, getKv, recordAnswer, setKv } from './db';
import { TOPIC_BY_ID, TOPICS, type Discussion } from './content';
import { subjectId } from './subject';
import type { AiCorrection } from './writing';
import type { TransformEx } from './types';

export interface ChatCorrection {
  extrait: string;
  correction: string;
  explication: string;
}
export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  /** corrections du message de l'élève (mode « corrections pendant ») */
  corrections?: ChatCorrection[];
}
export interface ChatSession {
  id: string;
  discussion: string;
  title: string;
  ts: number;
  messages: ChatMessage[];
  ended?: boolean;
  bilan?: AiCorrection;
}

const scenarioOf = (d: Discussion) => ({ title: d.title, role: d.role, goal: d.goal, level: d.level });
const wire = (m: ChatMessage[]) => m.map(({ role, text }) => ({ role, text }));

export async function chatTurn(d: Discussion, messages: ChatMessage[], corrections: boolean) {
  return api<{ turn: { reponse: string; corrections: ChatCorrection[]; fin: boolean }; remaining: number }>('ai/chat', {
    method: 'POST',
    body: { subject: subjectId(), mode: 'turn', scenario: scenarioOf(d), messages: wire(messages), corrections },
  });
}

export async function chatBilan(d: Discussion, messages: ChatMessage[]) {
  return api<{ correction: AiCorrection }>('ai/chat', {
    method: 'POST',
    body: { subject: subjectId(), mode: 'bilan', scenario: scenarioOf(d), messages: wire(messages), fiches: TOPICS.map((t) => ({ id: t.id, title: t.title })) },
  });
}

// ---------- brouillon de la discussion en cours, discussions terminées ----------
export const loadCurrent = (id: string) => getKv<ChatSession>(`chat:${id}`);
export const saveCurrent = (s: ChatSession) => setKv(`chat:${s.discussion}`, s);
export const clearCurrent = (id: string) => setKv(`chat:${id}`, null);

export async function chatHistory(): Promise<ChatSession[]> {
  return (await getKv<ChatSession[]>('chats')) ?? [];
}
export async function saveFinished(s: ChatSession) {
  const all = (await chatHistory()).filter((x) => x.id !== s.id);
  all.unshift(s);
  await setKv('chats', all.slice(0, 50));
  emitChange();
}

function hash(s: string): string {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return (h >>> 0).toString(36);
}

/** Erreurs du bilan → carnet d'erreurs (exercices de correction), +XP. Renvoie le nombre d'erreurs ajoutées. */
export async function applyBilan(d: Discussion, s: ChatSession, bilan: AiCorrection): Promise<number> {
  let n = 0;
  for (const l of bilan.langue.slice(0, 10)) {
    if (!l.extrait.trim() || !l.correction.trim() || l.extrait.trim() === l.correction.trim()) continue;
    const topic = l.fiche && TOPIC_BY_ID.has(l.fiche) ? l.fiche : (d.fiches?.find((f) => TOPIC_BY_ID.has(f)) ?? '');
    if (!topic) continue;
    const ex: TransformEx = {
      id: `chat-${hash(l.extrait + '→' + l.correction)}`,
      type: 'transform',
      level: d.level,
      q: l.extrait,
      a: [l.correction],
      why: l.explication,
      task: 'Corrige ce passage (tiré de ta discussion avec l’IA).',
    };
    await recordAnswer({ source: 'grammar', topic, level: d.level, ex, correct: false, given: l.extrait });
    n++;
  }
  emitChange();
  await addXp(Math.min(40, 10 + 2 * s.messages.filter((m) => m.role === 'user').length), `chat:${s.id}`);
  return n;
}
