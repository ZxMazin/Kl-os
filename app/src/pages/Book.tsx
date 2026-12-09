import { useEffect, useRef, useState } from 'react';
import { BOOK_BY_ID, BOOKS, DECK_BY_ID, SCENARIOS, type Book, DISCUSSIONS } from '../lib/content';
import { RuleSheet, Rich } from '../components/Rich';
import { speak, ttsAvailable } from '../lib/speech';
import { addXp } from '../lib/db';
import type { Finish } from './Lesson';
import { t, tEn } from '../lib/i18n';
import { Icon } from '../components/Icon';
import { subject, subjectId } from '../lib/subject';
import { wrongLanguage } from '../lib/langdetect';
import { WRITING_BY_ID } from '../lib/content';
import { getKv, setKv } from '../lib/db';
import { aiAvailable, correctWithAi, type AiCorrection } from '../lib/writing';
import { AiFeedback } from './Write';

const DE_SUBJ = subject().id === 'de';
const ALL_TABS = [
  ['overview', t('Repères', 'Überblick')],
  ['chapters', DE_SUBJ ? t('Chapitres', 'Kapitel') : tEn('Résumé', 'Summary')],
  ['characters', t('Personnages', 'Figuren')],
  ['motifs', DE_SUBJ ? t('Motifs', 'Motive') : tEn('Thèmes', 'Themes')],
  ['epoch', DE_SUBJ ? t('Époque', 'Epoche') : tEn('Contexte', 'Context')],
  ['quotes', tEn('Citations', 'Quotations')],
  ['extracts', tEn('Extraits', 'Extracts')],
  ['mine', tEn('Mes extraits', 'My extracts')],
  ['write', DE_SUBJ ? t('Analyser', 'Analysieren') : tEn('Écrire', 'Write')],
] as const;
type Tab = (typeof ALL_TABS)[number][0];
function tabsFor(b: Book) {
  return ALL_TABS.filter(([k]) => {
    if (k === 'quotes') return !!b.quotes?.length;
    if (k === 'extracts') return !!b.extracts?.length;
    return true;
  });
}

function Cover({ b, big }: { b: Book; big?: boolean }) {
  return (
    <span className="book-cover" style={{ background: b.color ?? '#5b6b7a', ...(big ? {} : {}) }} aria-hidden>
      <span>
        <span style={{ display: 'block', marginBottom: 4, opacity: 0.9 }}><Icon name={b.icon ?? 'book'} size={big ? 26 : 18} /></span>
        {b.title}
      </span>
    </span>
  );
}

export function BooksIndex() {
  return (
    <div>
      <div className="page-head">
        <h1>{DE_SUBJ ? t('Lectures', 'Lektüre') : tEn('Œuvres', 'Books')}</h1>
        <p>{t('Analyses des œuvres étudiées : résumé par chapitre, personnages, motifs, contexte, phrases utiles et quiz.', 'Analysen der Schullektüren: Inhalt nach Kapiteln, Figuren, Motive, Kontext, nützliche Sätze und Quiz.')}</p>
      </div>
      <div className="group-list">
        {BOOKS.map((b) => (
          <a key={b.id} className="lesson-row book-row" href={`#/lectures/${b.id}`}>
            <Cover b={b} />
            <span className="lesson-txt">
              <span className="lesson-title-row" style={{ fontFamily: 'var(--serif)', fontSize: '1.15rem', fontWeight: 600 }}>{b.title}</span>
              <span className="lesson-sub">{b.author} · {b.year}</span>
              <span className="lesson-sub">{b.genre} · {b.epoch}</span>
            </span>
            {b.surprise && <span className="badge gold">{t('Surprise', 'Überraschung')}</span>}
            <span className="chev">›</span>
          </a>
        ))}
      </div>
    </div>
  );
}

export function BookPage({ id, onComplete }: { id: string; onComplete?: Finish }) {
  const b = BOOK_BY_ID.get(id);
  const [tab, setTab] = useState<Tab>('overview');
  const t0 = useRef(Date.now());
  if (!b) return <div className="empty">{t('Lecture introuvable.', 'Lektüre nicht gefunden.')}</div>;
  const deck = b.deck ? DECK_BY_ID.get(b.deck) : undefined;
  const scenario = b.scenario ? SCENARIOS.find((x) => x.id === b.scenario) : undefined;
  return (
    <div>
      {!onComplete && <a className="back" href="#/lectures">← {DE_SUBJ ? t('Lectures', 'Lektüre') : tEn('Œuvres', 'Books')}</a>}
      <div className="page-head book-head">
        <Cover b={b} big />
        <div>
          <h1 style={{ fontFamily: 'var(--serif)' }}>{b.title}</h1>
          <p>{b.author} · {b.year}</p>
          <p>{b.genre} · {b.epoch}</p>
        </div>
      </div>
      <div className="tabs" style={{ overflowX: 'auto' }}>
        {tabsFor(b).map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)} style={{ whiteSpace: 'nowrap' }}>{l}</button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="card">
          {b.verify && <p className="badge focus" style={{ whiteSpace: 'normal', marginBottom: 10 }}>{b.verify}</p>}
          <RuleSheet blocks={b.intro} />
        </div>
      )}
      {tab === 'chapters' &&
        b.chapters.map((c) => (
          <div className="card" key={c.n}>
            <h2>{c.title}</h2>
            <RuleSheet blocks={c.blocks} />
            <div className="row" style={{ marginTop: 8 }}>
              {c.keywords.map((k) => (
                <button key={k} className="chip" onClick={() => speak(k)} title={t('Écouter', 'Anhören')}>{ttsAvailable() ? <Icon name="speaker" size={14} /> : null} {k}</button>
              ))}
            </div>
          </div>
        ))}
      {tab === 'characters' && (
        <div className="card">
          <div className="list">
            {b.characters.map((c) => (
              <div className="list-item" key={c.name} style={{ alignItems: 'flex-start' }}>
                <div className="avatar">{c.name[0]}</div>
                <div className="grow">
                  <strong>{c.name}</strong>
                  <div><Rich text={c.desc} /></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {tab === 'motifs' && (
        <div className="grid grid-2">
          {b.motifs.map((m) => (
            <div className="card" key={m.name}>
              <h3 style={{ color: 'var(--orange)' }}>{m.name}</h3>
              <Rich text={m.desc} />
            </div>
          ))}
        </div>
      )}
      {tab === 'epoch' && (
        <div className="card">
          <RuleSheet blocks={b.context} />
        </div>
      )}
      {tab === 'quotes' && (
        <div className="card">
          <p className="muted">{tEn('Citations courtes à connaître et à réutiliser dans tes analyses (pour les œuvres protégées par le droit d’auteur, seulement de brèves citations).', 'Short quotations to know and reuse in your analyses (for works under copyright, only brief quotations).')}</p>
          {b.quotes!.map((q, i) => (
            <div key={i}>
              <blockquote className="quote">
                « {q.text} »{q.ref && <cite>{q.ref}</cite>}
              </blockquote>
              {q.note && <div className="muted" style={{ margin: '-6px 0 12px 18px' }}><Rich text={q.note} /></div>}
            </div>
          ))}
        </div>
      )}
      {tab === 'extracts' &&
        b.extracts!.map((x) => (
          <div className="card" key={x.title}>
            <h2>{x.title}</h2>
            <div className="support">{x.text}</div>
            {x.source && <p className="muted" style={{ fontSize: '0.86rem' }}>{x.source}</p>}
            {x.questions && x.questions.length > 0 && (
              <>
                <h3>{tEn('Pistes d’analyse', 'Ideas for analysis')}</h3>
                <ol>{x.questions.map((q) => <li key={q} style={{ margin: '6px 0' }}><Rich text={q} /></li>)}</ol>
              </>
            )}
          </div>
        ))}
      {tab === 'mine' && <MyExtracts book={b} />}
      {tab === 'write' && (
        <div className="card">
          <h2>{t('Phrases utiles pour l’analyse', 'Nützliche Sätze für die Analyse')}</h2>
          <p className="muted">{t('Réutilise ces tournures dans tes rédactions et à l’oral. Touche le haut-parleur pour les écouter.', 'Verwende diese Wendungen in deinen Aufsätzen und beim Sprechen. Tippe auf den Lautsprecher, um sie anzuhören.')}</p>
          <div className="list">
            {b.bausteine.map((s) => (
              <div className="list-item" key={s}>
                {ttsAvailable() && <button className="speaker slow" onClick={() => speak(s)} aria-label={t('Écouter', 'Anhören')}><Icon name="speaker" size={18} /></button>}
                <div className="grow">{s}</div>
              </div>
            ))}
          </div>
          <h2 style={{ marginTop: 20 }}>{DE_SUBJ ? t('Questions de discussion', 'Diskussionsfragen') : tEn('Sujets de réflexion', 'Questions to think about')}</h2>
          <ul>
            {b.prompts.map((p) => <li key={p} style={{ margin: '6px 0' }}>{p}</li>)}
          </ul>
          {b.writing && b.writing.some((w) => WRITING_BY_ID.has(w)) && (
            <>
              <h2 style={{ marginTop: 20 }}>{tEn('Sujets d’écriture', 'Writing tasks')}</h2>
              <div className="group-list">
                {b.writing.filter((w) => WRITING_BY_ID.has(w)).map((w) => (
                  <a key={w} className="lesson-row" href={`#/ecrire/${w}`}>
                    <span className="lesson-ic"><Icon name="feather" size={20} /></span>
                    <span className="lesson-txt"><span className="lesson-title-row">{WRITING_BY_ID.get(w)!.title}</span></span>
                    <span className="chev">›</span>
                  </a>
                ))}
              </div>
            </>
          )}
          {b.links && b.links.length > 0 && (
            <>
              <h2 style={{ marginTop: 20 }}>{tEn('Liens avec les autres œuvres', 'Links with other works')}</h2>
              <ul>
                {b.links.map((l) => (
                  <li key={l.book + l.text} style={{ margin: '6px 0' }}>
                    {BOOK_BY_ID.has(l.book) ? <a href={`#/lectures/${l.book}`}><strong>{BOOK_BY_ID.get(l.book)!.title}</strong></a> : <strong>{l.book}</strong>} — <Rich text={l.text} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {!onComplete ? (
        <div className="section">
          <h2>{t('S’entraîner', 'Üben')}</h2>
          <div className="grid grid-3">
            {deck && <a className="card" href={`#/vocabulaire/revision/${b.deck}`}><strong className="row" style={{ gap: 8 }}><Icon name="cards" size={18} /> {t('Cartes', 'Karten')}</strong><div className="muted">{deck.title}</div></a>}
            <a className="card" href={`#/lectures/${b.id}/quiz`}><strong className="row" style={{ gap: 8 }}><Icon name="help" size={18} /> Quiz</strong><div className="muted">{b.quiz.length} {t('questions', 'Fragen')}</div></a>
            {DISCUSSIONS.filter((x) => x.book === b.id).map((x) => <a key={x.id} className="card" href={`#/discussion/${x.id}`}><strong className="row" style={{ gap: 8 }}><Icon name="message" size={18} /> {t('Discuter avec l’IA', 'Mit der KI sprechen')}</strong><div className="muted">{x.title}</div></a>)}
            {scenario && <a className="card" href={`#/oral/d/${scenario.id}`}><strong className="row" style={{ gap: 8 }}><Icon name="message" size={18} /> {t('Discussion orale', 'Gespräch')}</strong><div className="muted">{scenario.questions.length} {t('questions', 'Fragen')}</div></a>}
          </div>
        </div>
      ) : (
        <div className="check-actions ex-actions">
          <button
            className="btn primary lg"
            onClick={async () => {
              await addXp(10, `book:${id}`);
              onComplete({ score: 1, xp: 10, ms: Date.now() - t0.current, passed: true, detail: t('Fiche de lecture parcourue.', 'Lesekarte durchgearbeitet.') });
            }}
          >
            {t('J’ai lu la fiche', 'Ich habe die Karte gelesen')}
          </button>
        </div>
      )}
    </div>
  );
}

interface MyExtract {
  id: string;
  title: string;
  text: string;
  notes: string;
  ts: number;
  ai?: AiCorrection;
}

/** Extraits collés par l'élève (ses propres passages du livre) : notes personnelles et analyse par l'IA. */
function MyExtracts({ book }: { book: Book }) {
  const key = `extracts:${book.id}`;
  const [list, setList] = useState<MyExtract[]>([]);
  const [edit, setEdit] = useState<MyExtract | null>(null);
  const [aiOn, setAiOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    getKv<MyExtract[]>(key).then((l) => setList(l ?? []));
    aiAvailable().then(setAiOn);
  }, [key]);
  const save = async (next: MyExtract[]) => {
    setList(next);
    await setKv(key, next);
  };
  // l'extrait est dans la langue de la section ; en allemand, les notes d'analyse peuvent être en français
  const lang = subjectId();
  const textErr = edit ? wrongLanguage(edit.text, lang) : null;
  const notesErr = edit ? wrongLanguage(edit.notes, lang === 'de' ? ['de', 'fr'] : lang) : null;
  if (edit)
    return (
      <div className="card">
        <label className="muted">{tEn('Titre', 'Title')}<input type="text" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} placeholder={tEn('ex. Chapitre 3, la scène du procès', 'e.g. Chapter 3, the trial scene')} /></label>
        <label className="muted" style={{ display: 'block', marginTop: 10 }}>{tEn('Extrait (colle ton passage)', 'Extract (paste your passage)')}
          <textarea className="write-area" style={{ minHeight: 160 }} value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} />
        </label>
        <label className="muted" style={{ display: 'block', marginTop: 10 }}>{tEn('Mes notes : procédés, effets, interprétation', 'My notes: techniques, effects, interpretation')}
          <textarea className="write-area" style={{ minHeight: 160 }} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} placeholder={tEn('Citation → procédé → effet → interprétation…', 'Quotation → technique → effect → interpretation…')} />
        </label>
        {(textErr || notesErr) && <p className="badge bad" style={{ whiteSpace: 'normal' }}>{textErr ?? notesErr}</p>}
        {err && <p className="badge bad" style={{ whiteSpace: 'normal' }}>{err}</p>}
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn primary" onClick={async () => { await save([{ ...edit, ts: Date.now() }, ...list.filter((x) => x.id !== edit.id)]); setEdit(null); }} disabled={!edit.text.trim() || !!textErr || !!notesErr}>{tEn('Enregistrer', 'Save')}</button>
          {aiOn && (
            <button
              className="btn"
              disabled={busy || edit.notes.trim().split(/\s+/).length < 15 || !!textErr || !!notesErr}
              title={tEn('Écris d’abord tes notes d’analyse (15 mots au moins)', 'First write your analysis notes (at least 15 words)')}
              onClick={async () => {
                setBusy(true);
                setErr('');
                try {
                  const r = await correctWithAi(
                    { kind: 'commentaire', prompt: `Analyse d'un extrait de « ${book.title} » (${book.author}). Évalue les notes d'analyse de l'élève : procédés repérés, effets, interprétation, et propose ce qui manque.`, support: edit.text, criteria: ['Les procédés sont correctement identifiés.', 'Chaque procédé est relié à un effet et à une interprétation.', 'Les citations sont précises.'] },
                    edit.notes,
                  );
                  const next = { ...edit, ai: r.correction, ts: Date.now() };
                  setEdit(next);
                  await save([next, ...list.filter((x) => x.id !== edit.id)]);
                } catch (e: any) {
                  setErr(e?.message ?? tEn('Échec de la correction.', 'The correction failed.'));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? tEn('Analyse…', 'Analysing…') : tEn('Faire corriger mon analyse', 'Get my analysis corrected')}
            </button>
          )}
          <button className="btn ghost" onClick={() => setEdit(null)}>{tEn('Annuler', 'Cancel')}</button>
        </div>
        {edit.ai && <div style={{ marginTop: 14 }}><AiFeedback c={edit.ai} /></div>}
      </div>
    );
  return (
    <div className="card">
      <p className="muted">{tEn('Colle ici des passages de ton exemplaire pour les travailler : tes notes restent sur ton appareil (et dans ta sauvegarde). Ils ne sont jamais publiés.', 'Paste passages from your copy here to work on them: your notes stay on your device (and in your backup). They are never published.')}</p>
      <button className="btn primary" onClick={() => setEdit({ id: Date.now().toString(36), title: '', text: '', notes: '', ts: Date.now() })}>{tEn('Ajouter un extrait', 'Add an extract')}</button>
      <div className="list" style={{ marginTop: 12 }}>
        {list.map((x) => (
          <div className="list-item" key={x.id}>
            <div className="grow" onClick={() => setEdit(x)} style={{ cursor: 'pointer' }}>
              <strong>{x.title || x.text.slice(0, 50) + '…'}</strong>
              <div className="sub">{x.text.slice(0, 120)}…</div>
            </div>
            {x.ai && <span className="badge lvl">{tEn('IA', 'AI')} {x.ai.note}</span>}
            <button className="btn small ghost danger" onClick={() => confirm(tEn('Supprimer cet extrait ?', 'Delete this extract?')) && save(list.filter((y) => y.id !== x.id))}>✕</button>
          </div>
        ))}
      </div>
    </div>
  );
}
