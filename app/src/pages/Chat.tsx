// Discussion avec l'IA : conversation à l'oral (micro + voix) ou à l'écrit, bilan à la fin.
import { useEffect, useRef, useState } from 'react';
import { BOOK_BY_ID, DISCUSSIONS, DISCUSSION_BY_ID, TOPIC_BY_ID, type Discussion } from '../lib/content';
import { applyBilan, chatBilan, chatHistory, chatTurn, clearCurrent, loadCurrent, saveCurrent, saveFinished, type ChatSession } from '../lib/chat';
import { aiAvailable } from '../lib/writing';
import { dictationHint, isIOS, listen, recognitionAvailable, speak, ttsAvailable, type Listening } from '../lib/speech';
import { levelShort, subject, subjectId } from '../lib/subject';
import { wrongLanguage } from '../lib/langdetect';
import { dateFmt, tEn } from '../lib/i18n';
import { Icon } from '../components/Icon';
import { Rich } from '../components/Rich';
import { AiFeedback } from './Write';

const MIN_TURNS = 3;
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

function NoAi() {
  return (
    <div className="card">
      <p style={{ margin: 0 }}>
        {tEn('La discussion avec l’IA n’est pas activée sur ce serveur : il faut une clé d’API (voir api/config.php, réglage de l’administrateur).', 'AI chat isn’t enabled on this server: it needs an API key (see api/config.php, an administrator setting).')}
      </p>
    </div>
  );
}

export function ChatIndex() {
  const [ai, setAi] = useState<boolean | null>(null);
  const [hist, setHist] = useState<ChatSession[]>([]);
  useEffect(() => {
    aiAvailable().then(setAi);
    chatHistory().then(setHist);
  }, []);
  return (
    <div>
      <div className="page-head">
        <h1>{tEn('Discuter avec l’IA', 'Chat with the AI')}</h1>
        <p>
          {tEn(
            `Une vraie conversation en ${subject().name.toLowerCase()} : l’IA joue un rôle (camarade, examinateur, personnage d’une œuvre), te répond et te relance. Parle au micro ou écris. À la fin, un bilan sépare la langue, le contenu et la communication, et tes erreurs vont dans ton carnet.`,
            'A real conversation in English: the AI plays a role (classmate, examiner, character from a book), answers you and keeps the conversation going. Speak into the mic or type. At the end, the feedback separates language, content and communication, and your mistakes go into your notebook.',
          )}
        </p>
      </div>
      {ai === false && <NoAi />}
      <div className="group-list">
        {DISCUSSIONS.map((d) => (
          <a key={d.id} className="lesson-row" href={`#/discussion/${d.id}`}>
            <span className="lesson-ic"><Icon name={d.icon ?? 'message'} size={20} /></span>
            <span className="lesson-txt">
              <span className="lesson-title-row">{d.title} <span className="badge lvl">{levelShort(d.level)}</span></span>
              <span className="lesson-sub">{d.goal}</span>
            </span>
            <span className="chev">›</span>
          </a>
        ))}
      </div>
      {hist.length > 0 && (
        <div className="section">
          <h2>{tEn('Mes discussions', 'My conversations')}</h2>
          <div className="group-list">
            {hist.slice(0, 20).map((s) => (
              <a key={s.id} className="lesson-row" href={`#/discussion/bilan/${s.id}`}>
                <span className="lesson-ic"><Icon name="message" size={20} /></span>
                <span className="lesson-txt">
                  <span className="lesson-title-row">{s.title}</span>
                  <span className="lesson-sub">{dateFmt(s.ts)} · {s.messages.filter((m) => m.role === 'user').length} {tEn('réponses', 'replies')}</span>
                </span>
                {s.bilan && <span className="badge lvl">{s.bilan.note}</span>}
                <span className="chev">›</span>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Discussion terminée : transcription et bilan. */
export function ChatReview({ id }: { id: string }) {
  const [s, setS] = useState<ChatSession | null | undefined>(undefined);
  useEffect(() => {
    chatHistory().then((h) => setS(h.find((x) => x.id === id) ?? null));
  }, [id]);
  if (s === undefined) return null;
  if (!s) return <div className="empty">{tEn('Discussion introuvable.', 'Conversation not found.')}</div>;
  return (
    <div>
      <a className="back" href="#/discussion">← {tEn('Discussions', 'Conversations')}</a>
      <div className="page-head"><h1>{s.title}</h1><p className="muted">{dateFmt(s.ts)}</p></div>
      <Transcript messages={s.messages} />
      {s.bilan && <AiFeedback c={s.bilan} />}
    </div>
  );
}

function Transcript({ messages, speakIt }: { messages: ChatSession['messages']; speakIt?: (t: string) => void }) {
  return (
    <div className="chat-log">
      {messages.map((m, i) => (
        <div key={i} className={`chat-msg ${m.role === 'user' ? 'me' : 'ai'}`}>
          <div className="chat-bubble">
            {m.text}
            {m.role === 'assistant' && speakIt && (
              <button className="chat-say" aria-label={tEn('Réécouter', 'Listen again')} title={tEn('Réécouter', 'Listen again')} onClick={() => speakIt(m.text)}><Icon name="speaker" size={16} /></button>
            )}
          </div>
          {m.corrections && m.corrections.length > 0 && (
            <div className="chat-corr">
              {m.corrections.map((c, k) => (
                <div key={k}><del>{c.extrait}</del> → <ins>{c.correction}</ins> <span className="muted">— {c.explication}</span></div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function ChatPage({ id }: { id: string }) {
  const d = DISCUSSION_BY_ID.get(id);
  const [ai, setAi] = useState<boolean | null>(null);
  const [s, setS] = useState<ChatSession | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [corr, setCorr] = useState(() => localStorage.getItem('kleos-chat-corr') === '1');
  const [voice, setVoice] = useState(() => localStorage.getItem('kleos-chat-voice') !== '0');
  const [mic, setMic] = useState(false);
  const [added, setAdded] = useState<number | null>(null);
  const lis = useRef<Listening | null>(null);
  const end = useRef<HTMLDivElement>(null);

  const fresh = (dd: Discussion): ChatSession => ({ id: newId(), discussion: dd.id, title: dd.title, ts: Date.now(), messages: [{ role: 'assistant', text: dd.opening }] });

  useEffect(() => {
    aiAvailable().then(setAi);
    if (!d) return;
    loadCurrent(d.id).then((c) => setS(c && !c.bilan ? c : fresh(d)));
    return () => {
      lis.current?.stop();
      window.speechSynthesis?.cancel();
    };
  }, [id]);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [s?.messages.length, busy]);

  if (!d) return <div className="empty">{tEn('Discussion introuvable.', 'Conversation not found.')}</div>;
  if (!s) return null;
  const book = d.book ? BOOK_BY_ID.get(d.book) : undefined;
  const userTurns = s.messages.filter((m) => m.role === 'user').length;
  const say = (t: string) => voice && ttsAvailable() && speak(t);

  const update = async (next: ChatSession) => {
    setS(next);
    await saveCurrent(next);
  };

  const send = async () => {
    const text = input.trim();
    if (!text || busy || s.ended) return;
    const wrong = wrongLanguage(text, subjectId());
    if (wrong) {
      setErr(wrong);
      return;
    }
    lis.current?.stop();
    setErr('');
    setInput('');
    const withUser: ChatSession = { ...s, messages: [...s.messages, { role: 'user', text }] };
    await update(withUser);
    setBusy(true);
    try {
      const r = await chatTurn(d, withUser.messages, corr);
      const msgs = withUser.messages.slice();
      if (r.turn.corrections.length) msgs[msgs.length - 1] = { ...msgs[msgs.length - 1], corrections: r.turn.corrections };
      msgs.push({ role: 'assistant', text: r.turn.reponse });
      await update({ ...withUser, messages: msgs, ended: r.turn.fin });
      say(r.turn.reponse);
    } catch (e: any) {
      setErr(e?.message ?? tEn('L’IA ne répond pas.', 'The AI isn’t responding.'));
      setInput(text);
      await update(s);
    } finally {
      setBusy(false);
    }
  };

  const toggleMic = () => {
    if (mic) {
      lis.current?.stop();
      return;
    }
    window.speechSynthesis?.cancel();
    setErr('');
    const before = input.trim();
    setMic(true);
    lis.current = listen((t) => setInput((before ? before + ' ' : '') + t), 60000, true);
    lis.current.result
      .then((t) => (t ? setInput((before ? before + ' ' : '') + t) : setErr(`${tEn('Je n’ai rien entendu.', 'I didn’t hear anything.')} ${dictationHint()}`)))
      .catch((e) => setErr(`${e.message} ${isIOS() ? dictationHint() : ''}`.trim()))
      .finally(() => setMic(false));
  };

  const finish = async () => {
    setBusy(true);
    setErr('');
    try {
      const r = await chatBilan(d, s.messages);
      const done: ChatSession = { ...s, ended: true, bilan: r.correction, ts: Date.now() };
      setS(done);
      await saveFinished(done);
      await clearCurrent(d.id);
      setAdded(await applyBilan(d, done, r.correction));
      window.speechSynthesis?.cancel();
    } catch (e: any) {
      setErr(e?.message ?? tEn('Le bilan a échoué.', 'The feedback failed.'));
    } finally {
      setBusy(false);
    }
  };

  const restart = async () => {
    if (userTurns > 0 && !s.bilan && !confirm(tEn('Recommencer la discussion ? La conversation en cours sera effacée.', 'Start the conversation again? The current conversation will be deleted.'))) return;
    await clearCurrent(d.id);
    setAdded(null);
    setS(fresh(d));
  };

  return (
    <div>
      <a className="back" href="#/discussion">← {tEn('Discussions', 'Conversations')}</a>
      <div className="page-head">
        <div className="row" style={{ gap: 8, marginBottom: 6 }}>
          <span className="badge lvl">{levelShort(d.level)}</span>
          {book && <a className="badge" href={`#/lectures/${book.id}`}>{book.title}</a>}
        </div>
        <h1>{d.title}</h1>
        <p><strong>{tEn('Objectif :', 'Goal:')}</strong> {d.goal}</p>
        {d.hint && <p className="muted" style={{ marginTop: 0 }}><Rich text={d.hint} /></p>}
        {d.fiches && (
          <div className="row" style={{ gap: 6 }}>
            {d.fiches.filter((f) => TOPIC_BY_ID.has(f)).map((f) => <a key={f} className="chip" href={`#/grammaire/${f}`}>{tEn('Fiche', 'Sheet')}: {TOPIC_BY_ID.get(f)!.title}</a>)}
          </div>
        )}
      </div>

      {ai === false ? (
        <NoAi />
      ) : (
        <>
          <div className="card chat-card">
            <div className="row chat-opts">
              <label className="row" style={{ gap: 6 }}>
                <input type="checkbox" checked={corr} onChange={(e) => { setCorr(e.target.checked); localStorage.setItem('kleos-chat-corr', e.target.checked ? '1' : '0'); }} />
                {tEn('Corrections après chaque réponse', 'Corrections after each reply')}
              </label>
              {ttsAvailable() && (
                <label className="row" style={{ gap: 6 }}>
                  <input type="checkbox" checked={voice} onChange={(e) => { setVoice(e.target.checked); localStorage.setItem('kleos-chat-voice', e.target.checked ? '1' : '0'); if (!e.target.checked) window.speechSynthesis?.cancel(); }} />
                  {tEn('Lire les réponses à voix haute', 'Read replies aloud')}
                </label>
              )}
              <button className="btn small ghost" onClick={restart}>{tEn('Recommencer', 'Start again')}</button>
            </div>
            <Transcript messages={s.messages} speakIt={ttsAvailable() ? (t) => speak(t) : undefined} />
            {busy && <div className="chat-msg ai"><div className="chat-bubble muted">…</div></div>}
            <div ref={end} />
            {!s.bilan && !s.ended && (
              <div className="chat-input">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  placeholder={mic ? tEn('Je t’écoute… parle, puis appuie à nouveau sur le micro.', 'I’m listening… speak, then tap the mic again.') : tEn('Écris ta réponse, ou appuie sur le micro pour parler.', 'Type your reply, or tap the mic to speak.')}
                  rows={2}
                  aria-label={tEn('Ta réponse', 'Your reply')}
                />
                {recognitionAvailable() && (
                  <button className={`btn chat-mic ${mic ? 'on' : ''}`} onClick={toggleMic} aria-label={mic ? tEn('Arrêter le micro', 'Stop the mic') : tEn('Parler', 'Speak')} title={mic ? tEn('Arrêter', 'Stop') : tEn('Parler', 'Speak')}>
                    <Icon name={mic ? 'stop' : 'mic'} size={20} />
                  </button>
                )}
                <button className="btn primary" disabled={!input.trim() || busy} onClick={send}>{tEn('Envoyer', 'Send')}</button>
              </div>
            )}
            {!recognitionAvailable() && !s.bilan && <p className="muted" style={{ fontSize: '0.86rem' }}>{tEn('La reconnaissance vocale n’est pas disponible dans ce navigateur (essaie Chrome, Edge ou Safari) : tu peux écrire tes réponses.', 'Speech recognition isn’t available in this browser (try Chrome, Edge or Safari): you can type your replies.')}</p>}
            {err && <p className="badge bad" style={{ whiteSpace: 'normal', marginTop: 10 }}>{err}</p>}
          </div>

          {!s.bilan && (
            <div className="ex-actions">
              <button className="btn primary lg" disabled={busy || userTurns < MIN_TURNS} onClick={finish}>
                {busy && (s.ended || userTurns >= MIN_TURNS) ? tEn('Bilan en cours…', 'Preparing feedback…') : tEn('Terminer et voir le bilan', 'Finish and see the feedback')}
              </button>
              {userTurns < MIN_TURNS && <span className="muted">{tEn(`Encore ${MIN_TURNS - userTurns} réponse${MIN_TURNS - userTurns > 1 ? 's' : ''} avant le bilan.`, `${MIN_TURNS - userTurns} more repl${MIN_TURNS - userTurns > 1 ? 'ies' : 'y'} before the feedback.`)}</span>}
            </div>
          )}
          {s.bilan && (
            <>
              {added !== null && added > 0 && <p className="badge ok" style={{ whiteSpace: 'normal' }}>{tEn(`${added} erreur${added > 1 ? 's' : ''} ajoutée${added > 1 ? 's' : ''} à ton carnet d’erreurs.`, `${added} mistake${added > 1 ? 's' : ''} added to your notebook.`)}</p>}
              <AiFeedback c={s.bilan} />
              <div className="ex-actions">
                <button className="btn primary" onClick={restart}>{tEn('Nouvelle discussion', 'New conversation')}</button>
                <a className="btn" href="#/discussion">{tEn('Autres sujets', 'Other topics')}</a>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
