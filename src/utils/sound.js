// Lightweight sound effects synthesized with the Web Audio API — no audio
// files to bundle or license. Falls back to silently no-op if unsupported.

let ctx = null;
function getCtx() {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) ctx = new AudioCtx();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone({ freq, duration = 0.15, type = "sine", startAt = 0, gain = 0.15 }) {
  const audio = getCtx();
  if (!audio) return;
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t0 = audio.currentTime + startAt;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
  osc.connect(g);
  g.connect(audio.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

export function playTick() {
  tone({ freq: 880, duration: 0.06, type: "square", gain: 0.08 });
}

export function playCorrect() {
  tone({ freq: 523.25, duration: 0.12, startAt: 0 });
  tone({ freq: 659.25, duration: 0.12, startAt: 0.1 });
  tone({ freq: 783.99, duration: 0.2, startAt: 0.2 });
}

export function playWrong() {
  tone({ freq: 220, duration: 0.25, type: "sawtooth", gain: 0.12 });
  tone({ freq: 180, duration: 0.3, type: "sawtooth", startAt: 0.12, gain: 0.12 });
}

export function playDrumroll() {
  const audio = getCtx();
  if (!audio) return;
  for (let i = 0; i < 10; i++) {
    tone({ freq: 100 + Math.random() * 20, duration: 0.06, type: "triangle", startAt: i * 0.06, gain: 0.06 });
  }
}
