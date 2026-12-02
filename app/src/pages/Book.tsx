import { useRef, useState } from 'react';
import { BOOK_BY_ID, BOOKS, DECK_BY_ID } from '../lib/content';
import { RuleSheet, Rich } from '../components/Rich';
import { speak, ttsAvailable } from '../lib/speech';
import { addXp } from '../lib/db';
import type { Finish } from './Lesson';

const TABS = [
  ['overview', 'Repères'],
  ['chapters', 'Chapitres'],
  ['characters', 'Personnages'],
  ['motifs', 'Motifs'],
  ['epoch', 'Époque'],
  ['write', 'Analyser'],
] as const;

export function BooksIndex() {
  return (
    <div>
      <div className="page-head">
        <h1>Lectures</h1>
        <p>Fiches de lecture, vocabulaire, quiz et discussions sur les œuvres étudiées.</p>
      </div>
      <div className="grid grid-2">
        {BOOKS.map((b) => (
          <a key={b.id} className="card" href={`#/lectures/${b.id}`} style={{ borderColor: 'var(--orange)' }}>
            <div style={{ fontSize: '2.2rem' }}>🚂</div>
            <h3 style={{ margin: '6px 0 2px', color: 'var(--orange)' }}>{b.title}</h3>
            <div className="muted" style={{ fontWeight: 700 }}>{b.author} · {b.year} · {b.epoch}</div>
          </a>
        ))}
        <a className="card" href="#/vocabulaire/revision/gehoben" style={{ borderColor: 'var(--purple)' }}>
          <div style={{ fontSize: '2.2rem' }}>🐔</div>
          <h3 style={{ margin: '6px 0 2px', color: 'var(--purple)' }}>Romulus der Große</h3>
          <div className="muted" style={{ fontWeight: 700 }}>Dürrenmatt · vocabulaire soutenu et discussion orale</div>
        </a>
      </div>
    </div>
  );
}

export function BookPage({ id, onComplete }: { id: string; onComplete?: Finish }) {
  const b = BOOK_BY_ID.get(id);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('overview');
  const t0 = useRef(Date.now());
  if (!b) return <div className="empty">Lecture introuvable.</div>;
  const deck = DECK_BY_ID.get(b.deck);
  return (
    <div>
      {!onComplete && <a className="back" href="#/lectures">← Lectures</a>}
      <div className="page-head">
        <h1>🚂 {b.title}</h1>
        <p>{b.author} · {b.year} · {b.genre}</p>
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
                <button key={k} className="chip" onClick={() => speak(k)} title="Écouter">{ttsAvailable() ? '🔊 ' : ''}{k}</button>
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
          <h2>Phrases utiles pour l’analyse</h2>
          <p className="muted">Réutilise ces tournures dans tes rédactions et à l’oral. Touche 🔊 pour les écouter.</p>
          <div className="list">
            {b.bausteine.map((s) => (
              <div className="list-item" key={s}>
                {ttsAvailable() && <button className="speaker slow" onClick={() => speak(s)} aria-label="Écouter">🔊</button>}
                <div className="grow">{s}</div>
              </div>
            ))}
          </div>
          <h2 style={{ marginTop: 20 }}>Questions de discussion</h2>
          <ul>
            {b.prompts.map((p) => <li key={p} style={{ margin: '6px 0' }}>{p}</li>)}
          </ul>
        </div>
      )}

      {!onComplete ? (
        <div className="section">
          <h2>S’entraîner</h2>
          <div className="grid grid-3">
            <a className="card" href={`#/vocabulaire/revision/${b.deck}`}><strong>🗂 Cartes</strong><div className="muted">{deck?.title}</div></a>
            <a className="card" href={`#/lectures/${b.id}/quiz`}><strong>❓ Quiz</strong><div className="muted">{b.quiz.length} questions</div></a>
            <a className="card" href="#/oral/d/d-bahnwaerter"><strong>💬 Discussion orale</strong><div className="muted">4 questions</div></a>
          </div>
        </div>
      ) : (
        <div className="check-actions ex-actions">
          <button
            className="btn primary lg"
            onClick={async () => {
              await addXp(10, `book:${id}`);
              onComplete({ score: 1, xp: 10, ms: Date.now() - t0.current, passed: true, detail: 'Fiche de lecture parcourue.' });
            }}
          >
            J’ai lu la fiche
          </button>
        </div>
      )}
    </div>
  );
}
