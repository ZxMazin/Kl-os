import { useState } from 'react';
import type { Store } from '../lib/hooks';
import { go } from '../lib/hooks';
import { ALL_LESSONS, CURRICULUM, type Lesson, type Section } from '../lib/content';
import { cefrProgress, currentLessonIndex, lessonStatus, sectionLessons, type LessonStatus } from '../lib/path';
import { KIND_ICON, KIND_LABEL } from '../lib/lessons';
import { LEVELS, type Level } from '../lib/types';
import { CefrLadder } from '../components/Widgets';
import { t } from '../lib/i18n';

/** Parcours présenté comme la table des matières d'un manuel : un niveau à la fois, leçons au choix. */
export function Learn({ store }: { store: Store }) {
  const map = store.lessons;
  const cur = currentLessonIndex(map);
  const curLesson = ALL_LESSONS[cur];
  const c = cefrProgress(map);
  const curLevel: Level = curLesson ? curLesson.sec.id : 'C2';
  const [view, setView] = useState<Level | null>(null);
  const shown = CURRICULUM.find((s) => s.id === (view ?? curLevel))!;
  const shownIdx = LEVELS.indexOf(shown.id);
  const curIdx = LEVELS.indexOf(curLevel);

  return (
    <div className="learn">
      <section className="level-summary">
        <div className="level-summary-head">
          <div>
            <h1>{t('Ton niveau', 'Dein Niveau')} {c.level}</h1>
            <p className="muted">
              {c.pct} % {t('du niveau', 'des Niveaus')} · {c.done} / {c.total} {t('leçons au total', 'Lektionen insgesamt')}
            </p>
          </div>
          {curLesson && (
            <button className="btn primary" onClick={() => go(`/lecon/${curLesson.id}`)}>
              {t('Continuer', 'Weiter')}
            </button>
          )}
        </div>
        {curLesson && (
          <p className="next-hint">
            {t('Conseillé ensuite', 'Als Nächstes empfohlen')}: <strong>{curLesson.title}</strong>. {t('Tu peux aussi choisir n’importe quelle leçon du niveau ci-dessous.', 'Du kannst aber jede Lektion dieses Niveaus unten frei wählen.')}
          </p>
        )}
        <CefrLadder map={map} />
      </section>

      {(!store.placement || store.placement.skipped) && c.done < 10 && (
        <a className="callout" href="#/niveau">
          <span className="callout-ic">🎯</span>
          <span style={{ flex: 1 }}>
            <strong>{t('Tu n’es pas débutant ?', 'Kein Anfänger?')}</strong>
            <span className="muted"> {t('Fais le test de niveau (5–8 min) pour commencer directement au bon endroit.', 'Mach den Einstufungstest (5–8 Min.), um direkt an der richtigen Stelle zu beginnen.')}</span>
          </span>
          <span className="chev">›</span>
        </a>
      )}

      <div className="segmented" role="tablist" aria-label={t('Niveaux', 'Niveaus')}>
        {CURRICULUM.map((s, i) => (
          <button
            key={s.id}
            role="tab"
            aria-selected={s.id === shown.id}
            className={`${s.id === shown.id ? 'on' : ''} ${i < curIdx ? 'past' : i > curIdx ? 'future' : ''}`}
            onClick={() => setView(s.id)}
          >
            <span className="dot" style={{ background: s.color }} />
            {s.id}
          </button>
        ))}
      </div>

      <SectionView s={shown} map={map} future={shownIdx > curIdx} />

      {!curLesson && (
        <div className="card" style={{ textAlign: 'center', marginTop: 24 }}>
          <div style={{ fontSize: '2.6rem' }}>🎓</div>
          <h2>{t('Parcours terminé — niveau C2 !', 'Lernpfad abgeschlossen — Niveau C2!')}</h2>
          <p className="muted">{t('Continue avec les révisions, les jeux et l’oral pour garder ton niveau.', 'Mach weiter mit Wiederholungen, Spielen und Sprechübungen, um dein Niveau zu halten.')}</p>
        </div>
      )}
    </div>
  );
}

function SectionView({ s, map, future }: { s: Section; map: Store['lessons']; future: boolean }) {
  const ls = sectionLessons(s);
  const done = ls.filter((l) => map[l.id]?.done).length;
  return (
    <section className="toc">
      <header className="toc-head">
        <div className="toc-level" style={{ color: s.color }}>{s.id}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2>{s.title}</h2>
          <p className="muted">{s.subtitle}</p>
          <div className="bar thin" style={{ marginTop: 8 }}>
            <span style={{ width: `${(done / ls.length) * 100}%`, background: s.color }} />
          </div>
        </div>
        <div className="toc-count">
          {done}/{ls.length}
        </div>
      </header>

      {future && (
        <div className="callout quiet">
          <span className="callout-ic">🔒</span>
          <span style={{ flex: 1 }}>
            {t('Ce niveau s’ouvre quand le précédent est validé. Tu le maîtrises déjà ?', 'Dieses Niveau öffnet sich, wenn das vorherige abgeschlossen ist. Kannst du es schon?')}
          </span>
          <button className="btn small" onClick={() => go(`/saut/${s.id}`)}>
            {t('Test d’accès', 'Zugangstest')}
          </button>
        </div>
      )}

      {s.units.map((u, ui) => {
        const ud = u.lessons.filter((l) => map[l.id]?.done).length;
        return (
          <div className="group" key={u.id}>
            <div className="group-head">
              <span className="group-n">{ui + 1}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3>{u.title}</h3>
                <p>{u.desc}</p>
              </div>
              <span className="group-count">{ud}/{u.lessons.length}</span>
            </div>
            <div className="group-list">
              {u.lessons.map((l) => (
                <LessonRow key={l.id} l={l} st={lessonStatus(l, map)} best={map[l.id]?.best} color={s.color} />
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}

function LessonRow({ l, st, best, color }: { l: Lesson; st: LessonStatus; best?: number; color: string }) {
  const locked = st === 'locked';
  const sub =
    st === 'done'
      ? `${KIND_LABEL[l.kind]}${best !== undefined ? ` · ${Math.round(best * 100)} %` : ''}`
      : locked && l.kind === 'checkpoint'
        ? t('S’ouvre quand toutes les leçons du niveau sont faites', 'Öffnet sich nach allen Lektionen des Niveaus')
        : KIND_LABEL[l.kind];
  return (
    <button
      className={`lesson-row ${st}`}
      disabled={locked}
      onClick={() => go(`/lecon/${l.id}`)}
      aria-label={`${l.title} — ${st === 'done' ? t('terminée', 'abgeschlossen') : st === 'current' ? t('conseillée', 'empfohlen') : locked ? t('verrouillée', 'gesperrt') : t('disponible', 'verfügbar')}`}
    >
      <span className="lesson-ic" style={st === 'done' ? { background: color, color: '#fff' } : undefined}>
        {st === 'done' ? '✓' : locked ? '🔒' : KIND_ICON[l.kind]}
      </span>
      <span className="lesson-txt">
        <span className="lesson-title-row">{l.title}</span>
        <span className="lesson-sub">{sub}</span>
      </span>
      {st === 'current' && <span className="badge lvl">{t('Conseillé', 'Empfohlen')}</span>}
      {!locked && <span className="chev">›</span>}
    </button>
  );
}
