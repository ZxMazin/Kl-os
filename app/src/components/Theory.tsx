import { useEffect, useMemo, useState } from 'react';
import type { Exercise, GrammarTopic, RuleBlock, VocabCard } from '../lib/types';
import { ExerciseView } from './ExerciseView';
import { RuleSheet } from './Rich';
import { speak, ttsAvailable } from '../lib/speech';
import { displayForms, displayNoun, displayPlural } from '../lib/content';
import { t } from '../lib/i18n';
import { Icon } from './Icon';

/** Découpe une fiche en pages : une nouvelle page à chaque sous-titre. */
export function splitRule(rule: RuleBlock[]): RuleBlock[][] {
  const pages: RuleBlock[][] = [];
  let cur: RuleBlock[] = [];
  for (const b of rule) {
    if ('h' in b && cur.length) {
      pages.push(cur);
      cur = [];
    }
    cur.push(b);
  }
  if (cur.length) pages.push(cur);
  // fusionne les toutes petites pages (un seul paragraphe) avec la suivante
  const out: RuleBlock[][] = [];
  for (const p of pages) {
    const prev = out[out.length - 1];
    if (prev && prev.length === 1 && 'h' in prev[0]) prev.push(...p);
    else out.push(p);
  }
  return out;
}

/** Théorie en pages avant les exercices. */
export function TheoryPager({ topic, onDone, intro }: { topic: GrammarTopic; onDone: () => void; intro?: string }) {
  const pages = useMemo(() => splitRule(topic.rule), [topic]);
  const [i, setI] = useState(0);
  const last = i === pages.length - 1;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        last ? onDone() : setI((x) => x + 1);
      } else if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [last, onDone]);
  useEffect(() => {
    document.querySelector('.lesson-screen')?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [i]);
  return (
    <div className="theory">
      <div className="row between" style={{ marginBottom: 6 }}>
        <span className="badge lvl"><Icon name="book" size={14} /> {t('Théorie', 'Theorie')}</span>
        <span className="muted" style={{ fontWeight: 800 }}>{i + 1} / {pages.length}</span>
      </div>
      <h1 className="lesson-title" style={{ marginBottom: 6 }}>{topic.title}</h1>
      {i === 0 && <p className="muted" style={{ fontWeight: 700, marginTop: 0 }}>{intro ?? topic.summary}</p>}
      <div className="dots" aria-hidden="true">
        {pages.map((_, k) => <span key={k} className={k === i ? 'on' : k < i ? 'seen' : ''} onClick={() => setI(k)} />)}
      </div>
      <div className="card raised theory-page" key={i}>
        <RuleSheet blocks={pages[i]} speak={ttsAvailable() ? (x) => speak(x) : undefined} />
      </div>
      <div className="check-actions ex-actions theory-actions">
        <button className="btn ghost" onClick={onDone}>{t('Passer', 'Überspringen')}</button>
        <span style={{ flex: 1 }} />
        {i > 0 && <button className="btn" onClick={() => setI(i - 1)}>←</button>}
        <button className="btn primary lg" autoFocus onClick={() => (last ? onDone() : setI(i + 1))}>
          {last ? t('Aux exercices !', 'Zu den Übungen!') : t('Suivant', 'Weiter')}
        </button>
      </div>
    </div>
  );
}

/** Aperçu des mots avant une leçon de vocabulaire. */
export function VocabPreview({ cards, title, onDone }: { cards: VocabCard[]; title: string; onDone: () => void }) {
  return (
    <div className="theory">
      <span className="badge lvl"><Icon name="cards" size={14} /> {t('Nouveaux mots', 'Neue Wörter')}</span>
      <h1 className="lesson-title" style={{ marginBottom: 6 }}>{title}</h1>
      <p className="muted" style={{ fontWeight: 700, marginTop: 0 }}>{t(`Lis ces ${cards.length} mots (touche le haut-parleur pour les écouter), puis entraîne-toi.`, `Lies diese ${cards.length} Wörter (tippe auf den Lautsprecher, um sie zu hören) und übe dann.`, `Read these ${cards.length} words (tap the speaker to hear them), then practise.`)}</p>
      <div className="card raised">
        <div className="list">
          {cards.map((c) => (
            <div className="list-item" key={c.id} style={{ alignItems: 'flex-start' }}>
              {ttsAvailable() && (
                <button className="ex-speak" aria-label={`${t('Écouter', 'Anhören')} ${c.de}`} onClick={() => speak(displayNoun(c))}><Icon name="speaker" size={16} /></button>
              )}
              <div className="grow">
                <div>
                  <strong className={c.article ? `art-${c.article}` : ''} style={{ fontSize: '1.08rem' }}>{displayNoun(c)}</strong>
                  {displayPlural(c) && <span className="muted"> · {displayPlural(c)}</span>}
                  <span> — {c.fr}</span>
                </div>
                {displayForms(c) && <div className="sub">{displayForms(c)}{c.rektion ? ` · ${c.rektion}` : ''}</div>}
                {!displayForms(c) && c.rektion && <div className="sub">{c.rektion}</div>}
                {c.ex && <div className="sub" style={{ fontStyle: 'italic' }}>{c.ex}</div>}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="check-actions ex-actions theory-actions">
        <button className="btn ghost" onClick={onDone}>{t('Passer', 'Überspringen')}</button>
        <span style={{ flex: 1 }} />
        <button className="btn primary lg" autoFocus onClick={onDone}>{t('Aux exercices !', 'Zu den Übungen!')}</button>
      </div>
    </div>
  );
}

/** Petite introduction (séries d'exercices sans fiche). */
export function IntroCard({ icon, title, text, onDone }: { icon: string; title: string; text: string; onDone: () => void }) {
  return (
    <div className="theory" style={{ textAlign: 'center', paddingTop: 30 }}>
      <div style={{ color: 'var(--primary)' }}><Icon name={icon} size={52} stroke={1.5} /></div>
      <h1 className="lesson-title">{title}</h1>
      <p style={{ fontWeight: 700 }}>{text}</p>
      <div className="check-actions ex-actions theory-actions">
        <span style={{ flex: 1 }} />
        <button className="btn primary lg" autoFocus onClick={onDone}>{t('Commencer', 'Starten')}</button>
      </div>
    </div>
  );
}

/**
 * « Devine d'abord » : deux questions AVANT la théorie, sans note ni carnet d'erreurs.
 * Effet du prétest : chercher une réponse avant d'apprendre la règle (même en se trompant)
 * prépare l'attention et améliore la mémorisation de la règle qui suit.
 */
export function PreTest({ items, onDone }: { items: Exercise[]; onDone: () => void }) {
  const [i, setI] = useState(-1);
  if (i === -1)
    return (
      <div className="theory" style={{ textAlign: 'center', paddingTop: 30 }}>
        <div style={{ color: 'var(--primary)' }}><Icon name="help" size={52} stroke={1.5} /></div>
        <h1 className="lesson-title">{t('Devine d’abord !', 'Rate zuerst!')}</h1>
        <p style={{ fontWeight: 700 }}>
          {t(
            `${items.length} question${items.length > 1 ? 's' : ''} avant la règle. Tu ne connais pas encore la réponse ? Normal : essaie quand même. Chercher avant d’apprendre aide à mieux retenir. Ça ne compte pas dans ta note.`,
            `${items.length} Frage${items.length > 1 ? 'n' : ''} vor der Regel. Du kennst die Antwort noch nicht? Kein Problem: Versuch es trotzdem. Wer zuerst rät, merkt sich die Regel besser. Es zählt nicht für die Note.`,
            `${items.length} question${items.length > 1 ? 's' : ''} before the rule. Don’t know the answer yet? That’s normal: have a go anyway. Trying before learning helps you remember better. It doesn’t count towards your mark.`,
          )}
        </p>
        <div className="check-actions ex-actions theory-actions">
          <button className="btn ghost" onClick={onDone}>{t('Passer', 'Überspringen')}</button>
          <span style={{ flex: 1 }} />
          <button className="btn primary lg" autoFocus onClick={() => setI(0)}>{t('Essayer', 'Versuchen')}</button>
        </div>
      </div>
    );
  return (
    <div>
      <div className="row" style={{ marginBottom: 8 }}>
        <span className="badge warn">{t('Prétest', 'Vortest')} · {i + 1} / {items.length}</span>
        <span className="muted" style={{ fontSize: '0.85rem' }}>{t('ne compte pas', 'zählt nicht')}</span>
      </div>
      <ExerciseView key={i} ex={items[i]} onDone={() => (i + 1 < items.length ? setI(i + 1) : onDone())} />
    </div>
  );
}
