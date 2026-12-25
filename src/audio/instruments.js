/**
 * BeYou Studio — Realistic Acoustic & Analog Instrument DSP Engine
 * Shared by both live AudioEngine playback and OfflineAudioContext WAV export.
 *
 * Adds organic touch across all 34 presets without external sample downloads:
 *  - Velocity-scaled brightness, attack speed & harmonic bark
 *  - Subtle per-note micro-detune & humanized transient noise bursts
 *  - Physical modeling layers: piano hammer felt, harpsichord quill, Rhodes FM tines + tremolo,
 *    Hammond drawbars + Leslie chorus, bowed strings rosin + vibrato, brass lip-chiff swell,
 *    choir dual vowel formants, sitar jawari buzz + drone, breathy flute embouchure,
 *    acoustic guitar woody body + pick transient, marimba 4x tuned rosewood bar,
 *    upright bass finger thump, funk slap pop, TB-303 diode squelch, 6-osc metallic cymbals,
 *    and early-reflection frequency-damped room impulse responses.
 */

const _noiseCache = new WeakMap();
const _pinkCache = new WeakMap();
const _satCurves = new Map();

export function getSatCurve(drive = 14) {
  const key = Math.round(drive * 2);
  if (_satCurves.has(key)) return _satCurves.get(key);
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((Math.PI + drive) * x) / (Math.PI + drive * Math.abs(x));
  }
  _satCurves.set(key, curve);
  return curve;
}

export function getAsymSatCurve(drive = 10, bias = 0.16) {
  const key = `asym_${Math.round(drive)}_${Math.round(bias * 100)}`;
  if (_satCurves.has(key)) return _satCurves.get(key);
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    const shifted = x + bias * (1 - x * x);
    curve[i] = Math.tanh(shifted * (1 + drive * 0.18));
  }
  _satCurves.set(key, curve);
  return curve;
}

export function getWhiteNoise(ctx, seconds = 1.6) {
  const cached = _noiseCache.get(ctx);
  if (cached && cached.duration >= seconds) return cached;
  const sr = ctx.sampleRate || 44100;
  const len = Math.floor(sr * Math.max(1.6, seconds));
  const buf = ctx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  _noiseCache.set(ctx, buf);
  return buf;
}

export function getPinkNoise(ctx, seconds = 1.6) {
  const cached = _pinkCache.get(ctx);
  if (cached && cached.duration >= seconds) return cached;
  const sr = ctx.sampleRate || 44100;
  const len = Math.floor(sr * Math.max(1.6, seconds));
  const buf = ctx.createBuffer(1, len, sr);
  const out = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.095;
    b6 = white * 0.115926;
  }
  _pinkCache.set(ctx, buf);
  return buf;
}

/**
 * Generates a realistic studio room impulse response with pre-delay,
 * early discrete wall reflections, and frequency-damped late diffusion.
 */
export function buildAcousticReverbIR(ctx, durationSec = 2.0) {
  const sr = ctx.sampleRate || 44100;
  const len = Math.floor(sr * durationSec);
  const preDelay = Math.floor(sr * 0.014);
  const ir = ctx.createBuffer(2, len, sr);
  const earlyTaps = [0.016, 0.024, 0.031, 0.043, 0.057, 0.072];

  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    earlyTaps.forEach((sec, idx) => {
      const pos = Math.min(len - 1, Math.floor((sec + ch * 0.0023) * sr));
      d[pos] += (ch % 2 === 0 ? 1 : -1) * (0.42 - idx * 0.05);
    });
    let lp = 0;
    for (let i = preDelay; i < len; i++) {
      const norm = (i - preDelay) / Math.max(1, len - preDelay);
      const decay = Math.pow(1 - norm, 2.55);
      // Gradually darken the tail just like real air/wood absorption
      const damp = 0.25 + norm * 0.62;
      lp = lp * damp + (Math.random() * 2 - 1) * decay * (1 - damp);
      d[i] += lp * 0.9;
    }
  }
  return ir;
}

function addTransientNoise(ctx, dest, t, { pink = true, freq = 2200, q = 1.4, type = 'bandpass', dur = 0.022, gain = 0.16, endFreq = null }) {
  const src = ctx.createBufferSource();
  src.buffer = pink ? getPinkNoise(ctx, Math.max(0.2, dur + 0.05)) : getWhiteNoise(ctx, Math.max(0.2, dur + 0.05));
  const filt = ctx.createBiquadFilter();
  filt.type = type;
  filt.frequency.setValueAtTime(freq, t);
  if (endFreq && endFreq > 60) {
    filt.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  }
  filt.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(Math.max(0.0005, gain), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filt);
  filt.connect(g);
  g.connect(dest);
  src.start(t);
  src.stop(t + dur + 0.015);
}

function addBodyFilter(ctx, input, freqs, gains, qs) {
  let node = input;
  for (let i = 0; i < freqs.length; i++) {
    const f = ctx.createBiquadFilter();
    f.type = 'peaking';
    f.frequency.value = freqs[i];
    f.gain.value = gains[i];
    f.Q.value = qs[i] || 1.8;
    node.connect(f);
    node = f;
  }
  return node;
}

function safeVel(vel) {
  return Math.max(0.04, Math.min(1.2, Number(vel) || 0.8));
}

function drift(cents = 4) {
  return (Math.random() - 0.5) * 2 * cents;
}

// ── REALISTIC DRUMS & PERCUSSION ─────────────────────────────────────────────

export function triggerRealisticDrum(ctx, dest, instName, t, vel, opts = {}) {
  const v = safeVel(vel);
  const n = String(instName || '').toLowerCase();

  if (n.includes('sub_drop')) return _playSubDrop(ctx, dest, t, v);
  if (n.includes('riser')) return _playRiser(ctx, dest, t, v);
  if (n.includes('crash')) return _playCrash(ctx, dest, t, v);
  if (n.includes('rev_swell')) return _playReverseSwell(ctx, dest, t, v);
  if (n.includes('vinyl')) return _playVinylCrackle(ctx, dest, t, v);
  if (n.includes('laser')) return _playLaser(ctx, dest, t, v);
  if (n.includes('impact')) return _playImpactBoom(ctx, dest, t, v);
  if (n.includes('whoosh')) return _playWhoosh(ctx, dest, t, v);
  if (n.includes('kick_boom') || n.includes('boom')) {
    return _playKick(ctx, dest, t, v, { startF: 162, bodyF: 54, tail: 0.34, clickF: 1900, clickG: 0.20, sat: 10 });
  }
  if (n.includes('kick_808')) {
    return _playKick(ctx, dest, t, v, { startF: 138, bodyF: 38, tail: 0.56, clickF: 2900, clickG: 0.24, sat: 16 });
  }
  if (n.includes('kick')) {
    return _playKick(ctx, dest, t, v, { startF: 178, bodyF: 48, tail: 0.40, clickF: 2600, clickG: 0.26, sat: 12 });
  }
  if (n.includes('rim')) return _playRimshot(ctx, dest, t, v);
  if (n.includes('shaker')) return _playShaker(ctx, dest, t, v);
  if (n.includes('cowbell')) return _playCowbell(ctx, dest, t, v);
  if (n.includes('conga')) return _playConga(ctx, dest, t, v, opts.freq || 238);
  if (n.includes('snare')) return _playSnare(ctx, dest, t, v);
  if (n.includes('clap')) return _playClap(ctx, dest, t, v);
  if (n.includes('hihat_open') || n.includes('open') || n === 'hi-hat o') return _playHihat(ctx, dest, t, v, true, opts);
  if (n.includes('hat') || n === 'hihat') return _playHihat(ctx, dest, t, v, false, opts);
  if (n.includes('tom')) return _playTom(ctx, dest, t, v, opts.freq || 112);
  return _playKick(ctx, dest, t, v, { startF: 170, bodyF: 50, tail: 0.36, clickF: 2400, clickG: 0.22, sat: 10 });
}

function _playKick(ctx, dest, t, v, cfg) {
  const out = ctx.createGain();
  out.gain.value = 1;
  out.connect(dest);

  // Tuned drumhead + sub shell
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(cfg.startF * (0.97 + v * 0.06), t);
  osc.frequency.exponentialRampToValueAtTime(cfg.bodyF * 1.45, t + 0.032);
  osc.frequency.exponentialRampToValueAtTime(cfg.bodyF, t + 0.11);

  const sat = ctx.createWaveShaper();
  sat.curve = getSatCurve(cfg.sat);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v * 0.96, t + 0.003);
  g.gain.exponentialRampToValueAtTime(v * 0.42, t + 0.09);
  g.gain.exponentialRampToValueAtTime(0.0008, t + cfg.tail);

  osc.connect(sat);
  sat.connect(g);
  g.connect(out);
  osc.start(t);
  osc.stop(t + cfg.tail + 0.03);

  // Beater skin impact click (adds crisp acoustic snap on laptop/phone speakers)
  addTransientNoise(ctx, out, t, {
    pink: false,
    freq: cfg.clickF * (0.9 + v * 0.25),
    endFreq: 520,
    q: 1.3,
    dur: 0.014,
    gain: v * cfg.clickG,
  });

  // Short woody punch harmonic
  const punch = ctx.createOscillator();
  punch.type = 'triangle';
  punch.frequency.setValueAtTime(cfg.bodyF * 3.1, t);
  punch.frequency.exponentialRampToValueAtTime(cfg.bodyF * 1.2, t + 0.024);
  const pg = ctx.createGain();
  pg.gain.setValueAtTime(v * 0.22, t);
  pg.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
  punch.connect(pg);
  pg.connect(out);
  punch.start(t);
  punch.stop(t + 0.035);
}

function _playSnare(ctx, dest, t, v) {
  const out = ctx.createGain();
  out.gain.value = 1;
  out.connect(dest);

  // Snare shell resonance (two slightly detuned head tones)
  const shellA = ctx.createOscillator();
  shellA.type = 'triangle';
  shellA.frequency.setValueAtTime(222 * (0.98 + v * 0.04), t);
  shellA.frequency.exponentialRampToValueAtTime(168, t + 0.075);

  const shellB = ctx.createOscillator();
  shellB.type = 'sine';
  shellB.frequency.setValueAtTime(318, t);
  shellB.frequency.exponentialRampToValueAtTime(244, t + 0.055);

  const sg = ctx.createGain();
  sg.gain.setValueAtTime(v * 0.56, t);
  sg.gain.exponentialRampToValueAtTime(0.0008, t + 0.125);
  shellA.connect(sg);
  shellB.connect(sg);
  sg.connect(out);
  shellA.start(t); shellB.start(t);
  shellA.stop(t + 0.14); shellB.stop(t + 0.14);

  // Snare wires: crisp mid-crack + airy high sizzle (two-stage decay)
  const wire = ctx.createBufferSource();
  wire.buffer = getWhiteNoise(ctx, 0.35);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 1450;
  const bp = ctx.createBiquadFilter();
  bp.type = 'peaking';
  bp.frequency.value = 3400;
  bp.gain.value = 4.5;
  bp.Q.value = 0.85;
  const wg = ctx.createGain();
  wg.gain.setValueAtTime(0.0001, t);
  wg.gain.linearRampToValueAtTime(v * 0.72, t + 0.002);
  wg.gain.exponentialRampToValueAtTime(v * 0.24, t + 0.055);
  wg.gain.exponentialRampToValueAtTime(0.0008, t + 0.22);
  wire.connect(hp); hp.connect(bp); bp.connect(wg); wg.connect(out);
  wire.start(t); wire.stop(t + 0.24);

  // Stick rim-crack transient
  addTransientNoise(ctx, out, t, { pink: false, freq: 4400, q: 1.6, dur: 0.011, gain: v * 0.28 });
}

function _playClap(ctx, dest, t, v) {
  const out = ctx.createGain();
  out.gain.value = 1;
  out.connect(dest);

  // 4-hand staggered micro-slap bursts + warm palm resonance tail
  const offsets = [0, 0.009 + Math.random() * 0.002, 0.019 + Math.random() * 0.003, 0.029];
  offsets.forEach((off, i) => {
    const src = ctx.createBufferSource();
    src.buffer = getWhiteNoise(ctx, 0.3);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1180 + i * 165;
    bp.Q.value = i === 3 ? 0.85 : 1.5;
    const g = ctx.createGain();
    const isTail = i === 3;
    g.gain.setValueAtTime(v * (isTail ? 0.62 : 0.48), t + off);
    g.gain.exponentialRampToValueAtTime(0.0008, t + off + (isTail ? 0.19 : 0.024));
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(t + off);
    src.stop(t + off + (isTail ? 0.22 : 0.032));
  });
}

function _playRimshot(ctx, dest, t, v) {
  const out = ctx.createGain();
  out.gain.value = 1;
  out.connect(dest);

  // Hollow wood stick knock
  [485, 1680, 2940].forEach((freq, idx) => {
    const o = ctx.createOscillator();
    o.type = idx === 0 ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.022);
    const g = ctx.createGain();
    g.gain.setValueAtTime(v * (idx === 0 ? 0.56 : 0.34 - idx * 0.08), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (idx === 0 ? 0.048 : 0.026));
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + 0.06);
  });

  addTransientNoise(ctx, out, t, { pink: false, freq: 2400, q: 2.2, dur: 0.012, gain: v * 0.26 });
}

function _playShaker(ctx, dest, t, v) {
  const src = ctx.createBufferSource();
  src.buffer = getWhiteNoise(ctx, 0.2);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 3400;
  const bp = ctx.createBiquadFilter();
  bp.type = 'peaking';
  bp.frequency.value = 6000 + (Math.random() - 0.5) * 600;
  bp.gain.value = 4.0;
  bp.Q.value = 0.9;
  const g = ctx.createGain();
  // Natural forward wrist-shake rise and fall (silky white-noise beads)
  g.gain.setValueAtTime(0.0005, t);
  g.gain.linearRampToValueAtTime(v * 0.44, t + 0.016);
  g.gain.exponentialRampToValueAtTime(v * 0.16, t + 0.052);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 0.115);
  src.connect(hp); hp.connect(bp); bp.connect(g); g.connect(dest);
  src.start(t);
  src.stop(t + 0.13);
}

function _playCowbell(ctx, dest, t, v) {
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 760;
  bp.Q.value = 2.6;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0005, t);
  g.gain.linearRampToValueAtTime(v * 0.62, t + 0.002);
  g.gain.exponentialRampToValueAtTime(v * 0.16, t + 0.055);
  g.gain.exponentialRampToValueAtTime(0.0006, t + 0.29);

  [540, 800].forEach((freq) => {
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(freq, t);
    o.connect(bp);
    o.start(t);
    o.stop(t + 0.31);
  });
  bp.connect(g);
  g.connect(dest);
  addTransientNoise(ctx, dest, t, { pink: false, freq: 2600, q: 2.0, dur: 0.008, gain: v * 0.18 });
}

function _playConga(ctx, dest, t, v, baseFreq = 238) {
  const out = ctx.createGain();
  out.gain.value = 1;
  out.connect(dest);

  // Tuned calfskin membrane + woody shell overtone
  const body = ctx.createOscillator();
  body.type = 'sine';
  body.frequency.setValueAtTime(baseFreq * 1.46, t);
  body.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, t + 0.05);
  body.frequency.exponentialRampToValueAtTime(baseFreq * 0.80, t + 0.22);

  const ring = ctx.createOscillator();
  ring.type = 'triangle';
  ring.frequency.setValueAtTime(baseFreq * 2.15, t);
  ring.frequency.exponentialRampToValueAtTime(baseFreq * 1.85, t + 0.09);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0005, t);
  g.gain.linearRampToValueAtTime(v * 0.78, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0008, t + 0.27);
  const rg = ctx.createGain();
  rg.gain.setValueAtTime(v * 0.18, t);
  rg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);

  body.connect(g); ring.connect(rg); rg.connect(out); g.connect(out);
  body.start(t); ring.start(t);
  body.stop(t + 0.29); ring.stop(t + 0.11);

  // Palm slap transient
  addTransientNoise(ctx, out, t, { pink: true, freq: 1150, q: 1.4, dur: 0.022, gain: v * 0.28 });
}

function _playTom(ctx, dest, t, v, baseFreq = 112) {
  const out = ctx.createGain();
  out.gain.value = 1;
  out.connect(dest);

  const head = ctx.createOscillator();
  head.type = 'sine';
  head.frequency.setValueAtTime(baseFreq * 1.85, t);
  head.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, t + 0.16);
  head.frequency.exponentialRampToValueAtTime(baseFreq * 0.78, t + 0.30);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0005, t);
  g.gain.linearRampToValueAtTime(v * 0.80, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);
  head.connect(g); g.connect(out);
  head.start(t); head.stop(t + 0.36);

  addTransientNoise(ctx, out, t, { pink: true, freq: 1850, endFreq: 480, q: 1.3, dur: 0.018, gain: v * 0.24 });
}

function _playHihat(ctx, dest, t, v, open, opts = {}) {
  const nyquist = (ctx.sampleRate || 44100) * 0.46;
  const dur = open ? 0.48 : 0.078;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = Math.min(nyquist * 0.72, open ? 5000 : 6200);

  const bp = ctx.createBiquadFilter();
  bp.type = 'peaking';
  bp.frequency.value = Math.min(nyquist * 0.88, open ? 7200 : 8200);
  bp.gain.value = 3.5;
  bp.Q.value = 0.8;

  const gainNode = ctx.createGain();
  gainNode.gain.setValueAtTime(0.0005, t);
  gainNode.gain.linearRampToValueAtTime(v * (open ? 0.46 : 0.56), t + 0.002);
  gainNode.gain.exponentialRampToValueAtTime(0.0008, t + dur);

  // Classic 6-oscillator inharmonic bronze/cymbal metallic cluster (kept below Nyquist)
  const metallicRatios = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];
  const oscScale = Math.min(10.5, (nyquist * 0.92) / 800.0);
  metallicRatios.forEach((f) => {
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = f * oscScale + (Math.random() - 0.5) * 14;
    const mg = ctx.createGain();
    mg.gain.value = 0.11;
    o.connect(mg);
    mg.connect(hp);
    o.start(t);
    o.stop(t + dur + 0.02);
  });

  // Natural shimmering cymbal wash noise
  const n = ctx.createBufferSource();
  n.buffer = getWhiteNoise(ctx, 0.65);
  const ng = ctx.createGain();
  ng.gain.value = 0.72;
  n.connect(ng);
  ng.connect(hp);
  n.start(t);
  n.stop(t + dur + 0.02);

  hp.connect(bp);
  bp.connect(gainNode);
  gainNode.connect(dest);

  if (typeof opts.onOpenHat === 'function' && open) {
    opts.onOpenHat({ gainNode, endAt: t + dur });
  }
}

// ── SOUND EFFECTS & TRANSITIONS ──────────────────────────────────────────────

function _playSubDrop(ctx, dest, t, v) {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(140, t);
  osc.frequency.exponentialRampToValueAtTime(30, t + 1.15);
  const sat = ctx.createWaveShaper();
  sat.curve = getSatCurve(10);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0005, t);
  g.gain.linearRampToValueAtTime(v * 0.85, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 1.25);
  osc.connect(sat); sat.connect(g); g.connect(dest);
  osc.start(t); osc.stop(t + 1.28);
}

function _playRiser(ctx, dest, t, v) {
  const src = ctx.createBufferSource();
  src.buffer = getWhiteNoise(ctx, 1.5);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(280, t);
  bp.frequency.exponentialRampToValueAtTime(6400, t + 1.32);
  bp.Q.value = 1.6;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.018, t);
  g.gain.exponentialRampToValueAtTime(v * 0.56, t + 1.28);
  g.gain.linearRampToValueAtTime(0.0001, t + 1.38);
  src.connect(bp); bp.connect(g); g.connect(dest);
  src.start(t); src.stop(t + 1.42);
}

function _playCrash(ctx, dest, t, v) {
  const nyquist = (ctx.sampleRate || 44100) * 0.46;
  const src = ctx.createBufferSource();
  src.buffer = getWhiteNoise(ctx, 1.6);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = Math.min(nyquist * 0.65, 3600);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(v * 0.48, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0006, t + 1.42);
  src.connect(hp); hp.connect(g); g.connect(dest);
  src.start(t); src.stop(t + 1.46);
  [304.4, 522.7, 800.0].forEach((f) => {
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = f * 7.2;
    const mg = ctx.createGain();
    mg.gain.value = 0.06;
    o.connect(mg); mg.connect(hp);
    o.start(t); o.stop(t + 1.4);
  });
}

function _playReverseSwell(ctx, dest, t, v) {
  const o1 = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  o1.type = 'sawtooth'; o2.type = 'triangle';
  o1.frequency.setValueAtTime(220, t); o2.frequency.setValueAtTime(330, t);
  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(300, t);
  lpf.frequency.exponentialRampToValueAtTime(5200, t + 0.85);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(v * 0.42, t + 0.84);
  g.gain.linearRampToValueAtTime(0.0001, t + 0.89);
  o1.connect(lpf); o2.connect(lpf); lpf.connect(g); g.connect(dest);
  o1.start(t); o2.start(t); o1.stop(t + 0.92); o2.stop(t + 0.92);
}

function _playVinylCrackle(ctx, dest, t, v) {
  const src = ctx.createBufferSource();
  src.buffer = getPinkNoise(ctx, 0.9);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 2600;
  const g = ctx.createGain();
  g.gain.setValueAtTime(v * 0.65, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + 0.82);
  src.connect(hp); hp.connect(g); g.connect(dest);
  src.start(t); src.stop(t + 0.85);
  [0.09, 0.24, 0.43, 0.61].forEach((off) => {
    addTransientNoise(ctx, dest, t + off, { pink: false, freq: 5200, q: 2.0, dur: 0.004, gain: v * 0.34 });
  });
}

function _playLaser(ctx, dest, t, v) {
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(1850, t);
  o.frequency.exponentialRampToValueAtTime(95, t + 0.26);
  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(5200, t);
  lpf.frequency.exponentialRampToValueAtTime(420, t + 0.26);
  const g = ctx.createGain();
  g.gain.setValueAtTime(v * 0.44, t);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 0.28);
  o.connect(lpf); lpf.connect(g); g.connect(dest);
  o.start(t); o.stop(t + 0.30);
}

function _playImpactBoom(ctx, dest, t, v) {
  _playKick(ctx, dest, t, v * 1.05, { startF: 145, bodyF: 36, tail: 0.92, clickF: 1800, clickG: 0.32, sat: 18 });
  addTransientNoise(ctx, dest, t, { pink: true, freq: 640, endFreq: 180, q: 0.7, dur: 0.52, gain: v * 0.38 });
}

function _playWhoosh(ctx, dest, t, v) {
  const src = ctx.createBufferSource();
  src.buffer = getWhiteNoise(ctx, 0.85);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(340, t);
  bp.frequency.exponentialRampToValueAtTime(2800, t + 0.36);
  bp.frequency.exponentialRampToValueAtTime(380, t + 0.74);
  bp.Q.value = 2.0;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(v * 0.42, t + 0.34);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 0.76);
  src.connect(bp); bp.connect(g); g.connect(dest);
  src.start(t); src.stop(t + 0.80);
}

// ── REALISTIC MELODIC, KEYS, ORCHESTRAL, WORLD & BASS INSTRUMENTS ────────────

export function triggerRealisticSynth(ctx, dest, t, vel, freq, duration, voiceRaw, opts = {}) {
  const v = safeVel(vel);
  const safeDur = Math.max(0.045, Number(duration) || 0.36);
  const voice = _resolveVoice(voiceRaw);

  switch (voice) {
    case 'grand_piano': return _playPiano(ctx, dest, t, v, freq, safeDur, false);
    case 'piano':       return _playPiano(ctx, dest, t, v, freq, safeDur, true);
    case 'rhodes':      return _playRhodes(ctx, dest, t, v, freq, safeDur);
    case 'harpsichord': return _playHarpsichord(ctx, dest, t, v, freq, safeDur);
    case 'organ':       return _playOrgan(ctx, dest, t, v, freq, safeDur);
    case 'strings':     return _playStrings(ctx, dest, t, v, freq, safeDur);
    case 'brass':       return _playBrass(ctx, dest, t, v, freq, safeDur);
    case 'choir':       return _playChoir(ctx, dest, t, v, freq, safeDur);
    case 'sitar':       return _playSitar(ctx, dest, t, v, freq, safeDur);
    case 'flute':       return _playFlute(ctx, dest, t, v, freq, safeDur);
    case 'guitar':      return _playGuitar(ctx, dest, t, v, freq, safeDur);
    case 'marimba':     return _playMarimba(ctx, dest, t, v, freq, safeDur);
    case 'upright':     return _playUprightBass(ctx, dest, t, v, freq, safeDur);
    case 'funk_bass':   return _playFunkSlapBass(ctx, dest, t, v, freq, safeDur);
    case 'acid':        return _playAcid303(ctx, dest, t, v, freq, safeDur);
    case 'reese':       return _playReeseBass(ctx, dest, t, v, freq, safeDur);
    case 'bass':        return _playWarmBass(ctx, dest, t, v, freq, safeDur);
    case 'bell':        return _playMusicBoxBell(ctx, dest, t, v, freq, safeDur);
    case 'pluck':       return _playBellPluck(ctx, dest, t, v, freq, safeDur);
    case 'pad':         return _playLushPad(ctx, dest, t, v, freq, safeDur);
    case 'retro_lead':  return _playRetroLead(ctx, dest, t, v, freq, safeDur);
    case 'supersaw':    return _playSuperSaw(ctx, dest, t, v, freq, safeDur);
    default:            return _playRhodes(ctx, dest, t, v, freq, safeDur);
  }
}

function _resolveVoice(raw) {
  const s = String(raw || '').toLowerCase();
  const known = [
    'grand_piano', 'harpsichord', 'funk_bass', 'retro_lead', 'rhodes', 'piano',
    'organ', 'strings', 'brass', 'choir', 'sitar', 'flute', 'guitar', 'marimba',
    'upright', 'acid', 'reese', 'bass', 'bell', 'pluck', 'pad', 'supersaw',
  ];
  return known.find((k) => s.includes(k)) || 'supersaw';
}

function _playPiano(ctx, dest, t, v, freq, dur, felt) {
  const stopAt = t + dur + (felt ? 0.42 : 0.62);
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * (felt ? 0.40 : 0.44), t + 0.003);
  out.gain.exponentialRampToValueAtTime(v * (felt ? 0.16 : 0.19), t + 0.24);
  out.gain.exponentialRampToValueAtTime(0.0004, stopAt);

  // Subtle piano string inharmonicity (stretched upper partials)
  const partials = felt
    ? [{ m: 1, w: 'triangle', g: 0.72, d: 0 }, { m: 2.002, w: 'sine', g: 0.24, d: 3 }]
    : [{ m: 1, w: 'triangle', g: 0.62, d: -2 }, { m: 2.0025, w: 'sawtooth', g: 0.19, d: 2 }, { m: 3.006, w: 'sine', g: 0.11, d: 4 }];

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  const brightMax = felt ? (1100 + v * 1500) : (2100 + v * 5200);
  const brightEnd = felt ? 680 : 1200;
  lpf.frequency.setValueAtTime(Math.min(11000, brightMax), t);
  lpf.frequency.exponentialRampToValueAtTime(Math.max(420, brightEnd), t + Math.min(0.45, dur * 0.9));
  lpf.Q.value = felt ? 0.6 : 0.9;

  // Soundboard woody resonance
  const body = addBodyFilter(ctx, lpf, [260, 1450], [2.4, felt ? -1.5 : 1.6], [1.4, 1.8]);
  body.connect(out);
  out.connect(dest);

  partials.forEach((p) => {
    const o = ctx.createOscillator();
    o.type = p.w;
    o.frequency.setValueAtTime(freq * p.m, t);
    o.detune.value = p.d + drift(2.5);
    const pg = ctx.createGain();
    pg.gain.value = p.g;
    o.connect(pg); pg.connect(lpf);
    o.start(t); o.stop(stopAt + 0.03);
  });

  // Soft felt hammer thump at key strike
  addTransientNoise(ctx, dest, t, {
    pink: true,
    freq: felt ? 850 : 1850,
    endFreq: 320,
    q: 1.5,
    dur: felt ? 0.022 : 0.014,
    gain: v * (felt ? 0.12 : 0.16),
  });
}

function _playRhodes(ctx, dest, t, v, freq, dur) {
  const stopAt = t + dur + 0.48;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.44, t + 0.005);
  out.gain.exponentialRampToValueAtTime(v * 0.21, t + 0.26);
  out.gain.exponentialRampToValueAtTime(0.0004, stopAt);

  // Subtle vintage Suitcase tremolo
  const trem = ctx.createOscillator();
  trem.frequency.value = 4.2;
  const tremAmt = ctx.createGain();
  tremAmt.gain.value = 0.045;
  trem.connect(tremAmt);
  tremAmt.connect(out.gain);

  const sat = ctx.createWaveShaper();
  sat.curve = getSatCurve(6 + v * 6);
  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(1400 + v * 3400, t);
  lpf.frequency.exponentialRampToValueAtTime(1250, t + 0.36);

  // FM electric piano tine carrier + velocity bark modulator
  const carrier = ctx.createOscillator();
  carrier.type = 'sine';
  carrier.frequency.setValueAtTime(freq, t);
  carrier.detune.value = drift(2.5);

  const mod = ctx.createOscillator();
  mod.type = 'sine';
  mod.frequency.setValueAtTime(freq * 1.0, t);
  const modG = ctx.createGain();
  modG.gain.setValueAtTime(freq * (0.28 + v * 1.15), t);
  modG.gain.exponentialRampToValueAtTime(freq * 0.06, t + 0.22);
  mod.connect(modG);
  modG.connect(carrier.frequency);

  // Classic crystalline Rhodes tine ping (7x partial decays quickly)
  const tine = ctx.createOscillator();
  tine.type = 'sine';
  tine.frequency.setValueAtTime(freq * 7.0, t);
  const tineG = ctx.createGain();
  tineG.gain.setValueAtTime(v * 0.16, t);
  tineG.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);

  carrier.connect(lpf);
  tine.connect(tineG); tineG.connect(lpf);
  lpf.connect(sat); sat.connect(out); out.connect(dest);

  trem.start(t); carrier.start(t); mod.start(t); tine.start(t);
  trem.stop(stopAt + 0.03); carrier.stop(stopAt + 0.03); mod.stop(stopAt + 0.03); tine.stop(t + 0.12);
}

function _playHarpsichord(ctx, dest, t, v, freq, dur) {
  const stopAt = t + Math.min(0.65, dur + 0.16);
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.34, t + 0.002);
  out.gain.exponentialRampToValueAtTime(v * 0.14, t + 0.14);
  out.gain.exponentialRampToValueAtTime(0.0005, stopAt);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(6200 + v * 3200, t);
  lpf.frequency.exponentialRampToValueAtTime(2400, stopAt);
  const body = addBodyFilter(ctx, lpf, [980, 3100], [2.5, 3.0], [2.0, 2.2]);
  body.connect(out);
  out.connect(dest);

  // 8' unison + 4' octave plucked choirs
  [{ r: 1, w: 'sawtooth', g: 0.56, d: -2 }, { r: 2, w: 'square', g: 0.24, d: 2.5 }].forEach((p) => {
    const o = ctx.createOscillator();
    o.type = p.w;
    o.frequency.setValueAtTime(freq * p.r, t);
    o.detune.value = p.d;
    const g = ctx.createGain();
    g.gain.value = p.g;
    o.connect(g); g.connect(lpf);
    o.start(t); o.stop(stopAt + 0.02);
  });

  // Sharp plectrum/quill pluck transient
  addTransientNoise(ctx, dest, t, { pink: false, freq: 5200, q: 2.4, dur: 0.008, gain: v * 0.20 });
}

function _playOrgan(ctx, dest, t, v, freq, dur) {
  const stopAt = t + dur + 0.14;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.36, t + 0.010);
  out.gain.setValueAtTime(v * 0.34, t + dur);
  out.gain.exponentialRampToValueAtTime(0.0005, stopAt);

  // Hammond additive drawbars (16', 8', 5-1/3', 4', 2-2/3', 2')
  const drawbars = [
    { r: 0.5, g: 0.34 }, { r: 1.0, g: 0.42 }, { r: 1.5, g: 0.22 },
    { r: 2.0, g: 0.26 }, { r: 3.0, g: 0.12 }, { r: 4.0, g: 0.08 },
  ];

  const sat = ctx.createWaveShaper();
  sat.curve = getSatCurve(7);
  sat.connect(out);
  out.connect(dest);

  // Leslie slow rotary chorus vibrato
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 5.6;
  const lfoG = ctx.createGain();
  lfoG.gain.value = freq * 0.0045;
  lfo.connect(lfoG);
  lfo.start(t);
  lfo.stop(stopAt + 0.02);

  drawbars.forEach((db) => {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * db.r, t);
    lfoG.connect(o.frequency);
    const g = ctx.createGain();
    g.gain.value = db.g * 0.72;
    o.connect(g); g.connect(sat);
    o.start(t); o.stop(stopAt + 0.02);
  });

  // Authentic Hammond key-click
  addTransientNoise(ctx, dest, t, { pink: false, freq: 3800, q: 1.8, dur: 0.005, gain: v * 0.14 });
}

function _playStrings(ctx, dest, t, v, freq, dur) {
  const atk = Math.min(0.18, dur * 0.38);
  const stopAt = t + dur + 0.65;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.30, t + atk);
  out.gain.setValueAtTime(v * 0.28, t + dur);
  out.gain.exponentialRampToValueAtTime(0.0005, stopAt);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(1600, t);
  lpf.frequency.linearRampToValueAtTime(2900 + v * 1400, t + atk * 1.1);
  lpf.frequency.exponentialRampToValueAtTime(1750, stopAt);

  const body = addBodyFilter(ctx, lpf, [280, 2100], [2.2, 1.8], [1.4, 1.6]);
  body.connect(out);
  out.connect(dest);

  // Expressive bow vibrato
  const vib = ctx.createOscillator();
  vib.frequency.value = 5.1;
  const vibG = ctx.createGain();
  vibG.gain.setValueAtTime(0, t);
  vibG.gain.linearRampToValueAtTime(freq * 0.0042, t + Math.min(0.32, atk + 0.12));
  vib.connect(vibG);
  vib.start(t); vib.stop(stopAt + 0.02);

  [-14, -5, 5, 14].forEach((cents) => {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(freq, t);
    o.detune.value = cents + drift(2);
    vibG.connect(o.frequency);
    const g = ctx.createGain();
    g.gain.value = 0.26;
    o.connect(g); g.connect(lpf);
    o.start(t); o.stop(stopAt + 0.03);
  });

  // Bow rosin scrape attack
  addTransientNoise(ctx, lpf, t, { pink: true, freq: 2800, q: 1.8, dur: Math.min(0.11, atk), gain: v * 0.08 });
}

function _playBrass(ctx, dest, t, v, freq, dur) {
  const stopAt = t + dur + 0.24;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.42, t + 0.036);
  out.gain.exponentialRampToValueAtTime(v * 0.29, t + 0.16);
  out.gain.exponentialRampToValueAtTime(0.0005, stopAt);

  // Brass filter swell (closed dark -> bright blat)
  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(340, t);
  lpf.frequency.exponentialRampToValueAtTime(1900 + v * 3600, t + 0.065);
  lpf.frequency.exponentialRampToValueAtTime(1150 + v * 900, t + Math.min(0.32, dur));
  lpf.Q.value = 2.0;

  const bell = addBodyFilter(ctx, lpf, [1050], [3.2], [1.9]);
  bell.connect(out);
  out.connect(dest);

  [-7, 0, 7].forEach((cents, idx) => {
    const o = ctx.createOscillator();
    o.type = idx === 1 ? 'sawtooth' : 'square';
    // Natural horn lip-pitch scoop at start
    o.frequency.setValueAtTime(freq * 0.985, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.025);
    o.detune.value = cents;
    const g = ctx.createGain();
    g.gain.value = idx === 1 ? 0.42 : 0.20;
    o.connect(g); g.connect(lpf);
    o.start(t); o.stop(stopAt + 0.02);
  });

  // Lip chiff breath onset
  addTransientNoise(ctx, lpf, t, { pink: true, freq: 1450, q: 1.6, dur: 0.032, gain: v * 0.16 });
}

function _playChoir(ctx, dest, t, v, freq, dur) {
  const atk = Math.min(0.20, dur * 0.4);
  const stopAt = t + dur + 0.72;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.36, t + atk);
  out.gain.setValueAtTime(v * 0.34, t + dur);
  out.gain.exponentialRampToValueAtTime(0.0005, stopAt);
  out.connect(dest);

  // Parallel vocal vowel formant filter bank ("Ooh / Aah")
  const formants = [
    { f: 620,  q: 4.5, g: 0.56 },
    { f: 1120, q: 5.2, g: 0.36 },
    { f: 2480, q: 6.0, g: 0.16 },
  ];
  const mix = ctx.createGain();
  mix.gain.value = 1;
  formants.forEach((fm) => {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = fm.f;
    bp.Q.value = fm.q;
    const fg = ctx.createGain();
    fg.gain.value = fm.g;
    mix.connect(bp); bp.connect(fg); fg.connect(out);
  });

  const vib = ctx.createOscillator();
  vib.frequency.value = 5.3;
  const vibG = ctx.createGain();
  vibG.gain.value = freq * 0.0052;
  vib.connect(vibG);
  vib.start(t); vib.stop(stopAt + 0.02);

  [-11, 0, 11].forEach((cents) => {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(freq, t);
    o.detune.value = cents;
    vibG.connect(o.frequency);
    const og = ctx.createGain();
    og.gain.value = 0.38;
    o.connect(og); og.connect(mix);
    o.start(t); o.stop(stopAt + 0.03);
  });

  addTransientNoise(ctx, mix, t, { pink: true, freq: 1800, q: 1.2, dur: Math.min(0.18, atk), gain: v * 0.08 });
}

function _playSitar(ctx, dest, t, v, freq, dur) {
  const stopAt = t + dur + 0.52;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.38, t + 0.004);
  out.gain.exponentialRampToValueAtTime(v * 0.16, t + 0.18);
  out.gain.exponentialRampToValueAtTime(0.0004, stopAt);

  // Jawari bridge nonlinear buzz
  const jawari = ctx.createWaveShaper();
  jawari.curve = getAsymSatCurve(16, 0.24);

  const reson = ctx.createBiquadFilter();
  reson.type = 'bandpass';
  reson.frequency.setValueAtTime(2200 + v * 1200, t);
  reson.frequency.exponentialRampToValueAtTime(1450, stopAt);
  reson.Q.value = 2.4;

  const dry = ctx.createGain();
  dry.gain.value = 0.58;
  jawari.connect(dry); dry.connect(out);
  jawari.connect(reson); reson.connect(out);
  out.connect(dest);

  // Main string with subtle meend pitch slide + sympathetic fifth/octave drone shimmer
  [{ r: 1.0, scoop: 0.96, g: 0.62, d: 0 }, { r: 1.0, scoop: 1.0, g: 0.26, d: 14 }, { r: 2.0, scoop: 1.0, g: 0.14, d: -6 }].forEach((p) => {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(freq * p.r * p.scoop, t);
    if (p.scoop < 1) o.frequency.exponentialRampToValueAtTime(freq * p.r, t + 0.055);
    o.detune.value = p.d;
    const g = ctx.createGain();
    g.gain.value = p.g;
    o.connect(g); g.connect(jawari);
    o.start(t); o.stop(stopAt + 0.03);
  });

  // Metallic mizrab pick pluck
  addTransientNoise(ctx, out, t, { pink: false, freq: 4200, q: 2.5, dur: 0.011, gain: v * 0.22 });
}

function _playFlute(ctx, dest, t, v, freq, dur) {
  const atk = Math.min(0.055, dur * 0.25);
  const stopAt = t + dur + 0.28;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.42, t + atk);
  out.gain.setValueAtTime(v * 0.36, t + dur);
  out.gain.exponentialRampToValueAtTime(0.0005, stopAt);
  out.connect(dest);

  const vib = ctx.createOscillator();
  vib.frequency.value = 5.4;
  const vibG = ctx.createGain();
  vibG.gain.setValueAtTime(0, t);
  vibG.gain.linearRampToValueAtTime(freq * 0.006, t + atk + 0.12);
  vib.connect(vibG);
  vib.start(t); vib.stop(stopAt + 0.02);

  // Fundamental pure tube + soft octave air overtone
  const o1 = ctx.createOscillator();
  o1.type = 'sine';
  o1.frequency.setValueAtTime(freq * 0.992, t);
  o1.frequency.exponentialRampToValueAtTime(freq, t + 0.028);
  vibG.connect(o1.frequency);

  const o2 = ctx.createOscillator();
  o2.type = 'triangle';
  o2.frequency.setValueAtTime(freq * 2.0, t);
  const g2 = ctx.createGain();
  g2.gain.value = 0.09;

  o1.connect(out);
  o2.connect(g2); g2.connect(out);
  o1.start(t); o2.start(t);
  o1.stop(stopAt + 0.02); o2.stop(stopAt + 0.02);

  // Sustained embouchure breath jet + chiff onset
  const breath = ctx.createBufferSource();
  breath.buffer = getPinkNoise(ctx, dur + 0.4);
  const bbp = ctx.createBiquadFilter();
  bbp.type = 'bandpass';
  bbp.frequency.value = Math.min(4800, freq * 2.4);
  bbp.Q.value = 3.2;
  const bg = ctx.createGain();
  bg.gain.setValueAtTime(v * 0.22, t);
  bg.gain.exponentialRampToValueAtTime(v * 0.055, t + 0.06);
  bg.gain.exponentialRampToValueAtTime(0.0002, stopAt);
  breath.connect(bbp); bbp.connect(bg); bg.connect(out);
  breath.start(t); breath.stop(stopAt + 0.02);
}

function _playGuitar(ctx, dest, t, v, freq, dur) {
  const stopAt = t + dur + 0.36;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.42, t + 0.003);
  out.gain.exponentialRampToValueAtTime(v * 0.14, t + 0.19);
  out.gain.exponentialRampToValueAtTime(0.0004, stopAt);

  // Fast harmonic damping mimicking real plucked nylon/steel string
  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(2200 + v * 3600, t);
  lpf.frequency.exponentialRampToValueAtTime(760, t + Math.min(0.45, dur + 0.18));

  const body = addBodyFilter(ctx, lpf, [210, 440, 2600], [3.2, 2.0, 1.4], [2.2, 1.6, 1.5]);
  body.connect(out);
  out.connect(dest);

  [{ r: 1, w: 'triangle', g: 0.64, d: -2 }, { r: 1, w: 'sawtooth', g: 0.26, d: 3 }, { r: 2, w: 'sine', g: 0.16, d: 1 }].forEach((p) => {
    const o = ctx.createOscillator();
    o.type = p.w;
    o.frequency.setValueAtTime(freq * p.r, t);
    o.detune.value = p.d + drift(2);
    const g = ctx.createGain();
    g.gain.value = p.g;
    o.connect(g); g.connect(lpf);
    o.start(t); o.stop(stopAt + 0.03);
  });

  // Crisp pick/finger scrape transient
  addTransientNoise(ctx, dest, t, { pink: false, freq: 2900, endFreq: 900, q: 1.8, dur: 0.011, gain: v * 0.20 });
}

function _playMarimba(ctx, dest, t, v, freq, dur) {
  const stopAt = t + Math.min(0.55, dur + 0.22);
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.48, t + 0.002);
  out.gain.exponentialRampToValueAtTime(0.0004, stopAt);
  out.connect(dest);

  // Tuned rosewood bar fundamental
  const o1 = ctx.createOscillator();
  o1.type = 'sine';
  o1.frequency.setValueAtTime(freq, t);
  o1.connect(out);
  o1.start(t); o1.stop(stopAt + 0.02);

  // Classic marimba 4x (3.98x) second bar overtone decays fast
  const o2 = ctx.createOscillator();
  o2.type = 'sine';
  o2.frequency.setValueAtTime(freq * 3.98, t);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(v * 0.24, t);
  g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
  o2.connect(g2); g2.connect(out);
  o2.start(t); o2.stop(t + 0.07);

  // Soft yarn mallet hit
  addTransientNoise(ctx, dest, t, { pink: true, freq: 1400, q: 2.0, dur: 0.012, gain: v * 0.14 });
}

function _playUprightBass(ctx, dest, t, v, freq, dur) {
  const stopAt = t + Math.max(0.28, dur + 0.26);
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.62, t + 0.008);
  out.gain.exponentialRampToValueAtTime(v * 0.24, t + 0.18);
  out.gain.exponentialRampToValueAtTime(0.0005, stopAt);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(920 + v * 650, t);
  lpf.frequency.exponentialRampToValueAtTime(340, stopAt);

  const body = addBodyFilter(ctx, lpf, [130, 290], [3.0, 2.2], [1.8, 1.5]);
  body.connect(out);
  out.connect(dest);

  const o1 = ctx.createOscillator();
  o1.type = 'triangle';
  o1.frequency.setValueAtTime(freq * 1.015, t);
  o1.frequency.exponentialRampToValueAtTime(freq, t + 0.025);
  const o2 = ctx.createOscillator();
  o2.type = 'sine';
  o2.frequency.value = freq * 0.5;
  const g2 = ctx.createGain();
  g2.gain.value = 0.28;
  o1.connect(lpf); o2.connect(g2); g2.connect(lpf);
  o1.start(t); o2.start(t);
  o1.stop(stopAt + 0.02); o2.stop(stopAt + 0.02);

  // Warm fingerboard pluck thump
  addTransientNoise(ctx, out, t, { pink: true, freq: 720, q: 1.5, dur: 0.018, gain: v * 0.20 });
}

function _playFunkSlapBass(ctx, dest, t, v, freq, dur) {
  const stopAt = t + Math.max(0.18, dur + 0.16);
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.56, t + 0.003);
  out.gain.exponentialRampToValueAtTime(v * 0.24, t + 0.11);
  out.gain.exponentialRampToValueAtTime(0.0005, stopAt);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(2800 + v * 1800, t);
  lpf.frequency.exponentialRampToValueAtTime(560, t + 0.12);
  lpf.Q.value = 3.2;

  const sat = ctx.createWaveShaper();
  sat.curve = getSatCurve(11);
  lpf.connect(sat); sat.connect(out); out.connect(dest);

  [{ r: 1, w: 'sawtooth', g: 0.58 }, { r: 0.5, w: 'square', g: 0.36 }].forEach((p) => {
    const o = ctx.createOscillator();
    o.type = p.w;
    o.frequency.setValueAtTime(freq * p.r, t);
    const g = ctx.createGain();
    g.gain.value = p.g;
    o.connect(g); g.connect(lpf);
    o.start(t); o.stop(stopAt + 0.02);
  });

  // Metallic thumb-slap pop
  addTransientNoise(ctx, out, t, { pink: false, freq: 2900, q: 1.8, dur: 0.011, gain: v * 0.26 });
}

function _playAcid303(ctx, dest, t, v, freq, dur) {
  const stopAt = t + Math.max(0.14, dur + 0.14);
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.52, t + 0.003);
  out.gain.exponentialRampToValueAtTime(0.0005, stopAt);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(340, t);
  lpf.frequency.exponentialRampToValueAtTime(1650 + v * 2800, t + 0.018);
  lpf.frequency.exponentialRampToValueAtTime(320, t + Math.min(0.24, dur));
  lpf.Q.value = 9.0;

  const sat = ctx.createWaveShaper();
  sat.curve = getSatCurve(18);
  lpf.connect(sat); sat.connect(out); out.connect(dest);

  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(freq, t);
  o.connect(lpf);
  o.start(t); o.stop(stopAt + 0.02);
}

function _playReeseBass(ctx, dest, t, v, freq, dur) {
  const stopAt = t + Math.max(0.26, dur + 0.24);
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.52, t + 0.016);
  out.gain.setValueAtTime(v * 0.44, t + dur);
  out.gain.exponentialRampToValueAtTime(0.0005, stopAt);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.value = 720;
  lpf.Q.value = 2.6;

  // Classic pulsing filter LFO movement
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 1.9;
  const lfoG = ctx.createGain();
  lfoG.gain.value = 320;
  lfo.connect(lfoG);
  lfoG.connect(lpf.frequency);
  lfo.start(t); lfo.stop(stopAt + 0.02);

  lpf.connect(out);
  out.connect(dest);

  [-20, 0, 20].forEach((cents) => {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(freq, t);
    o.detune.value = cents;
    const g = ctx.createGain();
    g.gain.value = 0.30;
    o.connect(g); g.connect(lpf);
    o.start(t); o.stop(stopAt + 0.03);
  });

  // Solid sub sine anchor
  const sub = ctx.createOscillator();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(freq * 0.5, t);
  const sg = ctx.createGain();
  sg.gain.value = 0.42;
  sub.connect(sg); sg.connect(out);
  sub.start(t); sub.stop(stopAt + 0.03);
}

function _playWarmBass(ctx, dest, t, v, freq, dur) {
  const stopAt = t + dur + 0.16;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.52, t + 0.005);
  out.gain.exponentialRampToValueAtTime(0.0005, stopAt);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(1400, t);
  lpf.frequency.exponentialRampToValueAtTime(620, t + 0.12);
  lpf.Q.value = 2.2;
  lpf.connect(out); out.connect(dest);

  [{ r: 1, w: 'sawtooth', g: 0.56 }, { r: 0.5, w: 'triangle', g: 0.44 }].forEach((p) => {
    const o = ctx.createOscillator();
    o.type = p.w;
    o.frequency.setValueAtTime(freq * p.r, t);
    const g = ctx.createGain();
    g.gain.value = p.g;
    o.connect(g); g.connect(lpf);
    o.start(t); o.stop(stopAt + 0.02);
  });
}

function _playMusicBoxBell(ctx, dest, t, v, freq, dur) {
  const stopAt = t + Math.max(0.5, dur + 0.48);
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.36, t + 0.002);
  out.gain.exponentialRampToValueAtTime(0.0004, stopAt);
  out.connect(dest);

  // Authentic inharmonic metallic bell partials
  [{ r: 1.0, g: 0.65, d: 1.0 }, { r: 2.756, g: 0.25, d: 0.55 }, { r: 5.404, g: 0.12, d: 0.28 }].forEach((p) => {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * p.r, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(p.g, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (stopAt - t) * p.d);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(stopAt + 0.02);
  });
}

function _playBellPluck(ctx, dest, t, v, freq, dur) {
  const stopAt = t + Math.max(0.24, dur + 0.20);
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.38, t + 0.003);
  out.gain.exponentialRampToValueAtTime(0.0005, stopAt);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(5200 + v * 2600, t);
  lpf.frequency.exponentialRampToValueAtTime(840, t + 0.13);
  lpf.Q.value = 2.4;
  lpf.connect(out); out.connect(dest);

  [{ r: 1, w: 'triangle', g: 0.66, d: -4 }, { r: 2, w: 'square', g: 0.20, d: 5 }].forEach((p) => {
    const o = ctx.createOscillator();
    o.type = p.w;
    o.frequency.setValueAtTime(freq * p.r, t);
    o.detune.value = p.d;
    const g = ctx.createGain();
    g.gain.value = p.g;
    o.connect(g); g.connect(lpf);
    o.start(t); o.stop(stopAt + 0.02);
  });
  addTransientNoise(ctx, dest, t, { pink: false, freq: 3600, q: 2.0, dur: 0.008, gain: v * 0.12 });
}

function _playLushPad(ctx, dest, t, v, freq, dur) {
  const atk = Math.min(0.14, dur * 0.35);
  const stopAt = t + dur + 0.65;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.28, t + atk);
  out.gain.setValueAtTime(v * 0.26, t + dur);
  out.gain.exponentialRampToValueAtTime(0.0005, stopAt);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(1100, t);
  lpf.frequency.linearRampToValueAtTime(2200, t + atk + 0.25);
  lpf.frequency.exponentialRampToValueAtTime(1150, stopAt);
  lpf.connect(out); out.connect(dest);

  [-13, -4, 4, 13].forEach((cents, idx) => {
    const o = ctx.createOscillator();
    o.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
    o.frequency.setValueAtTime(idx === 3 ? freq * 0.5 : freq, t);
    o.detune.value = cents;
    const g = ctx.createGain();
    g.gain.value = 0.26;
    o.connect(g); g.connect(lpf);
    o.start(t); o.stop(stopAt + 0.03);
  });
}

function _playRetroLead(ctx, dest, t, v, freq, dur) {
  const stopAt = t + dur + 0.24;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.34, t + 0.005);
  out.gain.exponentialRampToValueAtTime(v * 0.22, t + 0.14);
  out.gain.exponentialRampToValueAtTime(0.0005, stopAt);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(4800 + v * 2000, t);
  lpf.frequency.exponentialRampToValueAtTime(2200, t + 0.18);
  lpf.Q.value = 2.6;
  lpf.connect(out); out.connect(dest);

  const vib = ctx.createOscillator();
  vib.frequency.value = 5.8;
  const vibG = ctx.createGain();
  vibG.gain.value = freq * 0.0038;
  vib.connect(vibG);
  vib.start(t); vib.stop(stopAt + 0.02);

  [-8, 8].forEach((cents, idx) => {
    const o = ctx.createOscillator();
    o.type = idx === 0 ? 'square' : 'sawtooth';
    o.frequency.setValueAtTime(freq, t);
    o.detune.value = cents;
    vibG.connect(o.frequency);
    const g = ctx.createGain();
    g.gain.value = 0.38;
    o.connect(g); g.connect(lpf);
    o.start(t); o.stop(stopAt + 0.02);
  });
}

function _playSuperSaw(ctx, dest, t, v, freq, dur) {
  const stopAt = t + dur + 0.28;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(v * 0.34, t + 0.008);
  out.gain.exponentialRampToValueAtTime(v * 0.24, t + 0.14);
  out.gain.exponentialRampToValueAtTime(0.0005, stopAt);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(5800 + v * 2800, t);
  lpf.frequency.exponentialRampToValueAtTime(2900, t + 0.16);
  lpf.Q.value = 1.2;
  lpf.connect(out); out.connect(dest);

  [-18, -8, 0, 8, 18].forEach((cents) => {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(freq, t);
    o.detune.value = cents;
    const g = ctx.createGain();
    g.gain.value = 0.22;
    o.connect(g); g.connect(lpf);
    o.start(t); o.stop(stopAt + 0.02);
  });
}
