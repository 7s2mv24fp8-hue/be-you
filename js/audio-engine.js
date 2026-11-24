/**
 * FL Studio Clone — Audio Engine
 * Drum synthesis + oscillator synth via Web Audio API
 */

class AudioEngine {
  constructor() {
    this._ctx = null;
    this.masterGain = null;
    this.masterCompressor = null;
    this.channelGains = {};
    this.initialized = false;
    window.audioEngine = this;
    this.tracks = {};
    this._activeNodes = new Set();
  }

  get ctx() {
    // Do NOT auto-init here — Safari/iOS will permanently suspend an AudioContext
    // created before a user gesture. Always call init() explicitly on user interaction.
    return this._ctx;
  }

  set ctx(val) {
    this._ctx = val;
  }

  init() {
    if (this.initialized) {
      if (this._ctx && this._ctx.state === 'suspended') {
        this._ctx.resume();
      }
      return;
    }
    this.initialized = true;
    this._ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this._ctx.state === 'suspended') {
      this._ctx.resume();
    }

    // Master compressor (Fruity Limiter / Master Compressor)
    this.masterCompressor = this.ctx.createDynamicsCompressor();
    this.masterCompressor.threshold.value = -6;
    this.masterCompressor.knee.value = 6;
    this.masterCompressor.ratio.value = 3;
    this.masterCompressor.attack.value = 0.003;
    this.masterCompressor.release.value = 0.25;

    // Master gain
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.85;

    // Master Analyser Node for Spectrum Visualizer
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.82;

    // Setup Fruity Parametric EQ 2 Filter Chain (7 Bands)
    this.eqNodes = [];
    this._initEQChain();

    // Setup Soundgoodizer
    this._initSoundgoodizer();

    // Wire audio bus:
    // masterCompressor -> eqChainIn -> eqNodes[0..6] -> sgDry/Wet -> masterGain -> analyser -> destination
    let lastNode = this.masterCompressor;
    if (this.eqNodes && this.eqNodes.length) {
      lastNode.connect(this.eqNodes[0]);
      lastNode = this.eqNodes[this.eqNodes.length - 1];
    }

    // Connect into Soundgoodizer
    lastNode.connect(this.sgInput);

    // Brickwall mastering limiter prevents digital clipping while preserving punch
    this.masterLimiter = this.ctx.createDynamicsCompressor();
    this.masterLimiter.threshold.value = -1.0;
    this.masterLimiter.knee.value = 0.0;
    this.masterLimiter.ratio.value = 20.0;
    this.masterLimiter.attack.value = 0.001;
    this.masterLimiter.release.value = 0.06;

    this.sgOutput.connect(this.masterLimiter);
    this.masterLimiter.connect(this.masterGain);

    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    this._initNoiseAndSends();
  }

  _initNoiseAndSends() {
    if (!this.ctx) return;
    // Pre-generate shared noise buffer so per-hit drum triggers never allocate GC buffers
    this._noiseBuffer = null;
    this._activeOpenHihat = null;
    this._active808 = null;

    if (!this.reverbSendBus && typeof this.ctx.createConvolver === 'function') {
      this.reverbSendBus = this.ctx.createGain();
      this.reverbSendBus.gain.value = 1.0;
      const irLen = Math.floor((this.ctx.sampleRate || 44100) * 1.9);
      const irBuf = this.ctx.createBuffer(2, irLen, this.ctx.sampleRate || 44100);
      for (let ch = 0; ch < 2; ch++) {
        const data = irBuf.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < irLen; i++) {
          const decay = Math.pow(1 - i / irLen, 2.4);
          const raw = (Math.random() * 2 - 1) * decay;
          lp = lp * 0.45 + raw * 0.55;
          data[i] = lp;
        }
      }
      this.masterReverbNode = this.ctx.createConvolver();
      this.masterReverbNode.buffer = irBuf;
      this.masterReverbTone = this.ctx.createBiquadFilter();
      this.masterReverbTone.type = 'lowpass';
      this.masterReverbTone.frequency.value = 4800;
      this.masterReverbReturn = this.ctx.createGain();
      this.masterReverbReturn.gain.value = 0.65;
      this.reverbSendBus.connect(this.masterReverbNode);
      this.masterReverbNode.connect(this.masterReverbTone);
      this.masterReverbTone.connect(this.masterReverbReturn);
      this.masterReverbReturn.connect(this.masterCompressor || this.masterGain);
    }

    if (!this.delaySendBus && typeof this.ctx.createDelay === 'function' && typeof this.ctx.createChannelMerger === 'function') {
      this.delaySendBus = this.ctx.createGain();
      this.delaySendBus.gain.value = 1.0;
      this.delayNodeL = this.ctx.createDelay(2.0);
      this.delayNodeR = this.ctx.createDelay(2.0);
      this.delayNodeL.delayTime.value = 0.321; // Dotted 8th @ 140 BPM feel
      this.delayNodeR.delayTime.value = 0.428;
      this.delayFeedback = this.ctx.createGain();
      this.delayFeedback.gain.value = 0.34;
      this.delayFilter = this.ctx.createBiquadFilter();
      this.delayFilter.type = 'lowpass';
      this.delayFilter.frequency.value = 2800;
      this.delayMerger = this.ctx.createChannelMerger(2);
      this.masterDelayReturn = this.ctx.createGain();
      this.masterDelayReturn.gain.value = 0.55;

      this.delaySendBus.connect(this.delayNodeL);
      this.delayNodeL.connect(this.delayFilter);
      this.delayFilter.connect(this.delayNodeR);
      this.delayNodeR.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNodeL);

      this.delayNodeL.connect(this.delayMerger, 0, 0);
      this.delayNodeR.connect(this.delayMerger, 0, 1);
      this.delayMerger.connect(this.masterDelayReturn);
      this.masterDelayReturn.connect(this.masterCompressor || this.masterGain);
    }

    // Re-attach any tracks created before AudioContext initialization
    if (this.tracks && Object.keys(this.tracks).length > 0) {
      const pending = Object.entries(this.tracks);
      this.tracks = {};
      pending.forEach(([id, oldTrack]) => {
        const t = this.addTrack(id);
        if (t && oldTrack) {
          if (typeof oldTrack.userVolume === 'number') t.setVolume(oldTrack.userVolume);
          if (typeof oldTrack.reverbLevel === 'number') this.setTrackSend(id, 'reverb', oldTrack.reverbLevel);
          if (typeof oldTrack.delayLevel === 'number') this.setTrackSend(id, 'delay', oldTrack.delayLevel);
        }
      });
    }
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

  setDelayTempo(bpm) {
    if (!this.ctx || !this.delayNodeL || !this.delayNodeR) return;
    const beat = 60 / Math.max(40, Math.min(260, bpm || 140));
    const t = this.ctx.currentTime || 0;
    this._setParam(this.delayNodeL.delayTime, beat * 0.75, t, 0.05);
    this._setParam(this.delayNodeR.delayTime, beat * 1.0, t, 0.05);
  }

  _getNoiseBuffer(duration = 1.5) {
    if (!this.ctx) return null;
    if (this._noiseBuffer && this._noiseBuffer.duration >= duration) return this._noiseBuffer;
    const len = Math.floor(this.ctx.sampleRate * Math.max(1.5, duration));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this._noiseBuffer = buf;
    return buf;
  }

  getTrackPeak(id) {
    if (!this.ctx) return 0;
    const key = (id === undefined || id === null) ? 'master' : String(id);
    const analyser = key === 'master'
      ? this.analyser
      : (this.tracks && this.tracks[key] ? this.tracks[key].analyser : null);
    if (!analyser || typeof analyser.getFloatTimeDomainData !== 'function') return 0;
    if (!this._vuScratch || this._vuScratch.length !== analyser.fftSize) {
      this._vuScratch = new Float32Array(analyser.fftSize);
    }
    analyser.getFloatTimeDomainData(this._vuScratch);
    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < this._vuScratch.length; i++) {
      const v = Math.abs(this._vuScratch[i]);
      if (v > peak) peak = v;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / this._vuScratch.length);
    const meter = Math.min(1, peak * 0.65 + rms * 1.75);
    return Math.round(meter * 100);
  }

  setTrackSend(id, kind, level) {
    const key = String(id);
    if (!this.tracks) this.tracks = {};
    const track = this.tracks[key] || (this.ctx ? this.addTrack(key) : null);
    if (!track) return;
    const clamped = Math.max(0, Math.min(1, Number(level) || 0));
    if (kind === 'reverb') {
      track.reverbLevel = clamped;
      if (track.reverbSend && this.ctx) {
        this._setParam(track.reverbSend.gain, clamped * 0.85, this.ctx.currentTime || 0, 0.02);
      }
    } else if (kind === 'delay') {
      track.delayLevel = clamped;
      if (track.delaySend && this.ctx) {
        this._setParam(track.delaySend.gain, clamped * 0.75, this.ctx.currentTime || 0, 0.02);
      }
    }
  }

  setTrackEQ(id, band, gainDb) {
    const key = String(id);
    if (!this.tracks) this.tracks = {};
    const track = this.tracks[key] || (this.ctx ? this.addTrack(key) : null);
    if (!track || !this.ctx) return;
    const clamped = Math.max(-12, Math.min(12, Number(gainDb) || 0));
    const node = band === 'low' ? track.eqLow : band === 'mid' ? track.eqMid : track.eqHigh;
    if (node) this._setParam(node.gain, clamped, this.ctx.currentTime || 0, 0.02);
  }

  _initEQChain() {
    // 7 Bands matching FL Parametric EQ 2:
    // 0: Highpass (20-100Hz)
    // 1: Low Shelf (80-250Hz)
    // 2: Peaking 1 (150-800Hz)
    // 3: Peaking 2 (500-2500Hz)
    // 4: Peaking 3 (1500-7000Hz)
    // 5: High Shelf (5000-14000Hz)
    // 6: Lowpass (10000-20000Hz)
    const bandDefs = [
      { type: 'highpass', freq: 35,    gain: 0, q: 0.707 },
      { type: 'lowshelf', freq: 110,   gain: 0, q: 0.707 },
      { type: 'peaking',  freq: 350,   gain: 0, q: 1.0 },
      { type: 'peaking',  freq: 1000,  gain: 0, q: 1.0 },
      { type: 'peaking',  freq: 3200,  gain: 0, q: 1.0 },
      { type: 'highshelf',freq: 8500,  gain: 0, q: 0.707 },
      { type: 'lowpass',  freq: 18500, gain: 0, q: 0.707 },
    ];

    this.eqNodes = [];
    for (let idx = 0; idx < bandDefs.length; idx++) {
      const def = bandDefs[idx];
      const f = this.ctx.createBiquadFilter();
      f.type = def.type;
      f.frequency.value = def.freq;
      f.gain.value = def.gain;
      f.Q.value = def.q;
      if (idx > 0) {
        this.eqNodes[idx - 1].connect(f);
      }
      this.eqNodes.push(f);
    }
  }

  setEQBand(idx, type, freq, gain, q) {
    if (!this.initialized) this.init();
    if (!this.eqNodes || !this.eqNodes[idx]) return;
    const node = this.eqNodes[idx];
    const now = this.ctx.currentTime;
    if (type && node.type !== type) node.type = type;
    if (freq !== undefined && freq > 10 && freq < 22000) {
      node.frequency.setTargetAtTime(freq, now, 0.015);
    }
    if (gain !== undefined && node.type !== 'highpass' && node.type !== 'lowpass') {
      node.gain.setTargetAtTime(gain, now, 0.015);
    }
    if (q !== undefined && q > 0.05 && q < 20) {
      node.Q.setTargetAtTime(q, now, 0.015);
    }
  }

  _initSoundgoodizer() {
    this.sgInput = this.ctx.createGain();
    this.sgOutput = this.ctx.createGain();

    this.sgDryGain = this.ctx.createGain();
    this.sgWetGain = this.ctx.createGain();
    this.sgDryGain.gain.value = 1.0;
    this.sgWetGain.gain.value = 0.0;

    // Saturation WaveShaper
    this.sgShaper = this.ctx.createWaveShaper();
    this.sgShaper.oversample = '4x';
    this._updateSGShaperCurve(25);

    // Multiband character filters for Presets A, B, C, D
    this.sgBassBoost = this.ctx.createBiquadFilter();
    this.sgBassBoost.type = 'lowshelf';
    this.sgBassBoost.frequency.value = 120;
    this.sgBassBoost.gain.value = 3;

    this.sgHighAir = this.ctx.createBiquadFilter();
    this.sgHighAir.type = 'highshelf';
    this.sgHighAir.frequency.value = 7500;
    this.sgHighAir.gain.value = 3.5;

    // Wire Soundgoodizer path:
    // sgInput -> sgDryGain -> sgOutput
    // sgInput -> sgBassBoost -> sgHighAir -> sgShaper -> sgWetGain -> sgOutput
    this.sgInput.connect(this.sgDryGain);
    this.sgDryGain.connect(this.sgOutput);

    this.sgInput.connect(this.sgBassBoost);
    this.sgBassBoost.connect(this.sgHighAir);
    this.sgHighAir.connect(this.sgShaper);
    this.sgShaper.connect(this.sgWetGain);
    this.sgWetGain.connect(this.sgOutput);

    this.sgAmount = 0;
    this.sgMode = 'A';
  }

  _updateSGShaperCurve(k = 25) {
    const n = 1024;
    const curve = new Float32Array(n);
    const deg = Math.PI / 180;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
    }
    if (this.sgShaper) this.sgShaper.curve = curve;
  }

  setSoundgoodizer(amount = 0, mode = 'A') {
    if (!this.initialized) this.init();
    this.sgAmount = Math.max(0, Math.min(1, amount));
    this.sgMode = mode;
    const now = this.ctx.currentTime;

    // Configure Preset EQ Curves
    if (mode === 'A') {
      // Maximus A: Punchy low-end + crisp highs
      this.sgBassBoost.gain.setTargetAtTime(3.5 * this.sgAmount, now, 0.02);
      this.sgHighAir.gain.setTargetAtTime(4.0 * this.sgAmount, now, 0.02);
      this._updateSGShaperCurve(25 + 35 * this.sgAmount);
    } else if (mode === 'B') {
      // Maximus B: Warm tube warmth & body
      this.sgBassBoost.gain.setTargetAtTime(5.0 * this.sgAmount, now, 0.02);
      this.sgHighAir.gain.setTargetAtTime(1.5 * this.sgAmount, now, 0.02);
      this._updateSGShaperCurve(15 + 20 * this.sgAmount);
    } else if (mode === 'C') {
      // Maximus C: Aggressive high-end sparkle & snap
      this.sgBassBoost.gain.setTargetAtTime(1.0 * this.sgAmount, now, 0.02);
      this.sgHighAir.gain.setTargetAtTime(6.0 * this.sgAmount, now, 0.02);
      this._updateSGShaperCurve(30 + 40 * this.sgAmount);
    } else if (mode === 'D') {
      // Maximus D: Heavy loud sub punch & saturation
      this.sgBassBoost.gain.setTargetAtTime(6.5 * this.sgAmount, now, 0.02);
      this.sgHighAir.gain.setTargetAtTime(3.0 * this.sgAmount, now, 0.02);
      this._updateSGShaperCurve(40 + 50 * this.sgAmount);
    }

    // Dry / Wet Crossfade with equal-power curve
    const wet = Math.sin(this.sgAmount * Math.PI * 0.5);
    const dry = Math.cos(this.sgAmount * Math.PI * 0.5);
    this.sgWetGain.gain.setTargetAtTime(wet * 0.9, now, 0.02);
    this.sgDryGain.gain.setTargetAtTime(dry, now, 0.02);
  }

  playMetronome(step, time) {
    if (!this.initialized) this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      try { this.ctx.resume(); } catch (_) {}
    }
    const t = Math.max(time || this.ctx.currentTime, this.ctx.currentTime);
    const isDownbeat = (step === 0 || step % 16 === 0);

    // FL Studio signature wooden click metronome
    // High woodblock tick: 2400Hz -> 800Hz for downbeat, 1600Hz -> 600Hz for offbeats
    const osc = this._trackNode(this.ctx.createOscillator());
    const gain = this.ctx.createGain();

    osc.type = 'triangle'; // Rich harmonics so it punches through drums & bass
    const startFreq = isDownbeat ? 2400 : 1600;
    const endFreq   = isDownbeat ? 800 : 600;

    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + 0.025);

    // Punchy transient envelope with safe Web Audio ramp
    const initialVol = isDownbeat ? 0.65 : 0.45;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(initialVol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.038);

    osc.connect(gain);
    // Connect to masterCompressor / masterGain, fallback to destination
    const dest = this.masterCompressor || this.masterGain || this.ctx.destination;
    gain.connect(dest);

    osc.start(t);
    osc.stop(t + 0.045);
  }

  playChime(isSuccess = true) {
    if (!this.initialized) this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freqs = isSuccess ? [523.25, 659.25, 783.99, 1046.50] : [440, 415.3, 392];
    freqs.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + i * 0.05);
      gain.gain.setValueAtTime(0.12, t + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.05 + 0.25);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t + i * 0.05);
      osc.stop(t + i * 0.05 + 0.26);
    });
  }

  resume() {
    if (!this.initialized) {
      this.init();
    }
    if (this._ctx) {
      try {
        // Universal Web Audio unlock: 1-sample buffer started synchronously
        const buffer = this._ctx.createBuffer(1, 1, 22050);
        const source = this._ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(this._ctx.destination);
        source.start(0);
      } catch (_) {}
      if (this._ctx.state === 'suspended') {
        return this._ctx.resume();
      }
    }
    return Promise.resolve();
  }

  testAudio() {
    return this.resume().then(() => {
      this.playChime(true);
      setTimeout(() => {
        this.triggerChannel('Kick', 0, 0.9);
      }, 150);
    });
  }

  get currentTime() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  setMasterVolume(vol) { // 0–1
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.01);
    }
  }

  _trackNode(node, channelKey = null) {
    if (!node) return node;
    if (!this._activeNodes) this._activeNodes = new Set();
    if (channelKey !== null && channelKey !== undefined) {
      node._channelKey = String(channelKey).toLowerCase();
    }
    this._activeNodes.add(node);
    const onEnded = () => {
      if (this._activeNodes) this._activeNodes.delete(node);
      try {
        if (typeof node.disconnect === 'function') node.disconnect();
      } catch (_) {}
    };
    try {
      node.addEventListener('ended', onEnded, { once: true });
    } catch (_) {
      node.onended = onEnded;
    }
    // Safety cap: prune oldest nodes if set grows too large to prevent leaks
    if (this._activeNodes.size > 150) {
      let count = 0;
      for (const n of this._activeNodes) {
        if (count++ > 50) break;
        try { if (typeof n.disconnect === 'function') n.disconnect(); } catch (_) {}
        this._activeNodes.delete(n);
      }
    }
    return node;
  }

  ensureActive() {
    if (!this.initialized) this.init();
    if (this._ctx && this._ctx.state === 'suspended') {
      try { this._ctx.resume(); } catch (_) {}
    }
  }

  stopChannel(channelName, channelIdx) {
    if (!this._activeNodes) return;
    const nameKey = channelName ? String(channelName).toLowerCase() : null;
    const idxKey = (channelIdx !== undefined && channelIdx !== null) ? String(channelIdx) : null;
    for (const node of this._activeNodes) {
      if (!node._channelKey) continue;
      const nk = node._channelKey;
      if ((nameKey && (nk === nameKey || nameKey.includes(nk) || nk.includes(nameKey))) ||
          (idxKey && nk === idxKey)) {
        try {
          if (typeof node.stop === 'function') node.stop(0);
          if (typeof node.disconnect === 'function') node.disconnect();
        } catch (_) {}
        this._activeNodes.delete(node);
      }
    }
  }

  stopAll() {
    if (this._activeNodes) {
      for (const node of this._activeNodes) {
        try {
          if (typeof node.stop === 'function') {
            node.stop(0);
          }
          if (typeof node.disconnect === 'function') {
            node.disconnect();
          }
        } catch (_) {}
      }
      this._activeNodes.clear();
    }

    if (this.masterGain && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        const curGain = this.masterGain.gain.value || 0.85;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(0, now);
        this.masterGain.gain.setValueAtTime(0, now + 0.02);
        this.masterGain.gain.linearRampToValueAtTime(curGain, now + 0.04);
      } catch (_) {}
    }
  }

  // ── Shared util ──────────────────────────────────────────────
  _connectToMaster(node, gainDb = 0, options = {}) {
    if (!this.ctx || !node) return null;
    const gain = this.ctx.createGain();
    gain.gain.value = Math.pow(10, gainDb / 20);
    node.connect(gain);

    let lastNode = gain;
    if (options && typeof options.cutoff === 'number' && options.cutoff < 19500) {
      const lpf = this.ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(Math.max(80, Math.min(20000, options.cutoff)), this.ctx.currentTime);
      lpf.Q.value = options.q || 1.1;
      lastNode.connect(lpf);
      lastNode = lpf;
    }

    const panVal = typeof options === 'number' ? options : (options && options.pan !== undefined ? options.pan : 0);
    let panner = null;
    if (panVal !== 0 && this.ctx.createStereoPanner) {
      try {
        panner = this.ctx.createStereoPanner();
        panner.pan.setValueAtTime(Math.max(-1, Math.min(1, panVal)), this.ctx.currentTime);
        lastNode.connect(panner);
        lastNode = panner;
      } catch (_) {}
    }

    const rawTrackId = options && (options.trackId !== undefined ? options.trackId : options.channelId);
    let routed = false;
    if (rawTrackId !== undefined && rawTrackId !== null) {
      const track = this.addTrack(String(rawTrackId));
      if (track && (track.input || track.gain)) {
        lastNode.connect(track.input || track.gain);
        routed = true;
      }
    }
    if (!routed) {
      lastNode.connect(this.masterCompressor || this.masterGain || this.ctx.destination);
    }

    // Auto-disconnect ephemeral nodes after sound ends to prevent Web Audio memory leak and audio crashes
    const durSec = (options && typeof options.duration === 'number') ? options.duration : 0.6;
    const cleanupDelay = Math.max(120, Math.floor((durSec + 0.35) * 1000));
    setTimeout(() => {
      try {
        gain.disconnect();
        if (lastNode !== gain) lastNode.disconnect();
        if (panner) panner.disconnect();
        if (typeof node.disconnect === 'function') node.disconnect();
      } catch (_) {}
    }, cleanupDelay);

    return gain;
  }

  // ── Track Management ────────────────────────────────────────
  /**
   * Creates or returns a full mixer channel strip:
   * input -> 3-band EQ -> user fader gain -> mute gate -> pan -> AnalyserNode -> (master + reverb + delay sends).
   */
  addTrack(id) {
    const key = String(id);
    if (!this.tracks) this.tracks = {};
    if (this.tracks[key]) return this.tracks[key];
    if (!this.ctx) return null;

    const input = this.ctx.createGain();
    input.gain.value = 1.0;

    const eqLow = this.ctx.createBiquadFilter();
    eqLow.type = 'lowshelf';
    eqLow.frequency.value = 160;
    eqLow.gain.value = 0;

    const eqMid = this.ctx.createBiquadFilter();
    eqMid.type = 'peaking';
    eqMid.frequency.value = 1200;
    eqMid.Q.value = 1.0;
    eqMid.gain.value = 0;

    const eqHigh = this.ctx.createBiquadFilter();
    eqHigh.type = 'highshelf';
    eqHigh.frequency.value = 6500;
    eqHigh.gain.value = 0;

    const gain = this.ctx.createGain();
    gain.gain.value = 1.0;

    const muteGate = this.ctx.createGain();
    muteGate.gain.value = 1.0;

    let pan = null;
    if (this.ctx.createStereoPanner) {
      pan = this.ctx.createStereoPanner();
      pan.pan.value = 0;
    }

    const analyser = (typeof this.ctx.createAnalyser === 'function') ? this.ctx.createAnalyser() : null;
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
    const tapNode = analyser || postPan;
    if (analyser) postPan.connect(analyser);
    tapNode.connect(this.masterCompressor || this.masterGain || this.ctx.destination);

    const reverbSend = this.ctx.createGain();
    reverbSend.gain.value = 0;
    if (this.reverbSendBus) {
      tapNode.connect(reverbSend);
      reverbSend.connect(this.reverbSendBus);
    }

    const delaySend = this.ctx.createGain();
    delaySend.gain.value = 0;
    if (this.delaySendBus) {
      tapNode.connect(delaySend);
      delaySend.connect(this.delaySendBus);
    }

    const track = {
      id: key,
      input,
      eqLow,
      eqMid,
      eqHigh,
      gain,
      muteGate,
      pan,
      analyser,
      reverbSend,
      delaySend,
      reverbLevel: 0,
      delayLevel: 0,
      userVolume: 1.0,
      solo: false,
      mute: false,
      setVolume: (vol) => {
        track.userVolume = Math.max(0, Math.min(1.5, Number(vol) || 0));
        this._setParam(gain.gain, track.userVolume, this.ctx.currentTime || 0, 0.01);
      },
      setPan: (value) => {
        if (pan) this._setParam(pan.pan, Math.max(-1, Math.min(1, Number(value) || 0)), this.ctx.currentTime || 0, 0.01);
      },
      setSolo: (state) => {
        track.solo = !!state;
        this._updateSoloMute();
      },
      setMute: (state) => {
        track.mute = !!state;
        this._updateSoloMute();
      },
      connect: (node) => {
        node.connect(input);
      },
    };
    this.tracks[key] = track;
    this._updateSoloMute();
    return track;
  }

  /**
   * Internal helper to enforce solo/mute logic across all tracks without overwriting fader volume.
   */
  _updateSoloMute() {
    if (!this.ctx || !this.tracks) return;
    const anySolo = Object.values(this.tracks).some(t => t.solo);
    Object.values(this.tracks).forEach(t => {
      const effectiveGain = anySolo ? (t.solo ? 1 : 0) : (t.mute ? 0 : 1);
      const targetNode = t.muteGate || t.gain;
      if (targetNode) {
        const mult = t.muteGate ? effectiveGain : effectiveGain * (typeof t.userVolume === 'number' ? t.userVolume : 1);
        this._setParam(targetNode.gain, mult, this.ctx.currentTime || 0, 0.01);
      }
    });
  }

  /**
   * Connect a source node to a named track, creating the track if needed.
   */
  connectTrack(sourceNode, trackId = 'main') {
    const track = this.addTrack(String(trackId));
    if (track) sourceNode.connect(track.input || track.gain);
    return track;
  }

  /**
   * Render the current audio graph to an OfflineAudioContext.
   * This implementation recreates the master chain (compressor → eq → soundgoodizer → gain → analyser)
   * inside an offline context and connects any existing tracks (gain + optional pan) to it.
   * Since live source nodes cannot be moved to the offline context, callers can provide an
   * optional `setupCallback` that receives the offline context and a map of offline track nodes
   * to manually connect their own sources.
   * Returns a Promise resolving with an AudioBuffer.
   */
  async renderToBuffer(duration = 5, sampleRate = 44100, setupCallback = null) {
    // Create an offline context with the desired duration.
    const offline = new OfflineAudioContext(2, sampleRate * duration, sampleRate);

    // Re‑create master chain inside the offline context.
    const masterCompressor = offline.createDynamicsCompressor();
    masterCompressor.threshold.value = -6;
    masterCompressor.knee.value = 6;
    masterCompressor.ratio.value = 3;
    masterCompressor.attack.value = 0.003;
    masterCompressor.release.value = 0.25;

    const masterGain = offline.createGain();
    masterGain.gain.value = 0.85;

    // Connect master chain: compressor → gain → destination.
    masterCompressor.connect(masterGain);
    masterGain.connect(offline.destination);

    // Re‑create tracks in the offline context.
    const offlineTracks = {};
    for (const [id, track] of Object.entries(this.tracks)) {
      const gain = offline.createGain();
      gain.gain.value = track.gain.gain.value; // copy current gain level
      let pan = null;
      if (offline.createStereoPanner) {
        pan = offline.createStereoPanner();
        if (track.pan) {
          pan.pan.value = track.pan.pan.value;
        } else {
          pan.pan.value = 0;
        }
        gain.connect(pan);
        pan.connect(masterCompressor);
      } else {
        gain.connect(masterCompressor);
      }
      offlineTracks[id] = { gain, pan, solo: track.solo, mute: track.mute };
    }

    // Apply solo/mute logic in the offline context.
    const anySolo = Object.values(offlineTracks).some(t => t.solo);
    for (const t of Object.values(offlineTracks)) {
      const effectiveGain = anySolo ? (t.solo ? 1 : 0) : (t.mute ? 0 : 1);
      t.gain.gain.setValueAtTime(effectiveGain, 0);
    }

    // If a setup callback is provided, give the caller a chance to connect sources.
    if (typeof setupCallback === 'function') {
      try {
        await setupCallback(offline, offlineTracks);
      } catch (e) {
        console.warn('[AudioEngine] setupCallback threw an error:', e);
      }
    }

    // Start rendering.
    return offline.startRendering();
  }

  /**
   * Convert an AudioBuffer to a WAV Blob and trigger a download.
   * @param {AudioBuffer} buffer - The rendered audio data.
   * @param {string} filename - Desired name of the downloaded file.
   */
  exportWav(buffer, filename = 'output.wav') {
    const numChannels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const length = buffer.length * numChannels * 2 + 44;
    const wav = new Uint8Array(length);
    const view = new DataView(wav.buffer);

    function writeString(offset, str) {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    }

    // RIFF header
    writeString(0, 'RIFF');
    view.setUint32(4, length - 8, true);
    writeString(8, 'WAVE');
    // fmt subchunk
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // audio format = PCM
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * numChannels * 2, true); // byte rate
    view.setUint16(32, numChannels * 2, true); // block align
    view.setUint16(34, 16, true); // bits per sample
    // data subchunk
    writeString(36, 'data');
    view.setUint32(40, length - 44, true);

    // Interleave channel data
    let offset = 44;
    const channels = [];
    for (let i = 0; i < numChannels; i++) {
      channels.push(buffer.getChannelData(i));
    }
    for (let i = 0; i < buffer.length; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        let sample = Math.max(-1, Math.min(1, channels[ch][i]));
        // 16‑bit PCM conversion
        sample = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
        view.setInt16(offset, sample, true);
        offset += 2;
      }
    }

    const wavBlob = new Blob([wav], { type: 'audio/wav' });
    const url = URL.createObjectURL(wavBlob);
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  /**
   * Convenience method: render to buffer then immediately export as WAV.
   * @param {number} duration - Length in seconds.
   * @param {string} filename - Desired download name.
   * @param {function} [setupCallback] - Optional callback for connecting sources to the offline context.
   */
  async renderAndExport(duration = 5, filename = 'output.wav', setupCallback = null) {
    try {
      const buffer = await this.renderToBuffer(duration, 44100, setupCallback);
      this.exportWav(buffer, filename);
    } catch (e) {
      console.error('[AudioEngine] renderAndExport failed:', e);
    }
  }


  // ── 808 Kick ─────────────────────────────────────────────────
  playKick(time, options = {}) {
    const { freq = 58, gain = 0.9, pitch = 1, channelKey = 'kick' } = options;
    const t = time || this.ctx.currentTime;

    // Sub oscillator
    const osc = this._trackNode(this.ctx.createOscillator(), channelKey);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * pitch * 3.5, t);
    osc.frequency.exponentialRampToValueAtTime(freq * pitch, t + 0.05);
    osc.frequency.exponentialRampToValueAtTime(freq * pitch * 0.5, t + 0.4);

    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(gain, t);
    gainNode.gain.exponentialRampToValueAtTime(0.001, t + 0.5);

    // Distortion for punch
    const dist = this.ctx.createWaveShaper();
    dist.curve = this._makeDistortionCurve(20);

    osc.connect(dist);
    dist.connect(gainNode);
    this._connectToMaster(gainNode, 2, { ...options, duration: 0.6 });

    osc.start(t);
    osc.stop(t + 0.55);
    setTimeout(() => {
      try {
        osc.disconnect();
        dist.disconnect();
        gainNode.disconnect();
      } catch (_) {}
    }, 650);
  }

  // ── Snare ────────────────────────────────────────────────────
  playSnare(time, options = {}) {
    const { gain = 0.7, channelKey = 'snare', pitchOffset = 0 } = options;
    const t = time || this.ctx.currentTime;

    const noise = this._trackNode(this.ctx.createBufferSource(), channelKey);
    noise.buffer = this._getNoiseBuffer(0.35);

    const pitchScale = Math.pow(2, (pitchOffset || 0) / 12);
    const noiseFilter = this.ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 3200 * pitchScale;
    noiseFilter.Q.value = 0.65;

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(gain, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);

    // Body tone component
    const osc = this._trackNode(this.ctx.createOscillator(), channelKey);
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(215 * pitchScale, t);
    osc.frequency.exponentialRampToValueAtTime(145 * pitchScale, t + 0.09);

    const toneGain = this.ctx.createGain();
    toneGain.gain.setValueAtTime(gain * 0.62, t);
    toneGain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    osc.connect(toneGain);

    this._connectToMaster(noiseGain, 0, { ...options, duration: 0.3 });
    this._connectToMaster(toneGain, 0, { ...options, duration: 0.2 });

    noise.start(t);
    noise.stop(t + 0.24);
    osc.start(t);
    osc.stop(t + 0.14);

    setTimeout(() => {
      try {
        noise.disconnect();
        noiseFilter.disconnect();
        noiseGain.disconnect();
        osc.disconnect();
        toneGain.disconnect();
      } catch (_) {}
    }, 340);
  }

  // ── Hi-Hat (Crisp noise + metallic partials + Closed chokes Open) ──
  playHihat(time, options = {}) {
    const { open = false, gain = 0.5 } = options;
    const t = time || this.ctx.currentTime;
    const duration = open ? 0.48 : 0.07;

    // Classic drum machine choke group: closed hat cleanly mutes sounding open hat
    if (!open && this._activeOpenHihat && this._activeOpenHihat.endAt > t) {
      try {
        const g = this._activeOpenHihat.gainNode.gain;
        g.cancelScheduledValues(t);
        g.setValueAtTime(Math.max(0.0001, g.value || 0.2), t);
        g.exponentialRampToValueAtTime(0.0001, t + 0.012);
      } catch (_) {}
      this._activeOpenHihat = null;
    }

    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(Math.max(0.001, gain), t);
    gainNode.gain.exponentialRampToValueAtTime(0.0008, t + duration);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = open ? 6800 : 8800;

    // Crisp filtered noise layer
    const noise = this._trackNode(this.ctx.createBufferSource(), options.channelKey || 'hihat');
    noise.buffer = this._getNoiseBuffer(0.6);
    const noiseMix = this.ctx.createGain();
    noiseMix.gain.value = 0.7;
    noise.connect(noiseMix);
    noiseMix.connect(filter);
    noise.start(t);
    noise.stop(t + duration + 0.03);

    // 3 tuned metallic partials for authentic 808/909 shimmer with half the oscillator overhead
    const freqs = [3180, 4920, 7420];
    freqs.forEach(freq => {
      const osc = this._trackNode(this.ctx.createOscillator(), options.channelKey || 'hihat');
      osc.type = 'square';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.value = 0.14;
      osc.connect(g);
      g.connect(filter);
      osc.start(t);
      osc.stop(t + duration + 0.02);
    });

    if (open) {
      this._activeOpenHihat = { gainNode, endAt: t + duration };
    }

    filter.connect(gainNode);
    this._connectToMaster(gainNode, -2, { ...options, duration: duration + 0.05 });
    setTimeout(() => {
      try {
        noise.disconnect();
        noiseMix.disconnect();
        filter.disconnect();
        gainNode.disconnect();
      } catch (_) {}
    }, Math.floor((duration + 0.16) * 1000));
  }

  // ── Clap ─────────────────────────────────────────────────────
  playClap(time, options = {}) {
    const { gain = 0.7, channelKey = 'clap' } = options;
    const t = time || this.ctx.currentTime;

    // Multiple noise bursts for clap texture
    [0, 0.01, 0.02, 0.04].forEach((offset, i) => {
      const bufferSize = this.ctx.sampleRate * 0.06;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let j = 0; j < bufferSize; j++) data[j] = Math.random() * 2 - 1;

      const noise = this._trackNode(this.ctx.createBufferSource(), channelKey);
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1200;
      filter.Q.value = 0.8;

      const g = this.ctx.createGain();
      const fadeTime = i === 3 ? 0.1 : 0.015;
      g.gain.setValueAtTime(gain, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + fadeTime);

      noise.connect(filter);
      filter.connect(g);
      this._connectToMaster(g, 0, { ...options, duration: 0.25 });

      noise.start(t + offset);
      noise.stop(t + offset + fadeTime + 0.01);

      setTimeout(() => {
        try {
          filter.disconnect();
          g.disconnect();
        } catch (_) {}
      }, 300);
    });
  }

  // ── Tom ──────────────────────────────────────────────────────
  playTom(time, options = {}) {
    const { freq = 120, gain = 0.75, channelKey = 'tom' } = options;
    const t = time || this.ctx.currentTime;

    const osc = this._trackNode(this.ctx.createOscillator(), channelKey);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.5, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.02);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.7, t + 0.25);

    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(gain, t);
    gainNode.gain.exponentialRampToValueAtTime(0.001, t + 0.3);

    osc.connect(gainNode);
    this._connectToMaster(gainNode, 0, { ...options, duration: 0.4 });

    osc.start(t);
    osc.stop(t + 0.35);

    setTimeout(() => {
      try {
        osc.disconnect();
        gainNode.disconnect();
      } catch (_) {}
    }, 450);
  }

  // ── Multi-Voice Synth Engine ──────────────────────────────────
  playSynth(time, options = {}) {
    const voice = (options.instrument || options.voice || '').toLowerCase();
    const presets = {
      rhodes:   { type: 'sine',     type2: 'triangle', ratio2: 2.0, mix1: 0.72, mix2: 0.28, detune2: 4,  attack: 0.006, decay: 0.28, sustain: 0.42, release: 0.35, filterFreq: 3200, filterPeak: 5400, filterRes: 0.7 },
      keys:     { type: 'triangle', type2: 'sine',     ratio2: 2.0, mix1: 0.65, mix2: 0.35, detune2: 3,  attack: 0.005, decay: 0.22, sustain: 0.48, release: 0.32, filterFreq: 3600, filterPeak: 6200, filterRes: 0.8 },
      piano:    { type: 'triangle', type2: 'sawtooth', ratio2: 1.0, mix1: 0.75, mix2: 0.18, detune2: 5,  attack: 0.004, decay: 0.26, sustain: 0.36, release: 0.38, filterFreq: 2600, filterPeak: 5200, filterRes: 0.6 },
      pad:      { type: 'sawtooth', type2: 'triangle', ratio2: 0.5, mix1: 0.52, mix2: 0.48, detune2: 11, attack: 0.09,  decay: 0.25, sustain: 0.82, release: 0.55, filterFreq: 1650, filterPeak: 2400, filterRes: 1.2 },
      strings:  { type: 'sawtooth', type2: 'sawtooth', ratio2: 1.0, mix1: 0.5,  mix2: 0.5,  detune2: 14, attack: 0.11,  decay: 0.2,  sustain: 0.85, release: 0.55, filterFreq: 2200, filterPeak: 3000, filterRes: 1.0 },
      pluck:    { type: 'triangle', type2: 'square',   ratio2: 1.0, mix1: 0.65, mix2: 0.35, detune2: 6,  attack: 0.003, decay: 0.11, sustain: 0.15, release: 0.18, filterFreq: 900,  filterPeak: 5800, filterRes: 2.2 },
      bell:     { type: 'sine',     type2: 'sine',     ratio2: 3.0, mix1: 0.7,  mix2: 0.3,  detune2: 2,  attack: 0.003, decay: 0.32, sustain: 0.12, release: 0.45, filterFreq: 5500, filterPeak: 7500, filterRes: 0.7 },
      supersaw: { type: 'sawtooth', type2: 'sawtooth', ratio2: 1.0, mix1: 0.5,  mix2: 0.5,  detune2: 16, attack: 0.008, decay: 0.12, sustain: 0.78, release: 0.28, filterFreq: 4200, filterPeak: 6800, filterRes: 1.3 },
    };
    const p = presets[voice] || {};

    const {
      freq = 220,
      type = p.type || 'sawtooth',
      type2 = p.type2 || type,
      ratio2 = p.ratio2 || 1.0,
      mix1 = p.mix1 || 0.6,
      mix2 = p.mix2 || 0.4,
      detune2 = p.detune2 !== undefined ? p.detune2 : 7,
      gain = 0.3,
      attack = p.attack !== undefined ? p.attack : 0.01,
      decay = p.decay !== undefined ? p.decay : 0.1,
      sustain = p.sustain !== undefined ? p.sustain : 0.7,
      release = p.release !== undefined ? p.release : 0.3,
      duration = 0.5,
      filterFreq = p.filterFreq || 2400,
      filterPeak = p.filterPeak || (filterFreq * 1.7),
      filterRes = p.filterRes !== undefined ? p.filterRes : 1,
      detune = 0,
    } = options;

    const t = time || this.ctx.currentTime;
    // Clamp ADSR segments safely so short 16th/32nd notes never overlap backwards in time
    const safeDur = Math.max(0.03, duration);
    const effAttack = Math.min(attack, safeDur * 0.45);
    const effDecay = Math.min(decay, Math.max(0.015, safeDur - effAttack));
    const decayEnd = t + effAttack + effDecay;
    const noteEnd = Math.max(decayEnd + 0.002, t + safeDur);
    const stopAt = noteEnd + release;
    const channelKey = options.channelKey || 'synth';

    const osc1 = this._trackNode(this.ctx.createOscillator(), channelKey);
    osc1.type = type;
    osc1.frequency.setValueAtTime(freq, t);
    osc1.detune.value = detune - (detune2 * 0.35);

    const osc2 = this._trackNode(this.ctx.createOscillator(), channelKey);
    osc2.type = type2;
    osc2.frequency.setValueAtTime(freq * ratio2, t);
    osc2.detune.value = detune + detune2;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(18000, Math.max(120, filterPeak)), t);
    filter.frequency.exponentialRampToValueAtTime(Math.min(18000, Math.max(120, filterFreq)), decayEnd);
    filter.Q.value = filterRes;

    const sustainLevel = Math.max(0.0005, gain * sustain);
    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(0.0001, t);
    gainNode.gain.linearRampToValueAtTime(Math.max(0.001, gain), t + effAttack);
    gainNode.gain.linearRampToValueAtTime(sustainLevel, decayEnd);
    gainNode.gain.setValueAtTime(sustainLevel, noteEnd);
    gainNode.gain.linearRampToValueAtTime(0.0001, stopAt);

    const oscGain1 = this.ctx.createGain();
    const oscGain2 = this.ctx.createGain();
    oscGain1.gain.value = mix1;
    oscGain2.gain.value = mix2;

    osc1.connect(oscGain1);
    osc2.connect(oscGain2);
    oscGain1.connect(filter);
    oscGain2.connect(filter);
    filter.connect(gainNode);
    this._connectToMaster(gainNode, 0, { ...options, duration: (stopAt - t) });

    osc1.start(t);
    osc2.start(t);
    osc1.stop(stopAt + 0.04);
    osc2.stop(stopAt + 0.04);

    const totalMs = Math.floor(((stopAt - t) + 0.2) * 1000);
    setTimeout(() => {
      try {
        osc1.disconnect();
        osc2.disconnect();
        oscGain1.disconnect();
        oscGain2.disconnect();
        filter.disconnect();
        gainNode.disconnect();
      } catch (_) {}
    }, totalMs);

    return { osc1, osc2, gainNode };
  }

  // ── Monophonic 808 Sub Bass with Pitch Drop, Saturation & Glide ──
  play808(time, options = {}) {
    if (!this.ctx) return null;
    const {
      freq = 55,
      gain = 0.72,
      duration = 0.55,
      slide = false,
      channelKey = '808',
    } = options;
    const t = time || this.ctx.currentTime;
    const stopAt = t + Math.max(0.18, duration) + 0.12;

    // Monophonic choke so overlapping 808s stay tight and punchy
    if (this._active808 && this._active808.endAt > t) {
      try {
        const pg = this._active808.gainNode.gain;
        pg.cancelScheduledValues(t);
        pg.setValueAtTime(Math.max(0.0001, pg.value || 0.2), t);
        pg.linearRampToValueAtTime(0.0001, t + 0.01);
      } catch (_) {}
    }

    const osc = this._trackNode(this.ctx.createOscillator(), channelKey);
    osc.type = 'sine';
    const targetFreq = Math.max(28, Math.min(220, freq));
    if (slide && this._last808Freq) {
      osc.frequency.setValueAtTime(this._last808Freq, t);
      osc.frequency.exponentialRampToValueAtTime(targetFreq, t + 0.075);
    } else {
      osc.frequency.setValueAtTime(targetFreq * 2.2, t);
      osc.frequency.exponentialRampToValueAtTime(targetFreq, t + 0.032);
    }
    this._last808Freq = targetFreq;

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this._makeDistortionCurve(14);
    shaper.oversample = '2x';

    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 340;

    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(0.0001, t);
    gainNode.gain.linearRampToValueAtTime(Math.min(0.95, gain), t + 0.005);
    gainNode.gain.exponentialRampToValueAtTime(0.0008, stopAt);

    osc.connect(shaper);
    shaper.connect(lpf);
    lpf.connect(gainNode);
    this._connectToMaster(gainNode, 0, { ...options, duration: stopAt - t });

    this._active808 = { gainNode, endAt: stopAt };

    osc.start(t);
    osc.stop(stopAt + 0.03);
    setTimeout(() => {
      try {
        osc.disconnect();
        shaper.disconnect();
        lpf.disconnect();
        gainNode.disconnect();
      } catch (_) {}
    }, Math.floor((stopAt - t + 0.2) * 1000));

    return { osc, gainNode };
  }

  // ── Bass ─────────────────────────────────────────────────────
  playBass(time, options = {}) {
    if (options.instrument === '808' || (options.channelKey || '').toLowerCase().includes('808')) {
      return this.play808(time, options);
    }
    return this.playSynth(time, {
      type: 'sawtooth',
      type2: 'triangle',
      ratio2: 0.5,
      attack: 0.005,
      decay: 0.09,
      sustain: 0.62,
      release: 0.14,
      filterFreq: 720,
      filterPeak: 1500,
      filterRes: 2.6,
      gain: 0.5,
      ...options,
    });
  }

  // ── Helper: distortion curve ──────────────────────────────────
  _makeDistortionCurve(amount) {
    const samples = 256;
    const curve = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = (Math.PI + amount) * x / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  // ── Map channel name & instrument to synthesis engine ─────────
  triggerChannel(channelName, time, velocity = 1, config = {}) {
    if (!this.initialized) this.init();
    if (!this.ctx) return null;
    const vol = velocity;
    const n = (channelName || '').toLowerCase();
    const inst = (config.instrument || '').toLowerCase();
    const trackId = config.trackId !== undefined ? config.trackId : config.channelIdx;
    const opts = { ...config, trackId, channelKey: channelName };

    if (inst === '808' || n.includes('808') || (n.includes('bass') && opts.freq && opts.freq < 130 && opts.slide)) {
      return this.play808(time, { freq: config.freq || 55, gain: 0.72 * vol, duration: config.duration || 0.48, ...opts });
    } else if (n.includes('kick') || n.includes('bd')) {
      return this.playKick(time, { gain: 0.9 * vol, ...opts });
    } else if (n.includes('snare') || n.includes('sd')) {
      return this.playSnare(time, { gain: 0.7 * vol, ...opts });
    } else if (n.includes('clap') || n.includes('cp')) {
      return this.playClap(time, { gain: 0.7 * vol, ...opts });
    } else if (n.includes('hihat o') || n.includes('hi-hat o') || n.includes('open') || n.includes('oh')) {
      return this.playHihat(time, { open: true, gain: 0.42 * vol, ...opts });
    } else if (n.includes('hihat') || n.includes('hi-hat') || n.includes('hh') || n.includes('hat')) {
      return this.playHihat(time, { open: false, gain: 0.5 * vol, ...opts });
    } else if (n.includes('tom')) {
      return this.playTom(time, { gain: 0.75 * vol, ...opts });
    } else if (n.includes('bass') || n.includes('sub') || inst === 'bass') {
      return this.playBass(time, { freq: config.freq || 110, gain: 0.5 * vol, duration: config.duration || 0.25, ...opts });
    } else if (
      inst === 'rhodes' || inst === 'keys' || inst === 'piano' ||
      n.includes('key') || n.includes('rhodes') || n.includes('piano') || n.includes('chord')
    ) {
      return this.playSynth(time, {
        freq: config.freq || 261.63,
        instrument: inst || (n.includes('piano') ? 'piano' : 'rhodes'),
        gain: 0.34 * vol,
        duration: config.duration || 0.45,
        ...opts,
      });
    } else if (inst === 'pad' || inst === 'strings' || n.includes('pad') || n.includes('string')) {
      return this.playSynth(time, {
        freq: config.freq || 261.63,
        instrument: inst || 'pad',
        gain: 0.3 * vol,
        duration: config.duration || 0.6,
        ...opts,
      });
    } else if (inst === 'pluck' || inst === 'bell' || n.includes('pluck') || n.includes('bell') || n.includes('arp')) {
      return this.playSynth(time, {
        freq: config.freq || 440,
        instrument: inst || (n.includes('bell') ? 'bell' : 'pluck'),
        gain: 0.36 * vol,
        duration: config.duration || 0.25,
        ...opts,
      });
    } else if (inst === 'supersaw' || inst === 'lead' || n.includes('lead') || n.includes('synth') || n.includes('brass')) {
      return this.playSynth(time, {
        freq: config.freq || 440,
        instrument: inst || 'supersaw',
        gain: 0.34 * vol,
        duration: config.duration || 0.25,
        ...opts,
      });
    } else {
      return this.playKick(time, { gain: 0.6 * vol, ...opts });
    }
  }

  // ── Universal & Resilient Audio Decoder (MP3, WAV, OGG, FLAC, M4A, AIFF) ──
  /**
   * Decodes an audio file or ArrayBuffer into an AudioBuffer with multi-tier recovery:
   * Tier 1: Direct Web Audio decodeAudioData (with cloned buffer to avoid detachment)
   * Tier 2: ID3v2 tag parser & stripper (recovers MP3s rejected due to large APIC album artwork)
   * Tier 3: MPEG frame sync bit-scanner (recovers MP3s with corrupted pre-roll or extra containers)
   * Tier 4: Isolated OfflineAudioContext decoding
   */
  async decodeAudio(source) {
    if (!this.initialized) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch (_) {}
    }

    let arrayBuffer;
    if (typeof source === 'string') {
      const resp = await fetch(source);
      arrayBuffer = await resp.arrayBuffer();
    } else if (source instanceof Blob || (typeof File !== 'undefined' && source instanceof File)) {
      if (typeof source.arrayBuffer === 'function') {
        arrayBuffer = await source.arrayBuffer();
      } else {
        // Fallback for older browsers
        arrayBuffer = await new Promise((res, rej) => {
          const reader = new FileReader();
          reader.onload = () => res(reader.result);
          reader.onerror = () => rej(new Error('FileReader failed'));
          reader.readAsArrayBuffer(source);
        });
      }
    } else if (source instanceof ArrayBuffer) {
      arrayBuffer = source;
    } else if (ArrayBuffer.isView(source)) {
      arrayBuffer = source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
    } else {
      throw new Error('Unsupported audio source: expected URL string, File, Blob, or ArrayBuffer');
    }

    if (!arrayBuffer || arrayBuffer.byteLength < 16) {
      throw new Error('Audio file is empty or corrupted');
    }

    const _decodeWithContext = (ctxInstance, rawBuf) => {
      return new Promise((resolve, reject) => {
        let settled = false;
        const _resolve = (v) => { if (!settled) { settled = true; resolve(v); } };
        const _reject  = (e) => { if (!settled) { settled = true; reject(e); } };
        try {
          const res = ctxInstance.decodeAudioData(
            rawBuf,
            decoded => _resolve(decoded),
            err => _reject(err || new Error('decodeAudioData rejected'))
          );
          if (res && typeof res.then === 'function') {
            res.then(_resolve).catch(_reject);
          }
        } catch (err) {
          _reject(err);
        }
      });
    };

    // Tier 1: Direct native decoding with safe buffer slice
    try {
      return await _decodeWithContext(this.ctx, arrayBuffer.slice(0));
    } catch (tier1Err) {
      console.warn('[AudioEngine] Tier 1 decode failed:', tier1Err);
    }

    // Tier 2: Parse and strip ID3v2 metadata
    // Many MP3s include large ID3v2 tags that choke Web Audio's MPEG demuxer.
    try {
      const u8 = new Uint8Array(arrayBuffer.slice(0));
      if (u8.length > 10 && u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) { // 'ID3'
        const flags = u8[5];
        const hasFooter = (flags & 0x10) !== 0;
        const tagSize = ((u8[6] & 0x7F) << 21) |
                        ((u8[7] & 0x7F) << 14) |
                        ((u8[8] & 0x7F) << 7)  |
                        (u8[9] & 0x7F);
        const headerOffset = 10 + tagSize + (hasFooter ? 10 : 0);
        if (headerOffset > 0 && headerOffset < u8.length - 16) {
          const stripped = arrayBuffer.slice(headerOffset);
          try {
            const buf = await _decodeWithContext(this.ctx, stripped);
            console.log('[AudioEngine] Successfully decoded MP3 after ID3 tag stripping!');
            return buf;
          } catch (t2) {
            console.warn('[AudioEngine] Tier 2 ID3 strip decode failed:', t2);
          }
        }
      }
    } catch (e) {
      console.warn('[AudioEngine] ID3 inspection error:', e);
    }

    // Tier 3: Scan for valid MPEG audio frame sync word (0xFF + top 3 bits 111)
    try {
      const u8 = new Uint8Array(arrayBuffer.slice(0));
      const scanLimit = Math.min(u8.length - 4, 256000); // scan first 256KB max
      let attempts = 0;
      for (let i = 0; i < scanLimit; i++) {
        if (u8[i] === 0xFF && (u8[i + 1] & 0xE0) === 0xE0) {
          const mpegVer = (u8[i + 1] >> 3) & 0x03; // not 01 (reserved)
          const layer   = (u8[i + 1] >> 1) & 0x03; // not 00 (reserved)
          const bitrate = (u8[i + 2] >> 4) & 0x0F; // not 1111 (0x0F)
          const srate   = (u8[i + 2] >> 2) & 0x03; // not 11 (0x03)
          if (mpegVer !== 1 && layer !== 0 && bitrate !== 15 && srate !== 3) {
            if (i > 0) {
              attempts++;
              const sliced = arrayBuffer.slice(i);
              try {
                const buf = await _decodeWithContext(this.ctx, sliced);
                console.log(`[AudioEngine] Successfully decoded MP3 from MPEG frame sync offset +${i}`);
                return buf;
              } catch (_) {
                if (attempts >= 5) {
                   console.warn('[AudioEngine] Tier 3: Too many false positive sync words, aborting scan.');
                   break;
                }
              }
            }
          }
        }
      }
    } catch (e) {
      console.warn('[AudioEngine] Frame sync scan error:', e);
    }

    // Tier 4: Fallback with a fresh isolated AudioContext instance (bypasses device hardware sample rate mismatch)
    let altCtx = null;
    try {
      altCtx = new (window.AudioContext || window.webkitAudioContext)();
      let buf = await _decodeWithContext(altCtx, arrayBuffer.slice(0));
      if (buf) {
        console.log('[AudioEngine] Decoded audio via isolated AudioContext fallback (Promise)');
        return buf;
      }
    } catch (t4Err) {
      console.warn('[AudioEngine] Tier 4 isolated AudioContext fallback failed:', t4Err);
    } finally {
      if (altCtx && typeof altCtx.close === 'function') {
        try { altCtx.close(); } catch (_) {}
      }
    }

    // Tier 5: Pure WASM mpg123-decoder (Ultimate MP3 Fallback)
    if (window['mpg123-decoder'] && window['mpg123-decoder'].MPEGDecoder) {
      try {
        const decoder = new window['mpg123-decoder'].MPEGDecoder();
        await decoder.ready;
        const u8 = new Uint8Array(arrayBuffer.slice(0));
        const { channelData, samplesDecoded, sampleRate } = decoder.decode(u8);
        
        if (samplesDecoded > 0 && channelData && channelData.length > 0) {
          const numChannels = channelData.length;
          const audioBuf = this.ctx.createBuffer(numChannels, samplesDecoded, sampleRate);
          for (let c = 0; c < numChannels; c++) {
            if (audioBuf.copyToChannel) {
              audioBuf.copyToChannel(channelData[c], c, 0);
            } else {
              audioBuf.getChannelData(c).set(channelData[c]);
            }
          }
          console.log('[AudioEngine] Successfully decoded MP3 using WASM mpg123-decoder!');
          decoder.free();
          return audioBuf;
        }
        decoder.free();
      } catch (t5Err) {
        console.warn('[AudioEngine] Tier 5 WASM decoder failed:', t5Err);
      }
    }

    throw new Error('Unable to decode audio data. The file may be corrupted or in an unsupported format. Supported: WAV, MP3, OGG, FLAC, AIFF, M4A.');
  }
}

window.AudioEngine = AudioEngine;
if (!window.audioEngine) {
  window.audioEngine = new AudioEngine();
}
