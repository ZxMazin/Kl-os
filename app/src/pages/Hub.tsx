// Page d'accueil : choix de la langue. Chaque langue garde sa propre progression.
import { useEffect, useState } from 'react';
import { SUBJECTS, subjectChosen, subjectId, setSubject, type SubjectId } from '../lib/subject';
import { subjectOverview, todayKey } from '../lib/db';
import { streak } from '../lib/stats';
import { totalXp } from '../lib/xp';
import { Icon } from '../components/Icon';

interface Overview {
  xp: number;
  streak: number;
  lessons: number;
  dueCards: number;
  errors: number;
  minutesToday: number;
}

const ORDER: SubjectId[] = ['de', 'en', 'fr'];
const ICON: Record<SubjectId, string> = { de: 'grammar', en: 'feather', fr: 'book' };

export function Hub() {
  const [ov, setOv] = useState<Partial<Record<SubjectId, Overview>>>({});
  const [busy, setBusy] = useState<SubjectId | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const today = todayKey();
      for (const s of ORDER) {
        try {
          const o = await subjectOverview(s);
          const now = Date.now();
          const d = o.days.find((x) => x.date === today);
          const v: Overview = {
            xp: totalXp(o.answers, o.xp),
            streak: streak(o.days, o.settings.dailyGoalMin),
            lessons: Object.values(o.lessons).filter((l) => l.done).length,
            dueCards: o.srs.filter((x) => x.due <= now).length,
            errors: o.errors.filter((e) => !e.mastered && e.due <= now).length,
            minutesToday: Math.floor((d?.seconds ?? 0) / 60),
          };
          if (live) setOv((p) => ({ ...p, [s]: v }));
        } catch {
          /* base pas encore créée */
        }
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  const choose = async (s: SubjectId) => {
    setBusy(s);
    await setSubject(s);
  };

  return (
    <div className="hub">
      <div className="page-head">
        <h1>{subjectChosen() ? 'Changer de langue' : 'Bienvenue sur Kléos'}</h1>
        <p>Choisis la langue que tu veux travailler. Chaque langue a son parcours, son vocabulaire, son carnet d’erreurs et son test de la semaine.</p>
      </div>
      <div className="hub-grid">
        {ORDER.map((id) => {
          const s = SUBJECTS[id];
          const o = ov[id];
          const active = subjectChosen() && subjectId() === id;
          return (
            <button key={id} className={`hub-card ${active ? 'active' : ''}`} style={{ ['--c' as string]: s.color }} onClick={() => choose(id)} disabled={busy !== null}>
              <span className="hub-ic"><Icon name={ICON[id]} size={28} /></span>
              <span className="hub-name">{s.name}</span>
              <span className="hub-native">{s.native}</span>
              <span className="hub-tag">{s.tagline}</span>
              <span className="hub-stats">
                <span title="Série de jours"><Icon name="flame" size={15} /> {o?.streak ?? 0}</span>
                <span title="XP"><Icon name="zap" size={15} /> {o?.xp ?? 0}</span>
                <span title="Leçons terminées"><Icon name="check" size={15} /> {o?.lessons ?? 0}</span>
                {o && o.dueCards + o.errors > 0 && <span className="hub-due">{o.dueCards + o.errors} à revoir</span>}
              </span>
              <span className="hub-go">{busy === id ? 'Ouverture…' : active ? 'Continuer' : 'Ouvrir'} ›</span>
            </button>
          );
        })}
      </div>
      <p className="muted" style={{ marginTop: 18, fontSize: '0.9rem' }}>
        Tu peux revenir ici à tout moment par le bouton de langue en haut de l’écran. Ta progression des trois langues est sauvegardée ensemble (compte et export).
      </p>
    </div>
  );
}
