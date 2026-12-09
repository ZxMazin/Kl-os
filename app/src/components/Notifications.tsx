import { useEffect, useMemo } from 'react';
import type { Store } from '../lib/hooks';
import { markRead, type Notif } from '../lib/notify';
import { todayKey } from '../lib/db';
import { isoWeekId } from '../lib/xp';
import { useSummary } from './Widgets';
import { t } from '../lib/i18n';
import { Icon } from './Icon';

/** Notifications calculées (rappels du jour) + journal (niveaux, ligue, annonces). */
export function useNotifs(store: Store): { list: Notif[]; unread: number } {
  const s = useSummary(store);
  return useMemo(() => {
    const now = Date.now();
    const day = todayKey();
    const startOfDay = new Date().setHours(0, 0, 0, 0);
    const live: Notif[] = [];
    const due = store.srs.filter((x) => x.due <= now).length;
    const errs = store.errors.filter((e) => !e.mastered && e.due <= now).length;
    if (!s.goalMet)
      live.push({
        id: `goal-${day}`,
        icon: 'target',
        title: s.streak > 0 ? t(`Garde ta série de ${s.streak} jour${s.streak > 1 ? 's' : ''}`, `Halte deine Serie von ${s.streak} Tag${s.streak > 1 ? 'en' : ''}`, `Keep your ${s.streak}-day streak`) : t('Objectif du jour', 'Tagesziel'),
        body: t(`${s.minutes} / ${s.goal} minutes aujourd’hui. Une leçon suffit !`, `${s.minutes} / ${s.goal} Minuten heute. Eine Lektion reicht!`, `${s.minutes} / ${s.goal} minutes today. One lesson is enough!`),
        href: '#/',
        ts: startOfDay + 1,
      });
    if (due) live.push({ id: `srs-${day}`, icon: 'cards', title: t(`${due} carte${due > 1 ? 's' : ''} à revoir`, `${due} Karte${due > 1 ? 'n' : ''} fällig`, `${due} card${due > 1 ? 's' : ''} to review`), body: t('La répétition espacée, c’est maintenant qu’elle est efficace.', 'Jetzt ist der beste Moment für die Wiederholung.'), href: '#/vocabulaire/revision/tout', ts: startOfDay + 2 });
    if (errs) live.push({ id: `err-${day}`, icon: 'repeat', title: t(`${errs} erreur${errs > 1 ? 's' : ''} à retravailler`, `${errs} Fehler zum Üben`, `${errs} mistake${errs > 1 ? 's' : ''} to work on`), body: t('Ton carnet d’erreurs t’attend.', 'Dein Fehlerheft wartet auf dich.'), href: '#/erreurs/revision', ts: startOfDay + 3 });
    const lastTest = store.tests.length ? Math.max(...store.tests.map((t) => t.ts)) : 0;
    if (now - lastTest > 7 * 86400000)
      live.push({ id: `test-${isoWeekId()}`, icon: 'test', title: store.tests.length ? t('Test de la semaine disponible', 'Wochentest verfügbar') : t('Fais ton premier test diagnostic', 'Mach deinen ersten Diagnosetest'), body: t('20 questions pour mesurer ta progression.', '20 Fragen, um deinen Fortschritt zu messen.'), href: '#/test', ts: startOfDay + 4 });
    const list = [...live, ...store.notifs].sort((a, b) => b.ts - a.ts);
    return { list, unread: list.filter((n) => !store.notifRead.has(n.id)).length };
  }, [store.srs, store.errors, store.tests, store.notifs, store.notifRead, s.goalMet, s.minutes, s.goal, s.streak]);
}

export function NotifPanel({ store, onClose }: { store: Store; onClose: () => void }) {
  const { list } = useNotifs(store);
  useEffect(() => {
    const t = setTimeout(() => markRead(list.map((n) => n.id)), 1200);
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.panel, .stat-pill')) onClose();
    };
    document.addEventListener('click', close);
    return () => {
      clearTimeout(t);
      document.removeEventListener('click', close);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="panel" role="dialog" aria-label={t('Notifications', 'Benachrichtigungen')}>
      <div className="row between" style={{ padding: '4px 8px 8px' }}>
        <strong>{t('Notifications', 'Benachrichtigungen')}</strong>
        <a href="#/reglages" onClick={onClose} style={{ fontSize: '0.85rem', fontWeight: 800 }}>{t('Réglages', 'Einstellungen')}</a>
      </div>
      {list.length === 0 && <div className="empty">{t('Rien de neuf. Viel Erfolg !', 'Nichts Neues. Viel Erfolg!')}</div>}
      {list.map((n) => (
        <a key={n.id} className={`notif ${store.notifRead.has(n.id) ? '' : 'unread'}`} href={n.href ?? '#/'} onClick={onClose}>
          <span className="ic"><Icon name={n.icon} size={20} /></span>
          <span>
            <div className="t">{n.title}</div>
            <div className="b">{n.body}</div>
          </span>
        </a>
      ))}
    </div>
  );
}
