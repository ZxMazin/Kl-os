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

export interface Listening {
  stop: () => void;
  result: Promise<string>;
}

/** Écoute l'élève en allemand ; renvoie la meilleure transcription. */
export function listen(onInterim?: (t: string) => void, maxMs = 30000): Listening {
  const C = RecognitionCtor();
  if (!C) return { stop() {}, result: Promise.reject(new Error(tr('La reconnaissance vocale n’est pas disponible dans ce navigateur.', 'Die Spracherkennung ist in diesem Browser nicht verfügbar.'))) };
  const r = new C();
  r.lang = subject().locale;
  r.interimResults = true;
  r.continuous = true;
  r.maxAlternatives = 1;
  let finalText = '';
  let interim = '';
  const result = new Promise<string>((resolve, reject) => {
    r.onresult = (e: any) => {
      interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += t + ' ';
        else interim += t;
      }
      onInterim?.((finalText + interim).trim());
    };
    r.onerror = (e: any) => {
      if (e.error === 'no-speech' || e.error === 'aborted') resolve((finalText + interim).trim());
      else if (e.error === 'not-allowed' || e.error === 'service-not-allowed')
        reject(new Error(tr('Accès au micro refusé. Autorise le micro pour ce site dans les réglages du navigateur.', 'Mikrofonzugriff verweigert. Erlaube das Mikrofon für diese Seite in den Browser-Einstellungen.')));
      else reject(new Error(tr(`Erreur de reconnaissance (${e.error}).`, `Fehler bei der Spracherkennung (${e.error}).`)));
    };
    r.onend = () => resolve((finalText + interim).trim());
  });
  try {
    r.start();
  } catch {
    /* déjà démarré */
  }
  const t = setTimeout(() => r.stop(), maxMs);
  return {
    stop: () => {
      clearTimeout(t);
      try {
        r.stop();
      } catch {
        /* */
      }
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
