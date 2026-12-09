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
import { t, tEn } from '../lib/i18n';
import { subject as subjectConf } from '../lib/subject';
const SUBJ_V = subjectConf();
const IS_DE = SUBJ_V.id === 'de';
const WORD_LABEL = SUBJ_V.id === 'en' ? 'Mot anglais' : 'Mot ou expression';
const WORD_PH = SUBJ_V.id === 'en' ? 'foreshadowing' : 'hypallage';
import { Icon } from '../components/Icon';

/** Filtre : « tout », un deck, ou « liste:Nom » (mots personnels). */
export function cardsFor(filter: string | undefined, custom: VocabCard[]): VocabCard[] {
  const all = [...BUILTIN_CARDS, ...custom];
  if (!filter || filter === 'tout') return all;
  if (filter.startsWith('liste:')) {
    const name = filter.slice(6);
    return custom.filter((c) => (c.list || t('Mes mots', 'Meine Wörter')) === name);
  }
  return all.filter((c) => c.deck === filter);
}

const POS_LABEL: Record<string, string> = {
  nom: t('nom', 'Nomen'),
  verbe: t('verbe', 'Verb'),
  adj: t('adjectif', 'Adjektiv'),
  adv: t('adverbe', 'Adverb'),
  connecteur: t('connecteur', 'Konnektor'),
  expr: t('expression', 'Ausdruck'),
};

function filterTitle(filter?: string) {
  if (!filter || filter === 'tout') return t('Tous les paquets', 'Alle Stapel');
  if (filter.startsWith('liste:')) return t(`Liste « ${filter.slice(6)} »`, `Liste „${filter.slice(6)}“`, `List “${filter.slice(6)}”`);
  return DECK_BY_ID.get(filter)?.title ?? filter;
}

export function listNames(custom: VocabCard[]): string[] {
  return [...new Set(custom.map((c) => c.list || t('Mes mots', 'Meine Wörter')))].sort();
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
        <h1>{t('Vocabulaire', 'Wortschatz')}</h1>
        <p>{t('Cartes en répétition espacée, exercices variés et tes propres listes de mots.', 'Karteikarten mit verteilter Wiederholung, abwechslungsreiche Übungen und eigene Wortlisten.')}</p>
      </div>
      <div className="card">
        <div className="row between">
          <div className="stat">
            <span className="v">{q.due.length + q.fresh.length}</span>
            <span className="l">{t('cartes aujourd’hui', 'Karten heute')} ({q.due.length} {t('à revoir', 'fällig')}, {q.fresh.length} {t('nouvelles', 'neu')})</span>
          </div>
          <a className="btn primary" href="#/vocabulaire/revision/tout">{t('Réviser les cartes', 'Karten wiederholen')}</a>
        </div>
      </div>

      <div className="section">
        <div className="section-title">
          <h2>{t('Paquets', 'Stapel')}</h2>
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
                      {d.focus && <span className="badge focus">{t('point faible', 'Schwäche')}</span>}
                    </div>
                    <div className="sub">{d.description}</div>
                    <div className="sub">
                      {known(d.id)} / {n} {t('cartes bien connues', 'Karten gut bekannt')}
                      {s && s.n >= 3 ? ` · ${t('réussite récente', 'zuletzt richtig')} ${Math.round(rate(s) * 100)} %` : ''}
                    </div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <a className="btn small" href={`#/vocabulaire/revision/${d.id}`}>{t('Cartes', 'Karten')}</a>
                    <a className="btn small" href={`#/vocabulaire/exercices/${d.id}`}>{t('Exercices', 'Übungen')}</a>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="section">
        <div className="section-title">
          <h2>{t('Exercices ciblés', 'Gezielte Übungen')}</h2>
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
          <h2>{t('Mes mots', 'Meine Wörter')}</h2>
          <a href="#/vocabulaire/mots">{t('Gérer / ajouter →', 'Verwalten / hinzufügen →')}</a>
        </div>
        <div className="card">
          {lists.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              {t('Ajoute les mots de ta lecture en cours : ils entreront dans tes révisions.', 'Füge die Wörter deiner aktuellen Lektüre hinzu: Sie kommen in deine Wiederholungen.')}{' '}
              <a href="#/vocabulaire/mots">{t('Ajouter un mot', 'Wort hinzufügen')}</a>
            </p>
          ) : (
            <div className="list">
              {lists.map((l) => (
                <div className="list-item" key={l}>
                  <div className="grow">
                    <strong>{l}</strong>
                    <div className="sub">{store.cards.filter((c) => (c.list || t('Mes mots', 'Meine Wörter')) === l).length} {t('mots', 'Wörter')}</div>
                  </div>
                  <a className="btn small" href={`#/vocabulaire/revision/liste:${encodeURIComponent(l)}`}>{t('Cartes', 'Karten')}</a>
                  <a className="btn small" href={`#/vocabulaire/exercices/liste:${encodeURIComponent(l)}`}>{t('Exercices', 'Übungen')}</a>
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
        <div className="meta">{POS_LABEL[c.pos] ?? c.pos}{deck ? ` · ${deck.title}` : c.list ? ` · ${c.list}` : ''}</div>
        <div className="word" style={{ fontFamily: 'var(--font)', fontSize: '1.5rem' }}>{c.fr}</div>
      </div>
    );
  return (
    <div className="flash">
      <div className={`word ${c.article ? `art-${c.article}` : ''}`}>{displayNoun(c)}</div>
      {displayPlural(c) && <div className="meta">{t('Pluriel', 'Plural')}: {displayPlural(c)}</div>}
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

  if (!queue) return <div className="empty">{t('Chargement…', 'Laden…')}</div>;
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
      <a className="back" href="#/vocabulaire">{t('← Vocabulaire', '← Wortschatz')}</a>
      <div className="page-head">
        <h1>{t('Cartes', 'Karten')} · {filterTitle(filter)}</h1>
        <p>{dir === 'fr-de' ? (IS_DE ? t('Trouve le mot allemand avec son article et son pluriel.', 'Finde das deutsche Wort mit Artikel und Plural.') : SUBJ_V.id === 'fr' ? tEn('Trouve le mot à partir de sa définition.', 'Find the word from its definition.') : tEn('Trouve le mot anglais.', 'Find the English word.')) : (SUBJ_V.id === 'fr' ? tEn('Retrouve la définition.', 'Find the definition.') : t('Trouve le sens en français.', 'Finde die Bedeutung auf Französisch.'))}</p>
      </div>
      {!c ? (
        <div className="card empty">
          <p><strong>{t('Terminé pour aujourd’hui.', 'Fertig für heute.')}</strong> {done ? t(`${done} cartes revues.`, `${done} Karten wiederholt.`, `${done} cards reviewed.`) : t('Aucune carte à revoir.', 'Keine Karten fällig.')}</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <a className="btn primary" href={`#/vocabulaire/exercices/${filter ?? 'tout'}`}>{t('Faire des exercices', 'Übungen machen')}</a>
            <a className="btn" href="#/vocabulaire">{t('Retour', 'Zurück')}</a>
          </div>
        </div>
      ) : (
        <div>
          <div className="progress-top">
            <span className="muted">{queue.length} {t('restantes', 'übrig')}</span>
            <span className="badge">{states.get(c.id) ? t('révision', 'Wiederholung') : t('nouvelle', 'neu')}</span>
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
                {t('Montrer la réponse', 'Antwort zeigen')}
              </button>
            ) : (
              <div className="grades">
                {[t('À revoir', 'Nochmal'), t('Difficile', 'Schwer'), t('Bien', 'Gut'), t('Facile', 'Leicht')].map((l, g) => (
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
  if (!store.loaded) return <div className="empty">{t('Chargement…', 'Laden…')}</div>;
  return (
    <div>
      <a className="back" href="#/vocabulaire">{t('← Vocabulaire', '← Wortschatz')}</a>
      <div className="page-head">
        <h1>{t('Exercices', 'Übungen')} · {filterTitle(filter)}</h1>
        <p>{t('Article, pluriel, sens, traduction, mot en contexte, formes des verbes.', 'Artikel, Plural, Bedeutung, Übersetzung, Wort im Kontext, Verbformen.')}</p>
      </div>
      <Session
        key={seed}
        items={items}
        actions={
          <>
            <button className="btn primary" onClick={() => setSeed((s) => s + 1)}>{t('Nouvelle série', 'Neue Serie')}</button>
            <a className="btn" href="#/vocabulaire">{t('Retour', 'Zurück')}</a>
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
      <a className="back" href="#/vocabulaire">{t('← Vocabulaire', '← Wortschatz')}</a>
      <div className="page-head">
        <h1>{set.title}</h1>
        <p>{set.summary}</p>
      </div>
      <Session
        key={seed}
        items={items}
        actions={
          <>
            <button className="btn primary" onClick={() => setSeed((s) => s + 1)}>{t('Recommencer', 'Nochmal')}</button>
            <a className="btn" href="#/vocabulaire">{t('Retour', 'Zurück')}</a>
          </>
        }
      />
    </div>
  );
}

const EMPTY_FORM = { de: '', article: '', plural: '', pos: 'nom', fr: '', ex: '', list: '', prt: '', p2: '', aux: 'haben', prs3: '', rektion: '' };

export function MyWords({ store }: { store: Store }) {
  const [f, setF] = useState({ ...EMPTY_FORM, list: listNames(store.cards)[0] ?? t('Mes mots', 'Meine Wörter') });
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
      list: f.list.trim() || t('Mes mots', 'Meine Wörter'),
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
      list: c.list ?? t('Mes mots', 'Meine Wörter'),
      prt: c.forms?.prt ?? '',
      p2: c.forms?.p2 ?? '',
      aux: c.forms?.aux ?? 'haben',
      prs3: c.forms?.prs3 ?? '',
      rektion: c.rektion ?? '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const shown = store.cards.filter((c) => !filterList || (c.list || t('Mes mots', 'Meine Wörter')) === filterList).sort((a, b) => a.de.localeCompare(b.de, 'de'));

  return (
    <div>
      <a className="back" href="#/vocabulaire">{t('← Vocabulaire', '← Wortschatz')}</a>
      <div className="page-head">
        <h1>{t('Mes mots', 'Meine Wörter')}</h1>
        <p>{t('Ajoute les mots de tes lectures et range-les en listes (par exemple « Romulus », « Andorra »).', 'Füge Wörter aus deinen Lektüren hinzu und ordne sie in Listen (zum Beispiel „Romulus“, „Andorra“).')}</p>
      </div>
      <form className="card" onSubmit={save}>
        <h2>{editing ? t('Modifier le mot', 'Wort bearbeiten') : t(t('Ajouter un mot', 'Wort hinzufügen'), 'Wort hinzufügen')}</h2>
        <div className="form-grid">
          <label className="field">{t('Type', 'Wortart')}
            <select value={f.pos} onChange={set('pos')}>
              <option value="nom">{t('nom', 'Nomen')}</option>
              <option value="verbe">{t('verbe', 'Verb')}</option>
              <option value="adj">{t('adjectif', 'Adjektiv')}</option>
              <option value="adv">{t('adverbe', 'Adverb')}</option>
              <option value="connecteur">{t('connecteur', 'Konnektor')}</option>
              <option value="expr">{t('expression', 'Ausdruck')}</option>
            </select>
          </label>
          {f.pos === 'nom' && IS_DE && (
            <label className="field">{t('Article', 'Artikel')}
              <select value={f.article} onChange={set('article')}>
                <option value="">—</option>
                <option value="der">der</option>
                <option value="die">die</option>
                <option value="das">das</option>
              </select>
            </label>
          )}
          <label className="field">{IS_DE ? t('Mot allemand', 'Deutsches Wort') : WORD_LABEL} *
            <input type="text" value={f.de} onChange={set('de')} placeholder={IS_DE ? (f.pos === 'nom' ? 'Anagnorisis' : 'vermählen') : WORD_PH} required autoCapitalize="off" />
          </label>
          {f.pos === 'nom' && IS_DE && (
            <label className="field">{t('Pluriel', 'Plural')} <span className="hint">{t('« — » si aucun', '„—“ wenn keiner')}</span>
              <input type="text" value={f.plural} onChange={set('plural')} placeholder="Wörter" />
            </label>
          )}
          <label className="field">{SUBJ_V.id === 'fr' ? 'Définition' : t('Traduction (français)', 'Übersetzung (Französisch)')} *
            <input type="text" value={f.fr} onChange={set('fr')} required />
          </label>
          <label className="field">{t('Liste', 'Liste')}
            <input type="text" value={f.list} onChange={set('list')} list="lists" />
            <datalist id="lists">{lists.map((l) => <option key={l} value={l} />)}</datalist>
          </label>
        </div>
        {f.pos === 'verbe' && IS_DE && (
          <div className="form-grid" style={{ marginTop: 12 }}>
            <label className="field">{t('er (présent)', 'er (Präsens)')}<input type="text" value={f.prs3} onChange={set('prs3')} placeholder="trifft" /></label>
            <label className="field">Präteritum<input type="text" value={f.prt} onChange={set('prt')} placeholder="traf" /></label>
            <label className="field">Partizip II<input type="text" value={f.p2} onChange={set('p2')} placeholder="getroffen" /></label>
            <label className="field">{t('Auxiliaire', 'Hilfsverb')}
              <select value={f.aux} onChange={set('aux')}><option>haben</option><option>sein</option></select>
            </label>
            <label className="field">{t('Préposition / cas', 'Präposition / Kasus')}<input type="text" value={f.rektion} onChange={set('rektion')} placeholder="auf + Akk." /></label>
          </div>
        )}
        <label className="field" style={{ marginTop: 12 }}>{t('Exemple en contexte (citation de la lecture)', 'Beispiel im Kontext (Zitat aus der Lektüre)')}
          <input type="text" value={f.ex} onChange={set('ex')} />
        </label>
        <div className="ex-actions">
          <button className="btn primary" type="submit">{editing ? t('Enregistrer', 'Speichern') : t('Ajouter', 'Hinzufügen')}</button>
          {editing && <button className="btn ghost" type="button" onClick={() => { setEditing(null); setF({ ...EMPTY_FORM, list: f.list }); }}>{t('Annuler', 'Abbrechen')}</button>}
        </div>
      </form>

      <div className="section">
        <div className="section-title">
          <h2>{store.cards.length} {t('mots', 'Wörter')}</h2>
          {lists.length > 1 && (
            <select value={filterList} onChange={(e) => setFilterList(e.target.value)} style={{ width: 'auto' }}>
              <option value="">{t('Toutes les listes', 'Alle Listen')}</option>
              {lists.map((l) => <option key={l}>{l}</option>)}
            </select>
          )}
        </div>
        <div className="card">
          {shown.length === 0 ? (
            <div className="empty">{t('Aucun mot pour l’instant.', 'Noch keine Wörter.')}</div>
          ) : (
            <div className="list">
              {shown.map((c) => (
                <div className="list-item" key={c.id}>
                  <div className="grow">
                    <strong>{displayNoun(c)}</strong>{c.plural ? <span className="muted"> · {displayPlural(c)}</span> : null}
                    <div className="sub">{c.fr} · <em>{c.list}</em></div>
                  </div>
                  <button className="btn small" onClick={() => edit(c)}>{t('Modifier', 'Bearbeiten')}</button>
                  <button className="btn small danger" onClick={() => confirm(t(`Supprimer « ${c.de} » ?`, `„${c.de}“ löschen?`, `Delete “${c.de}”?`)) && deleteCard(c.id)}><Icon name="x" size={16} /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

