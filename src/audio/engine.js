/**
 * BeYou Studio — Web Audio Engine & Precision Sequencer Clock
 * Clean low-latency synthesis, real per-track buses + AnalyserNode metering,
 * convolution reverb & tempo ping-pong delay sends, and lookahead step scheduling.
 */

import {
  buildAcousticReverbIR,
  getSatCurve,
  triggerRealisticDrum,
  triggerRealisticSynth,
} from './instruments.js';
import {
  REVERB_PRESETS,
  DELAY_PRESETS,
  COMP_PRESETS,
  WARMTH_PRESETS,
  CHORUS_PRESETS,
  FILTER_PRESETS,
  EQ_PRESETS,
  MASTER_CHAIN_PRESETS,
} from './fx-presets.js';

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
    this.masterCompressor.threshold.value = this.store?.fx?.compThreshold ?? -10;
    this.masterCompressor.knee.value = 12;
    this.masterCompressor.ratio.value = this.store?.fx?.compRatio ?? 3.5;
    this.masterCompressor.attack.value = this.store?.fx?.compAttack ?? 0.006;
    this.masterCompressor.release.value = this.store?.fx?.compRelease ?? 0.14;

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

    // Master Filter (tone/FX sweep) + Stereo Chorus bus
    this.masterFilter = this.ctx.createBiquadFilter();
    this.masterFilter.type = this.store?.fx?.filterType || 'lowpass';
    this.masterFilter.frequency.value = this.store?.fx?.filterFreq ?? 20000;
    this.masterFilter.Q.value = this.store?.fx?.filterQ ?? 0.7;

    this.chorusDelayL = typeof this.ctx.createDelay === 'function' ? this.ctx.createDelay(0.05) : null;
    this.chorusDelayR = typeof this.ctx.createDelay === 'function' ? this.ctx.createDelay(0.05) : null;
    this.chorusWet = this.ctx.createGain();
    this.chorusWet.gain.value = (this.store?.fx?.chorusMix ?? 0.24) * 0.55;
    this.chorusLfo = typeof this.ctx.createOscillator === 'function' ? this.ctx.createOscillator() : null;
    this.chorusDepthL = this.ctx.createGain();
    this.chorusDepthR = this.ctx.createGain();
    const cDepth = this.store?.fx?.chorusDepth ?? 0.0022;
    this.chorusDepthL.gain.value = cDepth;
    this.chorusDepthR.gain.value = -cDepth;
    if (this.chorusDelayL && this.chorusDelayR && this.chorusLfo) {
      this.chorusDelayL.delayTime.value = 0.012;
      this.chorusDelayR.delayTime.value = 0.018;
      this.chorusLfo.type = 'sine';
      this.chorusLfo.frequency.value = this.store?.fx?.chorusRate ?? 0.9;
      this.chorusLfo.connect(this.chorusDepthL);
      this.chorusLfo.connect(this.chorusDepthR);
      this.chorusDepthL.connect(this.chorusDelayL.delayTime);
      this.chorusDepthR.connect(this.chorusDelayR.delayTime);
      this.chorusLfo.start();
    }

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
    this.warmthOutput.connect(this.masterFilter);
    this.masterFilter.connect(this.masterLimiter);
    if (this.chorusDelayL && this.chorusDelayR && typeof this.ctx.createChannelMerger === 'function') {
      const cMerger = this.ctx.createChannelMerger(2);
      this.masterFilter.connect(this.chorusDelayL);
      this.masterFilter.connect(this.chorusDelayR);
      this.chorusDelayL.connect(cMerger, 0, 0);
      this.chorusDelayR.connect(cMerger, 0, 1);
      cMerger.connect(this.chorusWet);
      this.chorusWet.connect(this.masterLimiter);
    }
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
      this.reverbConv = this.ctx.createConvolver();
      this.reverbConv.buffer = buildAcousticReverbIR(this.ctx, this.store?.fx?.reverbDecay || 1.9);
      this.reverbDamp = this.ctx.createBiquadFilter();
      this.reverbDamp.type = 'lowpass';
      this.reverbDamp.frequency.value = this.store?.fx?.reverbDamp ?? 5200;
      this.reverbRet = this.ctx.createGain();
      this.reverbRet.gain.value = this.store?.fx?.reverbMix ?? 0.62;
      this.reverbSendBus.connect(this.reverbConv);
      this.reverbConv.connect(this.reverbDamp);
      this.reverbDamp.connect(this.reverbRet);
      this.reverbRet.connect(this.masterCompressor);
    }

    if (!this.delaySendBus && typeof this.ctx.createDelay === 'function' && typeof this.ctx.createChannelMerger === 'function') {
      this.delaySendBus = this.ctx.createGain();
      this.delayL = this.ctx.createDelay(2.0);
      this.delayR = this.ctx.createDelay(2.0);
      this.delayFb = this.ctx.createGain();
      this.delayFb.gain.value = this.store?.fx?.delayFeedback ?? 0.34;
      this.delayFilt = this.ctx.createBiquadFilter();
      this.delayFilt.type = 'lowpass';
      this.delayFilt.frequency.value = this.store?.fx?.delayTone ?? 2800;
      const merger = this.ctx.createChannelMerger(2);
      this.delayRet = this.ctx.createGain();
      this.delayRet.gain.value = this.store?.fx?.delayMix ?? 0.55;
      this.delaySendBus.connect(this.delayL);
      this.delayL.connect(this.delayFilt);
      this.delayFilt.connect(this.delayR);
      this.delayR.connect(this.delayFb);
      this.delayFb.connect(this.delayL);
      this.delayL.connect(merger, 0, 0);
      this.delayR.connect(merger, 0, 1);
      merger.connect(this.delayRet);
      this.delayRet.connect(this.masterCompressor);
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
    const mL = this.store?.fx?.delayMultL ?? 0.75;
    const mR = this.store?.fx?.delayMultR ?? 1.0;
    this._setParam(this.delayL.delayTime, Math.min(1.8, beat * mL), t, 0.05);
    this._setParam(this.delayR.delayTime, Math.min(1.8, beat * mR), t, 0.05);
  }

  setReverbParams({ preset = null, decay, damp, mix } = {}) {
    const fx = this.store?.fx;
    if (preset && REVERB_PRESETS[preset]) {
      const p = REVERB_PRESETS[preset];
      decay = p.decay; damp = p.damp; mix = p.mix;
      if (fx) fx.reverbPreset = preset;
    }
    if (fx) {
      if (decay != null) fx.reverbDecay = decay;
      if (damp != null) fx.reverbDamp = damp;
      if (mix != null) fx.reverbMix = mix;
    }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (decay != null && this.reverbConv) {
      this.reverbConv.buffer = buildAcousticReverbIR(this.ctx, Math.max(0.25, Math.min(6.0, decay)));
    }
    if (damp != null && this.reverbDamp) this._setParam(this.reverbDamp.frequency, Math.max(400, Math.min(16000, damp)), t, 0.02);
    if (mix != null && this.reverbRet) this._setParam(this.reverbRet.gain, Math.max(0, Math.min(1.2, mix)), t, 0.02);
  }

  setDelayParams({ preset = null, multL, multR, feedback, tone, mix } = {}) {
    const fx = this.store?.fx;
    if (preset && DELAY_PRESETS[preset]) {
      const p = DELAY_PRESETS[preset];
      multL = p.multL; multR = p.multR; feedback = p.feedback; tone = p.tone; mix = p.mix;
      if (fx) fx.delayPreset = preset;
    }
    if (fx) {
      if (multL != null) fx.delayMultL = multL;
      if (multR != null) fx.delayMultR = multR;
      if (feedback != null) fx.delayFeedback = feedback;
      if (tone != null) fx.delayTone = tone;
      if (mix != null) fx.delayMix = mix;
    }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (multL != null || multR != null) this.setDelayTempo(this.store?.bpm || 140);
    if (feedback != null && this.delayFb) this._setParam(this.delayFb.gain, Math.max(0, Math.min(0.85, feedback)), t, 0.02);
    if (tone != null && this.delayFilt) this._setParam(this.delayFilt.frequency, Math.max(400, Math.min(12000, tone)), t, 0.02);
    if (mix != null && this.delayRet) this._setParam(this.delayRet.gain, Math.max(0, Math.min(1.0, mix)), t, 0.02);
  }

  setCompressorParams({ preset = null, threshold, ratio, attack, release, knee } = {}) {
    const fx = this.store?.fx;
    if (preset && COMP_PRESETS[preset]) {
      const p = COMP_PRESETS[preset];
      threshold = p.threshold; ratio = p.ratio; attack = p.attack; release = p.release; knee = p.knee;
      if (fx) fx.compPreset = preset;
    }
    if (fx) {
      if (threshold != null) fx.compThreshold = threshold;
      if (ratio != null) fx.compRatio = ratio;
      if (attack != null) fx.compAttack = attack;
      if (release != null) fx.compRelease = release;
    }
    if (!this.ctx || !this.masterCompressor) return;
    const t = this.ctx.currentTime || 0;
    if (threshold != null) this._setParam(this.masterCompressor.threshold, Math.max(-40, Math.min(0, threshold)), t, 0.02);
    if (ratio != null) this._setParam(this.masterCompressor.ratio, Math.max(1, Math.min(20, ratio)), t, 0.02);
    if (attack != null) this._setParam(this.masterCompressor.attack, Math.max(0.001, Math.min(0.25, attack)), t, 0.02);
    if (release != null) this._setParam(this.masterCompressor.release, Math.max(0.02, Math.min(1.0, release)), t, 0.02);
    if (knee != null) this._setParam(this.masterCompressor.knee, Math.max(0, Math.min(40, knee)), t, 0.02);
  }

  setChorusParams({ preset = null, rate, depth, mix } = {}) {
    const fx = this.store?.fx;
    if (preset && CHORUS_PRESETS[preset]) {
      const p = CHORUS_PRESETS[preset];
      rate = p.rate; depth = p.depth; mix = p.mix;
      if (fx) fx.chorusPreset = preset;
    }
    if (fx) {
      if (rate != null) fx.chorusRate = rate;
      if (depth != null) fx.chorusDepth = depth;
      if (mix != null) fx.chorusMix = mix;
    }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (rate != null && this.chorusLfo) this._setParam(this.chorusLfo.frequency, Math.max(0.1, Math.min(8, rate)), t, 0.02);
    if (depth != null && this.chorusDepthL && this.chorusDepthR) {
      const d = Math.max(0, Math.min(0.009, depth));
      this._setParam(this.chorusDepthL.gain, d, t, 0.02);
      this._setParam(this.chorusDepthR.gain, -d, t, 0.02);
    }
    if (mix != null && this.chorusWet) this._setParam(this.chorusWet.gain, Math.max(0, Math.min(0.85, mix)) * 0.55, t, 0.02);
  }

  setMasterFilter({ preset = null, type, freq, q } = {}) {
    const fx = this.store?.fx;
    if (preset && FILTER_PRESETS[preset]) {
      const p = FILTER_PRESETS[preset];
      type = p.type; freq = p.freq; q = p.q;
      if (fx) fx.filterPreset = preset;
    }
    if (fx) {
      if (type) fx.filterType = type;
      if (freq != null) fx.filterFreq = freq;
      if (q != null) fx.filterQ = q;
    }
    if (!this.ctx || !this.masterFilter) return;
    const t = this.ctx.currentTime || 0;
    if (type) this.masterFilter.type = type;
    if (freq != null) this._setParam(this.masterFilter.frequency, Math.max(40, Math.min(20000, freq)), t, 0.02);
    if (q != null) this._setParam(this.masterFilter.Q, Math.max(0.3, Math.min(10, q)), t, 0.02);
  }

  setWarmthPreset(presetKey) {
    const p = WARMTH_PRESETS[presetKey];
    if (!p) return;
    if (this.store?.fx) this.store.fx.warmthPreset = presetKey;
    if (this.store?.warmth) this.store.warmth.mode = p.mode;
    if (this.warmthShaper) {
      const driveMap = { soft: 12, warm: 20, crunch: 40 };
      this.warmthShaper.curve = this._makeSoftSatCurve(driveMap[p.mode] || 18);
    }
    this.setWarmth(p.amount);
  }

  setEQPreset(presetKey) {
    const p = EQ_PRESETS[presetKey];
    if (!p) return;
    if (this.store?.fx) this.store.fx.eqPreset = presetKey;
    p.gains.forEach((db, idx) => this.setEQBand(idx, db));
  }

  applyMasterChainPreset(presetKey) {
    const mc = MASTER_CHAIN_PRESETS[presetKey];
    if (!mc) return false;
    if (this.store?.fx) this.store.fx.masterPreset = presetKey;
    this.setReverbParams({ preset: mc.reverb });
    this.setDelayParams({ preset: mc.delay });
    this.setCompressorParams({ preset: mc.comp });
    this.setWarmthPreset(mc.warmth);
    this.setChorusParams({ preset: mc.chorus });
    this.setMasterFilter({ preset: mc.filter });
    this.setEQPreset(mc.eq);
    this.store?.emit('mixer-changed');
    return true;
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

  _getRouteDest(trackIdx, options = {}) {
    if (!this.ctx) return null;
    const tr = trackIdx !== null && trackIdx !== undefined ? this.ensureTrack(trackIdx) : null;
    const target = tr ? tr.input : this.masterCompressor;
    if (options.cutoff && options.cutoff < 17500) {
      const lpf = this.ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = Math.max(80, options.cutoff);
      lpf.connect(target);
      return lpf;
    }
    return target;
  }

  _routeNode(node, trackIdx, options = {}) {
    if (!this.ctx || !node) return;
    const dest = this._getRouteDest(trackIdx, options);
    if (dest) node.connect(dest);
  }

  // ── Instrument Synthesis (Realistic Physical-Modeling DSP) ───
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

    const dest = this._getRouteDest(trackIdx, opts);
    if (!dest) return;

    const isDrum = ch.type === 'drum' || /^(kick|rim|shaker|cowbell|conga|snare|clap|hihat|hi-hat|open|hat|tom)/.test(inst);
    if (isDrum && inst !== '808') {
      const isClosedHat = !inst.includes('open') && inst !== 'hi-hat o' && (inst.includes('hat') || inst === 'hihat');
      if (isClosedHat && this._activeOpenHihat && this._activeOpenHihat.endAt > t) {
        try {
          const g = this._activeOpenHihat.gainNode.gain;
          g.cancelScheduledValues(t);
          g.setValueAtTime(Math.max(0.0001, g.value || 0.2), t);
          g.exponentialRampToValueAtTime(0.0001, t + 0.012);
        } catch (_) {}
        this._activeOpenHihat = null;
      }
      return triggerRealisticDrum(this.ctx, dest, inst, t, vel, {
        freq: opts.midi ? midiToFreq(opts.midi) : undefined,
        onOpenHat: (handle) => { this._activeOpenHihat = handle; },
      });
    }

    if (inst === '808') {
      return this._play808(t, vel, opts.freq || midiToFreq(opts.midi || 36), opts.duration || 0.48, !!opts.slide, trackIdx, opts);
    }

    const defaultMidi = ['bass', 'acid', 'funk_bass', 'reese', 'upright'].some((k) => inst.includes(k)) ? 36 : 60;
    return triggerRealisticSynth(
      this.ctx,
      dest,
      t,
      vel,
      opts.freq || midiToFreq(opts.midi || defaultMidi),
      opts.duration || 0.38,
      inst || 'rhodes',
      opts
    );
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
    shaper.curve = getSatCurve(15);
    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(520 + vel * 380, t);
    lpf.frequency.exponentialRampToValueAtTime(300, t + 0.14);
    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(0.0001, t);
    gainNode.gain.linearRampToValueAtTime(Math.min(0.95, vel * 0.80), t + 0.005);
    gainNode.gain.exponentialRampToValueAtTime(0.0008, stopAt);

    osc.connect(shaper);
    shaper.connect(lpf);
    lpf.connect(gainNode);
    this._routeNode(gainNode, trackIdx, opts);
    this._active808 = { gainNode, endAt: stopAt };
    osc.start(t);
    osc.stop(stopAt + 0.03);

    // Subtle acoustic punch transient so 808 glides translate on small speakers
    const punch = this.ctx.createOscillator();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(targetF * 3.0, t);
    punch.frequency.exponentialRampToValueAtTime(targetF * 1.4, t + 0.018);
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(vel * 0.16, t);
    pg.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
    punch.connect(pg);
    this._routeNode(pg, trackIdx, opts);
    punch.start(t);
    punch.stop(t + 0.028);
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
