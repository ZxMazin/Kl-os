import { getKv, setKv, emitChange, todayKey } from './db';
import type { Settings } from './types';
import { lang, t } from './i18n';

export interface Notif {
  id: string;
  icon: string;
  title: string;
  body: string;
  href?: string;
  ts: number;
}

// ---------- Journal de notifications persistantes (niveau, ligue, annonces) ----------
const LOG = 'notifLog';
const READ = 'notifRead';

export async function logNotif(n: Notif, system = false) {
  const log = (await getKv<Notif[]>(LOG)) ?? [];
  if (log.some((x) => x.id === n.id)) return;
  await setKv(LOG, [n, ...log].slice(0, 60));
  emitChange();
  if (system) await systemNotify(n.title, n.body, n.href);
}
export async function notifLog(): Promise<Notif[]> {
  return (await getKv<Notif[]>(LOG)) ?? [];
}
export async function readIds(): Promise<Set<string>> {
  return new Set((await getKv<string[]>(READ)) ?? []);
}
export async function markRead(ids: string[]) {
  const s = await readIds();
  ids.forEach((i) => s.add(i));
  await setKv(READ, [...s].slice(-300));
  emitChange();
}

// ---------- Notifications système ----------
export function notifSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}
export function notifPermission(): NotificationPermission | 'unsupported' {
  return notifSupported() ? Notification.permission : 'unsupported';
}
export async function requestNotifPermission(): Promise<boolean> {
  if (!notifSupported()) return false;
  if (Notification.permission === 'granted') return true;
  return (await Notification.requestPermission()) === 'granted';
}

export async function systemNotify(title: string, body: string, href = '#/') {
  if (notifPermission() !== 'granted') return;
  const url = './' + href;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(title, { body, icon: 'icon-192.png', badge: 'icon-192.png', tag: title, data: { url } });
      return;
    }
  } catch {
    /* repli ci-dessous */
  }
  try {
    const n = new Notification(title, { body, icon: 'icon-192.png' });
    n.onclick = () => {
      window.focus();
      window.location.hash = href;
    };
  } catch {
    /* */
  }
}

/** Informe le service worker de l'activité et de l'heure de rappel (rappels en arrière-plan). */
export async function syncReminderConfig(s: Settings) {
  try {
    const c = await caches.open('kleos-meta');
    await c.put('last-active', new Response(todayKey()));
    if (s.reminders) await c.put('reminder', new Response(JSON.stringify({ hour: s.reminderHour, lang: lang() })));
    else await c.delete('reminder');
    const reg: any = await navigator.serviceWorker?.ready;
    if (s.reminders && reg?.periodicSync) {
      const status = await (navigator as any).permissions?.query({ name: 'periodic-background-sync' }).catch(() => null);
      if (!status || status.state === 'granted') await reg.periodicSync.register('kleos-reminder', { minInterval: 6 * 60 * 60 * 1000 });
    } else if (!s.reminders && reg?.periodicSync) await reg.periodicSync.unregister('kleos-reminder');
  } catch {
    /* fonctionnalités optionnelles */
  }
}

/** Rappel pendant que l'app est ouverte (ou en arrière-plan dans un onglet). */
export async function maybeRemind(s: Settings, goalMet: boolean, streakDays: number) {
  if (!s.reminders || goalMet || new Date().getHours() < s.reminderHour) return;
  const last = await getKv<string>('lastReminder');
  if (last === todayKey()) return;
  await setKv('lastReminder', todayKey());
  await systemNotify(
    streakDays > 0 ? t(`Ta série de ${streakDays} jour${streakDays > 1 ? 's' : ''} est en jeu`, `Deine Serie von ${streakDays} Tag${streakDays > 1 ? 'en' : ''} steht auf dem Spiel`, `Your ${streakDays}-day streak is at stake`) : t('C’est l’heure de l’allemand !', 'Zeit für Deutsch!'),
    t('Une leçon de quelques minutes suffit pour atteindre ton objectif du jour.', 'Eine kurze Lektion reicht, um dein Tagesziel zu erreichen.'),
    '#/',
  );
}
