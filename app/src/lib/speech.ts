import { subject } from './subject';
import { t as tr } from './i18n';
// Synthèse vocale (modèle de prononciation) et reconnaissance vocale (Web Speech API).

export function ttsAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

let voicesCache: SpeechSynthesisVoice[] = [];
function loadVoices(): SpeechSynthesisVoice[] {
  if (!ttsAvailable()) return [];
  const v = window.speechSynthesis.getVoices();
  if (v.length) voicesCache = v;
  return voicesCache;
}
if (ttsAvailable()) window.speechSynthesis.onvoiceschanged = () => loadVoices();

/** Meilleure voix allemande disponible (de-DE de préférence, puis de-CH / de-AT). */
export function germanVoice(): SpeechSynthesisVoice | undefined {
  // langue travaillée : allemand, anglais ou français
  const loc = subject().locale;
  const voices = loadVoices().filter((v) => v.lang.toLowerCase().startsWith(loc.slice(0, 2)));
  const score = (v: SpeechSynthesisVoice) =>
    (v.lang === loc ? 4 : 0) + (/google|neural|natural|premium|enhanced/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);
  return voices.sort((a, b) => score(b) - score(a))[0];
}

export function speak(text: string, rate = 0.95): Promise<void> {
  return new Promise((resolve) => {
    if (!ttsAvailable()) return resolve();
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = subject().locale;
    const v = germanVoice();
    if (v) u.voice = v;
    u.rate = rate;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    window.speechSynthesis.speak(u);
  });
}

// ---------- Reconnaissance ----------
type Rec = any;
function RecognitionCtor(): (new () => Rec) | null {
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}
export function recognitionAvailable(): boolean {
  return typeof window !== 'undefined' && !!RecognitionCtor();
}

/** iPhone / iPad (y compris iPad qui se présente comme un Mac). */
export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
/** App installée sur l'écran d'accueil. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (navigator as any).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

/** Conseil affiché quand le micro n'a rien donné : la dictée du clavier marche partout sur iPhone. */
export function dictationHint(): string {
  return isIOS()
    ? tr(
        'Astuce iPhone : touche la zone de texte, puis le micro 🎤 du clavier pour dicter. La dictée du clavier fonctionne aussi dans l’app installée.',
        'Tipp fürs iPhone: Tippe ins Textfeld und dann auf das Mikrofon 🎤 der Tastatur, um zu diktieren. Das Diktieren funktioniert auch in der installierten App.',
        'iPhone tip: tap the text box, then the 🎤 mic on the keyboard to dictate. Keyboard dictation also works in the installed app.',
      )
    : tr('Vérifie que le micro est autorisé pour ce site, puis parle un peu plus fort et plus près.', 'Prüfe, ob das Mikrofon für diese Seite erlaubt ist, und sprich etwas lauter und näher.', 'Check that the microphone is allowed for this site, then speak a little louder and closer.');
}

export interface Listening {
  stop: () => void;
  result: Promise<string>;
}

/**
 * Écoute l'élève dans la langue du cours ; renvoie la meilleure transcription.
 * Sur iPhone, l'écoute « continue » de Safari est peu fiable (rien n'est reconnu, ou la session se coupe) :
 * on écoute phrase par phrase et on relance automatiquement tant que rien n'a été entendu
 * (ou jusqu'à « stop » si keepGoing, pour les longues réponses).
 */
export function listen(onInterim?: (t: string) => void, maxMs = 30000, keepGoing = false): Listening {
  const C = RecognitionCtor();
  if (!C) return { stop() {}, result: Promise.reject(new Error(tr('La reconnaissance vocale n’est pas disponible dans ce navigateur.', 'Die Spracherkennung ist in diesem Browser nicht verfügbar.', 'Speech recognition isn’t available in this browser.'))) };
  // une voix en train de parler occupe l'audio sur iPhone : le micro n'entendrait rien
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* */
  }
  const ios = isIOS();
  let stopped = false;
  let done = false;
  let finalText = '';
  let interim = '';
  let current: Rec | null = null;
  let restarts = 0;
  const full = () => (finalText + interim).replace(/\s+/g, ' ').trim();

  let resolveP!: (s: string) => void;
  let rejectP!: (e: Error) => void;
  const result = new Promise<string>((res, rej) => {
    resolveP = res;
    rejectP = rej;
  });
  const finish = (err?: Error) => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    if (err && !full()) rejectP(err);
    else resolveP(full());
  };

  const startOne = () => {
    const r = new C();
    current = r;
    r.lang = subject().locale;
    r.interimResults = true;
    r.continuous = !ios;
    r.maxAlternatives = 1;
    // texte reconnu pendant cette session seulement (Safari renvoie parfois toute la liste à chaque fois)
    let sessionFinal = '';
    r.onresult = (e: any) => {
      let fin = '';
      let inter = '';
      for (let i = 0; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) fin += t + ' ';
        else inter += t;
      }
      sessionFinal = fin;
      interim = inter;
      onInterim?.((finalText + sessionFinal + interim).replace(/\s+/g, ' ').trim());
    };
    r.onerror = (e: any) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return; // onend suit
      stopped = true;
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed')
        finish(
          new Error(
            ios && isStandalone()
              ? tr(
                  'L’iPhone bloque la reconnaissance vocale pour cette app. Vérifie Réglages → Confidentialité → Micro et Reconnaissance vocale, ou utilise la dictée du clavier (🎤).',
                  'Das iPhone blockiert die Spracherkennung für diese App. Prüfe Einstellungen → Datenschutz → Mikrofon und Spracherkennung, oder nutze das Diktieren der Tastatur (🎤).',
                  'The iPhone is blocking speech recognition for this app. Check Settings → Privacy → Microphone and Speech Recognition, or use keyboard dictation (🎤).',
                )
              : tr('Accès au micro refusé. Autorise le micro pour ce site dans les réglages du navigateur.', 'Mikrofonzugriff verweigert. Erlaube das Mikrofon für diese Seite in den Browser-Einstellungen.', 'Microphone access denied. Allow the microphone for this site in your browser settings.'),
          ),
        );
      else finish(new Error(tr(`Erreur de reconnaissance (${e.error}).`, `Fehler bei der Spracherkennung (${e.error}).`, `Speech recognition error (${e.error}).`)));
    };
    r.onend = () => {
      // ce qui était encore « provisoire » à la fin de la session compte comme dit
      finalText += sessionFinal + (interim ? interim + ' ' : '');
      interim = '';
      if (!stopped && !done && restarts < 40 && (keepGoing || !full())) {
        restarts++;
        try {
          startOne();
          return;
        } catch {
          /* on termine */
        }
      }
      finish();
    };
    r.start();
  };

  try {
    startOne();
  } catch (e) {
    finish(e as Error);
  }
  const timer = setTimeout(() => {
    stopped = true;
    try {
      current?.stop();
    } catch {
      finish();
    }
  }, maxMs);
  return {
    stop: () => {
      stopped = true;
      try {
        current?.stop();
      } catch {
        finish();
      }
      // filet de sécurité si Safari n'envoie jamais « end »
      setTimeout(() => finish(), 1500);
    },
    result,
  };
}

// ---------- Enregistrement (pour se réécouter) ----------
export interface Recording {
  stop: () => Promise<string>; // URL du fichier audio
}
export async function record(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const rec = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => chunks.push(e.data);
  rec.start();
  return {
    stop: () =>
      new Promise((resolve) => {
        rec.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          resolve(URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || 'audio/webm' })));
        };
        rec.stop();
      }),
  };
}
export const recordingAvailable = () => typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && 'MediaRecorder' in window;

// ---------- Comparaison mot à mot ----------
export function words(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/[\s-]+/)
    .filter(Boolean);
}

/** Aligne la cible et la transcription (plus longue sous-séquence commune) : quels mots de la cible ont été reconnus ? */
export function compareSpeech(target: string, said: string): { words: { w: string; ok: boolean }[]; score: number } {
  const display = target.split(/\s+/).filter(Boolean);
  const t = display.map((w) => words(w).join(''));
  const s = words(said);
  const n = t.length;
  const m = s.length;
  const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const eq = (a: string, b: string) => a === b || (a.length > 3 && b.length > 3 && levenshtein(a, b) <= 1);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) dp[i][j] = eq(t[i], s[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ok = new Array<boolean>(n).fill(false);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (eq(t[i], s[j])) {
      ok[i] = true;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  const counted = t.filter((w) => w).length || 1;
  return { words: display.map((w, k) => ({ w, ok: ok[k] || !t[k] })), score: ok.filter((x, k) => x && t[k]).length / counted };
}

export function levenshtein(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** Analyse d'une réponse orale libre. */
export function analyzeAnswer(said: string, q: { minWords: number; keywords?: string[]; connectors?: string[] }) {
  const w = words(said);
  const text = ' ' + w.join(' ') + ' ';
  const has = (k: string) => text.includes(' ' + words(k).join(' ') + ' ');
  const usedConnectors = (q.connectors ?? []).filter(has);
  const usedKeywords = (q.keywords ?? []).filter(has);
  const lengthOk = w.length >= q.minWords;
  let score = lengthOk ? 0.5 : (w.length / q.minWords) * 0.5;
  if (q.connectors?.length) score += usedConnectors.length ? 0.25 : 0;
  else score += 0.25;
  if (q.keywords?.length) score += 0.25 * (usedKeywords.length / q.keywords.length);
  else score += 0.25;
  return { count: w.length, lengthOk, usedConnectors, usedKeywords, score: Math.min(1, score) };
}
