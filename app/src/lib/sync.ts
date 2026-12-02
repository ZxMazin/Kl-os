import { api } from './api';
import { getAuth, dbNameFor } from './auth';
import {
  allAnswers,
  allDays,
  allXp,
  currentDbName,
  exportAll,
  getKv,
  getSettings,
  hasData,
  importAll,
  onDataChange,
  setKv,
  switchDatabase,
} from './db';
import { cefrProgress, type LessonMap } from './path';
import { streak } from './stats';
import { isoWeekId, totalXp, weekStart } from './xp';

interface SyncState {
  serverAt: number;
  dirty: boolean;
  lastPush: number;
}
const SYNC_KEY = 'sync';

export async function summary() {
  const [answers, xp, days, settings, lessons] = await Promise.all([
    allAnswers(),
    allXp(),
    allDays(),
    getSettings(),
    getKv<LessonMap>('lessons'),
  ]);
  const c = cefrProgress(lessons ?? {});
  return {
    xpTotal: totalXp(answers, xp),
    xpWeek: totalXp(answers, xp, weekStart()),
    weekId: isoWeekId(),
    cefr: c.level,
    cefrPct: c.pct,
    streak: streak(days, settings.dailyGoalMin),
  };
}

let importing = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let started = false;
type Status = 'off' | 'idle' | 'syncing' | 'error' | 'offline';
let status: Status = 'off';
const statusListeners = new Set<(s: Status) => void>();
function setStatus(s: Status) {
  status = s;
  statusListeners.forEach((l) => l(s));
}
export const getSyncStatus = () => status;
export function onSyncStatus(l: (s: Status) => void) {
  statusListeners.add(l);
  return () => void statusListeners.delete(l);
}

async function getSync(): Promise<SyncState> {
  return (await getKv<SyncState>(SYNC_KEY)) ?? { serverAt: 0, dirty: false, lastPush: 0 };
}

/** Récupère la progression du serveur si elle est plus récente que la copie locale. */
export async function pull(): Promise<'imported' | 'kept-local' | 'none'> {
  if (!getAuth()) return 'none';
  const r = await api<{ data: string | null; updatedAt: number }>('progress');
  const s = await getSync();
  if (!r.data || r.updatedAt <= s.serverAt) return 'none';
  if (s.dirty && (await hasData())) return 'kept-local'; // modifications locales non envoyées : elles gagnent
  importing = true;
  try {
    await importAll(r.data);
    await setKv(SYNC_KEY, { serverAt: r.updatedAt, dirty: false, lastPush: s.lastPush });
  } finally {
    setTimeout(() => (importing = false), 400);
  }
  return 'imported';
}

export async function push(): Promise<void> {
  if (!getAuth()) return;
  setStatus('syncing');
  try {
    const [data, stats] = await Promise.all([exportAll(), summary()]);
    const r = await api<{ updatedAt: number }>('progress', { method: 'PUT', body: { data, stats } });
    await setKv(SYNC_KEY, { serverAt: r.updatedAt, dirty: false, lastPush: Date.now() });
    setStatus('idle');
  } catch (e: any) {
    setStatus(e?.status === 0 ? 'offline' : 'error');
  }
}

function schedule(ms = 6000) {
  clearTimeout(timer);
  timer = setTimeout(push, ms);
}

/** Démarre la synchronisation automatique (appelé une fois au lancement). */
export function startSync() {
  if (started) return;
  started = true;
  onDataChange(async (kind) => {
    if (kind !== 'data' || importing || !getAuth()) return;
    if (currentDbName() !== dbNameFor(getAuth())) return;
    const s = await getSync();
    if (!s.dirty) await setKv(SYNC_KEY, { ...s, dirty: true });
    schedule();
  });
  window.addEventListener('online', () => getAuth() && push());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && getAuth()) {
      clearTimeout(timer);
      push();
    }
  });
}

/** Après connexion : récupère la progression du compte, ou propose d'y copier celle du mode invité. */
export async function afterLogin(copyGuestIfEmpty: () => Promise<boolean>) {
  const a = getAuth();
  if (!a) return;
  setStatus('syncing');
  try {
    const r = await pull();
    if (r === 'none' && !(await hasData())) {
      // compte vide sur le serveur et sur l'appareil : reprendre la progression invitée ?
      switchDatabase('kleos');
      const guestHas = await hasData();
      const guestData = guestHas ? await exportAll() : null;
      switchDatabase(dbNameFor(a));
      if (guestData && (await copyGuestIfEmpty())) {
        await importAll(guestData);
        await push();
        return;
      }
    }
    await push();
  } catch (e: any) {
    setStatus(e?.status === 0 ? 'offline' : 'error');
  }
}

/** Mise à jour des stats seules (classement), plus légère que la synchro complète. */
export async function pushStats() {
  if (!getAuth()) return;
  try {
    await api('stats', { method: 'PUT', body: { stats: await summary() } });
  } catch {
    /* sera envoyé à la prochaine synchro */
  }
}
