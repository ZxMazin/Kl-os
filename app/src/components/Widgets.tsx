import { useMemo } from 'react';
import { CURRICULUM } from '../lib/content';
import { cefrProgress, type LessonMap } from '../lib/path';
import type { Store } from '../lib/hooks';
import { streak } from '../lib/stats';
import { todayKey } from '../lib/db';
import { todayXp, totalXp, weekStart } from '../lib/xp';
import { BUILTIN_CARDS } from '../lib/content';
import { LEVELS } from '../lib/types';
import { t } from '../lib/i18n';
import { Icon } from './Icon';
import { levelShort } from '../lib/subject';

export function CefrLadder({ map }: { map: LessonMap }) {
  const c = cefrProgress(map);
  return (
    <div className="cefr" aria-label={`${t('Niveau', 'Niveau')} ${c.level}, ${c.pct} %`}>
      {CURRICULUM.map((s) => {
        const validated = c.validated && LEVELS.indexOf(s.id) <= LEVELS.indexOf(c.validated);
        const now = s.id === c.level && c.pct < 100;
        return (
          <div
            key={s.id}
            className={`cefr-step ${validated ? 'done' : ''} ${now ? 'now' : ''}`}
            style={{ color: validated || now ? s.color : undefined, background: validated ? s.color : undefined }}
          >
            {levelShort(s.id)}
            <small>{validated ? <Icon name="check" size={13} stroke={2.5} /> : now ? `${c.pct}%` : ''}</small>
            {now && <span className="fill" style={{ width: `${c.pct}%` }} />}
          </div>
        );
      })}
    </div>
  );
}

export function useSummary(store: Store) {
  return useMemo(() => {
    const goal = store.settings.dailyGoalMin;
    const today = store.days.find((d) => d.date === todayKey());
    const minutes = Math.floor((today?.seconds ?? 0) / 60);
    return {
      goal,
      minutes,
      goalMet: minutes >= goal,
      streak: streak(store.days, goal),
      xpToday: todayXp(store.answers, store.xp),
      xpWeek: totalXp(store.answers, store.xp, weekStart()),
      xpTotal: totalXp(store.answers, store.xp),
      cefr: cefrProgress(store.lessons),
    };
  }, [store.days, store.answers, store.xp, store.lessons, store.settings.dailyGoalMin]);
}

export function StatPills({ store, onBell, unread }: { store: Store; onBell?: () => void; unread?: number }) {
  const s = useSummary(store);
  return (
    <div className="statbar">
      <a className="stat-pill level" href="#/progres" title={t('Ton niveau dans le parcours', 'Dein Niveau im Lernpfad')}><Icon name="level" size={18} /> {levelShort(s.cefr.level)}</a>
      <a className="stat-pill streak" href="#/progres" title={t('Série de jours avec l’objectif atteint', 'Serie von Tagen mit erreichtem Ziel')} style={{ opacity: s.goalMet ? 1 : 0.75 }}>
        <Icon name="flame" size={18} /> {s.streak}
      </a>
      <a className="stat-pill xp" href="#/ligue" title={t('XP aujourd’hui', 'XP heute')}><Icon name="zap" size={18} /> {s.xpToday}</a>
      {onBell && (
        <button className="stat-pill" onClick={onBell} aria-label={t('Notifications', 'Benachrichtigungen')}>
          <Icon name="bell" size={18} />{unread ? <span className="dot" /> : null}
        </button>
      )}
    </div>
  );
}

export function DailyCard({ store }: { store: Store }) {
  const s = useSummary(store);
  const quests = [
    { label: t(`Étudier ${s.goal} minutes`, `${s.goal} Minuten lernen`, `Study ${s.goal} minutes`), v: s.minutes, max: s.goal, icon: 'timer' },
    { label: t('Gagner 50 XP', '50 XP sammeln'), v: s.xpToday, max: 50, icon: 'zap' },
    { label: t('Réviser 10 cartes', '10 Karten wiederholen'), v: store.answers.filter((a) => a.source === 'srs' && a.ts >= new Date().setHours(0, 0, 0, 0)).length, max: 10, icon: 'cards' },
  ];
  return (
    <div className="card">
      <div className="row between" style={{ marginBottom: 8 }}>
        <h3 style={{ margin: 0 }}>{t('Quêtes du jour', 'Tagesziele')}</h3>
        <span className="badge gold">{quests.filter((q) => q.v >= q.max).length}/3</span>
      </div>
      {quests.map((q) => (
        <div key={q.label} style={{ margin: '10px 0' }}>
          <div className="row between" style={{ fontWeight: 800, fontSize: '0.92rem' }}>
            <span className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><Icon name={q.icon} size={17} /> {q.label}</span>
            <span className="muted">{Math.min(q.v, q.max)}/{q.max}</span>
          </div>
          <div className={`bar ${q.v >= q.max ? 'warn' : ''}`} style={{ marginTop: 6 }}>
            <span style={{ width: `${Math.min(1, q.v / q.max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TodayLinks({ store }: { store: Store }) {
  const due = store.srs.filter((x) => x.due <= Date.now()).length;
  const errs = store.errors.filter((e) => !e.mastered && e.due <= Date.now()).length;
  void BUILTIN_CARDS;
  return (
    <div className="card">
      <h3>{t('Révisions', 'Wiederholen')}</h3>
      <a className="list-item" href="#/vocabulaire/revision/tout" style={{ padding: '8px 0' }}>
        <Icon name="cards" size={18} /><span className="grow">{t('Cartes à revoir', 'Fällige Karten')}</span><span className="badge lvl">{due}</span>
      </a>
      <a className="list-item" href="#/erreurs/revision" style={{ padding: '8px 0' }}>
        <Icon name="repeat" size={18} /><span className="grow">{t('Carnet d’erreurs', 'Fehlerheft')}</span><span className={`badge ${errs ? 'bad' : 'ok'}`}>{errs}</span>
      </a>
      <a className="list-item" href="#/test" style={{ padding: '8px 0' }}>
        <Icon name="test" size={18} /><span className="grow">{t('Test de la semaine', 'Wochentest')}</span><span className="badge">›</span>
      </a>
    </div>
  );
}
