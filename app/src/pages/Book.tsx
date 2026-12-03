import { useRef, useState } from 'react';
import { BOOK_BY_ID, BOOKS, DECK_BY_ID, SCENARIOS, type Book } from '../lib/content';
import { RuleSheet, Rich } from '../components/Rich';
import { speak, ttsAvailable } from '../lib/speech';
import { addXp } from '../lib/db';
import type { Finish } from './Lesson';
import { t } from '../lib/i18n';
import { Icon } from '../components/Icon';

const TABS = [
  ['overview', t('Repères', 'Überblick')],
  ['chapters', t('Chapitres', 'Kapitel')],
  ['characters', t('Personnages', 'Figuren')],
  ['motifs', t('Motifs', 'Motive')],
  ['epoch', t('Époque', 'Epoche')],
  ['write', t('Analyser', 'Analysieren')],
] as const;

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
        <h1>{t('Lectures', 'Lektüre')}</h1>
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
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('overview');
  const t0 = useRef(Date.now());
  if (!b) return <div className="empty">{t('Lecture introuvable.', 'Lektüre nicht gefunden.')}</div>;
  const deck = b.deck ? DECK_BY_ID.get(b.deck) : undefined;
  const scenario = b.scenario ? SCENARIOS.find((x) => x.id === b.scenario) : undefined;
  return (
    <div>
      {!onComplete && <a className="back" href="#/lectures">← {t('Lectures', 'Lektüre')}</a>}
      <div className="page-head book-head">
        <Cover b={b} big />
        <div>
          <h1 style={{ fontFamily: 'var(--serif)' }}>{b.title}</h1>
          <p>{b.author} · {b.year}</p>
          <p>{b.genre} · {b.epoch}</p>
        </div>
      </div>
      <div className="tabs" style={{ overflowX: 'auto' }}>
        {TABS.map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)} style={{ whiteSpace: 'nowrap' }}>{l}</button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="card">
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
          <h2 style={{ marginTop: 20 }}>{t('Questions de discussion', 'Diskussionsfragen')}</h2>
          <ul>
            {b.prompts.map((p) => <li key={p} style={{ margin: '6px 0' }}>{p}</li>)}
          </ul>
        </div>
      )}

      {!onComplete ? (
        <div className="section">
          <h2>{t('S’entraîner', 'Üben')}</h2>
          <div className="grid grid-3">
            {deck && <a className="card" href={`#/vocabulaire/revision/${b.deck}`}><strong className="row" style={{ gap: 8 }}><Icon name="cards" size={18} /> {t('Cartes', 'Karten')}</strong><div className="muted">{deck.title}</div></a>}
            <a className="card" href={`#/lectures/${b.id}/quiz`}><strong className="row" style={{ gap: 8 }}><Icon name="help" size={18} /> Quiz</strong><div className="muted">{b.quiz.length} {t('questions', 'Fragen')}</div></a>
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
