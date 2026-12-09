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
import { dateFmt, tEn } from '../lib/i18n';
import { levelShort, subjectId } from '../lib/subject';
import { wrongLanguage } from '../lib/langdetect';
import type { Finish } from './Lesson';

export const KIND_NAMES: Record<WritingTask['kind'], string> = {
  step: tEn('Exercices de méthode', 'Method exercises'),
  answer: tEn('Réponses rédigées', 'Written answers'),
  creative: tEn('Écriture créative', 'Creative writing'),
  mystery: tEn('Enquêtes', 'Mysteries'),
  roleplay: tEn('Dialogues et role-play', 'Dialogues and role-play'),
  essay: tEn('Essais et débats', 'Essays and debates'),
  commentaire: tEn('Commentaire composé', 'Literary commentary'),
  dissertation: tEn('Dissertation', 'Argumentative essay'),
};
const KIND_ORDER = Object.keys(KIND_NAMES) as WritingTask['kind'][];

/** Sujet « texte libre » : l'élève colle ou écrit ce qu'il veut faire corriger. */
const FREE: WritingTask = {
  id: 'libre',
  title: tEn('Texte libre', 'Free text'),
  kind: 'answer',
  prompt: tEn('Écris ou colle ton texte (rédaction, réponse d’examen, extrait de dissertation…). Indique la consigne si tu en as une.', 'Write or paste your text (an essay, an exam answer, part of an argumentative essay…). Add the task if you have one.'),
  criteria: tEn('fr', 'en') === 'en' ? ['The task is fulfilled.', 'Sentences are complete and correct.', 'Ideas are organised into paragraphs.', 'Vocabulary is precise and varied.'] : ['La consigne est respectée.', 'Les phrases sont complètes et correctes.', 'Les idées sont organisées en paragraphes.', 'Le vocabulaire est précis et varié.'],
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
        <h1>{tEn('Écrire', 'Write')}</h1>
        <p>{tEn('Réponses rédigées, textes créatifs, essais, dissertations et commentaires. Une grille t’aide à t’auto-évaluer ; la correction par IA sépare la langue, le contenu et la méthode.', 'Written answers, creative texts, essays and commentaries. A checklist helps you assess yourself; the AI correction separates language, content and method.')}</p>
      </div>
      <a className="callout" href="#/ecrire/libre">
        <span className="callout-ic"><Icon name="feather" size={24} /></span>
        <span style={{ flex: 1 }}>
          <strong>{tEn('Faire corriger mon propre texte', 'Get my own text corrected')}</strong>
          <span className="muted"> {tEn('Colle une rédaction, une réponse ou un paragraphe de dissertation.', 'Paste an essay, an answer or a paragraph.')}</span>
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
                      {w.minWords ? tEn(`${w.minWords} mots min. · `, `${w.minWords} words min. · `) : ''}
                      {done.length ? `${done.length} version${done.length > 1 ? 's' : ''}` : tEn('à faire', 'to do')}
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
          <h2>{tEn('Mes textes', 'My texts')}</h2>
          <div className="group-list">
            {subs.slice(0, 30).map((s) => (
              <a key={s.id} className="lesson-row" href={`#/ecrire/texte/${s.id}`}>
                <span className="lesson-ic"><Icon name="test" size={20} /></span>
                <span className="lesson-txt">
                  <span className="lesson-title-row">{s.title}</span>
                  <span className="lesson-sub">{dateFmt(s.ts)} · {s.words} {tEn('mots', 'words')}{s.self !== undefined ? tEn(` · grille ${Math.round(s.self * 100)} %`, ` · checklist ${Math.round(s.self * 100)}%`) : ''}</span>
                </span>
                {s.ai && <span className="badge lvl">{s.ai.engine === 'mini' ? 'Auto' : tEn('IA', 'AI')} {s.ai.note}</span>}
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
  if (!s) return <div className="empty">{tEn('Texte introuvable.', 'Text not found.')}</div>;
  return (
    <div>
      <a className="back" href="#/ecrire">← {tEn('Écrire', 'Write')}</a>
      <div className="page-head">
        <h1>{s.title}</h1>
        <p>{dateFmt(s.ts)} · {s.words} {tEn('mots', 'words')}</p>
      </div>
      <div className="card"><div className="support" style={{ borderLeftColor: 'var(--muted)' }}>{s.text}</div></div>
      {s.ai && <AiFeedback c={s.ai} />}
      <div className="row" style={{ marginTop: 14 }}>
        {s.task && <a className="btn primary" href={`#/ecrire/${s.task}`}>{tEn('Retravailler ce sujet', 'Work on this task again')}</a>}
        <button className="btn danger" onClick={async () => { if (confirm(tEn('Supprimer ce texte ?', 'Delete this text?'))) { await deleteSubmission(s.id); location.hash = '#/ecrire'; } }}>{tEn('Supprimer', 'Delete')}</button>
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
  if (!task || !effective) return <div className="empty">{tEn('Sujet introuvable.', 'Task not found.')}</div>;
  const book = task.book ? BOOK_BY_ID.get(task.book) : undefined;
  const enough = words >= Math.max(15, Math.round((task.minWords ?? 0) * 0.6));
  // un texte écrit dans une autre langue que celle de la section n'est ni corrigé ni validé
  const langErr = wrongLanguage(text, subjectId());

  const persist = async (extra: Partial<Submission>) => {
    await saveSubmission({
      id: subId.current,
      task: id === 'libre' ? undefined : id,
      title: id === 'libre' ? (prompt.trim().slice(0, 60) || tEn('Texte libre', 'Free text')) : task.title,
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
      setAiErr(e?.message ?? tEn('La correction a échoué.', 'The correction failed.'));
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
    onComplete?.({ score: ai ? Math.min(1, Math.max(self, (ai.note - 1) / 5)) : self, xp: 20, ms: Date.now() - t0.current, passed, detail: ai ? tEn(`${ai.engine === 'mini' ? 'Note indicative' : 'Note de l’IA'} : ${ai.note} / 6 · grille ${Math.round(self * 100)} %`, `${ai.engine === 'mini' ? 'Indicative mark' : 'AI mark'}: ${ai.note} / 6 · checklist ${Math.round(self * 100)}%`) : tEn(`Grille d’auto-évaluation : ${Math.round(self * 100)} %`, `Self-assessment checklist: ${Math.round(self * 100)}%`) });
    if (!onComplete) location.hash = `#/ecrire/texte/${subId.current}`;
  };

  return (
    <div>
      {!onComplete && <a className="back" href="#/ecrire">← {tEn('Écrire', 'Write')}</a>}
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
          <input type="text" style={{ width: '100%', marginTop: 10 }} placeholder={tEn('Consigne (facultatif) — ex. « Commentez le poème… »', 'Task (optional) — e.g. “Analyse the poem…”')} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        )}
        {task.support && <div className="support" style={{ marginTop: 12 }}>{task.support}</div>}
        {task.tips && task.tips.length > 0 && (
          <details style={{ marginTop: 12 }}>
            <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{tEn('Conseils de méthode', 'Method tips')}</summary>
            <ul>{task.tips.map((x) => <li key={x}><Rich text={x} /></li>)}</ul>
          </details>
        )}
        {task.fiches && task.fiches.length > 0 && (
          <div className="row" style={{ marginTop: 10, gap: 6 }}>
            {task.fiches.filter((f) => TOPIC_BY_ID.has(f)).map((f) => <a key={f} className="chip" href={`#/grammaire/${f}`}>{tEn('Fiche', 'Sheet')}: {TOPIC_BY_ID.get(f)!.title}</a>)}
          </div>
        )}
      </div>

      <div className="card">
        <textarea
          className="write-area"
          value={text}
          onChange={(e) => setText(e.target.value)}
          readOnly={phase === 'review'}
          placeholder={tEn('Écris ici… (ton brouillon est enregistré automatiquement)', 'Write here… (your draft is saved automatically)')}
          spellCheck={false}
          aria-label={tEn('Ton texte', 'Your text')}
        />
        <div className="write-meta">
          <span>{words} {tEn('mot', 'word')}{words > 1 ? 's' : ''}{task.minWords ? tEn(` / ${task.minWords} conseillés`, ` / ${task.minWords} recommended`) : ''}</span>
          <span>{tEn('Brouillon enregistré sur cet appareil', 'Draft saved on this device')}</span>
        </div>
        {phase === 'write' ? (
          <button className="btn primary lg" disabled={!enough || !!langErr} onClick={toReview}>
            {tEn('J’ai terminé', 'I’ve finished')}
          </button>
        ) : (
          <button className="btn small" onClick={() => setPhase('write')}>{tEn('Modifier mon texte', 'Edit my text')}</button>
        )}
        {langErr && <p className="badge bad" style={{ whiteSpace: 'normal', marginTop: 10 }}>{langErr}</p>}
        {!enough && phase === 'write' && <p className="muted" style={{ fontSize: '0.88rem' }}>{tEn('Écris encore un peu avant de passer à la correction.', 'Write a bit more before moving on to the correction.')}</p>}
      </div>

      {phase === 'review' && (
        <>
          <div className="card">
            <h2>{tEn('1. Relis-toi avec la grille', '1. Check your text against the checklist')}</h2>
            <p className="muted">{tEn('Coche ce qui est vraiment réussi dans ton texte (sois honnête : c’est pour toi).', 'Tick what really works in your text (be honest: it’s for you).')}</p>
            {task.criteria.map((c, i) => (
              <label key={c} className="crit">
                <input type="checkbox" checked={!!checks[i]} onChange={(e) => setChecks(checks.map((x, j) => (j === i ? e.target.checked : x)))} />
                <span><Rich text={c} /></span>
              </label>
            ))}
            {task.model && (
              <div style={{ marginTop: 12 }}>
                <button className="btn small" onClick={() => setShowModel((v) => !v)}>{showModel ? tEn('Cacher l’exemple', 'Hide the example') : tEn('Voir l’exemple', 'See the example')}</button>
                {showModel && <div className="support" style={{ marginTop: 10 }}>{task.model}</div>}
              </div>
            )}
          </div>

          <div className="card">
            <h2>{tEn('2. Correction automatique', '2. Automatic correction')}</h2>
            <p className="muted">
              {tEn(
                'Correction rapide (gratuite, sans IA, fonctionne hors ligne) : elle repère les erreurs fréquentes et vérifie la structure (paragraphes, connecteurs, problématique, citations, répétitions…). Elle ne comprend pas le sens : sa note est indicative.',
                'Quick check (free, no AI, works offline): it spots common mistakes and checks the structure (paragraphs, linking words, research question, quotations, repetition…). It doesn’t understand meaning: its mark is only indicative.',
              )}
            </p>
            <label className="crit" style={{ marginTop: 0 }}>
              <input type="checkbox" checked={lt} onChange={(e) => { setLt(e.target.checked); localStorage.setItem('kleos-lt', e.target.checked ? '1' : '0'); }} />
              <span>{tEn('Vérifier aussi l’orthographe et la grammaire avec LanguageTool (service gratuit en ligne : ton texte lui est envoyé, sans ton nom).', 'Also check spelling and grammar with LanguageTool (a free online service: your text is sent to it, without your name).')}</span>
            </label>
            <div className="row" style={{ gap: 8, marginTop: 8 }}>
              <button className={`btn ${aiOn ? '' : 'primary'}`} disabled={aiBusy || !!langErr} onClick={runMini}>
                {ai?.engine === 'mini' ? tEn('Relancer la correction rapide', 'Run the quick check again') : tEn('Correction rapide', 'Quick check')}
              </button>
              {aiOn && (
                <button className="btn primary" disabled={aiBusy || !!langErr} onClick={runAi}>
                  {aiBusy ? tEn('Correction en cours…', 'Correcting…') : tEn('Correction détaillée par l’IA', 'Detailed AI correction')}
                </button>
              )}
            </div>
            {aiOn && <p className="muted" style={{ fontSize: '0.88rem', marginTop: 8 }}>{tEn('La correction par l’IA (Claude, d’Anthropic) comprend le sens de ton texte : elle juge aussi les idées et propose une version corrigée.', 'The AI correction (Claude, by Anthropic) understands what your text means: it also assesses your ideas and suggests a corrected version.')}</p>}
            {miniWarn && <p className="badge warn" style={{ whiteSpace: 'normal', marginTop: 10 }}>{miniWarn}</p>}
            {aiErr && <p className="badge bad" style={{ whiteSpace: 'normal', marginTop: 10 }}>{aiErr}</p>}
          </div>
          {ai && <AiFeedback c={ai} />}

          <div className="ex-actions">
            <button className="btn primary lg" disabled={!!langErr} onClick={finish}>{onComplete ? tEn('Terminer la leçon', 'Finish the lesson') : tEn('Enregistrer', 'Save')}</button>
          </div>
        </>
      )}
    </div>
  );
}

function FicheLink({ id }: { id: string }) {
  const t = id ? TOPIC_BY_ID.get(id) : undefined;
  return t ? <a className="chip" href={`#/grammaire/${t.id}`} style={{ marginTop: 4 }}>{tEn('Fiche', 'Sheet')}: {t.title}</a> : null;
}

export function AiFeedback({ c }: { c: AiCorrection }) {
  const [showFixed, setShowFixed] = useState(false);
  return (
    <div className="stack">
      <div className="card">
        <div className="row between">
          <h2 style={{ margin: 0 }}>{c.engine === 'mini' ? tEn('Bilan automatique', 'Automatic feedback') : tEn('Bilan', 'Feedback')}</h2>
          <span className="grade" title={c.engine === 'mini' ? tEn('Note indicative', 'Indicative mark') : undefined}>{c.engine === 'mini' ? '≈ ' : ''}{c.note}<small className="muted" style={{ fontSize: '1rem' }}> / 6</small></span>
        </div>
        <p><Rich text={c.bilan} /></p>
        {c.points_forts.length > 0 && (
          <>
            <strong>{tEn('Points forts', 'Strengths')}</strong>
            <ul>{c.points_forts.map((p) => <li key={p}>{p}</li>)}</ul>
          </>
        )}
      </div>
      <div className="grid grid-3">
        <div className="card ai-col">
          <h3><Icon name="type" size={18} /> {tEn('Langue', 'Language')} ({c.langue.length})</h3>
          {c.langue.length === 0 && <p className="muted">{tEn('Aucune erreur de langue relevée.', 'No language mistakes found.')}</p>}
          {c.langue.map((l, i) => (
            <div key={i} className="ai-item">
              <div><del>{l.extrait}</del> → <ins>{l.correction}</ins></div>
              <div className="muted" style={{ fontSize: '0.92rem' }}>{l.explication}</div>
              <FicheLink id={l.fiche} />
            </div>
          ))}
        </div>
        <div className="card ai-col">
          <h3><Icon name="idea" size={18} /> {tEn('Contenu', 'Content')}</h3>
          {c.contenu.map((p, i) => (
            <div key={i} className="ai-item">
              <strong>{p.point}</strong>
              <div className="muted" style={{ fontSize: '0.92rem' }}>{p.conseil}</div>
              <FicheLink id={p.fiche} />
            </div>
          ))}
        </div>
        <div className="card ai-col">
          <h3><Icon name="blocks" size={18} /> {tEn('Méthode', 'Method')}</h3>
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
          <button className="btn small" onClick={() => setShowFixed((v) => !v)}>{showFixed ? tEn('Cacher', 'Hide') : tEn('Voir', 'See')} {tEn('mon texte corrigé', 'my corrected text')} ({c.engine === 'mini' ? tEn('corrections sûres seulement', 'safe corrections only') : tEn('langue seulement', 'language only')})</button>
          {showFixed && <div className="support" style={{ marginTop: 10 }}>{c.version_corrigee}</div>}
        </div>
      )}
    </div>
  );
}
