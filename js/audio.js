// All sound is synthesised, so there is nothing to download.
let ctx = null, master, sfx, music, verb, timer = null, warmth = 0;
export const prefs = { sound: true, music: true };
const PENTA = [0, 2, 4, 7, 9];
const hz = (n) => 220 * 2 ** (n / 12);

export function unlock() {
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    ctx = new A(); master = ctx.createDynamicsCompressor(); master.connect(ctx.destination);
    sfx = ctx.createGain(); music = ctx.createGain(); verb = ctx.createConvolver();
    const b = ctx.createBuffer(2, ctx.sampleRate * 2.2, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2.8; }
    verb.buffer = b; const w = ctx.createGain(); w.gain.value = 0.35; verb.connect(w).connect(master); sfx.connect(master); music.connect(master); music.connect(verb);
    apply();
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}
export function apply() {
  if (!ctx) return;
  sfx.gain.setTargetAtTime(prefs.sound ? 0.5 : 0, ctx.currentTime, 0.05); music.gain.setTargetAtTime(prefs.music ? 0.2 : 0, ctx.currentTime, 0.3);
  if (prefs.music && !timer) { timer = setInterval(phrase, 3600); phrase(); } else if (!prefs.music && timer) { clearInterval(timer); timer = null; }
}
export const setWarmth = (w) => { warmth = w; };
document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else ctx.resume().catch(() => {}); });

function note(f, { t = 0, d = 0.25, type = 'triangle', v = 0.3, to = null, a = 0.005, wet = 0, out = sfx }) {
  const o = ctx.createOscillator(), g = ctx.createGain(), s = ctx.currentTime + t;
  o.type = type; o.frequency.setValueAtTime(f, s); if (to) o.frequency.exponentialRampToValueAtTime(to, s + d);
  g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(v, s + a); g.gain.exponentialRampToValueAtTime(0.0001, s + d);
  o.connect(g).connect(out); if (wet && prefs.sound) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w).connect(verb); } o.start(s); o.stop(s + d + 0.05);
}
function noise({ t = 0, d = 0.2, v = 0.3, f = 900, q = 1, to = null }) {
  const b = ctx.createBuffer(1, ctx.sampleRate * d, ctx.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length) ** 2;
  const n = ctx.createBufferSource(), l = ctx.createBiquadFilter(), g = ctx.createGain(), s = ctx.currentTime + t; n.buffer = b; l.type = 'bandpass'; l.frequency.setValueAtTime(f, s); if (to) l.frequency.exponentialRampToValueAtTime(to, s + d); l.Q.value = q; g.gain.value = v; n.connect(l).connect(g).connect(sfx); n.start(s);
}
function phrase() {
  if (!ctx || ctx.state !== 'running') return;
  const dark = [0, -4, -7, -2], root = dark[Math.floor(ctx.currentTime / 7.2) % 4] - 12;
  for (const n of [0, 7, warmth > 0.4 ? 16 : 15]) note(hz(root + n), { d: 4.6, a: 1.5, v: 0.13, type: 'sine', out: music });
  const k = 1 + Math.floor(Math.random() * (2 + warmth * 3));
  for (let i = 0; i < k; i++) note(hz(12 + PENTA[Math.floor(Math.random() * 5)]), { t: Math.random() * 3, d: 1.4, a: 0.02, v: 0.09, type: 'triangle', out: music });
}
let run = 0, runAt = 0;
const S = {
  tap: () => note(620, { d: 0.07, v: 0.13, type: 'sine', to: 760 }),
  no: () => note(200, { d: 0.14, v: 0.18, to: 150 }),
  move: () => { note(300, { d: 0.1, v: 0.18, type: 'sine', to: 440 }); note(360, { t: 0.11, d: 0.1, v: 0.14, type: 'sine', to: 520 }); },
  bloom: () => { const now = ctx.currentTime; run = now - runAt < 2.5 ? run + 1 : 0; runAt = now; const n = PENTA[run % 5] + 12 * (1 + (Math.floor(run / 5) % 2)); note(hz(n), { d: 0.5, v: 0.24, wet: 0.5 }); note(hz(n + 12), { t: 0.06, d: 0.4, v: 0.1, type: 'sine', wet: 0.5 }); },
  build: () => { noise({ d: 0.09, v: 0.5, f: 500 }); note(330, { t: 0.08, d: 0.2, v: 0.22 }); note(495, { t: 0.16, d: 0.25, v: 0.2 }); },
  hit: () => { noise({ d: 0.22, v: 0.8, f: 1400, to: 200 }); note(150, { d: 0.2, v: 0.4, to: 55, type: 'sine' }); },
  clear: () => { noise({ t: 0.05, d: 0.35, v: 0.4, f: 500, to: 2600 }); note(hz(7), { t: 0.12, d: 0.3, v: 0.2, wet: 0.4 }); },
  nest: () => { note(90, { d: 0.9, v: 0.5, to: 35, type: 'sine' }); [0, 4, 7, 12, 16].forEach((n, i) => note(hz(n + 12), { t: 0.3 + i * 0.1, d: 0.7, v: 0.2, wet: 0.7 })); },
  blight: () => { note(110, { d: 0.45, v: 0.25, type: 'sawtooth', to: 62 }); noise({ d: 0.3, v: 0.25, f: 300 }); },
  held: () => { note(520, { d: 0.12, v: 0.16, type: 'square', to: 500 }); noise({ d: 0.06, v: 0.3, f: 2500 }); },
  hurt: () => note(240, { d: 0.18, v: 0.22, type: 'square', to: 120 }),
  level: () => [0, 4, 7, 12].forEach((n, i) => note(hz(n + 12), { t: i * 0.09, d: 0.5, v: 0.22, wet: 0.5 })),
  tech: () => [0, 7, 14].forEach((n, i) => note(hz(n + 12), { t: i * 0.07, d: 0.45, v: 0.18, type: 'sine', wet: 0.6 })),
  turn: () => { note(hz(0), { d: 0.35, v: 0.2, type: 'sine' }); note(hz(7), { t: 0.1, d: 0.45, v: 0.2, type: 'sine', wet: 0.3 }); },
  awaken: () => { note(70, { d: 1.6, v: 0.5, type: 'sawtooth', to: 48, a: 0.3 }); note(74, { d: 1.6, v: 0.3, type: 'sawtooth', to: 50, a: 0.3 }); },
  star: () => { note(hz(19), { d: 0.7, v: 0.24, wet: 0.8 }); note(hz(24), { t: 0.08, d: 0.7, v: 0.2, wet: 0.8 }); },
  lose: () => [0, -3, -7, -12].forEach((n, i) => note(hz(n), { t: i * 0.22, d: 0.8, v: 0.22, wet: 0.5 })),
};
export function play(name) { if (ctx && ctx.state === 'running' && prefs.sound) S[name]?.(); }
