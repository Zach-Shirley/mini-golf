// All sound is synthesised with Web Audio: no audio files.
// Music: an original, sunny tune in F major: plucked strings, a soft flute and a round bass.

let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, verb: ConvolverNode;
const KEY = 'mini-golf';
const prefs = { music: localStorage.getItem(`${KEY}.music`) !== '0', sfx: localStorage.getItem(`${KEY}.sfx`) !== '0' };
const MUSIC_VOL = 0.32;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.85; master.connect(ctx.destination);
  verb = ctx.createConvolver();
  const len = ctx.sampleRate * 2.5, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5); }
  verb.buffer = buf;
  const wet = ctx.createGain(); wet.gain.value = 0.4; verb.connect(wet).connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? 0.8 : 0; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? MUSIC_VOL : 0; musicBus.connect(master); musicBus.connect(verb);
  return ctx;
}
export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (c && !timer) startMusic();
}
export const getPrefs = () => ({ ...prefs });
export function setMusic(on: boolean) {
  prefs.music = on; localStorage.setItem(`${KEY}.music`, on ? '1' : '0');
  if (ctx) musicBus.gain.setTargetAtTime(on ? MUSIC_VOL : 0, ctx.currentTime, 0.1);
}
export function setSfx(on: boolean) {
  prefs.sfx = on; localStorage.setItem(`${KEY}.sfx`, on ? '1' : '0');
  if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
}

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
function tone(bus: AudioNode, t: number, f: number, vol: number, dur: number, type: OscillatorType = 'sine', f2?: number) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
// music-box tine: sine plus a bright, fast-decaying overtone
function tine(bus: AudioNode, t: number, f: number, vol: number) {
  tone(bus, t, f, vol, 1.4, 'sine');
  tone(bus, t, f * 4.02, vol * 0.25, 0.25, 'sine');
}
function noiseHit(t: number, vol: number, dur: number, freq: number) {
  const c = ctx!;
  const b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = b;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(sfxBus); n.start(t);
}


export type Sfx = 'putt' | 'wall' | 'bumper' | 'cup' | 'water' | 'sand' | 'lip' | 'pipe' | 'click' | 'great' | 'start';
export function sfx(kind: Sfx, x = 0) {
  const c = ensure(); if (!c || !prefs.sfx) return;
  const t = c.currentTime + 0.005;
  switch (kind) {
    case 'putt': noiseHit(t, 0.12 + x * 0.25, 0.05, 2400); tone(sfxBus, t, 900 + x * 300, 0.06, 0.06, 'triangle', 500); break;
    case 'wall': noiseHit(t, Math.min(0.25, 0.04 + x / 1500), 0.06, 700); tone(sfxBus, t, 220, Math.min(0.1, 0.02 + x / 4000), 0.08, 'triangle', 150); break;
    case 'bumper': tone(sfxBus, t, 520, 0.09, 0.18, 'square', 880); tone(sfxBus, t + 0.03, 780, 0.05, 0.15, 'sine'); break;
    case 'cup': tone(sfxBus, t, 300, 0.12, 0.08, 'triangle', 180); tone(sfxBus, t + 0.09, 240, 0.1, 0.08, 'triangle', 140); [72, 76, 79, 84].forEach((m, i) => tine(sfxBus, t + 0.25 + i * 0.08, mtof(m), 0.06)); break;
    case 'great': [79, 83, 86, 91].forEach((m, i) => tine(sfxBus, t + i * 0.07, mtof(m), 0.07)); break;
    case 'water': noiseHit(t, 0.25, 0.5, 600); tone(sfxBus, t, 400, 0.08, 0.35, 'sine', 120); break;
    case 'sand': noiseHit(t, 0.1, 0.25, 3000); break;
    case 'lip': tone(sfxBus, t, 660, 0.06, 0.1, 'triangle', 420); break;
    case 'pipe': tone(sfxBus, t, 180, 0.08, 0.25, 'sine', 520); tone(sfxBus, t + 0.18, 400, 0.06, 0.12, 'triangle', 700); break;
    case 'start': tone(sfxBus, t, mtof(72), 0.05, 0.15, 'sine'); tone(sfxBus, t + 0.12, mtof(79), 0.05, 0.2, 'sine'); break;
    case 'click': tone(sfxBus, t, mtof(84), 0.04, 0.06, 'square'); break;
  }
}

// ---- music: a sunny, relaxed tune in F major, plucked strings and a soft flute, 96 BPM ----
let timer = 0, step = 0, next = 0, playing = false;
const BPM = 96;
export function setPlaying(on: boolean) { playing = on; }
function pluck(t: number, f: number, vol: number) { tone(musicBus, t, f, vol, 0.7, 'triangle'); tone(musicBus, t, f * 2, vol * 0.25, 0.2, 'sine'); }
function flute(t: number, f: number, vol: number, dur: number) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
  o.type = 'sine'; o.frequency.value = f; lfo.frequency.value = 5; lg.gain.value = f * 0.006; lfo.connect(lg).connect(o.frequency);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.08); g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(musicBus); o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
}
// F – Dm – Bb – C
const CH = [[53, 57, 60], [50, 53, 57], [46, 50, 53], [48, 52, 55]];
const MEL = [72, -1, 69, 72, 74, -1, 72, -1, 69, -1, 65, 69, 67, -1, -1, -1, 70, -1, 69, 67, 65, -1, 67, 69, 67, -1, 64, -1, 65, -1, -1, -1];
function scheduleStep(t: number, s: number) {
  const bar = Math.floor(s / 8) % 4, pos = s % 8, ch = CH[bar];
  if (pos === 0 || pos === 4) tone(musicBus, t, mtof(ch[0] - 12), 0.07, 0.5, 'sine');
  if (pos % 2 === 1) pluck(t, mtof(ch[(pos >> 1) % 3] + 12), 0.025);
  const phrase = Math.floor(s / 32) % 2;
  const m = MEL[s % 32];
  if (playing && phrase === 0 && m > 0) flute(t, mtof(m), 0.03, 60 / BPM * 0.9);
}
function startMusic() {
  const c = ctx!;
  next = c.currentTime + 0.1;
  timer = window.setInterval(() => {
    if (c.state !== 'running') return;
    while (next < c.currentTime + 0.25) { scheduleStep(next, step++); next += 60 / BPM / 2; }
  }, 40);
}
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else { ctx.resume(); next = ctx.currentTime + 0.1; }
});
