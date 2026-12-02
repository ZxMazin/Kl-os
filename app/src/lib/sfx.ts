// Petits sons générés (pas de fichiers audio) : bonne réponse, erreur, fin de leçon.
let ctx: AudioContext | null = null;
let enabled = true;
export function setSfx(on: boolean) {
  enabled = on;
}
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.12) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, ctx.currentTime + start);
  g.gain.linearRampToValueAtTime(vol, ctx.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + start);
  o.stop(ctx.currentTime + start + dur + 0.02);
}
function ready(): boolean {
  if (!enabled) return false;
  try {
    ctx ??= new (window.AudioContext || (window as any).webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  } catch {
    return false;
  }
}
export const sfx = {
  ok() {
    if (ready()) {
      tone(660, 0, 0.12);
      tone(990, 0.09, 0.18);
    }
  },
  bad() {
    if (ready()) {
      tone(220, 0, 0.18, 'triangle', 0.1);
      tone(180, 0.12, 0.22, 'triangle', 0.1);
    }
  },
  win() {
    if (ready()) [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.11, 0.22, 'sine', 0.1));
  },
};
