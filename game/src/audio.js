// Tiny synthesized sound: cast whoosh, plop, bite blip, reel clicks, coin.
// No audio files, no network — WebAudio oscillators and filtered noise.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, freq, gain = 0.1, delay = 0) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  cast()   { noise(0.35, 900, 0.07); tone(320, 0.3, 'sine', 0.04, 720); },
  plop()   { tone(420, 0.16, 'sine', 0.14, 110); noise(0.12, 600, 0.08); },
  bite()   { tone(880, 0.1, 'square', 0.06); tone(1174, 0.14, 'square', 0.06, null, 0.1); },
  hook()   { tone(520, 0.12, 'triangle', 0.14, 900); noise(0.2, 1400, 0.1); },
  splash() { noise(0.3, 800, 0.13); },
  reel()   { tone(1500, 0.03, 'square', 0.025); },
  snap()   { noise(0.08, 2600, 0.16); tone(200, 0.3, 'sawtooth', 0.06, 70); },
  coin()   { tone(988, 0.09, 'square', 0.05); tone(1319, 0.18, 'square', 0.05, null, 0.08); },
  fanfare(){ [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.11, null, i * 0.11)); },
  buy()    { tone(740, 0.1, 'triangle', 0.1); tone(1108, 0.16, 'triangle', 0.1, null, 0.09); },
};
