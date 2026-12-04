import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AnswerLog,
  DayStat,
  ErrorEntry,
  Exercise,
  Level,
  Settings,
  Source,
  SrsState,
  TestResult,
  TierProgress,
  VocabCard,
} from './types';
import { DEFAULT_SETTINGS } from './types';
import { errorMissed, errorSucceeded } from './srs';
import { t } from './i18n';
import { dbSuffix, SUBJECTS, type SubjectId } from './subject';

interface KleosDB extends DBSchema {
  answers: { key: number; value: AnswerLog; indexes: { ts: number; topic: string } };
  tiers: { key: string; value: TierProgress };
  errors: { key: string; value: ErrorEntry; indexes: { due: number } };
  srs: { key: string; value: SrsState };
  cards: { key: string; value: VocabCard };
  tests: { key: number; value: TestResult };
  days: { key: string; value: DayStat };
  kv: { key: string; value: unknown };
  xp: { key: number; value: XpEvent; indexes: { ts: number } };
}

export interface XpEvent {
  id?: number;
  ts: number;
  amount: number;
  reason: string;
}

const STORES = ['answers', 'tiers', 'errors', 'srs', 'cards', 'tests', 'days', 'kv', 'xp'] as const;
/** Clés locales jamais exportées (état de synchronisation propre à l'appareil). */
const LOCAL_KEYS = new Set(['sync']);

let dbp: Promise<IDBPDatabase<KleosDB>> | null = null;
let dbName = 'kleos';

/** Une base par compte (« kleos » = mode invité) : plusieurs élèves peuvent partager un appareil. */
export function switchDatabase(name: string) {
  if (name === dbName && dbp) return;
  dbName = name;
  const old = dbp;
  dbp = null;
  old?.then((d) => d.close()).catch(() => {});
  emitChange('switch');
}
export const currentDbName = () => dbName;

function openNamed(name: string) {
  return openDB<KleosDB>(name, 2, {
      upgrade(d, oldVersion) {
        if (oldVersion < 1) {
          const a = d.createObjectStore('answers', { keyPath: 'id', autoIncrement: true });
          a.createIndex('ts', 'ts');
          a.createIndex('topic', 'topic');
          d.createObjectStore('tiers', { keyPath: 'key' });
          const e = d.createObjectStore('errors', { keyPath: 'exId' });
          e.createIndex('due', 'due');
          d.createObjectStore('srs', { keyPath: 'cardId' });
          d.createObjectStore('cards', { keyPath: 'id' });
          d.createObjectStore('tests', { keyPath: 'id', autoIncrement: true });
          d.createObjectStore('days', { keyPath: 'date' });
          d.createObjectStore('kv');
        }
        if (oldVersion < 2) {
          const x = d.createObjectStore('xp', { keyPath: 'id', autoIncrement: true });
          x.createIndex('ts', 'ts');
        }
      },
    });
}

export function db() {
  if (!dbp) dbp = openNamed(dbName);
  return dbp;
}

/** La base contient-elle déjà une progression ? */
export async function hasData(): Promise<boolean> {
  const d = await db();
  return (await d.count('answers')) + (await d.count('srs')) + (await d.count('cards')) > 0;
}

// ---------- petit bus d'événements pour rafraîchir l'interface ----------
type ChangeKind = 'data' | 'switch';
type Listener = (kind: ChangeKind) => void;
const listeners = new Set<Listener>();
export function onDataChange(l: Listener) {
  listeners.add(l);
  return () => void listeners.delete(l);
}
export function emitChange(kind: ChangeKind = 'data') {
  listeners.forEach((l) => l(kind));
}

export function todayKey(ts = Date.now()): string {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

// ---------- Réglages ----------
export async function getSettings(): Promise<Settings> {
  const s = (await (await db()).get('kv', 'settings')) as Partial<Settings> | undefined;
  return { ...DEFAULT_SETTINGS, ...(s ?? {}) };
}
export async function saveSettings(s: Settings) {
  await (await db()).put('kv', s, 'settings');
  emitChange();
}
export async function getKv<T>(key: string): Promise<T | undefined> {
  return (await (await db()).get('kv', key)) as T | undefined;
}
export async function setKv(key: string, v: unknown) {
  await (await db()).put('kv', v, key);
}

// ---------- Réponses ----------
export interface RecordOpts {
  source: Source;
  topic: string;
  level?: Level;
  ex: Exercise;
  correct: boolean;
  given: string;
  /** Ne pas créer d'entrée dans le carnet d'erreurs */
  noErrorLog?: boolean;
}

export async function recordAnswer(o: RecordOpts) {
  const d = await db();
  const now = Date.now();
  const tx = d.transaction(['answers', 'errors', 'days'], 'readwrite');
  await tx.objectStore('answers').add({
    ts: now,
    source: o.source,
    topic: o.topic,
    level: o.level,
    exId: o.ex.id,
    correct: o.correct,
  });
  const errs = tx.objectStore('errors');
  const existing = await errs.get(o.ex.id);
  if (!o.correct && !o.noErrorLog) {
    const base: ErrorEntry = existing ?? {
      exId: o.ex.id,
      ex: o.ex,
      topic: o.topic,
      source: o.source,
      lastAnswer: o.given,
      created: now,
      misses: 0,
      streak: 0,
      due: now,
      mastered: false,
    };
    await errs.put(errorMissed(base, o.given, now));
  } else if (o.correct && existing && !existing.mastered && o.source === 'review') {
    await errs.put(errorSucceeded(existing, now));
  }
  const days = tx.objectStore('days');
  const key = todayKey(now);
  const day = (await days.get(key)) ?? { date: key, seconds: 0, answers: 0, correct: 0 };
  day.answers += 1;
  if (o.correct) day.correct += 1;
  await days.put(day);
  await tx.done;
  emitChange();
}

export async function allAnswers(): Promise<AnswerLog[]> {
  return (await db()).getAll('answers');
}

// ---------- Paliers ----------
export async function allTiers(): Promise<TierProgress[]> {
  return (await db()).getAll('tiers');
}
export async function saveTierResult(topic: string, level: Level, score: number) {
  const d = await db();
  const key = `${topic}:${level}`;
  const prev = await d.get('tiers', key);
  await d.put('tiers', {
    key,
    topic,
    level,
    best: Math.max(prev?.best ?? 0, score),
    last: score,
    attempts: (prev?.attempts ?? 0) + 1,
    updated: Date.now(),
  });
  emitChange();
}

// ---------- Carnet d'erreurs ----------
export async function allErrors(): Promise<ErrorEntry[]> {
  return (await db()).getAll('errors');
}
export async function deleteError(exId: string) {
  await (await db()).delete('errors', exId);
  emitChange();
}

// ---------- Répétition espacée ----------
export async function allSrs(): Promise<SrsState[]> {
  return (await db()).getAll('srs');
}
export async function putSrs(s: SrsState) {
  await (await db()).put('srs', s);
}

// ---------- Mots personnels ----------
export async function customCards(): Promise<VocabCard[]> {
  return (await db()).getAll('cards');
}
export async function putCard(c: VocabCard) {
  await (await db()).put('cards', c);
  emitChange();
}
export async function deleteCard(id: string) {
  const d = await db();
  await d.delete('cards', id);
  await d.delete('srs', id);
  emitChange();
}

// ---------- Tests ----------
export async function allTests(): Promise<TestResult[]> {
  return (await db()).getAll('tests');
}
export async function addTest(t: TestResult) {
  await (await db()).add('tests', t);
  emitChange();
}

// ---------- Temps d'étude ----------
export async function addStudySeconds(sec: number) {
  const d = await db();
  const key = todayKey();
  const day = (await d.get('days', key)) ?? { date: key, seconds: 0, answers: 0, correct: 0 };
  day.seconds += sec;
  await d.put('days', day);
  emitChange();
}
export async function allDays(): Promise<DayStat[]> {
  return (await db()).getAll('days');
}

// ---------- Export / import ----------
type Snapshot = Record<string, unknown>;

async function snapshotOf(d: IDBPDatabase<KleosDB>): Promise<Snapshot> {
  const out: Snapshot = {};
  for (const s of STORES) {
    if (s === 'kv') {
      const keys = await d.getAllKeys('kv');
      const vals = await d.getAll('kv');
      out.kv = keys.map((k, i) => [k, vals[i]]).filter(([k]) => !LOCAL_KEYS.has(k as string));
    } else {
      out[s] = await d.getAll(s);
    }
  }
  return out;
}

async function restoreInto(d: IDBPDatabase<KleosDB>, data: Snapshot) {
  const tx = d.transaction([...STORES], 'readwrite');
  for (const s of STORES) {
    const st = tx.objectStore(s);
    if (s === 'kv') {
      for (const k of await tx.objectStore('kv').getAllKeys()) if (!LOCAL_KEYS.has(k as string)) await tx.objectStore('kv').delete(k);
      for (const [k, v] of (data.kv ?? []) as [string, unknown][]) await tx.objectStore('kv').put(v, k);
    } else {
      await st.clear();
      for (const v of (data[s] ?? []) as never[]) await (st as any).put(v);
    }
  }
  await tx.done;
}

/** Nom de base de chaque langue pour le compte courant (« kleos-u3 », « kleos-u3-en »…). */
function baseName() {
  return dbName.replace(/-(en|fr)$/, '');
}
const subjectDbName = (s: SubjectId) => baseName() + dbSuffix(s);

/** Exécute f sur la base d'une langue (celle ouverte, ou une autre ouverte le temps de l'appel). */
export async function withSubjectDb<T>(s: SubjectId, f: (d: IDBPDatabase<KleosDB>) => Promise<T>): Promise<T> {
  const name = subjectDbName(s);
  if (name === dbName) return f(await db());
  const d = await openNamed(name);
  try {
    return await f(d);
  } finally {
    d.close();
  }
}

/**
 * Sauvegarde complète : les trois langues dans un seul fichier (version 2).
 * Les sauvegardes de version 1 (allemand seul) restent lisibles.
 */
export async function exportAll(): Promise<string> {
  const subjects: Record<string, Snapshot> = {};
  for (const s of Object.keys(SUBJECTS) as SubjectId[]) subjects[s] = await withSubjectDb(s, snapshotOf);
  return JSON.stringify({ app: 'kleos', version: 2, exported: new Date().toISOString(), subjects });
}

export async function importAll(json: string) {
  const data = JSON.parse(json);
  if (data?.app !== 'kleos') throw new Error(t('Ce fichier n’est pas une sauvegarde Kléos.', 'Diese Datei ist keine Kléos-Sicherung.'));
  if (data.version >= 2 && data.subjects) {
    for (const s of Object.keys(SUBJECTS) as SubjectId[])
      if (data.subjects[s]) await withSubjectDb(s, (d) => restoreInto(d, data.subjects[s]));
  } else {
    // ancienne sauvegarde : progression d'allemand
    await withSubjectDb('de', (d) => restoreInto(d, data));
  }
  emitChange();
}

/** Résumé d'une langue sans l'ouvrir dans l'interface (page d'accueil). */
export async function subjectOverview(s: SubjectId) {
  return withSubjectDb(s, async (d) => ({
    answers: await d.getAll('answers'),
    xp: await d.getAll('xp'),
    days: await d.getAll('days'),
    srs: await d.getAll('srs'),
    errors: await d.getAll('errors'),
    lessons: ((await d.get('kv', 'lessons')) ?? {}) as Record<string, { done: boolean }>,
    settings: { ...DEFAULT_SETTINGS, ...(((await d.get('kv', 'settings')) as Partial<Settings>) ?? {}) },
  }));
}

export async function resetAll() {
  const d = await db();
  const tx = d.transaction([...STORES], 'readwrite');
  for (const s of STORES) await tx.objectStore(s).clear();
  await tx.done;
  emitChange();
}

// ---------- XP ----------
export async function addXp(amount: number, reason: string) {
  if (amount <= 0) return;
  await (await db()).add('xp', { ts: Date.now(), amount: Math.round(amount), reason });
  emitChange();
}
export async function allXp(): Promise<XpEvent[]> {
  return (await db()).getAll('xp');
}
