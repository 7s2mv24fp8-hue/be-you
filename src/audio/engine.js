/**
 * BeYou Studio — Web Audio Engine & Precision Sequencer Clock
 * Clean low-latency synthesis, real per-track buses + AnalyserNode metering,
 * convolution reverb & tempo ping-pong delay sends, and lookahead step scheduling.
 */

export function midiToFreq(midi) {
  return 440 * Math.pow(2, ((Number(midi) || 60) - 69) / 12);
}

export class AudioEngine {
  constructor(store) {
    this.store = store;
    this.ctx = null;
    this.initialized = false;
    this.tracks = {};
    this.isPlaying = false;
    this.currentStep = 0;
    this.songStep = 0;
    this._timerId = null;
    this._nextStepTime = 0;
    this._noiseBuffer = null;
    this._activeOpenHihat = null;
    this._active808 = null;
    this._last808Freq = null;
    this._vuScratch = null;
    this._onStepCallbacks = new Set();
    this._deviceListenerAttached = false;
    this._rebootPromise = null;
  }

  _setParam(param, val, t = 0, tau = 0.01) {
    if (!param) return;
    if (typeof param.setTargetAtTime === 'function') {
      param.setTargetAtTime(val, t, tau);
    } else if (typeof param.setValueAtTime === 'function') {
      param.setValueAtTime(val, t);
    } else {
      param.value = val;
    }
  }

  init() {
    if (this.initialized && this.ctx && this.ctx.state !== 'closed') return this.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    this.ctx = new AudioCtx({ latencyHint: 'interactive' });
    this._attachDeviceRecovery();

    // Master bus chain:
    // tracks -> masterCompressor -> eq[0..6] -> warmthShaper -> masterLimiter -> masterGain -> analyser -> destination
    this.masterCompressor = this.ctx.createDynamicsCompressor();
    this.masterCompressor.threshold.value = -10;
    this.masterCompressor.knee.value = 12;
    this.masterCompressor.ratio.value = 3.5;
    this.masterCompressor.attack.value = 0.004;
    this.masterCompressor.release.value = 0.14;

    this.eqNodes = (this.store?.eqBands || []).map((b) => {
      const f = this.ctx.createBiquadFilter();
      f.type = b.type;
      f.frequency.value = b.freq;
      f.gain.value = b.gain || 0;
      f.Q.value = b.q || 0.9;
      return f;
    });

    this.warmthInput = this.ctx.createGain();
    this.warmthDry = this.ctx.createGain();
    this.warmthWet = this.ctx.createGain();
    this.warmthShaper = typeof this.ctx.createWaveShaper === 'function' ? this.ctx.createWaveShaper() : null;
    this.warmthOutput = this.ctx.createGain();
    if (this.warmthShaper) {
      this.warmthShaper.curve = this._makeSoftSatCurve(18);
      this.warmthShaper.oversample = '2x';
    }

    this.masterLimiter = this.ctx.createDynamicsCompressor();
    this.masterLimiter.threshold.value = -1.0;
    this.masterLimiter.knee.value = 0.0;
    this.masterLimiter.ratio.value = 20.0;
    this.masterLimiter.attack.value = 0.001;
    this.masterLimiter.release.value = 0.06;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = (this.store?.masterVolume ?? 0.88) * 0.9;

    this.analyser = typeof this.ctx.createAnalyser === 'function' ? this.ctx.createAnalyser() : null;
    if (this.analyser) {
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.72;
    }

    let last = this.masterCompressor;
    this.eqNodes.forEach((n) => { last.connect(n); last = n; });
    last.connect(this.warmthInput);
    this.warmthInput.connect(this.warmthDry);
    this.warmthDry.connect(this.warmthOutput);
    if (this.warmthShaper) {
      this.warmthInput.connect(this.warmthShaper);
      this.warmthShaper.connect(this.warmthWet);
      this.warmthWet.connect(this.warmthOutput);
    }
    this.warmthOutput.connect(this.masterLimiter);
    this.masterLimiter.connect(this.masterGain);
    if (this.analyser) {
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    } else {
      this.masterGain.connect(this.ctx.destination);
    }

    this.setWarmth(this.store?.warmth?.amount ?? 0.18);
    this._initSendBuses();
    this.syncTracksFromStore();

    this.initialized = true;
    return this.ctx;
  }

  _attachDeviceRecovery() {
    if (this.ctx) {
      this.ctx.onstatechange = () => {
        if (this.isPlaying && (this.ctx?.state === 'interrupted' || this.ctx?.state === 'suspended')) {
          this.ctx.resume().catch(() => {});
        }
      };
    }
    if (this._deviceListenerAttached || !navigator.mediaDevices?.addEventListener) return;
    this._deviceListenerAttached = true;
    navigator.mediaDevices.addEventListener('devicechange', async () => {
      if (!this.initialized) return;
      const wasPlaying = this.isPlaying;
      await this.softReboot({ preservePlayback: wasPlaying });
    });
  }

  async resume() {
    if (!this.initialized || !this.ctx || this.ctx.state === 'closed') {
      this.init();
    }
    if (this.ctx && (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted')) {
      try {
        await this.ctx.resume();
      } catch (_) {}
      if (this.ctx && (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted')) {
        await this.softReboot({ preservePlayback: this.isPlaying });
      }
    }
    return this.ctx?.state === 'running';
  }

  async softReboot({ preservePlayback = false } = {}) {
    if (this._rebootPromise) return this._rebootPromise;
    this._rebootPromise = (async () => {
      const wasPlaying = preservePlayback && this.isPlaying;
      const savedStep = this.currentStep;
      const savedSongStep = this.songStep;
      if (!preservePlayback) {
        this.stop();
      } else if (this._timerId) {
        clearInterval(this._timerId);
        this._timerId = null;
        this.isPlaying = false;
      }
      this._activeOpenHihat = null;
      this._active808 = null;
      this._last808Freq = null;
      if (this.ctx && this.ctx.state !== 'closed' && typeof this.ctx.close === 'function') {
        try { await this.ctx.close(); } catch (_) {}
      }
      this.ctx = null;
      this.tracks = {};
      this.reverbSendBus = null;
      this.delaySendBus = null;
      this.initialized = false;
      this.init();
      if (this.ctx && this.ctx.state !== 'running') {
        try { await this.ctx.resume(); } catch (_) {}
      }
      this.setDelayTempo(this.store?.bpm || 140);
      if (wasPlaying) {
        this.currentStep = savedStep;
        this.songStep = savedSongStep;
        this.isPlaying = true;
        this._nextStepTime = (this.ctx?.currentTime || 0) + 0.04;
        this._timerId = setInterval(() => this._tick(), 25);
        this.store?.emit('transport', { playing: true, step: savedStep, songStep: savedSongStep });
      }
    })();
    try {
      await this._rebootPromise;
    } finally {
      this._rebootPromise = null;
    }
  }

  _initSendBuses() {
    if (!this.ctx) return;
    if (!this.reverbSendBus && typeof this.ctx.createConvolver === 'function') {
      this.reverbSendBus = this.ctx.createGain();
      const irLen = Math.floor((this.ctx.sampleRate || 44100) * 1.9);
      const irBuf = this.ctx.createBuffer(2, irLen, this.ctx.sampleRate || 44100);
      for (let ch = 0; ch < 2; ch++) {
        const d = irBuf.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < irLen; i++) {
          const decay = Math.pow(1 - i / irLen, 2.3);
          lp = lp * 0.45 + (Math.random() * 2 - 1) * decay * 0.55;
          d[i] = lp;
        }
      }
      const conv = this.ctx.createConvolver();
      conv.buffer = irBuf;
      const damp = this.ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 4600;
      const ret = this.ctx.createGain();
      ret.gain.value = 0.65;
      this.reverbSendBus.connect(conv);
      conv.connect(damp);
      damp.connect(ret);
      ret.connect(this.masterCompressor);
    }

    if (!this.delaySendBus && typeof this.ctx.createDelay === 'function' && typeof this.ctx.createChannelMerger === 'function') {
      this.delaySendBus = this.ctx.createGain();
      this.delayL = this.ctx.createDelay(2.0);
      this.delayR = this.ctx.createDelay(2.0);
      const fb = this.ctx.createGain();
      fb.gain.value = 0.34;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 2800;
      const merger = this.ctx.createChannelMerger(2);
      const ret = this.ctx.createGain();
      ret.gain.value = 0.55;
      this.delaySendBus.connect(this.delayL);
      this.delayL.connect(filt);
      filt.connect(this.delayR);
      this.delayR.connect(fb);
      fb.connect(this.delayL);
      this.delayL.connect(merger, 0, 0);
      this.delayR.connect(merger, 0, 1);
      merger.connect(ret);
      ret.connect(this.masterCompressor);
      this.setDelayTempo(this.store?.bpm || 140);
    }
  }

  _makeSoftSatCurve(drive = 18) {
    const n = 256;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((Math.PI + drive) * x) / (Math.PI + drive * Math.abs(x));
    }
    return curve;
  }

  _getNoiseBuffer(seconds = 1.5) {
    if (!this.ctx) return null;
    if (this._noiseBuffer && this._noiseBuffer.duration >= seconds) return this._noiseBuffer;
    const sr = this.ctx.sampleRate || 44100;
    const len = Math.floor(sr * Math.max(1.5, seconds));
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this._noiseBuffer = buf;
    return buf;
  }

  setMasterVolume(vol) {
    const v = Math.max(0, Math.min(1.25, Number(vol) || 0));
    if (this.store) this.store.masterVolume = v;
    if (this.masterGain && this.ctx) {
      this._setParam(this.masterGain.gain, v * 0.9, this.ctx.currentTime || 0, 0.015);
    }
  }

  setWarmth(amount) {
    const a = Math.max(0, Math.min(1, Number(amount) || 0));
    if (this.store?.warmth) this.store.warmth.amount = a;
    if (this.warmthDry && this.warmthWet && this.ctx) {
      const t = this.ctx.currentTime || 0;
      this._setParam(this.warmthDry.gain, 1 - a * 0.35, t, 0.02);
      this._setParam(this.warmthWet.gain, a * 0.5, t, 0.02);
    }
  }

  setEQBand(idx, gainDb, freq = null) {
    if (this.store?.eqBands?.[idx]) {
      this.store.eqBands[idx].gain = gainDb;
      if (freq !== null) this.store.eqBands[idx].freq = freq;
    }
    const node = this.eqNodes?.[idx];
    if (node && this.ctx) {
      const t = this.ctx.currentTime || 0;
      this._setParam(node.gain, Math.max(-15, Math.min(15, Number(gainDb) || 0)), t, 0.02);
      if (freq !== null) this._setParam(node.frequency, Math.max(20, Math.min(20000, freq)), t, 0.02);
    }
  }

  setDelayTempo(bpm) {
    if (!this.ctx || !this.delayL || !this.delayR) return;
    const beat = 60 / Math.max(40, Math.min(260, bpm || 140));
    const t = this.ctx.currentTime || 0;
    this._setParam(this.delayL.delayTime, beat * 0.75, t, 0.05);
    this._setParam(this.delayR.delayTime, beat * 1.0, t, 0.05);
  }

  ensureTrack(idx) {
    const key = String(idx);
    if (!this.ctx) return null;
    if (this.tracks[key]) return this.tracks[key];

    const input = this.ctx.createGain();
    const eqLow = this.ctx.createBiquadFilter();
    eqLow.type = 'lowshelf';
    eqLow.frequency.value = 160;
    const eqMid = this.ctx.createBiquadFilter();
    eqMid.type = 'peaking';
    eqMid.frequency.value = 1200;
    eqMid.Q.value = 1.0;
    const eqHigh = this.ctx.createBiquadFilter();
    eqHigh.type = 'highshelf';
    eqHigh.frequency.value = 6500;

    const gain = this.ctx.createGain();
    const muteGate = this.ctx.createGain();
    const pan = typeof this.ctx.createStereoPanner === 'function' ? this.ctx.createStereoPanner() : null;
    const analyser = typeof this.ctx.createAnalyser === 'function' ? this.ctx.createAnalyser() : null;
    if (analyser) {
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;
    }

    input.connect(eqLow);
    eqLow.connect(eqMid);
    eqMid.connect(eqHigh);
    eqHigh.connect(gain);
    gain.connect(muteGate);
    const postPan = pan || muteGate;
    if (pan) muteGate.connect(pan);
    const tap = analyser || postPan;
    if (analyser) postPan.connect(analyser);
    tap.connect(this.masterCompressor);

    const reverbSend = this.ctx.createGain();
    reverbSend.gain.value = 0;
    if (this.reverbSendBus) {
      tap.connect(reverbSend);
      reverbSend.connect(this.reverbSendBus);
    }

    const delaySend = this.ctx.createGain();
    delaySend.gain.value = 0;
    if (this.delaySendBus) {
      tap.connect(delaySend);
      delaySend.connect(this.delaySendBus);
    }

    this.tracks[key] = { input, eqLow, eqMid, eqHigh, gain, muteGate, pan, analyser, reverbSend, delaySend };
    return this.tracks[key];
  }

  syncTracksFromStore() {
    if (!this.ctx || !this.store?.channels) return;
    const anySolo = this.store.channels.some((c) => c.solo);
    const t = this.ctx.currentTime || 0;
    this.store.channels.forEach((ch, idx) => {
      const tr = this.ensureTrack(idx);
      if (!tr) return;
      this._setParam(tr.gain.gain, Math.max(0, Math.min(1.5, ch.volume ?? 0.85)), t, 0.015);
      if (tr.pan) this._setParam(tr.pan.pan, Math.max(-1, Math.min(1, ch.pan ?? 0)), t, 0.015);
      const audible = anySolo ? (ch.solo ? 1 : 0) : (ch.muted ? 0 : 1);
      this._setParam(tr.muteGate.gain, audible, t, 0.015);
      this._setParam(tr.reverbSend.gain, (ch.reverbSend || 0) * 0.85, t, 0.02);
      this._setParam(tr.delaySend.gain, (ch.delaySend || 0) * 0.75, t, 0.02);
      this._setParam(tr.eqLow.gain, ch.eq?.low || 0, t, 0.02);
      this._setParam(tr.eqMid.gain, ch.eq?.mid || 0, t, 0.02);
      this._setParam(tr.eqHigh.gain, ch.eq?.high || 0, t, 0.02);
    });
  }

  getTrackPeak(id) {
    if (!this.ctx) return 0;
    const analyser = (id === 'master' || id === undefined) ? this.analyser : this.tracks[String(id)]?.analyser;
    if (!analyser || typeof analyser.getFloatTimeDomainData !== 'function') return 0;
    if (!this._vuScratch || this._vuScratch.length !== analyser.fftSize) {
      this._vuScratch = new Float32Array(analyser.fftSize);
    }
    analyser.getFloatTimeDomainData(this._vuScratch);
    let peak = 0;
    let sumSq = 0;
    for (let i = 0; i < this._vuScratch.length; i++) {
      const v = Math.abs(this._vuScratch[i]);
      if (v > peak) peak = v;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / this._vuScratch.length);
    return Math.min(100, Math.round((peak * 0.65 + rms * 1.75) * 100));
  }

  _routeNode(node, trackIdx, options = {}) {
    if (!this.ctx || !node) return;
    let last = node;
    if (options.cutoff && options.cutoff < 17500) {
      const lpf = this.ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = Math.max(80, options.cutoff);
      last.connect(lpf);
      last = lpf;
    }
    const tr = trackIdx !== null && trackIdx !== undefined ? this.ensureTrack(trackIdx) : null;
    last.connect(tr ? tr.input : this.masterCompressor);
  }

  // ── Instrument Synthesis ─────────────────────────────────────
  triggerChannel(ch, time, velocity = 0.85, opts = {}) {
    if (!this.initialized || !this.ctx || this.ctx.state === 'closed') this.init();
    if (!this.ctx) return;
    if (this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime || 0;
    const t = Math.max(now, Number.isFinite(time) && time > 0 ? time : now);
    const inst = (opts.instrument || ch.instrument || ch.name || '').toLowerCase();
    const trackIdx = opts.trackIdx;
    const vel = Math.max(0.02, Math.min(1.2, velocity));

    if (ch.type === 'audio' && ch.audioBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = ch.audioBuffer;
      if (opts.midi) src.playbackRate.value = Math.pow(2, (opts.midi - 60) / 12);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vel * 0.85, t);
      src.connect(g);
      this._routeNode(g, trackIdx, opts);
      src.start(t);
      return;
    }

    if (inst.includes('kick_boom') || inst.includes('boom')) return this._playKick(t, vel * 0.95, trackIdx, { ...opts, pitch: 1.08 });
    if (inst.includes('kick_808')) return this._playKick(t, vel * 1.02, trackIdx, { ...opts, pitch: 0.78 });
    if (inst.includes('kick')) return this._playKick(t, vel, trackIdx, opts);
    if (inst.includes('rim')) return this._playRimshot(t, vel, trackIdx, opts);
    if (inst.includes('shaker')) return this._playShaker(t, vel, trackIdx, opts);
    if (inst.includes('cowbell')) return this._playCowbell(t, vel, trackIdx, opts);
    if (inst.includes('conga')) return this._playConga(t, vel, trackIdx, opts);
    if (inst.includes('snare')) return this._playSnare(t, vel, trackIdx, opts);
    if (inst.includes('clap')) return this._playClap(t, vel, trackIdx, opts);
    if (inst.includes('hihat_open') || inst.includes('open') || inst === 'hi-hat o') return this._playHihat(t, vel, true, trackIdx, opts);
    if (inst.includes('hat') || inst === 'hihat') return this._playHihat(t, vel, false, trackIdx, opts);
    if (inst.includes('tom')) return this._playTom(t, vel, trackIdx, opts);
    if (inst === '808') return this._play808(t, vel, opts.freq || midiToFreq(opts.midi || 36), opts.duration || 0.45, !!opts.slide, trackIdx, opts);
    if (inst.includes('bass') || inst === 'acid' || inst === 'reese' || inst === 'upright') {
      const voice = ['acid', 'funk_bass', 'reese', 'upright'].find((v) => inst.includes(v)) || 'bass';
      return this._playSynth(t, vel, opts.freq || midiToFreq(opts.midi || 36), opts.duration || 0.34, voice, trackIdx, opts);
    }
    return this._playSynth(t, vel, opts.freq || midiToFreq(opts.midi || 60), opts.duration || 0.38, inst || 'rhodes', trackIdx, opts);
  }

  _playRimshot(t, vel, trackIdx, opts) {
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.025);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1650;
    bp.Q.value = 2.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vel * 0.78, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(bp);
    bp.connect(g);
    this._routeNode(g, trackIdx, opts);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  _playShaker(t, vel, trackIdx, opts) {
    const n = this.ctx.createBufferSource();
    n.buffer = this._getNoiseBuffer(0.2);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 6200;
    bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vel * 0.36, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
    n.connect(bp);
    bp.connect(g);
    this._routeNode(g, trackIdx, opts);
    n.start(t);
    n.stop(t + 0.11);
  }

  _playCowbell(t, vel, trackIdx, opts) {
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 720;
    bp.Q.value = 2.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vel * 0.62, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    [540, 800].forEach((freq) => {
      const o = this.ctx.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(freq, t);
      o.connect(bp);
      o.start(t);
      o.stop(t + 0.3);
    });
    bp.connect(g);
    this._routeNode(g, trackIdx, opts);
  }

  _playConga(t, vel, trackIdx, opts) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const base = opts.midi ? midiToFreq(opts.midi) : 235;
    osc.frequency.setValueAtTime(base * 1.38, t);
    osc.frequency.exponentialRampToValueAtTime(base * 0.78, t + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vel * 0.72, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(g);
    this._routeNode(g, trackIdx, opts);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  _playKick(t, vel, trackIdx, opts) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const scale = opts.pitch || 1;
    osc.frequency.setValueAtTime(175 * scale, t);
    osc.frequency.exponentialRampToValueAtTime(48 * scale, t + 0.085);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vel * 0.92, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    osc.connect(g);
    this._routeNode(g, trackIdx, opts);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  _playSnare(t, vel, trackIdx, opts) {
    const noise = this.ctx.createBufferSource();
    noise.buffer = this._getNoiseBuffer(0.35);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3100;
    bp.Q.value = 0.65;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(vel * 0.72, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    noise.connect(bp);
    bp.connect(ng);
    this._routeNode(ng, trackIdx, opts);
    noise.start(t);
    noise.stop(t + 0.22);

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.09);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(vel * 0.55, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(tg);
    this._routeNode(tg, trackIdx, opts);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  _playClap(t, vel, trackIdx, opts) {
    [0, 0.011, 0.023].forEach((off, i) => {
      const n = this.ctx.createBufferSource();
      n.buffer = this._getNoiseBuffer(0.25);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1400;
      bp.Q.value = 0.85;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vel * 0.68, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + (i === 2 ? 0.15 : 0.022));
      n.connect(bp);
      bp.connect(g);
      this._routeNode(g, trackIdx, opts);
      n.start(t + off);
      n.stop(t + off + 0.18);
    });
  }

  _playHihat(t, vel, open, trackIdx, opts) {
    const dur = open ? 0.46 : 0.07;
    if (!open && this._activeOpenHihat && this._activeOpenHihat.endAt > t) {
      try {
        const g = this._activeOpenHihat.gainNode.gain;
        g.cancelScheduledValues(t);
        g.setValueAtTime(Math.max(0.0001, g.value || 0.2), t);
        g.exponentialRampToValueAtTime(0.0001, t + 0.012);
      } catch (_) {}
      this._activeOpenHihat = null;
    }

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = open ? 6800 : 8800;

    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(vel * (open ? 0.42 : 0.5), t);
    gainNode.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    const n = this.ctx.createBufferSource();
    n.buffer = this._getNoiseBuffer(0.6);
    const ng = this.ctx.createGain();
    ng.gain.value = 0.72;
    n.connect(ng);
    ng.connect(hp);
    n.start(t);
    n.stop(t + dur + 0.02);

    [3180, 4920, 7420].forEach((freq) => {
      const o = this.ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = freq;
      const mg = this.ctx.createGain();
      mg.gain.value = 0.14;
      o.connect(mg);
      mg.connect(hp);
      o.start(t);
      o.stop(t + dur + 0.02);
    });

    if (open) this._activeOpenHihat = { gainNode, endAt: t + dur };
    hp.connect(gainNode);
    this._routeNode(gainNode, trackIdx, opts);
  }

  _playTom(t, vel, trackIdx, opts) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(175, t);
    osc.frequency.exponentialRampToValueAtTime(92, t + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vel * 0.74, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(g);
    this._routeNode(g, trackIdx, opts);
    osc.start(t);
    osc.stop(t + 0.30);
  }

  _play808(t, vel, freq, dur, slide, trackIdx, opts) {
    const stopAt = t + Math.max(0.2, dur) + 0.12;
    if (this._active808 && this._active808.endAt > t) {
      try {
        const g = this._active808.gainNode.gain;
        g.cancelScheduledValues(t);
        g.setValueAtTime(Math.max(0.0001, g.value || 0.2), t);
        g.linearRampToValueAtTime(0.0001, t + 0.01);
      } catch (_) {}
    }

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const targetF = Math.max(28, Math.min(220, freq));
    if (slide && this._last808Freq) {
      osc.frequency.setValueAtTime(this._last808Freq, t);
      osc.frequency.exponentialRampToValueAtTime(targetF, t + 0.075);
    } else {
      osc.frequency.setValueAtTime(targetF * 2.15, t);
      osc.frequency.exponentialRampToValueAtTime(targetF, t + 0.032);
    }
    this._last808Freq = targetF;

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this._makeSoftSatCurve(14);
    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 340;
    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(0.0001, t);
    gainNode.gain.linearRampToValueAtTime(Math.min(0.95, vel * 0.78), t + 0.006);
    gainNode.gain.exponentialRampToValueAtTime(0.0008, stopAt);

    osc.connect(shaper);
    shaper.connect(lpf);
    lpf.connect(gainNode);
    this._routeNode(gainNode, trackIdx, opts);
    this._active808 = { gainNode, endAt: stopAt };
    osc.start(t);
    osc.stop(stopAt + 0.03);
  }

  _playSynth(t, vel, freq, duration, voice, trackIdx, opts) {
    const profiles = {
      rhodes:      { w1: 'sine',     w2: 'triangle', r2: 2.0, m1: 0.72, m2: 0.28, det: 4,  a: 0.006, d: 0.26, s: 0.42, r: 0.34, fc: 3200, fp: 5400, q: 0.7 },
      piano:       { w1: 'triangle', w2: 'sawtooth', r2: 1.0, m1: 0.76, m2: 0.16, det: 5,  a: 0.004, d: 0.24, s: 0.36, r: 0.36, fc: 2600, fp: 5000, q: 0.6 },
      grand_piano: { w1: 'triangle', w2: 'sawtooth', r2: 2.0, m1: 0.68, m2: 0.24, det: 3,  a: 0.003, d: 0.32, s: 0.30, r: 0.46, fc: 3900, fp: 7200, q: 0.8 },
      harpsichord: { w1: 'sawtooth', w2: 'square',   r2: 2.0, m1: 0.56, m2: 0.32, det: 2,  a: 0.002, d: 0.18, s: 0.14, r: 0.16, fc: 4400, fp: 8200, q: 1.6 },
      organ:       { w1: 'sine',     w2: 'triangle', r2: 1.5, m1: 0.58, m2: 0.42, det: 3,  a: 0.012, d: 0.08, s: 0.90, r: 0.14, fc: 3200, fp: 3600, q: 0.9 },
      strings:     { w1: 'sawtooth', w2: 'sawtooth', r2: 1.0, m1: 0.48, m2: 0.48, det: 14, a: 0.14,  d: 0.24, s: 0.84, r: 0.60, fc: 2400, fp: 3200, q: 0.9 },
      brass:       { w1: 'sawtooth', w2: 'square',   r2: 0.5, m1: 0.62, m2: 0.32, det: 8,  a: 0.032, d: 0.16, s: 0.72, r: 0.22, fc: 2200, fp: 5200, q: 1.8 },
      choir:       { w1: 'triangle', w2: 'sawtooth', r2: 1.0, m1: 0.55, m2: 0.38, det: 12, a: 0.16,  d: 0.28, s: 0.85, r: 0.68, fc: 1450, fp: 1950, q: 3.0 },
      pad:         { w1: 'sawtooth', w2: 'triangle', r2: 0.5, m1: 0.52, m2: 0.48, det: 11, a: 0.09,  d: 0.22, s: 0.80, r: 0.55, fc: 1650, fp: 2400, q: 1.1 },
      pluck:       { w1: 'triangle', w2: 'square',   r2: 1.0, m1: 0.65, m2: 0.35, det: 6,  a: 0.003, d: 0.11, s: 0.15, r: 0.18, fc: 900,  fp: 5600, q: 2.0 },
      bell:        { w1: 'sine',     w2: 'sine',     r2: 3.0, m1: 0.70, m2: 0.30, det: 2,  a: 0.003, d: 0.30, s: 0.12, r: 0.44, fc: 5400, fp: 7400, q: 0.7 },
      marimba:     { w1: 'sine',     w2: 'triangle', r2: 4.0, m1: 0.80, m2: 0.20, det: 1,  a: 0.002, d: 0.14, s: 0.05, r: 0.16, fc: 2800, fp: 4600, q: 0.9 },
      sitar:       { w1: 'sawtooth', w2: 'sawtooth', r2: 1.5, m1: 0.62, m2: 0.34, det: 18, a: 0.005, d: 0.28, s: 0.24, r: 0.38, fc: 2800, fp: 6400, q: 4.2 },
      flute:       { w1: 'sine',     w2: 'triangle', r2: 2.0, m1: 0.82, m2: 0.18, det: 3,  a: 0.045, d: 0.16, s: 0.78, r: 0.26, fc: 3400, fp: 4200, q: 0.8 },
      guitar:      { w1: 'triangle', w2: 'sawtooth', r2: 1.0, m1: 0.64, m2: 0.32, det: 4,  a: 0.003, d: 0.22, s: 0.18, r: 0.28, fc: 2100, fp: 4800, q: 1.2 },
      bass:        { w1: 'sawtooth', w2: 'triangle', r2: 0.5, m1: 0.65, m2: 0.35, det: 5,  a: 0.005, d: 0.09, s: 0.62, r: 0.14, fc: 720,  fp: 1450, q: 2.5 },
      acid:        { w1: 'sawtooth', w2: 'square',   r2: 1.0, m1: 0.78, m2: 0.22, det: 2,  a: 0.003, d: 0.16, s: 0.34, r: 0.12, fc: 420,  fp: 2900, q: 8.5 },
      funk_bass:   { w1: 'square',   w2: 'sawtooth', r2: 0.5, m1: 0.58, m2: 0.42, det: 3,  a: 0.003, d: 0.12, s: 0.40, r: 0.12, fc: 680,  fp: 2400, q: 3.4 },
      reese:       { w1: 'sawtooth', w2: 'sawtooth', r2: 1.0, m1: 0.52, m2: 0.52, det: 22, a: 0.015, d: 0.18, s: 0.82, r: 0.24, fc: 640,  fp: 1350, q: 2.2 },
      upright:     { w1: 'triangle', w2: 'sine',     r2: 0.5, m1: 0.74, m2: 0.26, det: 2,  a: 0.006, d: 0.24, s: 0.20, r: 0.24, fc: 520,  fp: 1200, q: 1.1 },
      supersaw:    { w1: 'sawtooth', w2: 'sawtooth', r2: 1.0, m1: 0.50, m2: 0.50, det: 15, a: 0.008, d: 0.12, s: 0.75, r: 0.26, fc: 3800, fp: 6400, q: 1.2 },
      retro_lead:  { w1: 'square',   w2: 'sawtooth', r2: 1.0, m1: 0.56, m2: 0.44, det: 9,  a: 0.005, d: 0.14, s: 0.68, r: 0.22, fc: 2800, fp: 5200, q: 2.4 },
    };
    const p = profiles[voice] || profiles.supersaw;
    const safeDur = Math.max(0.04, duration);
    const effA = Math.min(p.a, safeDur * 0.4);
    const effD = Math.min(p.d, Math.max(0.015, safeDur - effA));
    const dEnd = t + effA + effD;
    const nEnd = Math.max(dEnd + 0.002, t + safeDur);
    const stopAt = nEnd + p.r;

    const osc1 = this.ctx.createOscillator();
    osc1.type = p.w1;
    osc1.frequency.setValueAtTime(freq, t);
    osc1.detune.value = -p.det * 0.35;

    const osc2 = this.ctx.createOscillator();
    osc2.type = p.w2;
    osc2.frequency.setValueAtTime(freq * p.r2, t);
    osc2.detune.value = p.det;

    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(p.fp, t);
    lpf.frequency.exponentialRampToValueAtTime(p.fc, dEnd);
    lpf.Q.value = p.q;

    const peakG = Math.max(0.01, vel * (voice === 'bass' ? 0.5 : 0.34));
    const sustainG = Math.max(0.0005, peakG * p.s);
    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(0.0001, t);
    gainNode.gain.linearRampToValueAtTime(peakG, t + effA);
    gainNode.gain.linearRampToValueAtTime(sustainG, dEnd);
    gainNode.gain.setValueAtTime(sustainG, nEnd);
    gainNode.gain.linearRampToValueAtTime(0.0001, stopAt);

    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();
    g1.gain.value = p.m1;
    g2.gain.value = p.m2;
    osc1.connect(g1); g1.connect(lpf);
    osc2.connect(g2); g2.connect(lpf);
    lpf.connect(gainNode);
    this._routeNode(gainNode, trackIdx, opts);
    osc1.start(t); osc2.start(t);
    osc1.stop(stopAt + 0.03); osc2.stop(stopAt + 0.03);
  }

  playMetronome(step, time) {
    if (!this.ctx) return;
    const isDown = (step % 16) === 0;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isDown ? 1320 : 880, time);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    osc.connect(g);
    g.connect(this.masterLimiter || this.ctx.destination);
    osc.start(time);
    osc.stop(time + 0.05);
  }

  // ── Lookahead Sequencer Clock ────────────────────────────────
  get stepDuration() {
    return (60 / (this.store?.bpm || 140)) / 4;
  }

  onStep(fn) {
    this._onStepCallbacks.add(fn);
    return () => this._onStepCallbacks.delete(fn);
  }

  async play() {
    if (this.isPlaying) return;
    await this.resume();
    if (!this.ctx) return;
    this.isPlaying = true;
    this.currentStep = 0;
    this.songStep = 0;
    this._nextStepTime = (this.ctx.currentTime || 0) + 0.04;
    this._timerId = setInterval(() => this._tick(), 25);
    this.store?.emit('transport', { playing: true, step: 0, songStep: 0 });
  }

  stop() {
    this.isPlaying = false;
    if (this._timerId) clearInterval(this._timerId);
    this._timerId = null;
    this.currentStep = 0;
    this.songStep = 0;
    this.store?.emit('transport', { playing: false, step: 0, songStep: 0 });
    this._onStepCallbacks.forEach((fn) => fn(-1, -1));
  }

  async toggle() {
    if (this.isPlaying) this.stop();
    else await this.play();
  }

  seekSongBar(bar) {
    this.songStep = Math.max(0, Math.floor(bar * (this.store?.steps || 16)));
    this.currentStep = this.songStep % (this.store?.steps || 16);
    this._onStepCallbacks.forEach((fn) => fn(this.currentStep, this.songStep));
  }

  _tick() {
    if (!this.isPlaying || !this.ctx) return;
    const lookahead = 0.1;
    while (this._nextStepTime < this.ctx.currentTime + lookahead) {
      this._scheduleStep(this.currentStep, this.songStep, this._nextStepTime);
      this._advanceStep();
    }
  }

  _advanceStep() {
    const stepsPerPat = this.store?.steps || 16;
    this._nextStepTime += this.stepDuration;
    if (this.store?.playbackMode === 'song') {
      const totalSteps = (this.store?.playlist?.bars || 48) * 16;
      this.songStep = (this.songStep + 1) % totalSteps;
      this.currentStep = this.songStep % stepsPerPat;
    } else {
      this.currentStep = (this.currentStep + 1) % stepsPerPat;
      this.songStep = this.currentStep;
    }
  }

  _scheduleStep(patternStep, songStep, time) {
    const isSong = this.store?.playbackMode === 'song';
    const currentBar = isSong ? Math.floor(songStep / 16) : 0;
    const swingDelay = (patternStep % 2 === 1) ? ((this.store?.swing || 0) * this.stepDuration * 0.55) : 0;
    const playTime = time + swingDelay;

    if (this.store?.metronome && (patternStep % 4 === 0)) {
      this.playMetronome(patternStep, playTime);
    }

    const channels = this.store?.channels || [];
    const anySolo = channels.some((c) => c.solo);

    channels.forEach((ch, idx) => {
      if (ch.muted || (anySolo && !ch.solo)) return;
      let patCh = ch;
      if (isSong && this.store?.playlist?.tracks?.[idx]) {
        const activeBlock = this.store.playlist.tracks[idx].blocks.find(
          (b) => currentBar >= b.bar && currentBar < b.bar + (b.length || 1)
        );
        if (!activeBlock) return;
        if (activeBlock.patternName && activeBlock.patternName !== this.store.activePattern) {
          const snap = this.store.getPatternData(activeBlock.patternName);
          const matched = snap?.channels?.[idx] || snap?.channels?.find((c) => c.name === ch.name);
          if (matched) patCh = matched;
        }
      }

      const stepNotes = (patCh.notes || []).filter((n) => Math.floor(n.step) === patternStep);
      const stepActive = !!patCh.steps?.[patternStep];
      if (!stepActive && !stepNotes.length) return;

      const vel = patCh.velocity?.[patternStep] ?? 0.82;
      if (stepNotes.length) {
        stepNotes.forEach((n) => {
          this.triggerChannel(ch, playTime, n.velocity ?? vel, {
            trackIdx: idx,
            midi: n.midi,
            freq: midiToFreq(n.midi),
            duration: (n.length || 1) * this.stepDuration,
            slide: !!n.slide,
            instrument: patCh.instrument || ch.instrument,
          });
        });
      } else {
        this.triggerChannel(ch, playTime, vel, {
          trackIdx: idx,
          duration: ch.type === 'drum' ? 0.35 : this.stepDuration * 2,
          instrument: patCh.instrument || ch.instrument,
        });
      }
    });

    const delayMs = Math.max(0, (playTime - this.ctx.currentTime) * 1000);
    setTimeout(() => {
      if (!this.isPlaying) return;
      this._onStepCallbacks.forEach((fn) => fn(patternStep, songStep));
    }, delayMs);
  }
}
