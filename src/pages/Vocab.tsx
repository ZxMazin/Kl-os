import { useEffect, useMemo, useState } from 'react';
import type { Store } from '../lib/hooks';
import type { SrsState, VocabCard } from '../lib/types';
import { BUILTIN_CARDS, DECKS, DECK_BY_ID, VOCAB_SETS, displayForms, displayNoun, displayPlural } from '../lib/content';
import { newSrs, previewInterval, review, type Grade } from '../lib/srs';
import { deleteCard, getKv, putCard, putSrs, recordAnswer, setKv, todayKey } from '../lib/db';
import { buildVocabSession } from '../lib/vocabEx';
import { shuffle } from '../lib/check';
import { Session, type SessionItem } from '../components/Session';
import { rate, topicScores } from '../lib/stats';
import { NotFound } from './Grammar';

/** Filtre : « tout », un deck, ou « liste:Nom » (mots personnels). */
export function cardsFor(filter: string | undefined, custom: VocabCard[]): VocabCard[] {
  const all = [...BUILTIN_CARDS, ...custom];
  if (!filter || filter === 'tout') return all;
  if (filter.startsWith('liste:')) {
    const name = filter.slice(6);
    return custom.filter((c) => (c.list || 'Mes mots') === name);
  }
  return all.filter((c) => c.deck === filter);
}

function filterTitle(filter?: string) {
  if (!filter || filter === 'tout') return 'Tous les paquets';
  if (filter.startsWith('liste:')) return `Liste « ${filter.slice(6)} »`;
  return DECK_BY_ID.get(filter)?.title ?? filter;
}

export function listNames(custom: VocabCard[]): string[] {
  return [...new Set(custom.map((c) => c.list || 'Mes mots'))].sort();
}

/** Cartes à revoir maintenant + nouvelles cartes du jour (points faibles d'abord). */
export function srsQueue(cards: VocabCard[], states: SrsState[], newLeft: number, now = Date.now()) {
  const byId = new Map(states.map((s) => [s.cardId, s]));
  const due = cards
    .filter((c) => {
      const s = byId.get(c.id);
      return s && s.due <= now;
    })
    .sort((a, b) => byId.get(a.id)!.due - byId.get(b.id)!.due);
  const deckRank = (c: VocabCard) => (c.custom ? -1 : DECK_BY_ID.get(c.deck)?.focus ? 0 : 1);
  const lvlRank = (c: VocabCard) => ['B1', 'B2', 'C1'].indexOf(c.level ?? 'B2');
  const fresh = cards
    .filter((c) => !byId.has(c.id))
    .sort((a, b) => deckRank(a) - deckRank(b) || lvlRank(a) - lvlRank(b))
    .slice(0, Math.max(0, newLeft));
  return { due, fresh };
}

async function newToday(): Promise<number> {
  const r = await getKv<{ date: string; n: number }>('newToday');
  return r?.date === todayKey() ? r.n : 0;
}

export function VocabIndex({ store }: { store: Store }) {
  const [introduced, setIntroduced] = useState(0);
  useEffect(() => {
    newToday().then(setIntroduced);
  }, [store.srs]);
  const all = [...BUILTIN_CARDS, ...store.cards];
  const q = srsQueue(all, store.srs, store.settings.newCardsPerDay - introduced);
  const scores = useMemo(() => topicScores(store.answers.filter((a) => a.source === 'srs' || a.source === 'vocab')), [store.answers]);
  const lists = listNames(store.cards);
  const known = (deck: string) =>
    store.srs.filter((s) => s.reps >= 2 && s.cardId.startsWith(deck + ':')).length;
  return (
    <div>
      <div className="page-head">
        <h1>Vocabulaire</h1>
        <p>Cartes en répétition espacée, exercices variés et tes propres listes de mots.</p>
      </div>
      <div className="card">
        <div className="row between">
          <div className="stat">
            <span className="v">{q.due.length + q.fresh.length}</span>
            <span className="l">cartes aujourd’hui ({q.due.length} à revoir, {q.fresh.length} nouvelles)</span>
          </div>
          <a className="btn primary" href="#/vocabulaire/revision/tout">Réviser les cartes</a>
        </div>
      </div>

      <div className="section">
        <div className="section-title">
          <h2>Paquets</h2>
        </div>
        <div className="card">
          <div className="list">
            {DECKS.map((d) => {
              const n = BUILTIN_CARDS.filter((c) => c.deck === d.id).length;
              const s = scores.get(d.id);
              return (
                <div className="list-item" key={d.id}>
                  <div className="grow">
                    <div className="row" style={{ gap: 6 }}>
                      <strong>{d.title}</strong>
                      {d.focus && <span className="badge focus">point faible</span>}
                    </div>
                    <div className="sub">{d.description}</div>
                    <div className="sub">
                      {known(d.id)} / {n} cartes bien connues
                      {s && s.n >= 3 ? ` · réussite récente ${Math.round(rate(s) * 100)} %` : ''}
                    </div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <a className="btn small" href={`#/vocabulaire/revision/${d.id}`}>Cartes</a>
                    <a className="btn small" href={`#/vocabulaire/exercices/${d.id}`}>Exercices</a>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="section">
        <div className="section-title">
          <h2>Exercices ciblés</h2>
        </div>
        <div className="grid grid-2">
          {VOCAB_SETS.map((s) => (
            <a className="card" key={s.id} href={`#/vocabulaire/serie/${s.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>
              <strong>{s.title}</strong>
              <div className="muted" style={{ fontSize: '0.9rem' }}>{s.summary}</div>
            </a>
          ))}
        </div>
      </div>

      <div className="section">
        <div className="section-title">
          <h2>Mes mots</h2>
          <a href="#/vocabulaire/mots">Gérer / ajouter →</a>
        </div>
        <div className="card">
          {lists.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              Ajoute les mots de ta lecture en cours : ils entreront dans tes révisions.{' '}
              <a href="#/vocabulaire/mots">Ajouter un mot</a>
            </p>
          ) : (
            <div className="list">
              {lists.map((l) => (
                <div className="list-item" key={l}>
                  <div className="grow">
                    <strong>{l}</strong>
                    <div className="sub">{store.cards.filter((c) => (c.list || 'Mes mots') === l).length} mots</div>
                  </div>
                  <a className="btn small" href={`#/vocabulaire/revision/liste:${encodeURIComponent(l)}`}>Cartes</a>
                  <a className="btn small" href={`#/vocabulaire/exercices/liste:${encodeURIComponent(l)}`}>Exercices</a>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function CardFace({ c, showGerman }: { c: VocabCard; showGerman: boolean }) {
  const deck = DECK_BY_ID.get(c.deck);
  if (!showGerman)
    return (
      <div className="flash">
        <div className="meta">{c.pos === 'nom' ? 'nom' : c.pos}{deck ? ` · ${deck.title}` : c.list ? ` · ${c.list}` : ''}</div>
        <div className="word" style={{ fontFamily: 'var(--font)', fontSize: '1.5rem' }}>{c.fr}</div>
      </div>
    );
  return (
    <div className="flash">
      <div className={`word ${c.article ? `art-${c.article}` : ''}`}>{displayNoun(c)}</div>
      {displayPlural(c) && <div className="meta">Pluriel : {displayPlural(c)}</div>}
      {displayForms(c) && <div className="meta">{displayForms(c)}</div>}
      {c.rektion && <div className="meta">{c.rektion}</div>}
      <div>{c.fr}</div>
      {c.ex && <div className="example">{c.ex}</div>}
      {c.exFr && <div className="meta">{c.exFr}</div>}
      {(c.syn?.length || c.ant?.length) && (
        <div className="meta">
          {c.syn?.length ? `≈ ${c.syn.join(', ')}` : ''}
          {c.syn?.length && c.ant?.length ? ' · ' : ''}
          {c.ant?.length ? `≠ ${c.ant.join(', ')}` : ''}
        </div>
      )}
    </div>
  );
}

export function VocabReview({ filter, store }: { filter?: string; store: Store }) {
  const dir = store.settings.cardDirection;
  const [queue, setQueue] = useState<VocabCard[] | null>(null);
  const [states, setStates] = useState<Map<string, SrsState>>(new Map());
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(0);

  // On construit la file une seule fois au chargement (pas à chaque réponse).
  useEffect(() => {
    if (!store.loaded || queue) return;
    (async () => {
      const introduced = await newToday();
      const cards = cardsFor(filter, store.cards);
      const q = srsQueue(cards, store.srs, store.settings.newCardsPerDay - introduced);
      setStates(new Map(store.srs.map((s) => [s.cardId, s])));
      setQueue([...q.due, ...shuffle(q.fresh)]);
    })();
  }, [store.loaded, filter, store.cards, store.srs, store.settings.newCardsPerDay, queue]);

  if (!queue) return <div className="empty">Chargement…</div>;
  const c = queue[0];

  const grade = async (g: Grade) => {
    const prev = states.get(c.id);
    const isNew = !prev;
    const next = review(prev ?? newSrs(c.id), g);
    await putSrs(next);
    if (isNew) {
      const n = await newToday();
      await setKv('newToday', { date: todayKey(), n: n + 1 });
    }
    await recordAnswer({
      source: 'srs',
      topic: c.deck,
      level: c.level,
      ex: { id: `srs:${c.id}`, type: 'gap', level: c.level ?? 'B2', q: c.fr, a: [[displayNoun(c)]] },
      correct: g > 0,
      given: '',
      noErrorLog: true,
    });
    setStates(new Map(states).set(c.id, next));
    setShown(false);
    setDone((d) => d + 1);
    // « à revoir » : la carte revient en fin de file pendant la séance
    setQueue((q) => {
      const rest = q!.slice(1);
      return g === 0 ? [...rest, c] : rest;
    });
  };

  return (
    <div>
      <a className="back" href="#/vocabulaire">← Vocabulaire</a>
      <div className="page-head">
        <h1>Cartes · {filterTitle(filter)}</h1>
        <p>{dir === 'fr-de' ? 'Trouve le mot allemand avec son article et son pluriel.' : 'Trouve le sens en français.'}</p>
      </div>
      {!c ? (
        <div className="card empty">
          <p><strong>Terminé pour aujourd’hui.</strong> {done ? `${done} cartes revues.` : 'Aucune carte à revoir.'}</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <a className="btn primary" href={`#/vocabulaire/exercices/${filter ?? 'tout'}`}>Faire des exercices</a>
            <a className="btn" href="#/vocabulaire">Retour</a>
          </div>
        </div>
      ) : (
        <div>
          <div className="progress-top">
            <span className="muted">{queue.length} restantes</span>
            <span className="badge">{states.get(c.id) ? 'révision' : 'nouvelle'}</span>
          </div>
          <div className="card">
            {dir === 'fr-de' ? (
              shown ? <CardFace c={c} showGerman /> : <CardFace c={c} showGerman={false} />
            ) : shown ? (
              <CardFace c={c} showGerman />
            ) : (
              <div className="flash">
                <div className={`word ${c.article ? `art-${c.article}` : ''}`}>{displayNoun(c)}</div>
              </div>
            )}
            {!shown ? (
              <button className="btn primary block" onClick={() => setShown(true)} autoFocus>
                Montrer la réponse
              </button>
            ) : (
              <div className="grades">
                {(['À revoir', 'Difficile', 'Bien', 'Facile'] as const).map((l, g) => (
                  <button key={l} className={`btn ${g === 2 ? 'primary' : ''}`} onClick={() => grade(g as Grade)}>
                    {l}
                    <small>{previewInterval(states.get(c.id) ?? newSrs(c.id), g as Grade)}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function VocabPractice({ filter, store }: { filter?: string; store: Store }) {
  const [seed, setSeed] = useState(0);
  const items = useMemo<SessionItem[]>(() => {
    if (!store.loaded) return [];
    const cards = cardsFor(filter, store.cards);
    return buildVocabSession(cards, 12).map(({ ex, card }) => ({
      ex,
      topic: card.deck,
      source: 'vocab' as const,
      label: DECK_BY_ID.get(card.deck)?.title ?? card.list,
    }));
  }, [store.loaded, filter, seed]);
  if (!store.loaded) return <div className="empty">Chargement…</div>;
  return (
    <div>
      <a className="back" href="#/vocabulaire">← Vocabulaire</a>
      <div className="page-head">
        <h1>Exercices · {filterTitle(filter)}</h1>
        <p>Article, pluriel, sens, traduction, mot en contexte, formes des verbes.</p>
      </div>
      <Session
        key={seed}
        items={items}
        actions={
          <>
            <button className="btn primary" onClick={() => setSeed((s) => s + 1)}>Nouvelle série</button>
            <a className="btn" href="#/vocabulaire">Retour</a>
          </>
        }
      />
    </div>
  );
}

export function VocabSet({ id }: { id: string }) {
  const set = VOCAB_SETS.find((s) => s.id === id);
  const [seed, setSeed] = useState(0);
  const items = useMemo<SessionItem[]>(
    () =>
      set
        ? shuffle(set.exercises)
            .slice(0, 12)
            .map((ex) => ({ ex, topic: set.deck ?? set.id, source: 'vocab' as const }))
        : [],
    [set, seed],
  );
  if (!set) return <NotFound />;
  return (
    <div>
      <a className="back" href="#/vocabulaire">← Vocabulaire</a>
      <div className="page-head">
        <h1>{set.title}</h1>
        <p>{set.summary}</p>
      </div>
      <Session
        key={seed}
        items={items}
        actions={
          <>
            <button className="btn primary" onClick={() => setSeed((s) => s + 1)}>Recommencer</button>
            <a className="btn" href="#/vocabulaire">Retour</a>
          </>
        }
      />
    </div>
  );
}

const EMPTY_FORM = { de: '', article: '', plural: '', pos: 'nom', fr: '', ex: '', list: '', prt: '', p2: '', aux: 'haben', prs3: '', rektion: '' };

export function MyWords({ store }: { store: Store }) {
  const [f, setF] = useState({ ...EMPTY_FORM, list: listNames(store.cards)[0] ?? 'Mes mots' });
  const [editing, setEditing] = useState<string | null>(null);
  const [filterList, setFilterList] = useState('');
  const lists = listNames(store.cards);
  const set = (k: keyof typeof EMPTY_FORM) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.de.trim() || !f.fr.trim()) return;
    const id = editing ?? `perso:${Date.now().toString(36)}`;
    const de = f.de.trim();
    const card: VocabCard = {
      id,
      de,
      article: (f.pos === 'nom' && f.article ? f.article : undefined) as VocabCard['article'],
      plural: f.pos === 'nom' && f.plural.trim() ? f.plural.trim().replace(/^die\s+/i, '') : undefined,
      pos: f.pos as VocabCard['pos'],
      fr: f.fr.trim(),
      ex: f.ex.trim() || undefined,
      rektion: f.rektion.trim() || undefined,
      forms:
        f.pos === 'verbe' && f.prt.trim() && f.p2.trim()
          ? { prs3: f.prs3.trim() || de.replace(/en$/, 't'), prt: f.prt.trim(), p2: f.p2.trim(), aux: f.aux as 'haben' | 'sein' }
          : undefined,
      deck: 'perso',
      custom: true,
      list: f.list.trim() || 'Mes mots',
      level: 'C1',
    };
    await putCard(card);
    setF({ ...EMPTY_FORM, list: card.list! });
    setEditing(null);
  };

  const edit = (c: VocabCard) => {
    setEditing(c.id);
    setF({
      de: c.de,
      article: c.article ?? '',
      plural: c.plural ?? '',
      pos: c.pos,
      fr: c.fr,
      ex: c.ex ?? '',
      list: c.list ?? 'Mes mots',
      prt: c.forms?.prt ?? '',
      p2: c.forms?.p2 ?? '',
      aux: c.forms?.aux ?? 'haben',
      prs3: c.forms?.prs3 ?? '',
      rektion: c.rektion ?? '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const shown = store.cards.filter((c) => !filterList || (c.list || 'Mes mots') === filterList).sort((a, b) => a.de.localeCompare(b.de, 'de'));

  return (
    <div>
      <a className="back" href="#/vocabulaire">← Vocabulaire</a>
      <div className="page-head">
        <h1>Mes mots</h1>
        <p>Ajoute les mots de tes lectures et range-les en listes (par exemple « Romulus », « Andorra »).</p>
      </div>
      <form className="card" onSubmit={save}>
        <h2>{editing ? 'Modifier le mot' : 'Ajouter un mot'}</h2>
        <div className="form-grid">
          <label className="field">Type
            <select value={f.pos} onChange={set('pos')}>
              <option value="nom">nom</option>
              <option value="verbe">verbe</option>
              <option value="adj">adjectif</option>
              <option value="adv">adverbe</option>
              <option value="connecteur">connecteur</option>
              <option value="expr">expression</option>
            </select>
          </label>
          {f.pos === 'nom' && (
            <label className="field">Article
              <select value={f.article} onChange={set('article')}>
                <option value="">—</option>
                <option value="der">der</option>
                <option value="die">die</option>
                <option value="das">das</option>
              </select>
            </label>
          )}
          <label className="field">Mot allemand *
            <input type="text" value={f.de} onChange={set('de')} placeholder={f.pos === 'nom' ? 'Anagnorisis' : 'vermählen'} required autoCapitalize="off" />
          </label>
          {f.pos === 'nom' && (
            <label className="field">Pluriel <span className="hint">« — » si aucun</span>
              <input type="text" value={f.plural} onChange={set('plural')} placeholder="Wörter" />
            </label>
          )}
          <label className="field">Traduction *
            <input type="text" value={f.fr} onChange={set('fr')} required />
          </label>
          <label className="field">Liste
            <input type="text" value={f.list} onChange={set('list')} list="lists" />
            <datalist id="lists">{lists.map((l) => <option key={l} value={l} />)}</datalist>
          </label>
        </div>
        {f.pos === 'verbe' && (
          <div className="form-grid" style={{ marginTop: 12 }}>
            <label className="field">er (présent)<input type="text" value={f.prs3} onChange={set('prs3')} placeholder="trifft" /></label>
            <label className="field">Präteritum<input type="text" value={f.prt} onChange={set('prt')} placeholder="traf" /></label>
            <label className="field">Partizip II<input type="text" value={f.p2} onChange={set('p2')} placeholder="getroffen" /></label>
            <label className="field">Auxiliaire
              <select value={f.aux} onChange={set('aux')}><option>haben</option><option>sein</option></select>
            </label>
            <label className="field">Préposition / cas<input type="text" value={f.rektion} onChange={set('rektion')} placeholder="auf + Akk." /></label>
          </div>
        )}
        <label className="field" style={{ marginTop: 12 }}>Exemple en contexte (citation de la lecture)
          <input type="text" value={f.ex} onChange={set('ex')} />
        </label>
        <div className="ex-actions">
          <button className="btn primary" type="submit">{editing ? 'Enregistrer' : 'Ajouter'}</button>
          {editing && <button className="btn ghost" type="button" onClick={() => { setEditing(null); setF({ ...EMPTY_FORM, list: f.list }); }}>Annuler</button>}
        </div>
      </form>

      <div className="section">
        <div className="section-title">
          <h2>{store.cards.length} mots</h2>
          {lists.length > 1 && (
            <select value={filterList} onChange={(e) => setFilterList(e.target.value)} style={{ width: 'auto' }}>
              <option value="">Toutes les listes</option>
              {lists.map((l) => <option key={l}>{l}</option>)}
            </select>
          )}
        </div>
        <div className="card">
          {shown.length === 0 ? (
            <div className="empty">Aucun mot pour l’instant.</div>
          ) : (
            <div className="list">
              {shown.map((c) => (
                <div className="list-item" key={c.id}>
                  <div className="grow">
                    <strong>{displayNoun(c)}</strong>{c.plural ? <span className="muted"> · {displayPlural(c)}</span> : null}
                    <div className="sub">{c.fr} · <em>{c.list}</em></div>
                  </div>
                  <button className="btn small" onClick={() => edit(c)}>Modifier</button>
                  <button className="btn small danger" onClick={() => confirm(`Supprimer « ${c.de} » ?`) && deleteCard(c.id)}>✕</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

