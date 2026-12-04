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
import { dbSuffix, onBeforeSubjectSwitch, SUBJECTS, type SubjectId } from './subject';
import { subjectOverview } from './db';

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
  // XP du classement : les trois langues additionnées
  let xpTotal = totalXp(answers, xp);
  let xpWeek = totalXp(answers, xp, weekStart());
  for (const s of Object.keys(SUBJECTS) as SubjectId[]) {
    if (dbSuffix(s) === dbSuffix()) continue;
    try {
      const o = await subjectOverview(s);
      xpTotal += totalXp(o.answers, o.xp);
      xpWeek += totalXp(o.answers, o.xp, weekStart());
    } catch {
      /* base absente */
    }
  }
  return {
    xpTotal,
    xpWeek,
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

// L'état de synchro est commun aux trois langues (la sauvegarde du serveur les contient toutes) :
// il est gardé dans localStorage, par compte.
const syncKey = () => `kleos-sync-u${getAuth()?.user.id ?? 0}`;
async function getSync(): Promise<SyncState> {
  try {
    const raw = localStorage.getItem(syncKey());
    if (raw) return JSON.parse(raw) as SyncState;
  } catch {
    /* */
  }
  return (await getKv<SyncState>(SYNC_KEY)) ?? { serverAt: 0, dirty: false, lastPush: 0 };
}
async function saveSync(s: SyncState) {
  try {
    localStorage.setItem(syncKey(), JSON.stringify(s));
  } catch {
    await setKv(SYNC_KEY, s);
  }
}
// avant de changer de langue : envoyer ce qui a été fait
onBeforeSubjectSwitch(async () => {
  if (getAuth()) await push();
});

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
    await saveSync({ serverAt: r.updatedAt, dirty: false, lastPush: s.lastPush });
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
    await saveSync({ serverAt: r.updatedAt, dirty: false, lastPush: Date.now() });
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
    if (!s.dirty) await saveSync({ ...s, dirty: true });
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
      switchDatabase('kleos' + dbSuffix());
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
