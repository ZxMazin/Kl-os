import { useEffect, type ReactNode } from 'react';
import { sfx } from '../lib/sfx';
import { t } from '../lib/i18n';
import { Icon } from './Icon';

/** Cadre plein écran des leçons (sans navigation), comme dans une app de jeu. */
export function LessonFrame({ children, onClose, progress }: { children: ReactNode; onClose: () => void; progress?: number }) {
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);
  return (
    <div className="lesson-screen">
      <div className="lesson-top">
        <button className="close" aria-label={t('Quitter', 'Beenden')} onClick={onClose}><Icon name="x" size={18} /></button>
        {progress !== undefined && (
          <div className="bar">
            <span style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }} />
          </div>
        )}
      </div>
      <div className="lesson-body">{children}</div>
    </div>
  );
}

export interface LessonOutcome {
  score: number; // 0..1
  xp: number;
  ms: number;
  passed: boolean;
  /** détail facultatif (ex. nombre de bonnes réponses) */
  detail?: string;
}

/** Écran de fin de leçon. */
export function ResultScreen({ o, title, onContinue, onRetry, levelUp }: { o: LessonOutcome; title?: string; onContinue: () => void; onRetry?: () => void; levelUp?: string | null }) {
  useEffect(() => {
    if (o.passed) sfx.win();
  }, [o.passed]);
  const pct = Math.round(o.score * 100);
  const min = Math.floor(o.ms / 60000);
  const sec = Math.round((o.ms % 60000) / 1000);
  return (
    <div className="lesson-screen">
      <div className="lesson-body" style={{ paddingBottom: 140 }}>
        <div className="result">
          <div className="big"><Icon name={levelUp ? 'trophy' : o.passed ? (pct === 100 ? 'star' : 'party') : 'progress'} size={56} stroke={1.5} /></div>
          <h1>{levelUp ? t(`Niveau ${levelUp} validé !`, `Niveau ${levelUp} geschafft!`, `Level ${levelUp} complete!`) : o.passed ? (pct === 100 ? t('Parfait !', 'Perfekt!') : t('Leçon terminée !', 'Lektion abgeschlossen!')) : t('Encore un effort', 'Noch ein bisschen')}</h1>
          <p className="muted" style={{ fontWeight: 700 }}>
            {title ? `${title} · ` : ''}
            {o.passed ? t('La suite du parcours est débloquée.', 'Der nächste Teil des Lernpfads ist freigeschaltet.') : t('Il faut 80 % pour valider. Réessaie : les erreurs sont dans ton carnet.', 'Du brauchst 80 %, um zu bestehen. Versuch es nochmal: Deine Fehler stehen im Fehlerheft.')}
          </p>
          <div className="result-tiles">
            <div className="result-tile" style={{ borderColor: 'var(--gold)' }}>
              <div className="h" style={{ background: 'var(--gold)' }}>XP</div>
              <div className="v" style={{ color: 'var(--gold)' }}><Icon name="zap" size={18} /> {o.xp}</div>
            </div>
            <div className="result-tile" style={{ borderColor: pct >= 80 ? 'var(--primary)' : 'var(--bad)' }}>
              <div className="h" style={{ background: pct >= 80 ? 'var(--primary)' : 'var(--bad)' }}>{t('Précision', 'Genauigkeit')}</div>
              <div className="v" style={{ color: pct >= 80 ? 'var(--primary)' : 'var(--bad)' }}><Icon name="target" size={18} /> {pct}%</div>
            </div>
            <div className="result-tile" style={{ borderColor: 'var(--blue)' }}>
              <div className="h" style={{ background: 'var(--blue)' }}>{t('Temps', 'Zeit')}</div>
              <div className="v" style={{ color: 'var(--blue)' }}><Icon name="timer" size={18} /> {min}:{String(sec).padStart(2, '0')}</div>
            </div>
          </div>
          {o.detail && <p className="muted">{o.detail}</p>}
        </div>
      </div>
      <div className="check-bar row" style={{ justifyContent: 'flex-end' }}>
        {onRetry && !o.passed && <button className="btn lg" onClick={onRetry}>{t('Réessayer', 'Nochmal')}</button>}
        <button className="btn primary lg" autoFocus onClick={onContinue}>{t('Continuer', 'Weiter')}</button>
      </div>
    </div>
  );
}
