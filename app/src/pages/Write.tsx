// Atelier d'écriture : réponses rédigées, creative writing, dissertation, commentaire…
// Auto-évaluation avec une grille, puis (si le serveur est configuré) correction par l'IA
// séparant langue, contenu et méthode, avec renvoi aux fiches de cours.
import { useEffect, useMemo, useRef, useState } from 'react';
import { BOOK_BY_ID, TOPIC_BY_ID, WRITING, WRITING_BY_ID, type WritingTask } from '../lib/content';
import {
  aiAvailable,
  correctMini,
  correctWithAi,
  countWords,
  deleteSubmission,
  loadDraft,
  saveDraft,
  saveSubmission,
  submissions,
  type AiCorrection,
  type Submission,
} from '../lib/writing';
import { addXp, onDataChange } from '../lib/db';
import { Rich } from '../components/Rich';
import { Icon } from '../components/Icon';
import { dateFmt } from '../lib/i18n';
import { levelShort, subjectId } from '../lib/subject';
import { wrongLanguage } from '../lib/langdetect';
import type { Finish } from './Lesson';

export const KIND_NAMES: Record<WritingTask['kind'], string> = {
  step: 'Exercices de méthode',
  answer: 'Réponses rédigées',
  creative: 'Écriture créative',
  mystery: 'Enquêtes',
  roleplay: 'Dialogues et role-play',
  essay: 'Essais et débats',
  commentaire: 'Commentaire composé',
  dissertation: 'Dissertation',
};
const KIND_ORDER = Object.keys(KIND_NAMES) as WritingTask['kind'][];

/** Sujet « texte libre » : l'élève colle ou écrit ce qu'il veut faire corriger. */
const FREE: WritingTask = {
  id: 'libre',
  title: 'Texte libre',
  kind: 'answer',
  prompt: 'Écris ou colle ton texte (rédaction, réponse d’examen, extrait de dissertation…). Indique la consigne si tu en as une.',
  criteria: ['La consigne est respectée.', 'Les phrases sont complètes et correctes.', 'Les idées sont organisées en paragraphes.', 'Le vocabulaire est précis et varié.'],
};

export function WritingIndex() {
  const [subs, setSubs] = useState<Submission[]>([]);
  useEffect(() => {
    const load = () => submissions().then(setSubs);
    load();
    return onDataChange(load);
  }, []);
  const groups = KIND_ORDER.map((k) => ({ k, items: WRITING.filter((w) => w.kind === k) })).filter((g) => g.items.length);
  return (
    <div>
      <div className="page-head">
        <h1>Écrire</h1>
        <p>Réponses rédigées, textes créatifs, essais, dissertations et commentaires. Une grille t’aide à t’auto-évaluer ; la correction par IA sépare la langue, le contenu et la méthode.</p>
      </div>
      <a className="callout" href="#/ecrire/libre">
        <span className="callout-ic"><Icon name="feather" size={24} /></span>
        <span style={{ flex: 1 }}>
          <strong>Faire corriger mon propre texte</strong>
          <span className="muted"> Colle une rédaction, une réponse ou un paragraphe de dissertation.</span>
        </span>
        <span className="chev">›</span>
      </a>
      {groups.map((g) => (
        <div className="section" key={g.k}>
          <h2>{KIND_NAMES[g.k]}</h2>
          <div className="group-list">
            {g.items.map((w) => {
              const done = subs.filter((s) => s.task === w.id);
              return (
                <a key={w.id} className="lesson-row" href={`#/ecrire/${w.id}`}>
                  <span className="lesson-ic"><Icon name={done.length ? 'check' : 'feather'} size={20} /></span>
                  <span className="lesson-txt">
                    <span className="lesson-title-row">{w.title}</span>
                    <span className="lesson-sub">
                      {w.book ? `${BOOK_BY_ID.get(w.book)?.title ?? w.book} · ` : ''}
                      {w.minWords ? `${w.minWords} mots min. · ` : ''}
                      {done.length ? `${done.length} version${done.length > 1 ? 's' : ''}` : 'à faire'}
                    </span>
                  </span>
                  {w.level && <span className="badge lvl">{levelShort(w.level)}</span>}
                  <span className="chev">›</span>
                </a>
              );
            })}
          </div>
        </div>
      ))}
      {subs.length > 0 && (
        <div className="section">
          <h2>Mes textes</h2>
          <div className="group-list">
            {subs.slice(0, 30).map((s) => (
              <a key={s.id} className="lesson-row" href={`#/ecrire/texte/${s.id}`}>
                <span className="lesson-ic"><Icon name="test" size={20} /></span>
                <span className="lesson-txt">
                  <span className="lesson-title-row">{s.title}</span>
                  <span className="lesson-sub">{dateFmt(s.ts)} · {s.words} mots{s.self !== undefined ? ` · grille ${Math.round(s.self * 100)} %` : ''}</span>
                </span>
                {s.ai && <span className="badge lvl">{s.ai.engine === 'mini' ? 'Auto' : 'IA'} {s.ai.note}</span>}
                <span className="chev">›</span>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Un texte déjà rendu, avec sa correction. */
export function SubmissionPage({ id }: { id: string }) {
  const [s, setS] = useState<Submission | null | undefined>(undefined);
  useEffect(() => {
    submissions().then((all) => setS(all.find((x) => x.id === id) ?? null));
  }, [id]);
  if (s === undefined) return null;
  if (!s) return <div className="empty">Texte introuvable.</div>;
  return (
    <div>
      <a className="back" href="#/ecrire">← Écrire</a>
      <div className="page-head">
        <h1>{s.title}</h1>
        <p>{dateFmt(s.ts)} · {s.words} mots</p>
      </div>
      <div className="card"><div className="support" style={{ borderLeftColor: 'var(--muted)' }}>{s.text}</div></div>
      {s.ai && <AiFeedback c={s.ai} />}
      <div className="row" style={{ marginTop: 14 }}>
        {s.task && <a className="btn primary" href={`#/ecrire/${s.task}`}>Retravailler ce sujet</a>}
        <button className="btn danger" onClick={async () => { if (confirm('Supprimer ce texte ?')) { await deleteSubmission(s.id); location.hash = '#/ecrire'; } }}>Supprimer</button>
      </div>
    </div>
  );
}

export function WritingPage({ id, onComplete }: { id: string; onComplete?: Finish }) {
  const task = id === 'libre' ? FREE : WRITING_BY_ID.get(id);
  const [text, setText] = useState('');
  const [prompt, setPrompt] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [phase, setPhase] = useState<'write' | 'review'>('write');
  const [checks, setChecks] = useState<boolean[]>([]);
  const [ai, setAi] = useState<AiCorrection | null>(null);
  const [aiOn, setAiOn] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiErr, setAiErr] = useState('');
  const [showModel, setShowModel] = useState(false);
  const [lt, setLt] = useState(() => localStorage.getItem('kleos-lt') === '1');
  const [miniWarn, setMiniWarn] = useState('');
  const subId = useRef(`${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
  const t0 = useRef(Date.now());

  useEffect(() => {
    loadDraft(id).then((d) => {
      setText(d);
      setLoaded(true);
    });
    aiAvailable().then(setAiOn);
  }, [id]);
  useEffect(() => {
    if (!loaded) return;
    const h = setTimeout(() => saveDraft(id, text), 600);
    return () => clearTimeout(h);
  }, [text, loaded, id]);

  const words = countWords(text);
  const effective = useMemo(() => (task && id === 'libre' && prompt.trim() ? { ...task, prompt: prompt.trim() } : task), [task, prompt, id]);
  if (!task || !effective) return <div className="empty">Sujet introuvable.</div>;
  const book = task.book ? BOOK_BY_ID.get(task.book) : undefined;
  const enough = words >= Math.max(15, Math.round((task.minWords ?? 0) * 0.6));
  // un texte écrit dans une autre langue que celle de la section n'est ni corrigé ni validé
  const langErr = wrongLanguage(text, subjectId());

  const persist = async (extra: Partial<Submission>) => {
    await saveSubmission({
      id: subId.current,
      task: id === 'libre' ? undefined : id,
      title: id === 'libre' ? (prompt.trim().slice(0, 60) || 'Texte libre') : task.title,
      kind: task.kind,
      text,
      ts: Date.now(),
      words,
      self: checks.length ? checks.filter(Boolean).length / checks.length : undefined,
      ai: ai ?? undefined,
      ...extra,
    });
  };

  const toReview = async () => {
    setPhase('review');
    setChecks(task.criteria.map(() => false));
    await persist({});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const runAi = async () => {
    setAiBusy(true);
    setAiErr('');
    try {
      const r = await correctWithAi(effective, text);
      setAi(r.correction);
      await persist({ ai: r.correction });
    } catch (e: any) {
      setAiErr(e?.message ?? 'La correction a échoué.');
    } finally {
      setAiBusy(false);
    }
  };

  const runMini = async () => {
    setAiBusy(true);
    setMiniWarn('');
    try {
      const r = await correctMini(effective, text, lt);
      setAi(r.correction);
      if (r.warning) setMiniWarn(r.warning);
      await persist({ ai: r.correction });
    } finally {
      setAiBusy(false);
    }
  };

  const finish = async () => {
    const self = checks.length ? checks.filter(Boolean).length / checks.length : 1;
    // réussi : grille à 80 % ou note de l'IA suffisante (4 sur 6)
    // la note du correcteur automatique est indicative : elle ne suffit pas seule à valider
    const passed = ai && ai.engine !== 'mini' ? ai.note >= 4 || self >= 0.8 : self >= 0.8;
    await persist({ self });
    await saveDraft(id, '');
    await addXp(20, `write:${id}`);
    onComplete?.({ score: ai ? Math.min(1, Math.max(self, (ai.note - 1) / 5)) : self, xp: 20, ms: Date.now() - t0.current, passed, detail: ai ? `${ai.engine === 'mini' ? 'Note indicative' : 'Note de l’IA'} : ${ai.note} / 6 · grille ${Math.round(self * 100)} %` : `Grille d’auto-évaluation : ${Math.round(self * 100)} %` });
    if (!onComplete) location.hash = `#/ecrire/texte/${subId.current}`;
  };

  return (
    <div>
      {!onComplete && <a className="back" href="#/ecrire">← Écrire</a>}
      <div className="page-head">
        <div className="row" style={{ gap: 8, marginBottom: 6 }}>
          <span className="badge">{KIND_NAMES[task.kind]}</span>
          {task.level && <span className="badge lvl">{levelShort(task.level)}</span>}
          {book && <a className="badge" href={`#/lectures/${book.id}`}>{book.title}</a>}
        </div>
        <h1>{task.title}</h1>
      </div>

      <div className="card">
        <Rich text={task.prompt} />
        {id === 'libre' && (
          <input type="text" style={{ width: '100%', marginTop: 10 }} placeholder="Consigne (facultatif) — ex. « Commentez le poème… »" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        )}
        {task.support && <div className="support" style={{ marginTop: 12 }}>{task.support}</div>}
        {task.tips && task.tips.length > 0 && (
          <details style={{ marginTop: 12 }}>
            <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Conseils de méthode</summary>
            <ul>{task.tips.map((x) => <li key={x}><Rich text={x} /></li>)}</ul>
          </details>
        )}
        {task.fiches && task.fiches.length > 0 && (
          <div className="row" style={{ marginTop: 10, gap: 6 }}>
            {task.fiches.filter((f) => TOPIC_BY_ID.has(f)).map((f) => <a key={f} className="chip" href={`#/grammaire/${f}`}>Fiche : {TOPIC_BY_ID.get(f)!.title}</a>)}
          </div>
        )}
      </div>

      <div className="card">
        <textarea
          className="write-area"
          value={text}
          onChange={(e) => setText(e.target.value)}
          readOnly={phase === 'review'}
          placeholder="Écris ici… (ton brouillon est enregistré automatiquement)"
          spellCheck={false}
          aria-label="Ton texte"
        />
        <div className="write-meta">
          <span>{words} mot{words > 1 ? 's' : ''}{task.minWords ? ` / ${task.minWords} conseillés` : ''}</span>
          <span>Brouillon enregistré sur cet appareil</span>
        </div>
        {phase === 'write' ? (
          <button className="btn primary lg" disabled={!enough || !!langErr} onClick={toReview}>
            J’ai terminé
          </button>
        ) : (
          <button className="btn small" onClick={() => setPhase('write')}>Modifier mon texte</button>
        )}
        {langErr && <p className="badge bad" style={{ whiteSpace: 'normal', marginTop: 10 }}>{langErr}</p>}
        {!enough && phase === 'write' && <p className="muted" style={{ fontSize: '0.88rem' }}>Écris encore un peu avant de passer à la correction.</p>}
      </div>

      {phase === 'review' && (
        <>
          <div className="card">
            <h2>1. Relis-toi avec la grille</h2>
            <p className="muted">Coche ce qui est vraiment réussi dans ton texte (sois honnête : c’est pour toi).</p>
            {task.criteria.map((c, i) => (
              <label key={c} className="crit">
                <input type="checkbox" checked={!!checks[i]} onChange={(e) => setChecks(checks.map((x, j) => (j === i ? e.target.checked : x)))} />
                <span><Rich text={c} /></span>
              </label>
            ))}
            {task.model && (
              <div style={{ marginTop: 12 }}>
                <button className="btn small" onClick={() => setShowModel((v) => !v)}>{showModel ? 'Cacher' : 'Voir'} l’exemple</button>
                {showModel && <div className="support" style={{ marginTop: 10 }}>{task.model}</div>}
              </div>
            )}
          </div>

          <div className="card">
            <h2>2. Correction automatique</h2>
            <p className="muted">
              <strong>Correction rapide</strong> (gratuite, sans IA, fonctionne hors ligne) : elle repère les erreurs fréquentes et vérifie la structure
              (paragraphes, connecteurs, problématique, citations, répétitions…). Elle ne comprend pas le sens : sa note est indicative.
            </p>
            <label className="crit" style={{ marginTop: 0 }}>
              <input type="checkbox" checked={lt} onChange={(e) => { setLt(e.target.checked); localStorage.setItem('kleos-lt', e.target.checked ? '1' : '0'); }} />
              <span>Vérifier aussi l’orthographe et la grammaire avec <strong>LanguageTool</strong> (service gratuit en ligne : ton texte lui est envoyé, sans ton nom).</span>
            </label>
            <div className="row" style={{ gap: 8, marginTop: 8 }}>
              <button className={`btn ${aiOn ? '' : 'primary'}`} disabled={aiBusy || !!langErr} onClick={runMini}>
                {ai?.engine === 'mini' ? 'Relancer la correction rapide' : 'Correction rapide'}
              </button>
              {aiOn && (
                <button className="btn primary" disabled={aiBusy || !!langErr} onClick={runAi}>
                  {aiBusy ? 'Correction en cours…' : 'Correction détaillée par l’IA'}
                </button>
              )}
            </div>
            {aiOn && <p className="muted" style={{ fontSize: '0.88rem', marginTop: 8 }}>La correction par l’IA (Claude, d’Anthropic) comprend le sens de ton texte : elle juge aussi les idées et propose une version corrigée.</p>}
            {miniWarn && <p className="badge warn" style={{ whiteSpace: 'normal', marginTop: 10 }}>{miniWarn}</p>}
            {aiErr && <p className="badge bad" style={{ whiteSpace: 'normal', marginTop: 10 }}>{aiErr}</p>}
          </div>
          {ai && <AiFeedback c={ai} />}

          <div className="ex-actions">
            <button className="btn primary lg" disabled={!!langErr} onClick={finish}>{onComplete ? 'Terminer la leçon' : 'Enregistrer'}</button>
          </div>
        </>
      )}
    </div>
  );
}

function FicheLink({ id }: { id: string }) {
  const t = id ? TOPIC_BY_ID.get(id) : undefined;
  return t ? <a className="chip" href={`#/grammaire/${t.id}`} style={{ marginTop: 4 }}>Fiche : {t.title}</a> : null;
}

export function AiFeedback({ c }: { c: AiCorrection }) {
  const [showFixed, setShowFixed] = useState(false);
  return (
    <div className="stack">
      <div className="card">
        <div className="row between">
          <h2 style={{ margin: 0 }}>{c.engine === 'mini' ? 'Bilan automatique' : 'Bilan'}</h2>
          <span className="grade" title={c.engine === 'mini' ? 'Note indicative' : undefined}>{c.engine === 'mini' ? '≈ ' : ''}{c.note}<small className="muted" style={{ fontSize: '1rem' }}> / 6</small></span>
        </div>
        <p><Rich text={c.bilan} /></p>
        {c.points_forts.length > 0 && (
          <>
            <strong>Points forts</strong>
            <ul>{c.points_forts.map((p) => <li key={p}>{p}</li>)}</ul>
          </>
        )}
      </div>
      <div className="grid grid-3">
        <div className="card ai-col">
          <h3><Icon name="type" size={18} /> Langue ({c.langue.length})</h3>
          {c.langue.length === 0 && <p className="muted">Aucune erreur de langue relevée.</p>}
          {c.langue.map((l, i) => (
            <div key={i} className="ai-item">
              <div><del>{l.extrait}</del> → <ins>{l.correction}</ins></div>
              <div className="muted" style={{ fontSize: '0.92rem' }}>{l.explication}</div>
              <FicheLink id={l.fiche} />
            </div>
          ))}
        </div>
        <div className="card ai-col">
          <h3><Icon name="idea" size={18} /> Contenu</h3>
          {c.contenu.map((p, i) => (
            <div key={i} className="ai-item">
              <strong>{p.point}</strong>
              <div className="muted" style={{ fontSize: '0.92rem' }}>{p.conseil}</div>
              <FicheLink id={p.fiche} />
            </div>
          ))}
        </div>
        <div className="card ai-col">
          <h3><Icon name="blocks" size={18} /> Méthode</h3>
          {c.methode.map((p, i) => (
            <div key={i} className="ai-item">
              <strong>{p.point}</strong>
              <div className="muted" style={{ fontSize: '0.92rem' }}>{p.conseil}</div>
              <FicheLink id={p.fiche} />
            </div>
          ))}
        </div>
      </div>
      {c.version_corrigee && (
        <div className="card">
          <button className="btn small" onClick={() => setShowFixed((v) => !v)}>{showFixed ? 'Cacher' : 'Voir'} mon texte corrigé ({c.engine === 'mini' ? 'corrections sûres seulement' : 'langue seulement'})</button>
          {showFixed && <div className="support" style={{ marginTop: 10 }}>{c.version_corrigee}</div>}
        </div>
      )}
    </div>
  );
}
