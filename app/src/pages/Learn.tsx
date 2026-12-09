import { useEffect, useRef, useState } from 'react';
import type { Store } from '../lib/hooks';
import { go } from '../lib/hooks';
import { ALL_LESSONS, CURRICULUM, type Lesson, type Section } from '../lib/content';
import { cefrProgress, currentLessonIndex, lessonStatus, sectionLessons, type LessonStatus } from '../lib/path';
import { KIND_ICON, KIND_LABEL } from '../lib/lessons';
import { LEVELS } from '../lib/types';
import { CefrLadder } from '../components/Widgets';
import { t } from '../lib/i18n';
import { Icon } from '../components/Icon';
import { levelName, levelShort, subject } from '../lib/subject';

// décalages horizontaux : le chemin serpente comme sur Duolingo
const OFFSETS = [0, 46, 74, 46, 0, -46, -74, -46];

export function Learn({ store }: { store: Store }) {
  const map = store.lessons;
  const [open, setOpen] = useState<string | null>(null);
  const curRef = useRef<HTMLDivElement>(null);
  const cur = currentLessonIndex(map);
  const curLesson = ALL_LESSONS[cur];
  const c = cefrProgress(map);
  const curSectionIdx = curLesson ? CURRICULUM.findIndex((s) => s.id === curLesson.sec.id) : CURRICULUM.length;

  useEffect(() => {
    if (!store.loaded) return;
    const id = setTimeout(() => curRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150);
    return () => clearTimeout(id);
  }, [store.loaded]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.node-wrap')) setOpen(null);
    };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);

  return (
    <div className="learn">
      <section className="level-summary">
        <div className="level-summary-head">
          <div>
            <h1>{subject().levelNames ? levelName(c.level) : `${t('Ton niveau', 'Dein Niveau')} ${c.level}`}</h1>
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
        <p className="next-hint">
          {t('Suis le chemin, ou touche n’importe quelle leçon colorée de ton niveau pour la faire dans l’ordre que tu veux.', 'Folge dem Weg — oder tippe auf eine beliebige farbige Lektion deines Niveaus und mach sie in deiner eigenen Reihenfolge.')}
        </p>
        <CefrLadder map={map} />
      </section>

      {subject().placement && (!store.placement || store.placement.skipped) && c.done < 10 && (
        <a className="callout" href="#/niveau">
          <span className="callout-ic"><Icon name="target" size={24} /></span>
          <span style={{ flex: 1 }}>
            <strong>{t('Tu n’es pas débutant ?', 'Kein Anfänger?')}</strong>
            <span className="muted"> {t('Fais le test de niveau (5–8 min) pour commencer directement au bon endroit.', 'Mach den Einstufungstest (5–8 Min.), um direkt an der richtigen Stelle zu beginnen.')}</span>
          </span>
          <span className="chev">›</span>
        </a>
      )}

      <div className="path">
        {CURRICULUM.map((s, si) => (
          <SectionPath key={s.id} s={s} future={si > curSectionIdx} map={map} open={open} setOpen={setOpen} curRef={curRef} />
        ))}
        {!curLesson && (
          <div className="card" style={{ textAlign: 'center', marginTop: 30, width: '100%' }}>
            <Icon name="level" size={44} stroke={1.5} />
            <h2>{t(`Parcours terminé — ${levelName(c.level)} !`, `Lernpfad abgeschlossen — Niveau ${c.level}!`, `Path complete — ${levelName(c.level)}!`)}</h2>
            <p className="muted">{t('Continue avec les révisions, les jeux et l’oral pour garder ton niveau.', 'Mach weiter mit Wiederholungen, Spielen und Sprechübungen, um dein Niveau zu halten.')}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function SectionPath({
  s,
  future,
  map,
  open,
  setOpen,
  curRef,
}: {
  s: Section;
  future: boolean;
  map: Store['lessons'];
  open: string | null;
  setOpen: (id: string | null) => void;
  curRef: React.RefObject<HTMLDivElement>;
}) {
  const ls = sectionLessons(s);
  const done = ls.filter((l) => map[l.id]?.done).length;
  let k = 0;
  return (
    <>
      <div className={`section-head ${future ? 'locked' : ''}`} style={{ ['--sec' as string]: s.color }}>
        <div className="lvl">{levelShort(s.id)}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="t">{s.title}</div>
          <div className="s">{s.subtitle} · {done}/{ls.length}</div>
        </div>
        {future && LEVELS.indexOf(s.id) > LEVELS.indexOf(CURRICULUM[0].id) && (
          <button className="btn small" onClick={() => go(`/saut/${s.id}`)}>
            {t('Sauter ici', 'Hierher springen')}
          </button>
        )}
      </div>
      {s.units.map((u) => {
        const uLocked = u.lessons.every((l) => lessonStatus(l, map) === 'locked');
        return (
          <div key={u.id} className="unit">
            <div className={`unit-banner ${uLocked ? 'locked' : ''}`} style={{ ['--sec' as string]: s.color }}>
              <div className="t">{u.title}</div>
              <div className="d">{u.desc}</div>
            </div>
            {u.lessons.map((l) => {
              const off = OFFSETS[k++ % OFFSETS.length];
              const st = lessonStatus(l, map);
              return (
                <div key={l.id} className={`node-wrap ${open === l.id ? 'raised' : ''}`} style={{ transform: `translateX(${off}px)` }} ref={st === 'current' ? curRef : undefined}>
                  {st === 'current' && open !== l.id && <div className="bubble">{t('Commencer', 'Start')}</div>}
                  <button
                    className={`node ${st}`}
                    style={{ ['--sec' as string]: s.color }}
                    aria-label={`${l.title} — ${statusLabel(st)}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpen(open === l.id ? null : l.id);
                    }}
                  >
                    <Icon name={st === 'done' ? 'check' : st === 'locked' ? 'lock' : KIND_ICON[l.kind]} size={st === 'locked' ? 24 : 30} stroke={st === 'done' ? 3 : 2} />
                  </button>
                  {open === l.id && <NodePop l={l} st={st} best={map[l.id]?.best} />}
                </div>
              );
            })}
          </div>
        );
      })}
    </>
  );
}

function statusLabel(st: LessonStatus) {
  return st === 'done' ? t('terminée', 'abgeschlossen') : st === 'current' ? t('conseillée', 'empfohlen') : st === 'open' ? t('disponible', 'verfügbar') : t('verrouillée', 'gesperrt');
}

function NodePop({ l, st, best }: { l: Lesson; st: LessonStatus; best?: number }) {
  const locked = st === 'locked';
  return (
    <div className={`node-pop ${locked ? 'locked' : ''}`} onClick={(e) => e.stopPropagation()}>
      <div className="t">{l.title}</div>
      <div className="d">
        <Icon name={KIND_ICON[l.kind]} size={15} /> {KIND_LABEL[l.kind]}
        {st === 'done' && best !== undefined ? ` · ${t('meilleur score', 'Bestwert')} ${Math.round(best * 100)} %` : ''}
      </div>
      {locked ? (
        <p className="d" style={{ margin: '0 0 10px' }}>
          {l.kind === 'checkpoint'
            ? t('Le contrôle s’ouvre quand toutes les leçons du niveau sont faites.', 'Der Niveautest öffnet sich, wenn alle Lektionen des Niveaus fertig sind.')
            : t('Termine d’abord le niveau précédent (ou passe le test d’accès).', 'Schliesse zuerst das vorherige Niveau ab (oder mach den Zugangstest).')}
        </p>
      ) : (
        <button className="btn primary block" onClick={() => go(`/lecon/${l.id}`)}>
          {st === 'done' ? t('Refaire (+5 XP)', 'Wiederholen (+5 XP)') : t('Commencer (+15 XP)', 'Starten (+15 XP)')}
        </button>
      )}
    </div>
  );
}
