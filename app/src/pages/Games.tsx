import { useEffect, useMemo, useRef, useState } from 'react';
import type { Store } from '../lib/hooks';
import { BUILTIN_CARDS, ALL_GRAMMAR_EXERCISES, displayNoun } from '../lib/content';
import { shuffle } from '../lib/check';
import { addXp, getKv, setKv } from '../lib/db';
import { sfx } from '../lib/sfx';
import type { OrderEx, VocabCard } from '../lib/types';
import { ExerciseView } from '../components/ExerciseView';
import type { Finish } from './Lesson';
import { t } from '../lib/i18n';
import { Icon } from '../components/Icon';

export const GAMES = [
  { id: 'artikel', icon: 'zap', title: 'Artikel-Blitz', desc: t('der, die ou das ? Le plus vite possible, avec des combos.', 'der, die oder das? So schnell wie möglich, mit Combos.'), color: '#1f7fd1' },
  { id: 'memory', icon: 'brain', title: 'Memory', desc: t('Retrouve les paires mot allemand ↔ traduction.', 'Finde die Paare: deutsches Wort ↔ französische Übersetzung.'), color: '#7a4fd0' },
  { id: 'konnektor', icon: 'link', title: 'Konnektor-Sprint', desc: t('Kausal, konsekutiv, konzessiv… classe les connecteurs.', 'Kausal, konsekutiv, konzessiv … ordne die Konnektoren zu.'), color: '#d4870a' },
  { id: 'anagramm', icon: 'type', title: 'Buchstabensalat', desc: t('Remets les lettres dans l’ordre pour retrouver le mot.', 'Bring die Buchstaben in die richtige Reihenfolge.'), color: '#2f9e5f' },
  { id: 'satzbau', icon: 'blocks', title: 'Satzbau-Turbo', desc: t('Construis un maximum de phrases correctes en 90 s.', 'Bilde in 90 s so viele richtige Sätze wie möglich.'), color: '#e0583a' },
];

const KONNEKTOREN: [string, string][] = [
  ['denn', 'kausal'], ['weil', 'kausal'], ['da', 'kausal'], ['zumal', 'kausal'], ['nämlich', 'kausal'],
  ['deshalb', 'konsekutiv'], ['deswegen', 'konsekutiv'], ['daher', 'konsekutiv'], ['folglich', 'konsekutiv'], ['infolgedessen', 'konsekutiv'], ['sodass', 'konsekutiv'], ['also', 'konsekutiv'],
  ['obwohl', 'konzessiv'], ['obgleich', 'konzessiv'], ['trotzdem', 'konzessiv'], ['dennoch', 'konzessiv'], ['wenngleich', 'konzessiv'],
  ['aber', 'adversativ'], ['sondern', 'adversativ'], ['jedoch', 'adversativ'], ['stattdessen', 'adversativ'], ['wohingegen', 'adversativ'],
  ['oder', 'alternativ'], ['sonst', 'alternativ'], ['andernfalls', 'alternativ'], ['entweder … oder', 'alternativ'],
  ['falls', 'konditional'], ['sofern', 'konditional'], ['im Falle, dass', 'konditional'],
  ['nachdem', 'temporal'], ['bevor', 'temporal'], ['seitdem', 'temporal'], ['sobald', 'temporal'], ['bis', 'temporal'],
  ['indem', 'modal'], ['dadurch, dass', 'modal'], ['ohne dass', 'modal'],
  ['damit', 'final'], ['um … zu', 'final'],
];
const CATS = ['kausal', 'konsekutiv', 'konzessiv', 'adversativ', 'alternativ', 'konditional', 'temporal', 'modal', 'final'];

interface GameProps {
  store: Store;
  onEnd: (r: { score: number; points: number; passed: boolean; detail: string; ms: number }) => void;
}

async function saveBest(id: string, points: number): Promise<{ best: number; record: boolean }> {
  const prev = (await getKv<{ best: number }>(`game:${id}`))?.best ?? 0;
  if (points > prev) await setKv(`game:${id}`, { best: points, ts: Date.now() });
  return { best: Math.max(prev, points), record: points > prev && prev > 0 };
}

/** Lance un jeu ; à la fin : XP, record et (dans le parcours) validation de la leçon. */
export function GamePlay({ id, store, onComplete }: { id: string; store: Store; onComplete?: Finish }) {
  const g = GAMES.find((x) => x.id === id);
  const [round, setRound] = useState(0);
  const [end, setEnd] = useState<null | { score: number; points: number; passed: boolean; detail: string; ms: number; xp: number; best: number; record: boolean }>(null);
  if (!g) return <div className="empty">Jeu introuvable.</div>;

  const onEnd: GameProps['onEnd'] = async (r) => {
    const xp = Math.max(5, Math.min(40, Math.round(r.points / 10)));
    await addXp(xp, `game:${id}`);
    const b = await saveBest(id, r.points);
    if (r.passed) sfx.win();
    setEnd({ ...r, xp, ...b });
  };

  if (end)
    return (
      <div className="result">
        <div className="big"><Icon name={end.record ? 'trophy' : end.passed ? 'party' : 'progress'} size={56} stroke={1.5} /></div>
        <h1>{end.record ? t('Nouveau record !', 'Neuer Rekord!') : end.passed ? t('Bien joué !', 'Gut gespielt!') : t('Partie terminée', 'Spiel vorbei')}</h1>
        <p className="muted" style={{ fontWeight: 700 }}>{end.detail}</p>
        <div className="result-tiles">
          <div className="result-tile" style={{ borderColor: 'var(--gold)' }}><div className="h" style={{ background: 'var(--gold)' }}>XP</div><div className="v" style={{ color: 'var(--gold)' }}><Icon name="zap" size={18} /> {end.xp}</div></div>
          <div className="result-tile" style={{ borderColor: 'var(--blue)' }}><div className="h" style={{ background: 'var(--blue)' }}>{t('Points', 'Punkte')}</div><div className="v" style={{ color: 'var(--blue)' }}>{end.points}</div></div>
          <div className="result-tile" style={{ borderColor: 'var(--purple)' }}><div className="h" style={{ background: 'var(--purple)' }}>{t('Record', 'Rekord')}</div><div className="v" style={{ color: 'var(--purple)' }}>{end.best}</div></div>
        </div>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn lg" onClick={() => { setEnd(null); setRound((r) => r + 1); }}>{t('Rejouer', 'Nochmal spielen')}</button>
          {onComplete ? (
            <button className="btn primary lg" onClick={() => onComplete({ score: end.score, xp: end.xp, ms: end.ms, passed: end.passed, detail: end.detail })}>{t('Continuer', 'Weiter')}</button>
          ) : (
            <a className="btn primary lg" href="#/jeux">{t('Autres jeux', 'Andere Spiele')}</a>
          )}
        </div>
      </div>
    );

  const props = { store, onEnd, key: round };
  return (
    <div>
      <div className="row" style={{ marginBottom: 6 }}>
        <span className="feature-ic" style={{ color: g.color, background: `color-mix(in srgb, ${g.color} 13%, transparent)` }}><Icon name={g.icon} size={24} /></span>
        <h2 style={{ margin: 0 }}>{g.title}</h2>
      </div>
      {id === 'artikel' && <ArtikelBlitz {...props} />}
      {id === 'memory' && <Memory {...props} />}
      {id === 'konnektor' && <KonnektorSprint {...props} />}
      {id === 'anagramm' && <Anagramm {...props} />}
      {id === 'satzbau' && <Satzbau {...props} />}
    </div>
  );
}

function useCountdown(seconds: number, running: boolean, onDone: () => void) {
  const [left, setLeft] = useState(seconds);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setLeft((l) => l - 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  useEffect(() => {
    if (running && left <= 0) done.current();
  }, [left, running]);
  return left;
}

function Ready({ text, onStart }: { text: string; onStart: () => void }) {
  return (
    <div className="game-stage">
      <p className="muted" style={{ fontWeight: 700 }}>{text}</p>
      <button className="btn primary lg" autoFocus onClick={onStart}>{t('Jouer', 'Spielen')}</button>
    </div>
  );
}

function allCards(store: Store): VocabCard[] {
  return [...BUILTIN_CARDS, ...store.cards];
}

// ---------- 1. Artikel-Blitz ----------
function ArtikelBlitz({ store, onEnd }: GameProps) {
  const [nouns] = useState(() => shuffle(allCards(store).filter((c) => c.pos === 'nom' && c.article && !c.de.includes(' '))));
  const [running, setRunning] = useState(false);
  const [i, setI] = useState(0);
  const [st, setSt] = useState({ points: 0, ok: 0, total: 0, combo: 0, lives: 3 });
  const [flash, setFlash] = useState<null | { ok: boolean; art: string }>(null);
  const t0 = useRef(0);
  const finish = (s = st) =>
    onEnd({
      score: s.total ? s.ok / s.total : 0,
      points: s.points,
      passed: s.ok >= 10 && s.ok / Math.max(1, s.total) >= 0.7,
      detail: t(`${s.ok} bons articles sur ${s.total}. Il en faut 10 (70 %) pour valider.`, `${s.ok} richtige Artikel von ${s.total}. Du brauchst 10 (70 %), um zu bestehen.`),
      ms: Date.now() - t0.current,
    });
  const left = useCountdown(60, running, () => {
    setRunning(false);
    finish();
  });
  const c = nouns[i % nouns.length];
  const answer = (art: string) => {
    if (!running || flash) return;
    const ok = art === c.article;
    ok ? sfx.ok() : sfx.bad();
    const combo = ok ? st.combo + 1 : 0;
    const mult = 1 + Math.floor(combo / 5);
    const next = { points: st.points + (ok ? 10 * mult : 0), ok: st.ok + (ok ? 1 : 0), total: st.total + 1, combo, lives: st.lives - (ok ? 0 : 1) };
    setSt(next);
    setFlash({ ok, art: c.article! });
    setTimeout(() => {
      setFlash(null);
      setI((x) => x + 1);
      if (next.lives <= 0) {
        setRunning(false);
        finish(next);
      }
    }, ok ? 250 : 900);
  };
  useEffect(() => {
    if (!running) return;
    const on = (e: KeyboardEvent) => {
      const m: Record<string, string> = { '1': 'der', '2': 'die', '3': 'das', ArrowLeft: 'der', ArrowDown: 'die', ArrowRight: 'das' };
      if (m[e.key]) answer(m[e.key]);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });
  if (!running && st.total === 0)
    return <Ready text={t('60 secondes, 3 vies. Choisis l’article de chaque nom. Toutes les 5 bonnes réponses d’affilée, les points sont multipliés. Clavier : 1 / 2 / 3.', '60 Sekunden, 3 Leben. Wähle den Artikel jedes Nomens. Alle 5 richtigen Antworten in Folge werden die Punkte multipliziert. Tastatur: 1 / 2 / 3.')} onStart={() => { t0.current = Date.now(); setRunning(true); }} />;
  return (
    <div className="game-stage">
      <div className="row between">
        <span className={`timer ${left <= 10 ? 'low' : ''}`}><Icon name="timer" size={18} /> {Math.max(0, left)} s</span>
        <span>{[0, 1, 2].map((k) => <span key={k} style={{ color: k < st.lives ? 'var(--bad)' : 'var(--surface-3)' }}>●</span>)}</span>
        <span style={{ fontWeight: 900 }}>{st.points} pts</span>
      </div>
      <div className={`game-word ${flash && !flash.ok ? 'shake' : ''}`} style={{ color: flash ? (flash.ok ? 'var(--ok)' : 'var(--bad)') : undefined }}>
        {flash ? `${flash.art} ${c.de}` : c.de}
      </div>
      <div className="muted" style={{ marginTop: -10, marginBottom: 18, fontWeight: 700 }}>{c.fr}</div>
      {st.combo >= 3 && <div className="combo"><Icon name="flame" size={16} /> Combo ×{st.combo} {st.combo >= 5 ? `(points ×${1 + Math.floor(st.combo / 5)})` : ''}</div>}
      <div className="game-buttons" style={{ marginTop: 12 }}>
        <button className="btn lg" style={{ background: '#2563eb', color: '#fff' }} onClick={() => answer('der')}>der</button>
        <button className="btn lg" style={{ background: '#d0336b', color: '#fff' }} onClick={() => answer('die')}>die</button>
        <button className="btn lg" style={{ background: '#15803d', color: '#fff' }} onClick={() => answer('das')}>das</button>
      </div>
    </div>
  );
}

// ---------- 2. Memory ----------
function Memory({ store, onEnd }: GameProps) {
  const [deck] = useState(() => {
    const pool = shuffle(allCards(store).filter((c) => c.fr.length <= 26 && displayNoun(c).length <= 22));
    const pairs = pool.slice(0, 6);
    return shuffle(pairs.flatMap((c, k) => [{ k, text: displayNoun(c), id: `${k}a` }, { k, text: c.fr.split(/[,(;]/)[0].trim(), id: `${k}b` }]));
  });
  const [open, setOpen] = useState<string[]>([]);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [moves, setMoves] = useState(0);
  const t0 = useRef(Date.now());
  const click = (id: string) => {
    if (open.length === 2 || open.includes(id) || matched.has(deck.find((c) => c.id === id)!.k)) return;
    const o = [...open, id];
    setOpen(o);
    if (o.length === 2) {
      setMoves((m) => m + 1);
      const [a, b] = o.map((x) => deck.find((c) => c.id === x)!);
      if (a.k === b.k) {
        sfx.ok();
        const m = new Set(matched).add(a.k);
        setMatched(m);
        setOpen([]);
        if (m.size === 6) {
          const mv = moves + 1;
          setTimeout(() => onEnd({ score: Math.min(1, 6 / mv + 0.25), points: Math.max(10, 300 - (mv - 6) * 20), passed: true, detail: t(`Toutes les paires trouvées en ${mv} essais (parfait : 6).`, `Alle Paare in ${mv} Versuchen gefunden (perfekt: 6).`), ms: Date.now() - t0.current }), 500);
        }
      } else setTimeout(() => setOpen([]), 900);
    }
  };
  return (
    <div>
      <div className="row between" style={{ margin: '8px 0 14px' }}>
        <span className="muted" style={{ fontWeight: 800 }}>{t('Paires', 'Paare')}: {matched.size}/6</span>
        <span className="muted" style={{ fontWeight: 800 }}>{t('Essais', 'Versuche')}: {moves}</span>
      </div>
      <div className="memory">
        {deck.map((c) => {
          const isOpen = open.includes(c.id);
          const isMatched = matched.has(c.k);
          return (
            <button key={c.id} className={`mem-card ${isMatched ? 'matched' : isOpen ? 'open' : 'hidden'}`} onClick={() => click(c.id)}>
              {c.text}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------- 3. Konnektor-Sprint ----------
function KonnektorSprint({ onEnd }: GameProps) {
  const order = useMemo(() => shuffle(KONNEKTOREN), []);
  const [running, setRunning] = useState(false);
  const [i, setI] = useState(0);
  const [st, setSt] = useState({ points: 0, ok: 0, total: 0, combo: 0 });
  const [flash, setFlash] = useState<null | { ok: boolean }>(null);
  const t0 = useRef(0);
  const finish = (s = st) =>
    onEnd({
      score: s.total ? s.ok / s.total : 0,
      points: s.points,
      passed: s.ok >= 8 && s.ok / Math.max(1, s.total) >= 0.7,
      detail: t(`${s.ok} connecteurs bien classés sur ${s.total}. Il en faut 8 (70 %) pour valider.`, `${s.ok} Konnektoren richtig zugeordnet von ${s.total}. Du brauchst 8 (70 %), um zu bestehen.`),
      ms: Date.now() - t0.current,
    });
  const left = useCountdown(60, running, () => {
    setRunning(false);
    finish();
  });
  const [word, cat] = order[i % order.length];
  const options = useMemo(() => shuffle([cat, ...shuffle(CATS.filter((c) => c !== cat)).slice(0, 3)]), [i, cat]);
  const answer = (c: string) => {
    if (flash || !running) return;
    const ok = c === cat;
    ok ? sfx.ok() : sfx.bad();
    const combo = ok ? st.combo + 1 : 0;
    setSt({ points: st.points + (ok ? 10 + Math.min(combo, 10) : 0), ok: st.ok + (ok ? 1 : 0), total: st.total + 1, combo });
    setFlash({ ok });
    setTimeout(() => {
      setFlash(null);
      setI((x) => x + 1);
    }, ok ? 250 : 1000);
  };
  if (!running && st.total === 0)
    return <Ready text={t('60 secondes : pour chaque connecteur, choisis sa catégorie logique. Les bonnes séries rapportent des points bonus.', '60 Sekunden: Wähle für jeden Konnektor seine logische Kategorie. Richtige Serien bringen Bonuspunkte.')} onStart={() => { t0.current = Date.now(); setRunning(true); }} />;
  return (
    <div className="game-stage">
      <div className="row between">
        <span className={`timer ${left <= 10 ? 'low' : ''}`}><Icon name="timer" size={18} /> {Math.max(0, left)} s</span>
        {st.combo >= 3 && <span className="combo"><Icon name="flame" size={16} /> ×{st.combo}</span>}
        <span style={{ fontWeight: 900 }}>{st.points} pts</span>
      </div>
      <div className={`game-word ${flash && !flash.ok ? 'shake' : ''}`} style={{ color: flash ? (flash.ok ? 'var(--ok)' : 'var(--bad)') : undefined }}>{word}</div>
      {flash && !flash.ok && <div className="muted" style={{ fontWeight: 800, marginTop: -8, marginBottom: 10 }}>→ {cat}</div>}
      <div className="game-buttons two">
        {options.map((o) => (
          <button key={o} className="btn lg" onClick={() => answer(o)} style={{ textTransform: 'none' }}>{o}</button>
        ))}
      </div>
    </div>
  );
}

// ---------- 4. Buchstabensalat ----------
function Anagramm({ store, onEnd }: GameProps) {
  const [words] = useState(() => shuffle(allCards(store).filter((c) => /^[A-Za-zÄÖÜäöüß]{4,11}$/.test(c.de))).slice(0, 6));
  const [r, setR] = useState(0);
  const [picked, setPicked] = useState<number[]>([]);
  const [score, setScore] = useState(0);
  const [state, setState] = useState<'play' | 'ok' | 'bad'>('play');
  const t0 = useRef(Date.now());
  const w = words[r];
  const letters = useMemo(() => {
    if (!w) return [];
    let l = shuffle(w.de.split(''));
    for (let k = 0; k < 5 && l.join('') === w.de; k++) l = shuffle(w.de.split(''));
    return l;
  }, [w]);
  if (!w) return null;
  const guess = picked.map((i) => letters[i]).join('');
  const next = (ok: boolean) => {
    const s = score + (ok ? 1 : 0);
    setScore(s);
    if (r + 1 >= words.length)
      setTimeout(
        () => onEnd({ score: s / words.length, points: s * 50, passed: s >= 4, detail: t(`${s} mots trouvés sur ${words.length}. Il en faut 4 pour valider.`, `${s} Wörter gefunden von ${words.length}. Du brauchst 4, um zu bestehen.`), ms: Date.now() - t0.current }),
        800,
      );
    else
      setTimeout(() => {
        setR(r + 1);
        setPicked([]);
        setState('play');
      }, 900);
  };
  const add = (i: number) => {
    if (state !== 'play') return;
    const p = [...picked, i];
    setPicked(p);
    if (p.length === letters.length) {
      const ok = p.map((x) => letters[x]).join('').toLowerCase() === w.de.toLowerCase();
      setState(ok ? 'ok' : 'bad');
      ok ? sfx.ok() : sfx.bad();
      next(ok);
    }
  };
  return (
    <div className="game-stage">
      <div className="row between"><span className="muted" style={{ fontWeight: 800 }}>{t('Mot', 'Wort')} {r + 1}/{words.length}</span><span style={{ fontWeight: 900 }}>✓ {score}</span></div>
      <p style={{ fontWeight: 800, marginTop: 14 }}>{w.fr}{w.article ? ` · ${w.article} …` : ''}</p>
      <div className={`game-word ${state === 'bad' ? 'shake' : ''}`} style={{ minHeight: '1.4em', letterSpacing: '0.12em', color: state === 'ok' ? 'var(--ok)' : state === 'bad' ? 'var(--bad)' : undefined }}>
        {state === 'bad' ? w.de : guess || '…'}
      </div>
      <div className="letters">
        {letters.map((l, i) => (
          <button key={i} className="letter" disabled={picked.includes(i) || state !== 'play'} onClick={() => add(i)}>{l}</button>
        ))}
      </div>
      <div className="row" style={{ justifyContent: 'center' }}>
        <button className="btn small" disabled={!picked.length || state !== 'play'} onClick={() => setPicked(picked.slice(0, -1))}>{t('⌫ Effacer', '⌫ Löschen')}</button>
        <button className="btn small ghost" disabled={state !== 'play'} onClick={() => { setState('bad'); sfx.bad(); next(false); }}>{t('Passer', 'Überspringen')}</button>
      </div>
    </div>
  );
}

// ---------- 5. Satzbau-Turbo ----------
function Satzbau({ onEnd }: GameProps) {
  const pool = useMemo(() => shuffle(ALL_GRAMMAR_EXERCISES.map((x) => x.ex).filter((e): e is OrderEx => e.type === 'order')), []);
  const [running, setRunning] = useState(false);
  const [i, setI] = useState(0);
  const [st, setSt] = useState({ ok: 0, total: 0 });
  const t0 = useRef(0);
  const stRef = useRef(st);
  stRef.current = st;
  const left = useCountdown(90, running, () => {
    setRunning(false);
    const s = stRef.current;
    onEnd({ score: s.total ? s.ok / s.total : 0, points: s.ok * 30, passed: s.ok >= 4 && s.ok / Math.max(1, s.total) >= 0.6, detail: t(`${s.ok} phrases justes sur ${s.total}. Il en faut 4 pour valider.`, `${s.ok} richtige Sätze von ${s.total}. Du brauchst 4, um zu bestehen.`), ms: Date.now() - t0.current });
  });
  if (!running && st.total === 0)
    return <Ready text={t('90 secondes : remets les mots dans l’ordre (verbe en 2e position, verbe à la fin dans la subordonnée…). Une bonne phrase = 30 points.', '90 Sekunden: Bring die Wörter in die richtige Reihenfolge (Verb an 2. Stelle, Verb am Ende im Nebensatz …). Ein richtiger Satz = 30 Punkte.')} onStart={() => { t0.current = Date.now(); setRunning(true); }} />;
  if (!running) return null;
  return (
    <div>
      <div className="row between" style={{ marginBottom: 12 }}>
        <span className={`timer ${left <= 10 ? 'low' : ''}`}><Icon name="timer" size={18} /> {Math.max(0, left)} s</span>
        <span style={{ fontWeight: 900 }}>✓ {st.ok}</span>
      </div>
      <ExerciseView
        key={i}
        ex={pool[i % pool.length]}
        autoAdvance
        onDone={(o) => {
          setSt((s) => ({ ok: s.ok + (o.correct ? 1 : 0), total: s.total + 1 }));
          setI((x) => x + 1);
        }}
      />
    </div>
  );
}

export function GamesIndex() {
  const [best, setBest] = useState<Record<string, number>>({});
  useEffect(() => {
    Promise.all(GAMES.map((g) => getKv<{ best: number }>(`game:${g.id}`))).then((r) => setBest(Object.fromEntries(GAMES.map((g, i) => [g.id, r[i]?.best ?? 0]))));
  }, []);
  return (
    <div>
      <div className="page-head">
        <h1>{t('Jeux', 'Spiele')}</h1>
        <p>{t('Pour automatiser en s’amusant. Chaque partie rapporte de l’XP pour le classement.', 'Automatisieren mit Spass. Jedes Spiel bringt XP für die Rangliste.')}</p>
      </div>
      <div className="grid grid-2">
        {GAMES.map((g) => (
          <a key={g.id} className="card game-card" href={`#/jeux/${g.id}`} style={{ borderColor: g.color }}>
            <div className="row between">
              <span className="feature-ic" style={{ color: g.color, background: `color-mix(in srgb, ${g.color} 13%, transparent)` }}><Icon name={g.icon} size={24} /></span>
              {best[g.id] ? <span className="badge gold">{t('record', 'Rekord')} {best[g.id]}</span> : <span className="badge">{t('nouveau', 'neu')}</span>}
            </div>
            <h3 style={{ margin: '8px 0 4px', color: g.color }}>{g.title}</h3>
            <div className="muted" style={{ fontWeight: 700, fontSize: '0.92rem' }}>{g.desc}</div>
          </a>
        ))}
      </div>
    </div>
  );
}

export function GamePage({ id, store }: { id: string; store: Store }) {
  return (
    <div>
      <a className="back" href="#/jeux">{t('← Jeux', '← Spiele')}</a>
      <div className="card" style={{ marginTop: 8 }}>
        <GamePlay id={id} store={store} />
      </div>
    </div>
  );
}
