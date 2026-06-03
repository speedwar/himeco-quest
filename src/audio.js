// ─── Procedural Sound Effects (Web Audio API) ───────────────────────────────
// All sounds are synthesised — no external files, no licensing needed.
//
// PRODUCTION AUDIO STRATEGY (Option C):
// - SFX: Already optimal (0 KB files, generated live)
// - BGM: Currently the biggest size problem (~7.5 MB total)
//
// Recommended production target:
//   Replace bgm-*.mp3 with short (45-70s) seamless loops
//   Encoded as OGG @ 80-96kbps → total BGM size under 1 MB
//
// Once smaller files are in public/assets/bgm/, the Web Audio refactor
// below will give you true gapless looping + smooth crossfades for free.

let audioCtx = null;
let muted = false;
let sfxMuted = false;
let sfxVolume = 1.0;

export function setMuted(val) {
  muted = val;
  if (muted) {
    stopBgm();
  } else if (!bgmMuted) {
    playBgm(requestedBgmTrack);
  }
}
export function isMuted() { return muted; }
export function setSfxMuted(val) { sfxMuted = val; }
export function setSfxVolume(val) { sfxVolume = val; }

function getCtx() {
  if (muted || sfxMuted || sfxVolume <= 0) return null;
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return audioCtx;
}

function connectSfx(node, ctx, gainScale = 1) {
  const gain = ctx.createGain();
  gain.gain.value = Math.max(0, Math.min(1, sfxVolume * gainScale));
  node.connect(gain).connect(ctx.destination);
  return gain;
}

function createNoiseBuffer(ctx, duration, amp = 1) {
  const buf = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * duration)), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const fade = 1 - i / data.length;
    data[i] = (Math.random() * 2 - 1) * amp * fade;
  }
  return buf;
}

function playFilteredNoise(ctx, {
  start = 0,
  duration = 0.16,
  gain = 0.2,
  filterType = 'bandpass',
  frequency = 1200,
  q = 1,
  amp = 1,
} = {}) {
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, duration, amp);
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  const out = connectSfx(filter, ctx, gain);
  out.gain.setValueAtTime(sfxVolume * gain, ctx.currentTime + start);
  out.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
  noise.connect(filter);
  noise.start(ctx.currentTime + start);
}

function playToneSweep(ctx, {
  start = 0,
  duration = 0.16,
  type = 'sine',
  from = 440,
  to = 220,
  gain = 0.18,
  filterType = null,
  filterFreq = 1600,
  q = 1,
} = {}) {
  const osc = ctx.createOscillator();
  const out = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, ctx.currentTime + start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), ctx.currentTime + start + duration);
  out.gain.setValueAtTime(sfxVolume * gain, ctx.currentTime + start);
  out.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);

  if (filterType) {
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    filter.Q.value = q;
    osc.connect(filter).connect(out).connect(ctx.destination);
  } else {
    osc.connect(out).connect(ctx.destination);
  }

  osc.start(ctx.currentTime + start);
  osc.stop(ctx.currentTime + start + duration + 0.03);
}

// Resume audio context on first user interaction (browser policy)
function initAudio() {
  document.addEventListener('click', () => {
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  }, { once: true });
  document.addEventListener('keydown', () => {
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  }, { once: true });
}

// ─── Sound: Sword Hit (improved with variation) ──────────────────────────────
export function playSwordHit() {
  const ctx = getCtx();
  if (!ctx) return;

  playFilteredNoise(ctx, {
    duration: 0.075,
    gain: 0.22,
    filterType: 'highpass',
    frequency: 1800 + Math.random() * 500,
    amp: 0.8,
  });
  playToneSweep(ctx, {
    duration: 0.11,
    type: 'triangle',
    from: 980 + Math.random() * 180,
    to: 420,
    gain: 0.09,
  });

  // Main metal hit
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc.type = 'sawtooth';
  const baseFreq = 180 + Math.random() * 40;
  osc.frequency.setValueAtTime(baseFreq, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(60, ctx.currentTime + 0.18);

  filter.type = 'lowpass';
  filter.frequency.value = 1200 + Math.random() * 400;

  gain.gain.setValueAtTime(0.28 + Math.random() * 0.08, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start();
  osc.stop(ctx.currentTime + 0.25);

  // Metallic ring layer
  const ring = ctx.createOscillator();
  const ringGain = ctx.createGain();
  ring.type = 'triangle';
  ring.frequency.setValueAtTime(650 + Math.random() * 120, ctx.currentTime);
  ringGain.gain.setValueAtTime(0.12, ctx.currentTime);
  ringGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);

  ring.connect(ringGain).connect(ctx.destination);
  ring.start();
  ring.stop(ctx.currentTime + 0.4);
}

// ─── Sound: Critical Hit (much more satisfying) ──────────────────────────────
export function playCritHit() {
  const ctx = getCtx();
  if (!ctx) return;

  playFilteredNoise(ctx, {
    duration: 0.12,
    gain: 0.32,
    filterType: 'highpass',
    frequency: 2300,
    amp: 1.0,
  });
  playToneSweep(ctx, {
    start: 0.02,
    duration: 0.28,
    type: 'sine',
    from: 1550,
    to: 620,
    gain: 0.14,
  });
  playToneSweep(ctx, {
    duration: 0.45,
    type: 'sawtooth',
    from: 95,
    to: 28,
    gain: 0.2,
    filterType: 'lowpass',
    filterFreq: 900,
  });

  // Low powerful impact
  const low = ctx.createOscillator();
  const lowGain = ctx.createGain();
  low.type = 'sawtooth';
  low.frequency.setValueAtTime(140, ctx.currentTime);
  low.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + 0.25);
  lowGain.gain.setValueAtTime(0.45, ctx.currentTime);
  lowGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
  low.connect(lowGain).connect(ctx.destination);
  low.start();
  low.stop(ctx.currentTime + 0.45);

  // Sharp high crack
  const high = ctx.createOscillator();
  const highGain = ctx.createGain();
  high.type = 'square';
  high.frequency.setValueAtTime(650, ctx.currentTime);
  high.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.12);
  highGain.gain.setValueAtTime(0.22, ctx.currentTime);
  highGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
  high.connect(highGain).connect(ctx.destination);
  high.start();
  high.stop(ctx.currentTime + 0.22);

  // Strong noise burst
  const noise = ctx.createBufferSource();
  const buf = ctx.createBuffer(1, ctx.sampleRate * 0.22, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) * 0.65;
  }
  noise.buffer = buf;
  const ng = ctx.createGain();
  const nFilter = ctx.createBiquadFilter();
  nFilter.type = 'lowpass';
  nFilter.frequency.value = 1800;
  ng.gain.setValueAtTime(0.55, ctx.currentTime);
  ng.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
  noise.connect(nFilter).connect(ng).connect(ctx.destination);
  noise.start();
}

// ─── Sound: Shield Bash ──────────────────────────────────────────────────────
export function playShieldBash() {
  const ctx = getCtx();
  if (!ctx) return;

  playToneSweep(ctx, {
    duration: 0.18,
    type: 'square',
    from: 72,
    to: 34,
    gain: 0.35,
    filterType: 'lowpass',
    filterFreq: 650,
  });
  playFilteredNoise(ctx, {
    start: 0.035,
    duration: 0.18,
    gain: 0.28,
    filterType: 'bandpass',
    frequency: 900,
    q: 0.8,
    amp: 0.9,
  });
  playToneSweep(ctx, {
    start: 0.055,
    duration: 0.22,
    type: 'triangle',
    from: 1180,
    to: 360,
    gain: 0.1,
  });

  // Whoosh
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(100, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(600, ctx.currentTime + 0.15);
  osc.frequency.exponentialRampToValueAtTime(50, ctx.currentTime + 0.4);
  gain.gain.setValueAtTime(0.25, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.4);

  // Crackle
  const noise = ctx.createBufferSource();
  const buf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.2 * (1 - i / data.length);
  noise.buffer = buf;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.3, ctx.currentTime + 0.05);
  ng.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
  noise.connect(ng).connect(ctx.destination);
  noise.start(ctx.currentTime + 0.05);
}

// ─── Sound: Dodge ────────────────────────────────────────────────────────────
export function playDodge() {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(800, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.1);
  gain.gain.setValueAtTime(0.15, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.12);
}

// ─── Sound: Parry ────────────────────────────────────────────────────────────
export function playParry() {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(600, ctx.currentTime);
  osc.frequency.setValueAtTime(800, ctx.currentTime + 0.05);
  gain.gain.setValueAtTime(0.2, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.1);
}

// ─── Sound: Gold Pickup ──────────────────────────────────────────────────────
export function playGoldPickup() {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1000, ctx.currentTime);
  osc.frequency.setValueAtTime(1400, ctx.currentTime + 0.05);
  osc.frequency.setValueAtTime(1800, ctx.currentTime + 0.1);
  gain.gain.setValueAtTime(0.12, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.15);
}

// ─── Sound: Level Up ─────────────────────────────────────────────────────────
export function playLevelUp() {
  const ctx = getCtx();
  if (!ctx) return;
  const notes = [523, 659, 784, 1047]; // C5, E5, G5, C6
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.1);
    gain.gain.setValueAtTime(0.15, ctx.currentTime + i * 0.1);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + i * 0.1 + 0.2);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + i * 0.1);
    osc.stop(ctx.currentTime + i * 0.1 + 0.2);
  });
}

// ─── Sound: Smash (heavy impact) ─────────────────────────────────────────────
export function playSmash() {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(80, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(30, ctx.currentTime + 0.3);
  gain.gain.setValueAtTime(0.4, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.35);

  // Rumble noise
  const noise = ctx.createBufferSource();
  const buf = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.4 * (1 - i / data.length);
  noise.buffer = buf;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.35, ctx.currentTime);
  ng.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
  noise.connect(ng).connect(ctx.destination);
  noise.start();
}

// ─── Sound: Game Over ────────────────────────────────────────────────────────
export function playGameOver() {
  const ctx = getCtx();
  if (!ctx) return;
  const notes = [400, 350, 300, 200];
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.2);
    gain.gain.setValueAtTime(0.2, ctx.currentTime + i * 0.2);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + i * 0.2 + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + i * 0.2);
    osc.stop(ctx.currentTime + i * 0.2 + 0.3);
  });
}

// ─── Sound: Shop Open ────────────────────────────────────────────────────────
export function playShopOpen() {
  const ctx = getCtx();
  if (!ctx) return;
  const notes = [600, 800, 1000];
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.06);
    gain.gain.setValueAtTime(0.1, ctx.currentTime + i * 0.06);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + i * 0.06 + 0.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + i * 0.06);
    osc.stop(ctx.currentTime + i * 0.06 + 0.1);
  });
}

// ─── Sound: Shop Close ───────────────────────────────────────────────────────
export function playShopClose() {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(800, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(400, ctx.currentTime + 0.1);
  gain.gain.setValueAtTime(0.08, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.12);
}

// ─── Sound: Buy Item ─────────────────────────────────────────────────────────
export function playBuyItem() {
  const ctx = getCtx();
  if (!ctx) return;
  // Coin clink + chime
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1200, ctx.currentTime);
  osc.frequency.setValueAtTime(1600, ctx.currentTime + 0.05);
  osc.frequency.setValueAtTime(2000, ctx.currentTime + 0.1);
  gain.gain.setValueAtTime(0.12, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.2);
  // Metallic clink
  const osc2 = ctx.createOscillator();
  const gain2 = ctx.createGain();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(3000, ctx.currentTime + 0.03);
  osc2.frequency.exponentialRampToValueAtTime(1500, ctx.currentTime + 0.1);
  gain2.gain.setValueAtTime(0.06, ctx.currentTime + 0.03);
  gain2.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
  osc2.connect(gain2).connect(ctx.destination);
  osc2.start(ctx.currentTime + 0.03);
  osc2.stop(ctx.currentTime + 0.12);
}

// ─── Sound: Sell Item ────────────────────────────────────────────────────────
export function playSellItem() {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(800, ctx.currentTime);
  osc.frequency.setValueAtTime(1000, ctx.currentTime + 0.06);
  osc.frequency.setValueAtTime(1200, ctx.currentTime + 0.12);
  gain.gain.setValueAtTime(0.1, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.18);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.18);
}

// ─── Sound: Error / Can't Afford ─────────────────────────────────────────────
export function playError() {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(200, ctx.currentTime);
  osc.frequency.setValueAtTime(150, ctx.currentTime + 0.1);
  gain.gain.setValueAtTime(0.12, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.15);
}

// ─── Improved & New Combat Sounds ────────────────────────────────────────────

// Sharp dagger hits (Thief)
export function playDaggerHit() {
  const ctx = getCtx();
  if (!ctx) return;

  playFilteredNoise(ctx, {
    duration: 0.045,
    gain: 0.16,
    filterType: 'highpass',
    frequency: 2600 + Math.random() * 800,
    amp: 0.8,
  });
  playToneSweep(ctx, {
    duration: 0.07,
    type: 'square',
    from: 1350 + Math.random() * 180,
    to: 520,
    gain: 0.07,
  });

  // Fast high slice
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(420 + Math.random() * 60, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.07);
  gain.gain.setValueAtTime(0.18, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.1);

  // Second quick layer
  const osc2 = ctx.createOscillator();
  const g2 = ctx.createGain();
  osc2.type = 'square';
  osc2.frequency.setValueAtTime(680, ctx.currentTime + 0.02);
  osc2.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.08);
  g2.gain.setValueAtTime(0.1, ctx.currentTime + 0.02);
  g2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
  osc2.connect(g2).connect(ctx.destination);
  osc2.start(ctx.currentTime + 0.02);
  osc2.stop(ctx.currentTime + 0.11);
}

// Magic cast / impact (Wizard)




// Archer sounds
export function playArrowShoot() {
  const ctx = getCtx();
  if (!ctx) return;

  // Bow twang
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(180, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(90, ctx.currentTime + 0.12);
  gain.gain.setValueAtTime(0.18, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.18);
}

export function playArrowHit() {
  const ctx = getCtx();
  if (!ctx) return;

  // Arrow thunk + wood impact
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(320, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(110, ctx.currentTime + 0.1);
  gain.gain.setValueAtTime(0.22, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.16);

  // Light noise impact
  const noise = ctx.createBufferSource();
  const buf = ctx.createBuffer(1, ctx.sampleRate * 0.06, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) * 0.25;
  noise.buffer = buf;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.18, ctx.currentTime);
  ng.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);
  noise.connect(ng).connect(ctx.destination);
  noise.start();
}

// Skill sounds
export function playWhirlwindSound() {
  const ctx = getCtx();
  if (!ctx) return;

  playFilteredNoise(ctx, {
    duration: 0.72,
    gain: 0.18,
    filterType: 'bandpass',
    frequency: 1150,
    q: 0.75,
    amp: 0.9,
  });
  for (let i = 0; i < 5; i++) {
    playToneSweep(ctx, {
      start: i * 0.105,
      duration: 0.2,
      type: 'triangle',
      from: 360 + i * 70,
      to: 760 + i * 45,
      gain: 0.075,
      filterType: 'bandpass',
      filterFreq: 1300 + i * 120,
      q: 1.3,
    });
  }

  // Swirling whoosh
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(90, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(380, ctx.currentTime + 0.25);
  osc.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + 0.55);

  filter.type = 'bandpass';
  filter.frequency.value = 800;
  filter.Q.value = 1.8;

  gain.gain.setValueAtTime(0.22, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);

  osc.connect(filter).connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.65);
}

export function playChargeImpact() {
  const ctx = getCtx();
  if (!ctx) return;

  playToneSweep(ctx, {
    duration: 0.55,
    type: 'sawtooth',
    from: 120,
    to: 24,
    gain: 0.42,
    filterType: 'lowpass',
    filterFreq: 850,
  });
  playFilteredNoise(ctx, {
    duration: 0.18,
    gain: 0.35,
    filterType: 'lowpass',
    frequency: 950,
    amp: 1,
  });
  playToneSweep(ctx, {
    start: 0.035,
    duration: 0.24,
    type: 'square',
    from: 920,
    to: 120,
    gain: 0.12,
  });

  // Heavy rushing impact
  const low = ctx.createOscillator();
  const lg = ctx.createGain();
  low.type = 'sawtooth';
  low.frequency.setValueAtTime(70, ctx.currentTime);
  low.frequency.exponentialRampToValueAtTime(25, ctx.currentTime + 0.4);
  lg.gain.setValueAtTime(0.5, ctx.currentTime);
  lg.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
  low.connect(lg).connect(ctx.destination);
  low.start();
  low.stop(ctx.currentTime + 0.5);

  // Sharp slam
  const high = ctx.createOscillator();
  const hg = ctx.createGain();
  high.type = 'square';
  high.frequency.setValueAtTime(280, ctx.currentTime + 0.08);
  high.frequency.exponentialRampToValueAtTime(70, ctx.currentTime + 0.25);
  hg.gain.setValueAtTime(0.18, ctx.currentTime + 0.08);
  hg.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
  high.connect(hg).connect(ctx.destination);
  high.start(ctx.currentTime + 0.08);
  high.stop(ctx.currentTime + 0.32);
}

export function playTripleSlash() {
  const ctx = getCtx();
  if (!ctx) return;

  // Three fast slices
  for (let i = 0; i < 3; i++) {
    const delay = i * 0.07;
    playFilteredNoise(ctx, {
      start: delay,
      duration: 0.06,
      gain: 0.16,
      filterType: 'highpass',
      frequency: 2400 + i * 400,
      amp: 0.9,
    });
    playToneSweep(ctx, {
      start: delay,
      duration: 0.095,
      type: 'triangle',
      from: 980 + i * 190,
      to: 360 + i * 80,
      gain: 0.08,
    });
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(380 + i * 30, ctx.currentTime + delay);
    osc.frequency.exponentialRampToValueAtTime(160, ctx.currentTime + delay + 0.08);
    gain.gain.setValueAtTime(0.16, ctx.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + delay);
    osc.stop(ctx.currentTime + delay + 0.12);
  }
}

// ─── Footstep Sounds ────────────────────────────────────────────────────────
export function playFootstep() {
  const ctx = getCtx();
  if (!ctx) return;

  // Low thud
  const low = ctx.createOscillator();
  const lg = ctx.createGain();
  low.type = 'sine';
  low.frequency.setValueAtTime(90 + Math.random() * 20, ctx.currentTime);
  lg.gain.setValueAtTime(0.18, ctx.currentTime);
  lg.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
  low.connect(lg).connect(ctx.destination);
  low.start();
  low.stop(ctx.currentTime + 0.3);

  // Dirt crunch noise
  const noise = ctx.createBufferSource();
  const buf = ctx.createBuffer(1, ctx.sampleRate * 0.12, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) * 0.4;
  }
  noise.buffer = buf;
  const ng = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 800;
  ng.gain.setValueAtTime(0.25, ctx.currentTime);
  ng.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
  noise.connect(filter).connect(ng).connect(ctx.destination);
  noise.start();
}

// ─── Enhanced Monster Hit ───────────────────────────────────────────────────
export function playMonsterHit() {
  const ctx = getCtx();
  if (!ctx) return;

  playFilteredNoise(ctx, {
    duration: 0.11,
    gain: 0.2,
    filterType: 'lowpass',
    frequency: 700 + Math.random() * 260,
    amp: 0.85,
  });
  playToneSweep(ctx, {
    duration: 0.18,
    type: 'triangle',
    from: 190 + Math.random() * 70,
    to: 55,
    gain: 0.16,
    filterType: 'lowpass',
    filterFreq: 800,
  });

  // Low body impact
  const low = ctx.createOscillator();
  const lg = ctx.createGain();
  low.type = 'triangle';
  low.frequency.setValueAtTime(140 + Math.random() * 40, ctx.currentTime);
  low.frequency.exponentialRampToValueAtTime(50, ctx.currentTime + 0.18);
  lg.gain.setValueAtTime(0.32, ctx.currentTime);
  lg.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
  low.connect(lg).connect(ctx.destination);
  low.start();
  low.stop(ctx.currentTime + 0.28);

  // Mid crunch
  const mid = ctx.createOscillator();
  const mg = ctx.createGain();
  mid.type = 'sawtooth';
  mid.frequency.setValueAtTime(220 + Math.random() * 60, ctx.currentTime);
  mid.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.12);
  mg.gain.setValueAtTime(0.18, ctx.currentTime);
  mg.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
  mid.connect(mg).connect(ctx.destination);
  mid.start();
  mid.stop(ctx.currentTime + 0.18);

  // Flesh impact noise
  const noise = ctx.createBufferSource();
  const buf = ctx.createBuffer(1, ctx.sampleRate * 0.1, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) * 0.35;
  noise.buffer = buf;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.25, ctx.currentTime);
  ng.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
  noise.connect(ng).connect(ctx.destination);
  noise.start();
}

// ─── Enhanced Wizard Magic Sounds ───────────────────────────────────────────
export function playMagicCast() {
  const ctx = getCtx();
  if (!ctx) return;

  for (let i = 0; i < 4; i++) {
    playToneSweep(ctx, {
      start: i * 0.035,
      duration: 0.28,
      type: 'sine',
      from: 420 + i * 155,
      to: 820 + i * 180,
      gain: 0.055,
      filterType: 'bandpass',
      filterFreq: 1000 + i * 300,
      q: 2,
    });
  }
  playFilteredNoise(ctx, {
    duration: 0.32,
    gain: 0.08,
    filterType: 'highpass',
    frequency: 1900,
    amp: 0.6,
  });

  // Low magical hum
  const low = ctx.createOscillator();
  const lg = ctx.createGain();
  low.type = 'sine';
  low.frequency.setValueAtTime(110, ctx.currentTime);
  low.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.25);
  lg.gain.setValueAtTime(0.22, ctx.currentTime);
  lg.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
  low.connect(lg).connect(ctx.destination);
  low.start();
  low.stop(ctx.currentTime + 0.45);

  // Sparkly whoosh
  const whoosh = ctx.createOscillator();
  const wg = ctx.createGain();
  const wFilter = ctx.createBiquadFilter();
  whoosh.type = 'sine';
  whoosh.frequency.setValueAtTime(280, ctx.currentTime);
  whoosh.frequency.exponentialRampToValueAtTime(850, ctx.currentTime + 0.2);
  wFilter.type = 'bandpass';
  wFilter.frequency.value = 1200;
  wFilter.Q.value = 2;
  wg.gain.setValueAtTime(0.18, ctx.currentTime);
  wg.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
  whoosh.connect(wFilter).connect(wg).connect(ctx.destination);
  whoosh.start();
  whoosh.stop(ctx.currentTime + 0.35);
}

export function playMagicImpact() {
  const ctx = getCtx();
  if (!ctx) return;

  playToneSweep(ctx, {
    duration: 0.58,
    type: 'sine',
    from: 92,
    to: 24,
    gain: 0.28,
  });
  playFilteredNoise(ctx, {
    start: 0.03,
    duration: 0.26,
    gain: 0.24,
    filterType: 'bandpass',
    frequency: 2200,
    q: 0.9,
    amp: 1,
  });
  playToneSweep(ctx, {
    start: 0.08,
    duration: 0.48,
    type: 'triangle',
    from: 1750,
    to: 540,
    gain: 0.1,
  });

  // Deep arcane boom
  const boom = ctx.createOscillator();
  const bg = ctx.createGain();
  boom.type = 'sine';
  boom.frequency.setValueAtTime(70, ctx.currentTime);
  boom.frequency.exponentialRampToValueAtTime(28, ctx.currentTime + 0.5);
  bg.gain.setValueAtTime(0.4, ctx.currentTime);
  bg.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
  boom.connect(bg).connect(ctx.destination);
  boom.start();
  boom.stop(ctx.currentTime + 0.65);

  // Crackling energy
  const crackle = ctx.createBufferSource();
  const buf = ctx.createBuffer(1, ctx.sampleRate * 0.35, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) * 0.55;
  }
  crackle.buffer = buf;
  const cg = ctx.createGain();
  const cFilter = ctx.createBiquadFilter();
  cFilter.type = 'highpass';
  cFilter.frequency.value = 1800;
  cg.gain.setValueAtTime(0.32, ctx.currentTime + 0.05);
  cg.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
  crackle.connect(cFilter).connect(cg).connect(ctx.destination);
  crackle.start(ctx.currentTime + 0.05);

  // High magical chime tail
  const chime = ctx.createOscillator();
  const chg = ctx.createGain();
  chime.type = 'sine';
  chime.frequency.setValueAtTime(1450, ctx.currentTime + 0.1);
  chime.frequency.exponentialRampToValueAtTime(650, ctx.currentTime + 0.5);
  chg.gain.setValueAtTime(0.12, ctx.currentTime + 0.1);
  chg.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
  chime.connect(chg).connect(ctx.destination);
  chime.start(ctx.currentTime + 0.1);
  chime.stop(ctx.currentTime + 0.65);
}

// ─── Charge Whoosh ──────────────────────────────────────────────────────────
export function playChargeWhoosh() {
  const ctx = getCtx();
  if (!ctx) return;

  playFilteredNoise(ctx, {
    duration: 0.34,
    gain: 0.2,
    filterType: 'bandpass',
    frequency: 1300,
    q: 0.7,
    amp: 0.95,
  });
  playToneSweep(ctx, {
    duration: 0.26,
    type: 'sawtooth',
    from: 210,
    to: 760,
    gain: 0.15,
    filterType: 'lowpass',
    filterFreq: 1800,
  });

  // Fast rushing air
  const whoosh = ctx.createOscillator();
  const wg = ctx.createGain();
  const wFilter = ctx.createBiquadFilter();
  whoosh.type = 'sawtooth';
  whoosh.frequency.setValueAtTime(120, ctx.currentTime);
  whoosh.frequency.exponentialRampToValueAtTime(450, ctx.currentTime + 0.18);
  wFilter.type = 'lowpass';
  wFilter.frequency.value = 1600;
  wg.gain.setValueAtTime(0.28, ctx.currentTime);
  wg.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
  whoosh.connect(wFilter).connect(wg).connect(ctx.destination);
  whoosh.start();
  whoosh.stop(ctx.currentTime + 0.32);

  // Low wind layer
  const low = ctx.createOscillator();
  const lg = ctx.createGain();
  low.type = 'sine';
  low.frequency.setValueAtTime(55, ctx.currentTime);
  low.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.15);
  lg.gain.setValueAtTime(0.2, ctx.currentTime);
  lg.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
  low.connect(lg).connect(ctx.destination);
  low.start();
  low.stop(ctx.currentTime + 0.28);
}

initAudio();

// ─── Background Music (Production Optimized) ─────────────────────────────────
// IMPORTANT FOR PRODUCTION:
//   Current files are ~3.8MB each (long 8+ minute tracks at 64kbps).
//   Recommended replacement: 45–70 second seamless loops encoded as
//   - OGG Vorbis @ 80–96 kbps  →  ~350–700 KB per track total
//   - Or MP3 @ 80–96 kbps
//
// Tools: Audacity (export with loop points) + oggenc / ffmpeg
// Set loop points in the file itself for best results with Web Audio.
//
// The system below uses AudioContext + AudioBufferSource for true
// gapless looping and smooth crossfades — much better for games.

let bgmAudioContext = null;
let bgmBuffers = { field: null, town: null };
let bgmLoading = { field: false, town: false };

let currentBgmSource = null;
let currentBgmGain = null;
let currentBgmTrack = null;

let bgmMuted = false;
let bgmVolume = 0.28;           // Slightly lower default for modern taste
let requestedBgmTrack = 'field';

// Get or create the shared AudioContext for BGM
function getBgmContext() {
  if (!bgmAudioContext) {
    bgmAudioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  return bgmAudioContext;
}

// Lazy load + decode a BGM track
async function loadBgmTrack(track) {
  if (bgmBuffers[track]) return bgmBuffers[track];
  if (bgmLoading[track]) return null;

  bgmLoading[track] = true;

  try {
    const url = `/assets/bgm/bgm-${track}.mp3`;
    const response = await fetch(url);
    const arrayBuffer = await response.arrayBuffer();
    const ctx = getBgmContext();
    const buffer = await ctx.decodeAudioData(arrayBuffer);
    bgmBuffers[track] = buffer;
    return buffer;
  } catch (e) {
    console.warn(`[Audio] Failed to load BGM track: ${track}`, e);
    return null;
  } finally {
    bgmLoading[track] = false;
  }
}

// Internal: start playing a buffer with seamless loop + gain
function startBgmBuffer(track, buffer, fadeTime = 0.8) {
  const ctx = getBgmContext();

  // Stop previous source cleanly
  if (currentBgmSource) {
    try {
      currentBgmSource.stop();
    } catch {}
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;

  const gain = ctx.createGain();
  gain.gain.value = 0;

  source.connect(gain).connect(ctx.destination);
  source.start(0);

  // Fade in
  const now = ctx.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(bgmVolume, now + fadeTime);

  currentBgmSource = source;
  currentBgmGain = gain;
  currentBgmTrack = track;
}

// Public API — unchanged signature for compatibility
export function playBgm(track) {
  requestedBgmTrack = track === 'town' ? 'town' : 'field';

  if (muted || bgmMuted) return;

  const target = requestedBgmTrack;

  // If already playing this track, do nothing
  if (currentBgmTrack === target && currentBgmSource) return;

  // Load and play
  loadBgmTrack(target).then(buffer => {
    if (!buffer || muted || bgmMuted) return;

    // If the player switched track while loading, respect the latest request
    if (requestedBgmTrack !== target) return;

    startBgmBuffer(target, buffer, currentBgmTrack ? 0.9 : 1.2);
  });
}

export function stopBgm() {
  if (currentBgmSource) {
    try {
      const ctx = getBgmContext();
      const now = ctx.currentTime;

      if (currentBgmGain) {
        currentBgmGain.gain.cancelScheduledValues(now);
        currentBgmGain.gain.linearRampToValueAtTime(0, now + 0.6);
      }

      setTimeout(() => {
        try { currentBgmSource?.stop(); } catch {}
        currentBgmSource = null;
        currentBgmGain = null;
        currentBgmTrack = null;
      }, 650);
    } catch {
      currentBgmSource = null;
      currentBgmGain = null;
      currentBgmTrack = null;
    }
  }
}

export function setBgmMuted(val) {
  bgmMuted = val;
  if (val) {
    stopBgm();
  } else if (!muted) {
    playBgm(requestedBgmTrack);
  }
}

export function setBgmVolume(val) {
  bgmVolume = Math.max(0, Math.min(1, val));

  if (currentBgmGain) {
    const ctx = getBgmContext();
    const now = ctx.currentTime;
    currentBgmGain.gain.cancelScheduledValues(now);
    currentBgmGain.gain.linearRampToValueAtTime(bgmVolume, now + 0.1);
  }
}

export function isBgmMuted() { return bgmMuted; }
export function isSfxMuted() { return sfxMuted; }
