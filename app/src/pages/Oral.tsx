import { useEffect, useRef, useState } from 'react';
import { PRONUNCIATION, SCENARIOS } from '../lib/content';
import {
  analyzeAnswer,
  compareSpeech,
  germanVoice,
  listen,
  recognitionAvailable,
  record,
  recordingAvailable,
  speak,
  ttsAvailable,
  type Listening,
  type Recording,
} from '../lib/speech';
import { addXp, getKv, setKv } from '../lib/db';
import { sfx } from '../lib/sfx';
import { XP } from '../lib/xp';
import { RuleSheet } from '../components/Rich';
import type { Finish } from './Lesson';

function SupportNotice() {
  const [voice, setVoice] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setVoice(germanVoice()?.name ?? null), 400);
    return () => clearTimeout(t);
  }, []);
  const rec = recognitionAvailable();
  return (
    <div className="card raised" style={{ fontSize: '0.92rem' }}>
      <div className="row" style={{ gap: 18 }}>
        <span>{ttsAvailable() ? '✅' : '⚠️'} Voix allemande {voice ? `: ${voice}` : ttsAvailable() ? '(chargement…)' : 'indisponible'}</span>
        <span>{rec ? '✅' : '⚠️'} Reconnaissance vocale {rec ? 'disponible' : 'indisponible'}</span>
      </div>
      {!rec && (
        <p className="muted" style={{ margin: '8px 0 0' }}>
          La reconnaissance vocale fonctionne dans Chrome, Edge et Safari (pas dans Firefox). Sans elle, tu peux t’enregistrer, te réécouter et t’évaluer toi-même, ou taper tes réponses.
        </p>
      )}
    </div>
  );
}

export function OralIndex() {
  const [scores, setScores] = useState<Record<string, number>>({});
  useEffect(() => {
    const ids = [...PRONUNCIATION.map((p) => p.id), ...SCENARIOS.map((s) => s.id)];
    Promise.all(ids.map((i) => getKv<number>(`oral:${i}`))).then((r) => setScores(Object.fromEntries(ids.map((i, k) => [i, r[k] ?? -1]))));
  }, []);
  return (
    <div>
      <div className="page-head">
        <h1>Oral</h1>
        <p>Améliore ton accent : écoute le modèle, répète, et l’app te dit quels mots elle a compris. Puis discute à voix haute.</p>
      </div>
      <SupportNotice />
      <div className="section">
        <h2>🎙 Prononciation</h2>
        <div className="grid grid-2">
          {PRONUNCIATION.map((p) => (
            <a key={p.id} className="card" href={`#/oral/p/${p.id}`}>
              <div className="row between">
                <strong>{p.title}</strong>
                <span className="badge lvl">{p.level}</span>
              </div>
              <div className="muted" style={{ fontSize: '0.88rem', fontWeight: 700 }}>
                {p.items.length} phrases{scores[p.id] >= 0 ? ` · meilleur ${Math.round(scores[p.id] * 100)} %` : ''}
              </div>
            </a>
          ))}
        </div>
      </div>
      <div className="section">
        <h2>💬 Discussions</h2>
        <div className="grid grid-2">
          {SCENARIOS.map((s) => (
            <a key={s.id} className="card" href={`#/oral/d/${s.id}`}>
              <div className="row between">
                <strong>{s.title}</strong>
                <span className="badge lvl">{s.level}</span>
              </div>
              <div className="muted" style={{ fontSize: '0.88rem', fontWeight: 700 }}>
                {s.questions.length} questions{scores[s.id] >= 0 ? ` · meilleur ${Math.round(scores[s.id] * 100)} %` : ''}
              </div>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

function Speakers({ text }: { text: string }) {
  if (!ttsAvailable()) return null;
  return (
    <div className="row" style={{ gap: 8 }}>
      <button className="speaker" title="Écouter" aria-label="Écouter le modèle" onClick={() => speak(text)}>🔊</button>
      <button className="speaker slow" title="Écouter lentement" aria-label="Écouter lentement" onClick={() => speak(text, 0.6)}>🐢</button>
    </div>
  );
}

/** Micro : reconnaissance vocale + enregistrement (pour se réécouter). */
function useMic() {
  const [on, setOn] = useState(false);
  const [interim, setInterim] = useState('');
  const [audio, setAudio] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lis = useRef<Listening | null>(null);
  const rec = useRef<Recording | null>(null);
  const start = async (onResult: (t: string) => void) => {
    setError(null);
    setInterim('');
    setAudio(null);
    window.speechSynthesis?.cancel();
    if (recordingAvailable()) {
      try {
        rec.current = await record();
      } catch {
        rec.current = null;
        if (!recognitionAvailable()) {
          setError('Accès au micro refusé. Autorise le micro pour ce site.');
          return;
        }
      }
    }
    setOn(true);
    if (recognitionAvailable()) {
      lis.current = listen(setInterim);
      lis.current.result
        .then((t) => onResult(t))
        .catch((e) => setError(e.message))
        .finally(async () => {
          setOn(false);
          if (rec.current) setAudio(await rec.current.stop());
          rec.current = null;
        });
    }
  };
  const stop = async () => {
    if (lis.current) lis.current.stop();
    else {
      setOn(false);
      if (rec.current) setAudio(await rec.current.stop());
      rec.current = null;
    }
  };
  useEffect(() => () => lis.current?.stop(), []);
  return { on, interim, audio, error, start, stop };
}

export function PronLesson({ id, onComplete }: { id: string; onComplete?: Finish }) {
  const p = PRONUNCIATION.find((x) => x.id === id);
  const [step, setStep] = useState(-1); // -1 = explication
  const [scores, setScores] = useState<number[]>([]);
  const [res, setRes] = useState<ReturnType<typeof compareSpeech> | null>(null);
  const [said, setSaid] = useState('');
  const mic = useMic();
  const t0 = useRef(Date.now());
  if (!p) return <div className="empty">Leçon introuvable.</div>;
  const item = p.items[step];

  const finish = async (all: number[]) => {
    const avg = all.reduce((a, b) => a + b, 0) / all.length;
    const xp = all.length * XP.speakItem;
    await addXp(xp, `speak:${id}`);
    const prev = (await getKv<number>(`oral:${id}`)) ?? 0;
    if (avg > prev) await setKv(`oral:${id}`, avg);
    if (onComplete) onComplete({ score: avg, xp, ms: Date.now() - t0.current, passed: avg >= 0.5, detail: 'Il faut 50 % de mots reconnus en moyenne pour valider.' });
    else setStep(p.items.length);
  };
  const next = (score: number) => {
    const all = [...scores, score];
    setScores(all);
    setRes(null);
    setSaid('');
    if (step + 1 >= p.items.length) finish(all);
    else setStep(step + 1);
  };

  if (step === -1)
    return (
      <div>
        <h1 className="lesson-title">🎙 {p.title}</h1>
        <RuleSheet blocks={p.blocks} />
        <SupportNotice />
        <div className="check-actions ex-actions">
          <button className="btn primary lg" onClick={() => setStep(0)}>Commencer</button>
        </div>
      </div>
    );
  if (step >= p.items.length) {
    const avg = scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length);
    return (
      <div className="result">
        <div className="big">🎙</div>
        <h1>{Math.round(avg * 100)} % de mots reconnus</h1>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn lg" onClick={() => { setScores([]); setStep(0); }}>Recommencer</button>
          <a className="btn primary lg" href="#/oral">Retour à l’oral</a>
        </div>
      </div>
    );
  }

  const canRecognize = recognitionAvailable();
  return (
    <div>
      <div className="row between">
        <span className="muted" style={{ fontWeight: 800 }}>{p.title} · {step + 1}/{p.items.length}</span>
      </div>
      <div className="card raised" style={{ marginTop: 10, textAlign: 'center' }}>
        <div className="say" style={{ margin: '8px 0' }}>
          {res
            ? res.words.map((w, k) => <span key={k} className={`w ${w.ok ? 'ok' : 'miss'}`}>{w.w} </span>)
            : item.de}
        </div>
        {item.tip && <div className="muted" style={{ fontWeight: 700 }}>💡 {item.tip}</div>}
        <div className="row" style={{ justifyContent: 'center', marginTop: 16, gap: 18 }}>
          <Speakers text={item.de} />
          <button
            className={`mic ${mic.on ? 'on' : ''}`}
            aria-label={mic.on ? 'Arrêter' : 'Parler'}
            onClick={() =>
              mic.on
                ? mic.stop()
                : mic.start((t) => {
                    setSaid(t);
                    const r = compareSpeech(item.de, t);
                    setRes(r);
                    r.score >= 0.8 ? sfx.ok() : sfx.bad();
                  })
            }
          >
            {mic.on ? '■' : '🎤'}
          </button>
        </div>
        <div className="transcript" style={{ marginTop: 12 }}>
          {mic.on ? mic.interim || 'Je t’écoute… parle puis touche ■' : said ? `J’ai compris : « ${said} »` : canRecognize ? 'Touche le micro et lis la phrase.' : 'Enregistre-toi puis compare avec le modèle.'}
        </div>
        {mic.error && <div className="error-box" style={{ marginTop: 10 }}>{mic.error}</div>}
        {mic.audio && (
          <div style={{ marginTop: 12 }}>
            <div className="muted" style={{ fontWeight: 800, fontSize: '0.85rem' }}>Ta voix :</div>
            <audio src={mic.audio} controls style={{ width: '100%', maxWidth: 360 }} />
          </div>
        )}
      </div>
      {res && (
        <div className={`sheet ${res.score >= 0.8 ? 'ok' : res.score >= 0.5 ? 'case' : 'bad'}`}>
          <div className="verdict">{res.score >= 0.8 ? '✓ Très bien prononcé !' : res.score >= 0.5 ? 'Pas mal ! Réessaie les mots en rouge.' : 'Écoute le modèle lentement, puis réessaie.'}</div>
          <div className="expected">{Math.round(res.score * 100)} % des mots reconnus</div>
          <div className="ex-actions">
            <button className="btn primary lg" onClick={() => next(res.score)}>Continuer</button>
            <button className="btn" onClick={() => { setRes(null); setSaid(''); }}>Réessayer</button>
          </div>
        </div>
      )}
      {!res && !canRecognize && mic.audio && (
        <div className="sheet case">
          <div className="verdict">Compare ta voix avec le modèle 🔊</div>
          <div className="ex-actions">
            <button className="btn primary" onClick={() => next(1)}>Bien prononcé</button>
            <button className="btn" onClick={() => next(0.5)}>À retravailler</button>
          </div>
        </div>
      )}
      {!res && (
        <div className="row" style={{ justifyContent: 'center', marginTop: 14 }}>
          <button className="btn ghost small" onClick={() => next(0)}>Passer cette phrase</button>
        </div>
      )}
    </div>
  );
}

export function DiscussLesson({ id, onComplete }: { id: string; onComplete?: Finish }) {
  const s = SCENARIOS.find((x) => x.id === id);
  const [qi, setQi] = useState(-1);
  const [text, setText] = useState('');
  const [typed, setTyped] = useState(false);
  const [showFr, setShowFr] = useState(false);
  const [analysis, setAnalysis] = useState<ReturnType<typeof analyzeAnswer> | null>(null);
  const [scores, setScores] = useState<number[]>([]);
  const mic = useMic();
  const t0 = useRef(Date.now());
  useEffect(() => {
    if (s && qi >= 0 && qi < s.questions.length) speak(s.questions[qi].q);
  }, [qi, s]);
  if (!s) return <div className="empty">Discussion introuvable.</div>;

  if (qi === -1)
    return (
      <div>
        <h1 className="lesson-title">💬 {s.title}</h1>
        <p style={{ fontWeight: 700 }}>{s.intro}</p>
        <p className="muted">
          L’app pose chaque question à voix haute. Réponds au micro (ou tape ta réponse). Elle vérifie la longueur, les connecteurs et le vocabulaire attendus, puis te propose une réponse modèle à écouter.
        </p>
        <SupportNotice />
        <div className="check-actions ex-actions">
          <button className="btn primary lg" onClick={() => setQi(0)}>Commencer</button>
        </div>
      </div>
    );

  if (qi >= s.questions.length) {
    const avg = scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length);
    return (
      <div className="result">
        <div className="big">💬</div>
        <h1>Discussion terminée · {Math.round(avg * 100)} %</h1>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn lg" onClick={() => { setScores([]); setQi(0); }}>Recommencer</button>
          <a className="btn primary lg" href="#/oral">Retour à l’oral</a>
        </div>
      </div>
    );
  }

  const q = s.questions[qi];
  const check = (t: string) => {
    setText(t);
    const a = analyzeAnswer(t, q);
    setAnalysis(a);
    a.score >= 0.75 ? sfx.ok() : sfx.bad();
  };
  const next = async () => {
    const all = [...scores, analysis?.score ?? 0];
    setScores(all);
    setAnalysis(null);
    setText('');
    setTyped(false);
    setShowFr(false);
    if (qi + 1 >= s.questions.length) {
      const avg = all.reduce((a, b) => a + b, 0) / all.length;
      const xp = all.filter((x) => x > 0).length * XP.discussAnswer;
      await addXp(xp, `discuss:${id}`);
      const prev = (await getKv<number>(`oral:${id}`)) ?? 0;
      if (avg > prev) await setKv(`oral:${id}`, avg);
      if (onComplete) onComplete({ score: avg, xp, ms: Date.now() - t0.current, passed: avg >= 0.5, detail: 'Réponds à chaque question avec assez de mots et les connecteurs demandés.' });
      else setQi(qi + 1);
    } else setQi(qi + 1);
  };

  return (
    <div>
      <span className="muted" style={{ fontWeight: 800 }}>{s.title} · question {qi + 1}/{s.questions.length}</span>
      <div className="card raised" style={{ marginTop: 10 }}>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <Speakers text={q.q} />
          <div style={{ flex: 1, minWidth: 200 }}>
            <div className="say" style={{ fontSize: '1.25rem' }}>{q.q}</div>
            {showFr ? <div className="muted" style={{ fontWeight: 700 }}>{q.fr}</div> : <button className="btn ghost small" onClick={() => setShowFr(true)}>Traduction</button>}
          </div>
        </div>
        <div className="muted" style={{ fontWeight: 700, fontSize: '0.88rem', marginTop: 10 }}>
          Au moins {q.minWords} mots{q.connectors?.length ? ` · utilise : ${q.connectors.join(', ')}` : ''}
        </div>
      </div>

      {!analysis && (
        <div style={{ textAlign: 'center', marginTop: 18 }}>
          {!typed ? (
            <>
              <button className={`mic ${mic.on ? 'on' : ''}`} onClick={() => (mic.on ? mic.stop() : mic.start(check))} aria-label={mic.on ? 'Arrêter' : 'Répondre au micro'}>
                {mic.on ? '■' : '🎤'}
              </button>
              <div className="transcript" style={{ marginTop: 12 }}>{mic.on ? mic.interim || 'Je t’écoute… touche ■ quand tu as fini.' : 'Touche le micro pour répondre.'}</div>
              {mic.error && <div className="error-box" style={{ marginTop: 10 }}>{mic.error}</div>}
              {!recognitionAvailable() && mic.audio && <audio src={mic.audio} controls style={{ marginTop: 10 }} />}
              <button className="btn ghost small" style={{ marginTop: 10 }} onClick={() => setTyped(true)}>⌨ Taper ma réponse</button>
            </>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); check(text); }} style={{ textAlign: 'left' }}>
              <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Schreib deine Antwort auf Deutsch…" autoFocus />
              <div className="ex-actions"><button className="btn primary" type="submit" disabled={!text.trim()}>Vérifier</button></div>
            </form>
          )}
        </div>
      )}

      {analysis && (
        <div className={`sheet ${analysis.score >= 0.75 ? 'ok' : analysis.score >= 0.45 ? 'case' : 'bad'}`}>
          <div className="verdict">{analysis.score >= 0.75 ? '✓ Bonne réponse !' : analysis.score >= 0.45 ? 'Bien, mais développe un peu plus.' : 'Réponse trop courte ou incomplète.'}</div>
          <div className="why" style={{ fontStyle: 'italic' }}>« {text || '—'} »</div>
          <ul style={{ margin: '8px 0', paddingLeft: '1.2em', color: 'var(--text)' }}>
            <li>{analysis.lengthOk ? '✓' : '✗'} {analysis.count} mots (minimum {q.minWords})</li>
            {q.connectors?.length ? <li>{analysis.usedConnectors.length ? '✓' : '✗'} Connecteurs : {analysis.usedConnectors.join(', ') || `aucun de la liste (${q.connectors.join(', ')})`}</li> : null}
            {q.keywords?.length ? <li>{analysis.usedKeywords.length === q.keywords.length ? '✓' : '•'} Mots-clés : {analysis.usedKeywords.length}/{q.keywords.length} ({q.keywords.join(', ')})</li> : null}
          </ul>
          <div style={{ color: 'var(--text)' }}>
            <small style={{ fontWeight: 800 }}>Réponse modèle :</small>
            <div className="row" style={{ alignItems: 'flex-start', marginTop: 4 }}>
              <Speakers text={q.model} />
              <div className="expected" style={{ flex: 1, minWidth: 200 }}>{q.model}</div>
            </div>
          </div>
          <div className="ex-actions">
            <button className="btn primary lg" onClick={next}>Continuer</button>
            <button className="btn" onClick={() => { setAnalysis(null); setText(''); }}>Réessayer</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function OralPage({ kind, id }: { kind: 'p' | 'd'; id: string }) {
  return (
    <div>
      <a className="back" href="#/oral">← Oral</a>
      <div style={{ marginTop: 8 }}>{kind === 'p' ? <PronLesson id={id} /> : <DiscussLesson id={id} />}</div>
    </div>
  );
}
