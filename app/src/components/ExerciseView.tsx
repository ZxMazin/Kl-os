import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { sfx } from '../lib/sfx';
import type { Exercise } from '../lib/types';
import { checkAnswer, shuffle, type CheckResult, type UserAnswer, type Verdict } from '../lib/check';
import { Rich } from './Rich';
import { t } from '../lib/i18n';
import { Icon } from './Icon';
import { subjectId } from '../lib/subject';

const DEFAULT_TASK: Record<Exercise['type'], string> = {
  gap: t('Complète.', 'Ergänze.'),
  mcq: t('Choisis la bonne réponse.', 'Wähle die richtige Antwort.'),
  transform: t('Transforme la phrase.', 'Forme den Satz um.'),
  order: t('Remets les mots dans l’ordre.', 'Bring die Wörter in die richtige Reihenfolge.'),
  error: t('Trouve l’erreur et réécris la phrase corrigée.', 'Finde den Fehler und schreib den korrigierten Satz.'),
  classify: t('Classe chaque élément.', 'Ordne jedes Element zu.'),
};

export interface Outcome {
  correct: boolean;
  given: string;
  /** l'élève a validé lui-même une formulation différente */
  selfValidated?: boolean;
}

interface Props {
  ex: Exercise;
  /** Appelé quand l'élève passe à la suite, avec le verdict définitif. */
  onDone: (o: Outcome) => void;
  /** Lien vers la fiche de règle (affiché dans la correction). */
  ruleHref?: string;
  /** Mode drill : passe automatiquement à la suite si c'est juste. */
  autoAdvance?: boolean;
  /** Test de niveau : pas de correction ni de son, on passe directement à la suite. */
  silent?: boolean;
}

export function ExerciseView({ ex, onDone, ruleHref, autoAdvance, silent }: Props) {
  const [res, setRes] = useState<CheckResult | null>(null);
  const [selfOk, setSelfOk] = useState(false);
  const doneRef = useRef(false);

  useEffect(() => {
    setRes(null);
    setSelfOk(false);
    doneRef.current = false;
  }, [ex]);

  const finish = (override?: boolean) => {
    if (!res || doneRef.current) return;
    doneRef.current = true;
    const correct = override ?? (res.verdict === 'ok' || selfOk);
    onDone({ correct, given: res.given, selfValidated: override ?? selfOk });
  };

  const submit = (ans: UserAnswer) => {
    if (res) return;
    const r = checkAnswer(ex, ans);
    if (silent) {
      doneRef.current = true;
      onDone({ correct: r.verdict === 'ok', given: r.given });
      return;
    }
    setRes(r);
    if (r.verdict === 'ok') sfx.ok();
    else sfx.bad();
    if (autoAdvance && r.verdict === 'ok') {
      setTimeout(() => {
        if (doneRef.current) return;
        doneRef.current = true;
        onDone({ correct: true, given: r.given });
      }, 450);
    }
  };

  // Entrée = continuer, une fois la réponse corrigée
  useEffect(() => {
    if (!res) return;
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !(e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        finish();
      }
    };
    const t = setTimeout(() => window.addEventListener('keydown', on), 50);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', on);
    };
  });

  return (
    <div>
      <div className="ex-task">{ex.task ?? DEFAULT_TASK[ex.type]}</div>
      <Body ex={ex} res={res} onSubmit={submit} />
      {res && (
        <Feedback ex={ex} res={res} selfOk={selfOk} ruleHref={ruleHref}>
          {!(autoAdvance && res.verdict === 'ok') && (
            <div className="ex-actions">
              <button className="btn primary lg" autoFocus onClick={() => finish()}>
                {t('Continuer', 'Weiter')}
              </button>
              {res.verdict !== 'ok' && ex.type === 'transform' && !selfOk && (
                <button className="btn" onClick={() => setSelfOk(true)} title={t('Ta formulation est différente mais correcte', 'Deine Formulierung ist anders, aber richtig')}>
                  {t('Ma réponse est juste aussi', 'Meine Antwort ist auch richtig')}
                </button>
              )}
            </div>
          )}
        </Feedback>
      )}
    </div>
  );
}

function Feedback({ ex, res, selfOk, ruleHref, children }: { ex: Exercise; res: CheckResult; selfOk: boolean; ruleHref?: string; children?: ReactNode }) {
  const v: Verdict = selfOk ? 'ok' : res.verdict;
  const title =
    v === 'ok'
      ? selfOk
        ? t('Validé par toi — compare avec la réponse modèle.', 'Von dir bestätigt — vergleiche mit der Musterlösung.')
        : PRAISE[Math.floor(Math.random() * PRAISE.length)]
      : v === 'case'
        ? t('Presque ! Attention aux majuscules.', 'Fast! Achte auf die Gross- und Kleinschreibung.')
        : t('Pas tout à fait…', 'Nicht ganz …');
  return (
    <div className={`sheet ${v === 'ok' ? 'ok' : v === 'case' ? 'case' : 'bad'}`} role="status">
      <div className="verdict"><Icon name={v === 'ok' ? 'check' : 'x'} size={20} stroke={2.5} /> {title}</div>
      {(v !== 'ok' || selfOk) && (
        <div>
          <small style={{ color: 'inherit', fontWeight: 800 }}>{t('Réponse attendue :', 'Richtige Antwort:')}</small>
          <div className="expected">{res.expected}</div>
          {ex.type === 'transform' && ex.a.length > 1 && (
            <small>{t('Autres formulations acceptées :', 'Weitere akzeptierte Formulierungen:')} {ex.a.slice(1).join(' / ')}</small>
          )}
        </div>
      )}
      {ex.why && (
        <p className="why">
          <Rich text={ex.why} />
        </p>
      )}
      {ruleHref && v !== 'ok' && (
        <a href={ruleHref} target="_blank" rel="noreferrer">
          {t('Revoir la fiche de règle', 'Regel nochmal ansehen')} →
        </a>
      )}
      {children}
    </div>
  );
}

// félicitations dans la langue travaillée
const PRAISE = {
  de: ['Richtig!', 'Super!', 'Genau!', 'Sehr gut!', 'Perfekt!', 'Toll!', 'Klasse!'],
  en: ['Correct!', 'Great!', 'Exactly!', 'Well done!', 'Perfect!', 'Spot on!', 'Nice!'],
  fr: ['Juste !', 'Bravo !', 'Exactement !', 'Très bien !', 'Parfait !', 'Excellent !', 'Bien vu !'],
}[subjectId()];

function Body({ ex, res, onSubmit }: { ex: Exercise; res: CheckResult | null; onSubmit: (a: UserAnswer) => void }) {
  switch (ex.type) {
    case 'gap':
      return <GapBody ex={ex} res={res} onSubmit={onSubmit} />;
    case 'mcq':
      return <McqBody ex={ex} res={res} onSubmit={onSubmit} />;
    case 'transform':
    case 'error':
      return <TextBody ex={ex} res={res} onSubmit={onSubmit} />;
    case 'order':
      return <OrderBody ex={ex} res={res} onSubmit={onSubmit} />;
    case 'classify':
      return <ClassifyBody ex={ex} res={res} onSubmit={onSubmit} />;
  }
}

type BodyProps<T> = { ex: T; res: CheckResult | null; onSubmit: (a: UserAnswer) => void };

function GapBody({ ex, res, onSubmit }: BodyProps<Extract<Exercise, { type: 'gap' }>>) {
  const parts = ex.q.split('___');
  const [vals, setVals] = useState<string[]>(() => ex.a.map(() => ''));
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => {
    refs.current[0]?.focus();
  }, []);
  const submit = () => onSubmit({ kind: 'gaps', values: vals });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="ex-q">
        {parts.map((p, i) => (
          <span key={i}>
            {p}
            {i < parts.length - 1 && (
              <input
                ref={(el) => (refs.current[i] = el)}
                type="text"
                className={`gap-input ${res?.parts ? (res.parts[i] === 'ok' ? 'ok' : res.parts[i] === 'case' ? 'case' : 'bad') : ''}`}
                style={{ width: `${Math.max(5.5, (ex.a[i]?.[0]?.length ?? 6) * 0.62 + 2)}em` }}
                value={vals[i]}
                disabled={!!res}
                autoCapitalize="off"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                aria-label={`${t('trou', 'Lücke')} ${i + 1}`}
                onChange={(e) => setVals((v) => v.map((x, j) => (j === i ? e.target.value : x)))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && i < parts.length - 2 && !vals[i + 1]) {
                    e.preventDefault();
                    refs.current[i + 1]?.focus();
                  }
                }}
              />
            )}
          </span>
        ))}
      </div>
      {!res && (
        <div className="ex-actions check-actions">
          <button className="btn primary" type="submit">{t('Vérifier', 'Prüfen')}</button>
        </div>
      )}
    </form>
  );
}

function McqBody({ ex, res, onSubmit }: BodyProps<Extract<Exercise, { type: 'mcq' }>>) {
  const [chosen, setChosen] = useState<number | null>(null);
  // ordre d'affichage mélangé à chaque question : sinon la bonne réponse est souvent à la même place
  const order = useMemo(() => shuffle(ex.options.map((_, i) => i)), [ex]);
  useEffect(() => {
    if (res) return;
    const on = (e: KeyboardEvent) => {
      const n = Number(e.key) - 1;
      if (n >= 0 && n < order.length) {
        setChosen(order[n]);
        onSubmit({ kind: 'choice', index: order[n] });
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [res, ex, onSubmit, order]);
  return (
    <div>
      <div className="ex-q"><Rich text={ex.q} /></div>
      <div className="options">
        {order.map((i, pos) => {
          const o = ex.options[i];
          let cls = 'btn option';
          if (res) {
            if (i === ex.a) cls += ' ok';
            else if (i === chosen) cls += ' bad';
          }
          return (
            <button
              key={i}
              className={cls}
              disabled={!!res && i !== ex.a && i !== chosen}
              onClick={() => {
                if (res) return;
                setChosen(i);
                onSubmit({ kind: 'choice', index: i });
              }}
            >
              <span className="key">{pos + 1}</span> {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TextBody({ ex, res, onSubmit }: BodyProps<Extract<Exercise, { type: 'transform' | 'error' }>>) {
  const [v, setV] = useState(ex.type === 'error' ? ex.q : '');
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ kind: 'text', value: v });
      }}
    >
      {ex.type === 'transform' && <div className="ex-q" style={{ marginBottom: 8 }}>{ex.q}</div>}
      <textarea
        ref={ref}
        value={v}
        disabled={!!res}
        rows={2}
        autoCapitalize="sentences"
        autoCorrect="off"
        spellCheck={false}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (!res) onSubmit({ kind: 'text', value: v });
          }
        }}
      />
      {!res && (
        <div className="ex-actions check-actions">
          <button className="btn primary" type="submit">{t('Vérifier', 'Prüfen')}</button>
          {ex.type === 'error' && (
            <button type="button" className="btn ghost" onClick={() => setV(ex.q)}>{t('Rétablir la phrase', 'Satz zurücksetzen')}</button>
          )}
        </div>
      )}
    </form>
  );
}

function OrderBody({ ex, res, onSubmit }: BodyProps<Extract<Exercise, { type: 'order' }>>) {
  // on mélange jusqu'à obtenir un ordre différent de la solution
  const initial = useMemo(() => {
    const idx = ex.words.map((_, i) => i);
    for (let k = 0; k < 10; k++) {
      const s = shuffle(idx);
      if (s.some((v, i) => v !== i)) return s;
    }
    return idx.reverse();
  }, [ex]);
  const [picked, setPicked] = useState<number[]>([]);
  const pool = initial.filter((i) => !picked.includes(i));
  return (
    <div>
      <div className="tokens target" aria-label={t('ta phrase', 'dein Satz')}>
        {picked.length === 0 && <span className="muted">{t('Touche les mots dans le bon ordre…', 'Tippe die Wörter in der richtigen Reihenfolge an …')}</span>}
        {picked.map((i) => (
          <button key={i} className="token" disabled={!!res} onClick={() => setPicked((p) => p.filter((x) => x !== i))}>
            {ex.words[i]}
          </button>
        ))}
        {picked.length > 0 && <span className="muted">{ex.end ?? '.'}</span>}
      </div>
      <div className="tokens" aria-label={t('mots disponibles', 'verfügbare Wörter')}>
        {pool.map((i) => (
          <button key={i} className="token" disabled={!!res} onClick={() => setPicked((p) => [...p, i])}>
            {ex.words[i]}
          </button>
        ))}
      </div>
      {!res && (
        <div className="ex-actions check-actions">
          <button
            className="btn primary"
            disabled={pool.length > 0}
            onClick={() => onSubmit({ kind: 'order', tokens: picked.map((i) => ex.words[i]) })}
          >
            {t('Vérifier', 'Prüfen')}
          </button>
          <button className="btn ghost" onClick={() => setPicked([])} disabled={!picked.length}>
            {t('Recommencer', 'Neu beginnen')}
          </button>
        </div>
      )}
    </div>
  );
}

function ClassifyBody({ ex, res, onSubmit }: BodyProps<Extract<Exercise, { type: 'classify' }>>) {
  const items = useMemo(() => shuffle(ex.items.map((it, i) => ({ it, i }))), [ex]);
  const [picks, setPicks] = useState<(string | undefined)[]>(() => ex.items.map(() => undefined));
  const all = picks.every(Boolean);
  return (
    <div>
      {ex.q && <div className="ex-q" style={{ lineHeight: 1.5, marginBottom: 8 }}><Rich text={ex.q} /></div>}
      <div>
        {items.map(({ it, i }) => (
          <div className="classify-row" key={i}>
            <div className="item">{it[0]}</div>
            <div className="chips">
              {ex.cats.map((c) => {
                let cls = 'chip';
                if (res) {
                  if (c === it[1]) cls += ' ok';
                  else if (picks[i] === c) cls += ' bad';
                } else if (picks[i] === c) cls += ' on';
                return (
                  <button
                    key={c}
                    className={cls}
                    disabled={!!res}
                    onClick={() => setPicks((p) => p.map((x, j) => (j === i ? c : x)))}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {!res && (
        <div className="ex-actions check-actions">
          <button className="btn primary" disabled={!all} onClick={() => onSubmit({ kind: 'classify', picks: picks as string[] })}>
            {t('Vérifier', 'Prüfen')}
          </button>
        </div>
      )}
    </div>
  );
}
