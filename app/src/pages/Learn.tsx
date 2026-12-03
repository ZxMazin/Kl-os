import { useEffect, useRef, useState } from 'react';
import type { Store } from '../lib/hooks';
import { go } from '../lib/hooks';
import { CURRICULUM, type Lesson, type Section } from '../lib/content';
import { cefrProgress, currentLessonIndex, lessonStatus, sectionLessons } from '../lib/path';
import { ALL_LESSONS } from '../lib/content';
import { KIND_ICON, KIND_LABEL } from '../lib/lessons';
import { LEVELS } from '../lib/types';
import { CefrLadder } from '../components/Widgets';
import { t } from '../lib/i18n';

const OFFSETS = [0, 52, 84, 52, 0, -52, -84, -52];

export function Learn({ store }: { store: Store }) {
  const map = store.lessons;
  const [open, setOpen] = useState<string | null>(null);
  const curRef = useRef<HTMLDivElement>(null);
  const cur = currentLessonIndex(map);
  const curLesson = ALL_LESSONS[cur];
  const c = cefrProgress(map);

  useEffect(() => {
    if (!store.loaded) return;
    const t = setTimeout(() => curRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150);
    return () => clearTimeout(t);
  }, [store.loaded]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.node-wrap')) setOpen(null);
    };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);

  const curSectionIdx = curLesson ? CURRICULUM.findIndex((s) => s.id === curLesson.sec.id) : CURRICULUM.length;

  return (
    <div>
      <div className="card raised" style={{ marginTop: 12 }}>
        <div className="row between" style={{ marginBottom: 10 }}>
          <div>
            <div style={{ fontWeight: 900, fontSize: '1.1rem' }}>{t('Ton niveau', 'Dein Niveau')}: {c.level} · {c.pct} %</div>
            <div className="muted" style={{ fontSize: '0.88rem', fontWeight: 700 }}>
              {c.done} / {c.total} {t('leçons du parcours A1 → C2', 'Lektionen im Lernpfad A1 → C2')}
            </div>
          </div>
          {curLesson && (
            <button className="btn primary" onClick={() => go(`/lecon/${curLesson.id}`)}>
              {t('Continuer', 'Weiter')} ▸
            </button>
          )}
        </div>
        <CefrLadder map={map} />
      </div>

      {(!store.placement || store.placement.skipped) && c.done < 10 && (
        <a className="card" href="#/niveau" style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 14, borderColor: 'var(--blue)' }}>
          <span style={{ fontSize: '2rem' }}>🎯</span>
          <span style={{ flex: 1 }}>
            <strong>{t('Tu n’es pas débutant ?', 'Kein Anfänger?')}</strong>
            <div className="muted" style={{ fontWeight: 700, fontSize: '0.9rem' }}>{t('Fais le test de niveau (5–8 min) pour commencer directement au bon endroit.', 'Mach den Einstufungstest (5–8 Min.), um direkt an der richtigen Stelle zu beginnen.')}</div>
          </span>
          <span className="btn blue small">{t('Tester', 'Testen')}</span>
        </a>
      )}

      <div className="path">
        {CURRICULUM.map((s, si) => (
          <SectionView
            key={s.id}
            s={s}
            locked={si > curSectionIdx}
            canJump={si > curSectionIdx}
            map={map}
            open={open}
            setOpen={setOpen}
            curRef={curRef}
          />
        ))}
        {!curLesson && (
          <div className="card raised" style={{ textAlign: 'center', marginTop: 30, width: '100%' }}>
            <div style={{ fontSize: '3rem' }}>👑</div>
            <h2>{t('Parcours terminé — niveau C2 !', 'Lernpfad abgeschlossen — Niveau C2!')}</h2>
            <p className="muted">{t('Continue avec les révisions, les jeux et l’oral pour garder ton niveau.', 'Mach weiter mit Wiederholungen, Spielen und Sprechübungen, um dein Niveau zu halten.')}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function SectionView({
  s,
  locked,
  canJump,
  map,
  open,
  setOpen,
  curRef,
}: {
  s: Section;
  locked: boolean;
  canJump: boolean;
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
      <div className={`section-head ${locked ? 'locked' : ''}`} style={{ background: s.color }}>
        <div className="lvl">{s.id}</div>
        <div style={{ flex: 1 }}>
          <div className="t">{s.title}</div>
          <div className="s">{s.subtitle} · {done}/{ls.length}</div>
        </div>
        {canJump && LEVELS.indexOf(s.id) > 0 && (
          <button className="btn small" style={{ background: '#fff', color: '#0b1520', borderColor: 'rgba(0,0,0,.2)' }} onClick={() => go(`/saut/${s.id}`)}>
            {t('Sauter ici', 'Hierher springen')}
          </button>
        )}
      </div>
      {s.units.map((u) => {
        const uLocked = u.lessons.every((l) => lessonStatus(l, map) === 'locked');
        return (
          <div key={u.id} style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div className={`unit-banner ${uLocked ? 'locked' : ''}`} style={{ background: s.color }}>
              <div style={{ flex: 1 }}>
                <div className="t">{u.title}</div>
                <div className="d">{u.desc}</div>
              </div>
            </div>
            {u.lessons.map((l) => {
              const off = OFFSETS[k++ % OFFSETS.length];
              const st = lessonStatus(l, map);
              return (
                <div
                  key={l.id}
                  className="node-wrap"
                  style={{ transform: `translateX(${off}px)` }}
                  ref={st === 'current' ? curRef : undefined}
                >
                  {st === 'current' && open !== l.id && <div className="bubble">{t('Commencer', 'Start')}</div>}
                  <button
                    className={`node ${st}`}
                    style={{ background: st === 'locked' ? undefined : s.color, boxShadow: st === 'current' ? `0 7px 0 ${shade(s.color)}` : undefined }}
                    aria-label={`${l.title} (${st === 'done' ? t('terminée', 'abgeschlossen') : st === 'current' ? t('en cours', 'aktuell') : t('verrouillée', 'gesperrt')})`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpen(open === l.id ? null : l.id);
                    }}
                  >
                    {st === 'done' ? '✓' : st === 'locked' ? '🔒' : KIND_ICON[l.kind]}
                  </button>
                  {open === l.id && <NodePop l={l} st={st} color={s.color} best={map[l.id]?.best} />}
                </div>
              );
            })}
          </div>
        );
      })}
    </>
  );
}

function NodePop({ l, st, color, best }: { l: Lesson; st: string; color: string; best?: number }) {
  return (
    <div className={`node-pop ${st === 'locked' ? 'locked' : ''}`} style={{ background: color }} onClick={(e) => e.stopPropagation()}>
      <div className="t">{l.title}</div>
      <div className="d">
        {KIND_ICON[l.kind]} {KIND_LABEL[l.kind]}
        {st === 'done' && best !== undefined ? ` · ${t('meilleur score', 'Bestwert')} ${Math.round(best * 100)} %` : ''}
        {st === 'locked' ? t(' · termine d’abord les leçons précédentes.', ' · schliesse zuerst die vorherigen Lektionen ab.') : ''}
      </div>
      {st !== 'locked' ? (
        <button className="btn" onClick={() => go(`/lecon/${l.id}`)}>
          {st === 'done' ? t('Refaire (+5 XP)', 'Wiederholen (+5 XP)') : t('Commencer (+15 XP)', 'Starten (+15 XP)')}
        </button>
      ) : (
        <button className="btn" disabled>{t('Verrouillé', 'Gesperrt')}</button>
      )}
    </div>
  );
}

/** Assombrit une couleur hexadécimale (ombre 3D des boutons). */
export function shade(hex: string, f = 0.72): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * f);
  const g = Math.round(((n >> 8) & 255) * f);
  const b = Math.round((n & 255) * f);
  return `rgb(${r},${g},${b})`;
}
