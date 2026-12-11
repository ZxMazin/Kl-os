// Écoute sur iPhone : sessions courtes relancées, texte provisoire conservé, arrêt propre.
import { afterEach, describe, expect, it, vi } from 'vitest';

class FakeRec {
  static made: FakeRec[] = [];
  static script: ((r: FakeRec) => void)[] = [];
  lang = '';
  continuous = true;
  interimResults = false;
  maxAlternatives = 1;
  onresult: any;
  onerror: any;
  onend: any;
  constructor() {
    FakeRec.made.push(this);
  }
  start() {
    const step = FakeRec.script.shift();
    setTimeout(() => (step ? step(this) : this.onend?.()), 0);
  }
  stop() {
    setTimeout(() => this.onend?.(), 0);
  }
  say(text: string, isFinal: boolean) {
    const res = [Object.assign([{ transcript: text }], { isFinal })];
    this.onresult?.({ resultIndex: 0, results: res });
  }
}

async function load(ua: string) {
  vi.resetModules();
  FakeRec.made = [];
  vi.stubGlobal('localStorage', { getItem: () => 'en', setItem() {}, removeItem() {} });
  vi.stubGlobal('navigator', { userAgent: ua, platform: 'iPhone', maxTouchPoints: 5 });
  vi.stubGlobal('window', { webkitSpeechRecognition: FakeRec, speechSynthesis: { cancel() {} }, matchMedia: () => ({ matches: true }) });
  return import('../app/src/lib/speech');
}

afterEach(() => vi.unstubAllGlobals());

describe('reconnaissance vocale sur iPhone', () => {
  it('relance une session vide, puis garde la phrase dite (même restée provisoire)', async () => {
    FakeRec.script = [
      (r) => r.onend(), // iOS coupe tout de suite sans rien entendre
      (r) => {
        r.say('I have', false);
        r.say('I have been to London', false); // jamais marqué « final » par Safari
        r.onend();
      },
    ];
    const S = await load('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
    expect(S.isIOS()).toBe(true);
    const seen: string[] = [];
    const l = S.listen((t) => seen.push(t), 5000);
    expect(await l.result).toBe('I have been to London');
    expect(FakeRec.made.length).toBe(2);
    expect(FakeRec.made.every((r) => r.continuous === false)).toBe(true);
    expect(seen.at(-1)).toBe('I have been to London');
  });

  it('mode discussion : continue jusqu’à « stop » et cumule les phrases', async () => {
    FakeRec.script = [
      (r) => { r.say('First sentence.', true); r.onend(); },
      (r) => { r.say('Second one', false); },
    ];
    const S = await load('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
    const l = S.listen(undefined, 5000, true);
    await new Promise((r) => setTimeout(r, 20));
    l.stop();
    expect(await l.result).toBe('First sentence. Second one');
  });

  it('micro bloqué dans l’app installée : message clair', async () => {
    FakeRec.script = [(r) => { r.onerror({ error: 'service-not-allowed' }); r.onend(); }];
    const S = await load('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
    await expect(S.listen().result).rejects.toThrow(/dictation|bloque|blockiert/i);
  });
});
