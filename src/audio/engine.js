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
  BITCRUSH_PRESETS,
  FLANGER_PRESETS,
  PHASER_PRESETS,
  TREMOLO_PRESETS,
  WIDTH_PRESETS,
  SUB_PRESETS,
  AIR_PRESETS,
  LIMITER_PRESETS,
  AUTOPAN_PRESETS,
  RINGMOD_PRESETS,
  AUTOWAH_PRESETS,
  DOUBLER_PRESETS,
  WOW_PRESETS,
  VINYL_PRESETS,
  DEESS_PRESETS,
  MIDEQ_PRESETS,
  RUMBLE_PRESETS,
  TILT_PRESETS,
  BASSMONO_PRESETS,
  TRANSIENT_PRESETS,
  CLIPPER2_PRESETS,
  TRIM_PRESETS,
  HAAS_PRESETS,
  EXCITER_PRESETS,
  HPSWEEP_PRESETS,
  NOTCH_PRESETS,
  TUBE_PRESETS,
  COMB_PRESETS,
  GLUE2_PRESETS,
  CONTOUR_PRESETS,
  ER_ROOM_PRESETS,
  PINGPONG_TAP_PRESETS,
  SHIMMER_AIR_PRESETS,
  PLATE_VERB_PRESETS,
  OPTO_PRESETS,
  BUSGLUE_PRESETS,
  MAXIMIZER_PRESETS,
  GATE_CHOP_PRESETS,
  ROTARY_PRESETS,
  ENSEMBLE_PRESETS,
  VIBRATO_PRESETS,
  STEPFILT_PRESETS,
  CASSETTE_PRESETS,
  TELEPHONE_PRESETS,
  LOFI_SUB_PRESETS,
  PRESENCE_PRESETS,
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
    this.masterLimiter.threshold.value = this.store?.fx?.limiterCeiling ?? -1.0;
    this.masterLimiter.knee.value = 0.0;
    this.masterLimiter.ratio.value = 20.0;
    this.masterLimiter.attack.value = 0.001;
    this.masterLimiter.release.value = this.store?.fx?.limiterRelease ?? 0.06;

    // 1. Sub-Bass Enhancer & Air Exciter
    this.subEnhancer = this.ctx.createBiquadFilter();
    this.subEnhancer.type = 'lowshelf';
    this.subEnhancer.frequency.value = this.store?.fx?.subFreq ?? 68;
    this.subEnhancer.gain.value = this.store?.fx?.subOn ? (this.store?.fx?.subGain ?? 0) : 0;

    this.airExciter = this.ctx.createBiquadFilter();
    this.airExciter.type = 'highshelf';
    this.airExciter.frequency.value = this.store?.fx?.airFreq ?? 9500;
    this.airExciter.gain.value = this.store?.fx?.airOn ? (this.store?.fx?.airGain ?? 0) : 0;

    // 2. Bitcrusher / Lo-Fi Quantizer (dry/wet WaveShaper)
    this.bitInput = this.ctx.createGain();
    this.bitDry = this.ctx.createGain();
    this.bitWet = this.ctx.createGain();
    this.bitShaper = typeof this.ctx.createWaveShaper === 'function' ? this.ctx.createWaveShaper() : null;
    this.bitOutput = this.ctx.createGain();
    if (this.bitShaper) {
      this.bitShaper.curve = this._makeBitcrushCurve(this.store?.fx?.bitDepth ?? 16);
    }
    const bitW = this.store?.fx?.bitOn ? (this.store?.fx?.bitMix ?? 0) : 0;
    this.bitDry.gain.value = 1 - bitW * 0.65;
    this.bitWet.gain.value = bitW;

    // 3. Master Filter (tone/FX sweep)
    this.masterFilter = this.ctx.createBiquadFilter();
    this.masterFilter.type = this.store?.fx?.filterType || 'lowpass';
    this.masterFilter.frequency.value = this.store?.fx?.filterOn === false ? 20000 : (this.store?.fx?.filterFreq ?? 20000);
    this.masterFilter.Q.value = this.store?.fx?.filterOn === false ? 0.7 : (this.store?.fx?.filterQ ?? 0.7);

    // 4. Studio Flanger (LFO comb delay + feedback)
    this.flangerIn = this.ctx.createGain();
    this.flangerOut = this.ctx.createGain();
    this.flangerDelay = typeof this.ctx.createDelay === 'function' ? this.ctx.createDelay(0.05) : null;
    this.flangerFb = this.ctx.createGain();
    this.flangerWet = this.ctx.createGain();
    this.flangerLfo = typeof this.ctx.createOscillator === 'function' ? this.ctx.createOscillator() : null;
    this.flangerDepth = this.ctx.createGain();
    this.flangerFb.gain.value = this.store?.fx?.flangerFeedback ?? 0.45;
    this.flangerWet.gain.value = this.store?.fx?.flangerOn ? (this.store?.fx?.flangerMix ?? 0) * 0.65 : 0;
    this.flangerDepth.gain.value = this.store?.fx?.flangerDepth ?? 0.002;
    this.flangerIn.connect(this.flangerOut);
    if (this.flangerDelay && this.flangerLfo) {
      this.flangerDelay.delayTime.value = 0.004;
      this.flangerLfo.frequency.value = this.store?.fx?.flangerRate ?? 0.45;
      this.flangerLfo.connect(this.flangerDepth);
      this.flangerDepth.connect(this.flangerDelay.delayTime);
      this.flangerIn.connect(this.flangerDelay);
      this.flangerDelay.connect(this.flangerFb);
      this.flangerFb.connect(this.flangerDelay);
      this.flangerDelay.connect(this.flangerWet);
      this.flangerWet.connect(this.flangerOut);
      this.flangerLfo.start();
    }

    // 5. Studio Phaser (4-stage cascaded allpass filters swept by LFO)
    this.phaserIn = this.ctx.createGain();
    this.phaserOut = this.ctx.createGain();
    this.phaserWet = this.ctx.createGain();
    this.phaserWet.gain.value = this.store?.fx?.phaserOn ? (this.store?.fx?.phaserMix ?? 0) * 0.72 : 0;
    this.phaserLfo = typeof this.ctx.createOscillator === 'function' ? this.ctx.createOscillator() : null;
    this.phaserDepth = this.ctx.createGain();
    this.phaserDepth.gain.value = this.store?.fx?.phaserDepth ?? 850;
    this.phaserIn.connect(this.phaserOut);
    this.phaserStages = [];
    if (this.phaserLfo) {
      this.phaserLfo.frequency.value = this.store?.fx?.phaserRate ?? 0.65;
      this.phaserLfo.connect(this.phaserDepth);
      let pLast = this.phaserIn;
      [340, 720, 1480, 2900].forEach((baseF) => {
        const ap = this.ctx.createBiquadFilter();
        ap.type = 'allpass';
        ap.frequency.value = baseF;
        ap.Q.value = 1.6;
        this.phaserDepth.connect(ap.frequency);
        pLast.connect(ap);
        pLast = ap;
        this.phaserStages.push(ap);
      });
      pLast.connect(this.phaserWet);
      this.phaserWet.connect(this.phaserOut);
      this.phaserLfo.start();
    }

    // 6. Stereo Chorus bus
    this.chorusDelayL = typeof this.ctx.createDelay === 'function' ? this.ctx.createDelay(0.05) : null;
    this.chorusDelayR = typeof this.ctx.createDelay === 'function' ? this.ctx.createDelay(0.05) : null;
    this.chorusWet = this.ctx.createGain();
    this.chorusWet.gain.value = this.store?.fx?.chorusOn !== false ? (this.store?.fx?.chorusMix ?? 0.24) * 0.55 : 0;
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

    // 7. Studio Tremolo / Auto-Chop
    this.tremGain = this.ctx.createGain();
    this.tremGain.gain.value = 1;
    this.tremLfo = typeof this.ctx.createOscillator === 'function' ? this.ctx.createOscillator() : null;
    this.tremDepth = this.ctx.createGain();
    this.tremDepth.gain.value = this.store?.fx?.tremOn ? (this.store?.fx?.tremDepth ?? 0) * 0.45 : 0;
    if (this.tremLfo) {
      this.tremLfo.frequency.value = this.store?.fx?.tremRate ?? 4.0;
      this.tremLfo.connect(this.tremDepth);
      this.tremDepth.connect(this.tremGain.gain);
      this.tremLfo.start();
    }

    // 8. Mid/Side Stereo Widener
    this.widenerIn = this.ctx.createGain();
    this.widenerOut = this.ctx.createGain();
    this.midGain = this.ctx.createGain();
    this.sideGain = this.ctx.createGain();
    this.midGain.gain.value = 1;
    this.sideGain.gain.value = this.store?.fx?.widthOn !== false ? (this.store?.fx?.widthAmount ?? 1.0) : 1.0;

    // 9. DC & Rumble High-Pass
    this.rumbleHP = this.ctx.createBiquadFilter();
    this.rumbleHP.type = 'highpass';
    this.rumbleHP.frequency.value = this.store?.fx?.rumbleOn ? (this.store?.fx?.rumbleFreq ?? 28) : 12;
    this.rumbleHP.Q.value = 0.707;

    // 10. Mid-Range Presence EQ
    this.midEQ = this.ctx.createBiquadFilter();
    this.midEQ.type = 'peaking';
    this.midEQ.frequency.value = this.store?.fx?.mideqFreq ?? 1400;
    this.midEQ.Q.value = 1.1;
    this.midEQ.gain.value = this.store?.fx?.mideqOn ? (this.store?.fx?.mideqGain ?? 0) : 0;

    // 11. De-Esser (HF Sibilance Tamer)
    this.deEss = this.ctx.createBiquadFilter();
    this.deEss.type = 'peaking';
    this.deEss.frequency.value = this.store?.fx?.deessFreq ?? 6800;
    this.deEss.Q.value = 2.0;
    this.deEss.gain.value = this.store?.fx?.deessOn ? (this.store?.fx?.deessCut ?? 0) : 0;

    // 12. Tilt Tone EQ (LowShelf + inverted HighShelf)
    this.tiltLow = this.ctx.createBiquadFilter();
    this.tiltLow.type = 'lowshelf';
    this.tiltLow.frequency.value = 650;
    this.tiltHigh = this.ctx.createBiquadFilter();
    this.tiltHigh.type = 'highshelf';
    this.tiltHigh.frequency.value = 650;
    const tAmt = this.store?.fx?.tiltOn ? (this.store?.fx?.tiltAmount ?? 0) : 0;
    this.tiltLow.gain.value = -tAmt;
    this.tiltHigh.gain.value = tAmt;

    // 13. Transient Punch Shaper (Body 110Hz + Snap 3.2kHz)
    this.transBody = this.ctx.createBiquadFilter();
    this.transBody.type = 'peaking';
    this.transBody.frequency.value = 110;
    this.transBody.Q.value = 1.2;
    this.transBody.gain.value = this.store?.fx?.transOn ? (this.store?.fx?.transBody ?? 0) : 0;
    this.transSnap = this.ctx.createBiquadFilter();
    this.transSnap.type = 'peaking';
    this.transSnap.frequency.value = 3200;
    this.transSnap.Q.value = 1.4;
    this.transSnap.gain.value = this.store?.fx?.transOn ? (this.store?.fx?.transSnap ?? 0) : 0;

    // 14. Multiband Soft Clipper (secondary parallel tube clipper)
    this.clip2In = this.ctx.createGain();
    this.clip2Dry = this.ctx.createGain();
    this.clip2Wet = this.ctx.createGain();
    this.clip2Shaper = typeof this.ctx.createWaveShaper === 'function' ? this.ctx.createWaveShaper() : null;
    this.clip2Out = this.ctx.createGain();
    if (this.clip2Shaper) this.clip2Shaper.curve = this._makeSoftSatCurve(10 + (this.store?.fx?.clip2Drive ?? 0) * 50);
    const c2m = this.store?.fx?.clip2On ? (this.store?.fx?.clip2Mix ?? 0) : 0;
    this.clip2Dry.gain.value = 1 - c2m * 0.65;
    this.clip2Wet.gain.value = c2m;

    // 15. Slapback Doubler (ultra-short stereo micro-delay)
    this.doublerIn = this.ctx.createGain();
    this.doublerOut = this.ctx.createGain();
    this.doublerDelay = typeof this.ctx.createDelay === 'function' ? this.ctx.createDelay(0.1) : null;
    this.doublerWet = this.ctx.createGain();
    this.doublerWet.gain.value = this.store?.fx?.doublerOn ? (this.store?.fx?.doublerMix ?? 0) * 0.65 : 0;
    this.doublerIn.connect(this.doublerOut);
    if (this.doublerDelay) {
      this.doublerDelay.delayTime.value = this.store?.fx?.doublerTime ?? 0.022;
      this.doublerIn.connect(this.doublerDelay);
      this.doublerDelay.connect(this.doublerWet);
      this.doublerWet.connect(this.doublerOut);
    }

    // 16. Tape Wow & Flutter (pitch-drift delay line)
    this.wowIn = this.ctx.createGain();
    this.wowOut = this.ctx.createGain();
    this.wowDry = this.ctx.createGain();
    this.wowWet = this.ctx.createGain();
    this.wowDelay = typeof this.ctx.createDelay === 'function' ? this.ctx.createDelay(0.05) : null;
    this.wowLfo = typeof this.ctx.createOscillator === 'function' ? this.ctx.createOscillator() : null;
    this.wowDepth = this.ctx.createGain();
    const wm = this.store?.fx?.wowOn ? (this.store?.fx?.wowMix ?? 0) : 0;
    this.wowDry.gain.value = 1 - wm * 0.7;
    this.wowWet.gain.value = wm;
    this.wowIn.connect(this.wowDry);
    this.wowDry.connect(this.wowOut);
    if (this.wowDelay && this.wowLfo) {
      this.wowDelay.delayTime.value = 0.008;
      this.wowLfo.frequency.value = this.store?.fx?.wowRate ?? 1.1;
      this.wowDepth.gain.value = this.store?.fx?.wowDepth ?? 0;
      this.wowLfo.connect(this.wowDepth);
      this.wowDepth.connect(this.wowDelay.delayTime);
      this.wowIn.connect(this.wowDelay);
      this.wowDelay.connect(this.wowWet);
      this.wowWet.connect(this.wowOut);
      this.wowLfo.start();
    }

    // 17. Resonant Auto-Wah (LFO bandpass filter)
    this.wahIn = this.ctx.createGain();
    this.wahOut = this.ctx.createGain();
    this.wahDry = this.ctx.createGain();
    this.wahWet = this.ctx.createGain();
    this.wahFilt = this.ctx.createBiquadFilter();
    this.wahFilt.type = 'bandpass';
    this.wahFilt.frequency.value = this.store?.fx?.wahFreq ?? 950;
    this.wahFilt.Q.value = 4.2;
    this.wahLfo = typeof this.ctx.createOscillator === 'function' ? this.ctx.createOscillator() : null;
    this.wahDepth = this.ctx.createGain();
    const wahM = this.store?.fx?.wahOn ? (this.store?.fx?.wahMix ?? 0) : 0;
    this.wahDry.gain.value = 1 - wahM * 0.55;
    this.wahWet.gain.value = wahM;
    this.wahIn.connect(this.wahDry); this.wahDry.connect(this.wahOut);
    this.wahIn.connect(this.wahFilt); this.wahFilt.connect(this.wahWet); this.wahWet.connect(this.wahOut);
    if (this.wahLfo) {
      this.wahLfo.frequency.value = this.store?.fx?.wahRate ?? 1.8;
      this.wahDepth.gain.value = this.store?.fx?.wahDepth ?? 0;
      this.wahLfo.connect(this.wahDepth);
      this.wahDepth.connect(this.wahFilt.frequency);
      this.wahLfo.start();
    }

    // 18. Ring Modulator (carrier AM blend)
    this.ringIn = this.ctx.createGain();
    this.ringOut = this.ctx.createGain();
    this.ringDry = this.ctx.createGain();
    this.ringWet = this.ctx.createGain();
    this.ringModNode = this.ctx.createGain();
    this.ringModNode.gain.value = 0;
    this.ringOsc = typeof this.ctx.createOscillator === 'function' ? this.ctx.createOscillator() : null;
    const rMix = this.store?.fx?.ringOn ? (this.store?.fx?.ringMix ?? 0) : 0;
    this.ringDry.gain.value = 1 - rMix * 0.6;
    this.ringWet.gain.value = rMix;
    this.ringIn.connect(this.ringDry); this.ringDry.connect(this.ringOut);
    this.ringIn.connect(this.ringModNode); this.ringModNode.connect(this.ringWet); this.ringWet.connect(this.ringOut);
    if (this.ringOsc) {
      this.ringOsc.type = 'sine';
      this.ringOsc.frequency.value = this.store?.fx?.ringFreq ?? 180;
      this.ringOsc.connect(this.ringModNode.gain);
      this.ringOsc.start();
    }

    // 19. Auto-Pan Stereo (LFO stereo panner)
    this.autoPanNode = typeof this.ctx.createStereoPanner === 'function' ? this.ctx.createStereoPanner() : null;
    this.autoPanLfo = typeof this.ctx.createOscillator === 'function' ? this.ctx.createOscillator() : null;
    this.autoPanDepth = this.ctx.createGain();
    this.autoPanDepth.gain.value = this.store?.fx?.autopanOn ? (this.store?.fx?.autopanDepth ?? 0) : 0;
    if (this.autoPanNode && this.autoPanLfo) {
      this.autoPanNode.pan.value = 0;
      this.autoPanLfo.frequency.value = this.store?.fx?.autopanRate ?? 1.5;
      this.autoPanLfo.connect(this.autoPanDepth);
      this.autoPanDepth.connect(this.autoPanNode.pan);
      this.autoPanLfo.start();
    }

    // 20. Bass Mono Maker (dual-band crossover collapsing sub < freq to mono)
    this.bmIn = this.ctx.createGain();
    this.bmOut = this.ctx.createGain();
    this.bmLP = this.ctx.createBiquadFilter();
    this.bmLP.type = 'lowpass';
    this.bmLP.frequency.value = this.store?.fx?.bassmonoFreq ?? 110;
    this.bmHP = this.ctx.createBiquadFilter();
    this.bmHP.type = 'highpass';
    this.bmHP.frequency.value = this.store?.fx?.bassmonoFreq ?? 110;
    this.bmBypass = this.ctx.createGain();
    this.bmActive = this.ctx.createGain();
    const bmOn = !!this.store?.fx?.bassmonoOn;
    this.bmBypass.gain.value = bmOn ? 0 : 1;
    this.bmActive.gain.value = bmOn ? 1 : 0;
    this.bmIn.connect(this.bmBypass); this.bmBypass.connect(this.bmOut);
    this.bmIn.connect(this.bmHP); this.bmHP.connect(this.bmActive);
    this.bmIn.connect(this.bmLP);
    if (typeof this.ctx.createChannelSplitter === 'function' && typeof this.ctx.createChannelMerger === 'function') {
      const bmSp = this.ctx.createChannelSplitter(2);
      const bmMg = this.ctx.createChannelMerger(2);
      const mSum = this.ctx.createGain(); mSum.gain.value = 0.5;
      this.bmLP.connect(bmSp);
      bmSp.connect(mSum, 0); bmSp.connect(mSum, 1);
      mSum.connect(bmMg, 0, 0); mSum.connect(bmMg, 0, 1);
      bmMg.connect(this.bmActive);
    } else {
      this.bmLP.connect(this.bmActive);
    }
    this.bmActive.connect(this.bmOut);

    // 21. Vinyl Lo-Fi Texture (looping micro-crackle & hiss, muted at 0 when off)
    this.vinylGain = this.ctx.createGain();
    this.vinylGain.gain.value = this.store?.fx?.vinylOn ? (this.store?.fx?.vinylLevel ?? 0) * 0.08 : 0;
    this.vinylFilt = this.ctx.createBiquadFilter();
    this.vinylFilt.type = 'lowpass';
    this.vinylFilt.frequency.value = this.store?.fx?.vinylTone ?? 3800;
    this._startVinylLoop();

    // 22. Output Trim & Polarity Invert
    this.trimGain = this.ctx.createGain();
    const tPol = this.store?.fx?.phaseFlip ? -1 : 1;
    this.trimGain.gain.value = Math.pow(10, (this.store?.fx?.trimDb ?? 0) / 20) * tPol;

    // 23. Stereo Haas Expander (R-channel micro-delay)
    this.haasIn = this.ctx.createGain();
    this.haasOut = this.ctx.createGain();
    this.haasDelayR = typeof this.ctx.createDelay === 'function' ? this.ctx.createDelay(0.05) : null;
    if (this.haasDelayR && typeof this.ctx.createChannelSplitter === 'function' && typeof this.ctx.createChannelMerger === 'function') {
      const hSp = this.ctx.createChannelSplitter(2);
      const hMg = this.ctx.createChannelMerger(2);
      this.haasDelayR.delayTime.value = this.store?.fx?.haasOn ? (this.store?.fx?.haasMs ?? 0.009) : 0.0005;
      this.haasIn.connect(hSp);
      hSp.connect(hMg, 0, 0);
      hSp.connect(this.haasDelayR, 1);
      this.haasDelayR.connect(hMg, 0, 1);
      hMg.connect(this.haasOut);
    } else {
      this.haasIn.connect(this.haasOut);
    }

    // 24. Harmonic Exciter (high-passed gentle saturation)
    this.exciterIn = this.ctx.createGain();
    this.exciterOut = this.ctx.createGain();
    this.exciterHP = this.ctx.createBiquadFilter(); this.exciterHP.type = 'highpass'; this.exciterHP.frequency.value = 2800;
    this.exciterShaper = typeof this.ctx.createWaveShaper === 'function' ? this.ctx.createWaveShaper() : null;
    this.exciterWet = this.ctx.createGain();
    this.exciterWet.gain.value = this.store?.fx?.exciterOn ? (this.store?.fx?.exciterMix ?? 0) * 0.45 : 0;
    if (this.exciterShaper) this.exciterShaper.curve = getSatCurve(8);
    this.exciterIn.connect(this.exciterOut);
    this.exciterIn.connect(this.exciterHP);
    if (this.exciterShaper) {
      this.exciterHP.connect(this.exciterShaper);
      this.exciterShaper.connect(this.exciterWet);
    } else {
      this.exciterHP.connect(this.exciterWet);
    }
    this.exciterWet.connect(this.exciterOut);

    // 25. Resonant High-Pass Sweep
    this.hpSweep = this.ctx.createBiquadFilter();
    this.hpSweep.type = 'highpass';
    this.hpSweep.frequency.value = this.store?.fx?.hpsweepOn ? (this.store?.fx?.hpsweepFreq ?? 20) : 12;
    this.hpSweep.Q.value = this.store?.fx?.hpsweepOn ? (this.store?.fx?.hpsweepQ ?? 0.7) : 0.7;

    // 26. Notch Hum / Resonance Killer
    this.notchFilt = this.ctx.createBiquadFilter();
    this.notchFilt.type = this.store?.fx?.notchOn ? 'notch' : 'allpass';
    this.notchFilt.frequency.value = this.store?.fx?.notchFreq ?? 60;
    this.notchFilt.Q.value = this.store?.fx?.notchQ ?? 10;

    // 27. Warm Tube Preamp (parallel asymmetric saturation)
    this.tubeIn = this.ctx.createGain();
    this.tubeDry = this.ctx.createGain();
    this.tubeWet = this.ctx.createGain();
    this.tubeOut = this.ctx.createGain();
    this.tubeShaper = typeof this.ctx.createWaveShaper === 'function' ? this.ctx.createWaveShaper() : null;
    if (this.tubeShaper) this.tubeShaper.curve = getSatCurve(10);
    const tubeM = this.store?.fx?.tubeOn ? (this.store?.fx?.tubeMix ?? 0) : 0;
    this.tubeDry.gain.value = 1 - tubeM * 0.6;
    this.tubeWet.gain.value = tubeM;
    this.tubeIn.connect(this.tubeDry); this.tubeDry.connect(this.tubeOut);
    if (this.tubeShaper) {
      this.tubeIn.connect(this.tubeShaper); this.tubeShaper.connect(this.tubeWet); this.tubeWet.connect(this.tubeOut);
    }

    // 28. Comb Resonator
    this.combIn = this.ctx.createGain();
    this.combOut = this.ctx.createGain();
    this.combDelay = typeof this.ctx.createDelay === 'function' ? this.ctx.createDelay(0.05) : null;
    this.combFb = this.ctx.createGain();
    this.combWet = this.ctx.createGain();
    this.combFb.gain.value = this.store?.fx?.combFeedback ?? 0;
    this.combWet.gain.value = this.store?.fx?.combOn ? (this.store?.fx?.combMix ?? 0) * 0.6 : 0;
    this.combIn.connect(this.combOut);
    if (this.combDelay) {
      this.combDelay.delayTime.value = this.store?.fx?.combMs ?? 0.008;
      this.combIn.connect(this.combDelay);
      this.combDelay.connect(this.combFb);
      this.combFb.connect(this.combDelay);
      this.combDelay.connect(this.combWet);
      this.combWet.connect(this.combOut);
    }

    // 29. Analog Sub Octave Glue (95Hz punch + 280Hz mud scoop)
    this.gluePunch = this.ctx.createBiquadFilter(); this.gluePunch.type = 'lowshelf'; this.gluePunch.frequency.value = 95;
    this.gluePunch.gain.value = this.store?.fx?.glue2On ? (this.store?.fx?.glue2Punch ?? 0) : 0;
    this.glueScoop = this.ctx.createBiquadFilter(); this.glueScoop.type = 'peaking'; this.glueScoop.frequency.value = 280; this.glueScoop.Q.value = 1.4;
    this.glueScoop.gain.value = this.store?.fx?.glue2On ? (this.store?.fx?.glue2Scoop ?? 0) : 0;

    // 30. Master Loudness Contour (Fletcher-Munson smile)
    this.contourLow = this.ctx.createBiquadFilter(); this.contourLow.type = 'lowshelf'; this.contourLow.frequency.value = 110;
    this.contourHigh = this.ctx.createBiquadFilter(); this.contourHigh.type = 'highshelf'; this.contourHigh.frequency.value = 7800;
    const cAmt = this.store?.fx?.contourOn ? (this.store?.fx?.contourAmt ?? 0) : 0;
    this.contourLow.gain.value = cAmt;
    this.contourHigh.gain.value = cAmt * 0.85;

    // 31. Early Reflections Room
    this.erIn = this.ctx.createGain(); this.erOut = this.ctx.createGain();
    this.erDelay = typeof this.ctx.createDelay === 'function' ? this.ctx.createDelay(0.08) : null;
    this.erWet = this.ctx.createGain(); this.erWet.gain.value = this.store?.fx?.erOn ? (this.store?.fx?.erMix ?? 0) * 0.65 : 0;
    this.erIn.connect(this.erOut);
    if (this.erDelay) { this.erDelay.delayTime.value = this.store?.fx?.erMs ?? 0.014; this.erIn.connect(this.erDelay); this.erDelay.connect(this.erWet); this.erWet.connect(this.erOut); }

    // 32. Stereo Ping-Pong Tap
    this.ppIn = this.ctx.createGain(); this.ppOut = this.ctx.createGain();
    this.ppDelay = typeof this.ctx.createDelay === 'function' ? this.ctx.createDelay(0.8) : null;
    this.ppFb = this.ctx.createGain(); this.ppFb.gain.value = this.store?.fx?.pptapFeedback ?? 0;
    this.ppWet = this.ctx.createGain(); this.ppWet.gain.value = this.store?.fx?.pptapOn ? (this.store?.fx?.pptapMix ?? 0) * 0.55 : 0;
    this.ppIn.connect(this.ppOut);
    if (this.ppDelay) { this.ppDelay.delayTime.value = this.store?.fx?.pptapMs ?? 0.18; this.ppIn.connect(this.ppDelay); this.ppDelay.connect(this.ppFb); this.ppFb.connect(this.ppDelay); this.ppDelay.connect(this.ppWet); this.ppWet.connect(this.ppOut); }

    // 33. Shimmer Air Diffuser
    this.shimIn = this.ctx.createGain(); this.shimOut = this.ctx.createGain();
    this.shimDelay = typeof this.ctx.createDelay === 'function' ? this.ctx.createDelay(0.08) : null;
    this.shimShelf = this.ctx.createBiquadFilter(); this.shimShelf.type = 'highshelf'; this.shimShelf.frequency.value = this.store?.fx?.shimFreq ?? 5200; this.shimShelf.gain.value = this.store?.fx?.shimOn ? (this.store?.fx?.shimGain ?? 0) : 0;
    this.shimWet = this.ctx.createGain(); this.shimWet.gain.value = this.store?.fx?.shimOn ? (this.store?.fx?.shimMix ?? 0) * 0.55 : 0;
    this.shimIn.connect(this.shimShelf); this.shimShelf.connect(this.shimOut);
    if (this.shimDelay) { this.shimDelay.delayTime.value = this.store?.fx?.shimMs ?? 0.019; this.shimShelf.connect(this.shimDelay); this.shimDelay.connect(this.shimWet); this.shimWet.connect(this.shimOut); }

    // 34. Studio Plate Tone Reverb
    this.pvIn = this.ctx.createGain(); this.pvOut = this.ctx.createGain();
    this.pvDelay = typeof this.ctx.createDelay === 'function' ? this.ctx.createDelay(0.08) : null;
    this.pvFb = this.ctx.createGain(); this.pvFb.gain.value = this.store?.fx?.pverbFeedback ?? 0;
    this.pvFilt = this.ctx.createBiquadFilter(); this.pvFilt.type = 'lowpass'; this.pvFilt.frequency.value = this.store?.fx?.pverbTone ?? 4800;
    this.pvWet = this.ctx.createGain(); this.pvWet.gain.value = this.store?.fx?.pverbOn ? (this.store?.fx?.pverbMix ?? 0) * 0.5 : 0;
    this.pvIn.connect(this.pvOut);
    if (this.pvDelay) { this.pvDelay.delayTime.value = this.store?.fx?.pverbMs ?? 0.029; this.pvIn.connect(this.pvDelay); this.pvDelay.connect(this.pvFilt); this.pvFilt.connect(this.pvFb); this.pvFb.connect(this.pvDelay); this.pvFilt.connect(this.pvWet); this.pvWet.connect(this.pvOut); }

    // 35. Optical Leveling Compressor
    this.optoComp = this.ctx.createDynamicsCompressor();
    this.optoComp.threshold.value = this.store?.fx?.optoOn ? (this.store?.fx?.optoThreshold ?? -14) : 0;
    this.optoComp.ratio.value = this.store?.fx?.optoOn ? (this.store?.fx?.optoRatio ?? 2.5) : 1;
    this.optoComp.attack.value = 0.025; this.optoComp.release.value = 0.28; this.optoComp.knee.value = 18;

    // 36. SSL-Style Bus Glue Compressor
    this.bglueComp = this.ctx.createDynamicsCompressor();
    this.bglueComp.threshold.value = this.store?.fx?.bglueOn ? (this.store?.fx?.bglueThreshold ?? -16) : 0;
    this.bglueComp.ratio.value = this.store?.fx?.bglueOn ? (this.store?.fx?.bglueRatio ?? 4.0) : 1;
    this.bglueComp.attack.value = this.store?.fx?.bglueAttack ?? 0.01; this.bglueComp.release.value = 0.1; this.bglueComp.knee.value = 8;

    // 37. Loudness Maximizer Gain Stage (kept strictly safe behind final masterLimiter safety cap? We wire before trimGain and cap boost!)
    this.maxGain = this.ctx.createGain();
    this.maxGain.gain.value = this.store?.fx?.maxOn ? Math.pow(10, (this.store?.fx?.maxDb ?? 0) / 20) : 1;

    // 38. Rhythmic Gate / Chopper
    this.gateGain = this.ctx.createGain(); this.gateGain.gain.value = 1;
    this.gateLfo = typeof this.ctx.createOscillator === 'function' ? this.ctx.createOscillator() : null;
    this.gateDepth = this.ctx.createGain(); this.gateDepth.gain.value = this.store?.fx?.gateOn ? (this.store?.fx?.gateDepth ?? 0) * 0.48 : 0;
    if (this.gateLfo) { this.gateLfo.type = 'square'; this.gateLfo.frequency.value = this.store?.fx?.gateRate ?? 4.0; this.gateLfo.connect(this.gateDepth); this.gateDepth.connect(this.gateGain.gain); this.gateLfo.start(); }

    // 39. Rotary Speaker (Leslie Horn Pan)
    this.rotPan = typeof this.ctx.createStereoPanner === 'function' ? this.ctx.createStereoPanner() : null;
    this.rotLfo = typeof this.ctx.createOscillator === 'function' ? this.ctx.createOscillator() : null;
    this.rotDepth = this.ctx.createGain(); this.rotDepth.gain.value = this.store?.fx?.rotOn ? (this.store?.fx?.rotDepth ?? 0) : 0;
    if (this.rotPan && this.rotLfo) { this.rotLfo.frequency.value = this.store?.fx?.rotRate ?? 1.0; this.rotLfo.connect(this.rotDepth); this.rotDepth.connect(this.rotPan.pan); this.rotLfo.start(); }

    // 40. String Ensemble Chorus
    this.ensIn = this.ctx.createGain(); this.ensOut = this.ctx.createGain();
    this.ensDelay = typeof this.ctx.createDelay === 'function' ? this.ctx.createDelay(0.05) : null;
    this.ensLfo = typeof this.ctx.createOscillator === 'function' ? this.ctx.createOscillator() : null;
    this.ensDepth = this.ctx.createGain(); this.ensDepth.gain.value = this.store?.fx?.ensDepth ?? 0.002;
    this.ensWet = this.ctx.createGain(); this.ensWet.gain.value = this.store?.fx?.ensOn ? (this.store?.fx?.ensMix ?? 0) * 0.6 : 0;
    this.ensIn.connect(this.ensOut);
    if (this.ensDelay && this.ensLfo) { this.ensDelay.delayTime.value = 0.015; this.ensLfo.frequency.value = this.store?.fx?.ensRate ?? 0.7; this.ensLfo.connect(this.ensDepth); this.ensDepth.connect(this.ensDelay.delayTime); this.ensIn.connect(this.ensDelay); this.ensDelay.connect(this.ensWet); this.ensWet.connect(this.ensOut); this.ensLfo.start(); }

    // 41. Tape Pitch Vibrato
    this.vibIn = this.ctx.createGain(); this.vibOut = this.ctx.createGain();
    this.vibDry = this.ctx.createGain(); this.vibWet = this.ctx.createGain();
    this.vibDelay = typeof this.ctx.createDelay === 'function' ? this.ctx.createDelay(0.05) : null;
    this.vibLfo = typeof this.ctx.createOscillator === 'function' ? this.ctx.createOscillator() : null;
    this.vibDepth = this.ctx.createGain(); this.vibDepth.gain.value = this.store?.fx?.vibDepth ?? 0;
    const vM = this.store?.fx?.vibOn ? (this.store?.fx?.vibMix ?? 0) : 0;
    this.vibDry.gain.value = 1 - vM * 0.65; this.vibWet.gain.value = vM;
    this.vibIn.connect(this.vibDry); this.vibDry.connect(this.vibOut);
    if (this.vibDelay && this.vibLfo) { this.vibDelay.delayTime.value = 0.007; this.vibLfo.frequency.value = this.store?.fx?.vibRate ?? 4.5; this.vibLfo.connect(this.vibDepth); this.vibDepth.connect(this.vibDelay.delayTime); this.vibIn.connect(this.vibDelay); this.vibDelay.connect(this.vibWet); this.vibWet.connect(this.vibOut); this.vibLfo.start(); }

    // 42. Rhythmic Step Filter
    this.sfilt = this.ctx.createBiquadFilter(); this.sfilt.type = 'lowpass'; this.sfilt.Q.value = 2.4;
    this.sfilt.frequency.value = this.store?.fx?.sfiltOn ? (this.store?.fx?.sfiltFreq ?? 2400) : 20000;
    this.sfiltLfo = typeof this.ctx.createOscillator === 'function' ? this.ctx.createOscillator() : null;
    this.sfiltDepth = this.ctx.createGain(); this.sfiltDepth.gain.value = this.store?.fx?.sfiltOn ? (this.store?.fx?.sfiltDepth ?? 0) : 0;
    if (this.sfiltLfo) { this.sfiltLfo.frequency.value = this.store?.fx?.sfiltRate ?? 1.5; this.sfiltLfo.connect(this.sfiltDepth); this.sfiltDepth.connect(this.sfilt.frequency); this.sfiltLfo.start(); }

    // 43. Cassette Warm Color
    this.cassLP = this.ctx.createBiquadFilter(); this.cassLP.type = 'lowpass';
    this.cassLP.frequency.value = this.store?.fx?.cassOn ? (this.store?.fx?.cassCutoff ?? 7800) : 20000;
    this.cassBump = this.ctx.createBiquadFilter(); this.cassBump.type = 'peaking'; this.cassBump.frequency.value = 140; this.cassBump.Q.value = 1.2;
    this.cassBump.gain.value = this.store?.fx?.cassOn ? (this.store?.fx?.cassBump ?? 0) : 0;

    // 44. Telephone / Radio Bandpass
    this.teleIn = this.ctx.createGain(); this.teleOut = this.ctx.createGain();
    this.teleDry = this.ctx.createGain(); this.teleWet = this.ctx.createGain();
    this.teleBP = this.ctx.createBiquadFilter(); this.teleBP.type = 'bandpass';
    this.teleBP.frequency.value = this.store?.fx?.teleFreq ?? 1400; this.teleBP.Q.value = this.store?.fx?.teleQ ?? 1.6;
    const tlm = this.store?.fx?.teleOn ? (this.store?.fx?.teleMix ?? 0) : 0;
    this.teleDry.gain.value = 1 - tlm * 0.85; this.teleWet.gain.value = tlm;
    this.teleIn.connect(this.teleDry); this.teleDry.connect(this.teleOut);
    this.teleIn.connect(this.teleBP); this.teleBP.connect(this.teleWet); this.teleWet.connect(this.teleOut);

    // 45. Lo-Fi Sub Weight
    this.lsubFilt = this.ctx.createBiquadFilter(); this.lsubFilt.type = 'lowshelf';
    this.lsubFilt.frequency.value = this.store?.fx?.lsubFreq ?? 82;
    this.lsubFilt.gain.value = this.store?.fx?.lsubOn ? (this.store?.fx?.lsubGain ?? 0) : 0;

    // 46. Upper-Mid Presence Boost
    this.presFilt = this.ctx.createBiquadFilter(); this.presFilt.type = 'peaking'; this.presFilt.Q.value = 1.2;
    this.presFilt.frequency.value = this.store?.fx?.presFreq ?? 3600;
    this.presFilt.gain.value = this.store?.fx?.presOn ? (this.store?.fx?.presGain ?? 0) : 0;

    // Safety final clamp limiter after maximizer/FX
    this.postFxGuard = this.ctx.createDynamicsCompressor();
    this.postFxGuard.threshold.value = -0.6; this.postFxGuard.knee.value = 0; this.postFxGuard.ratio.value = 20; this.postFxGuard.attack.value = 0.001; this.postFxGuard.release.value = 0.05;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = (this.store?.masterVolume ?? 0.88) * 0.9;

    this.analyser = typeof this.ctx.createAnalyser === 'function' ? this.ctx.createAnalyser() : null;
    if (this.analyser) {
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.72;
    }

    // Connect master chain
    let last = this.masterCompressor;
    this.eqNodes.forEach((n) => { last.connect(n); last = n; });
    last.connect(this.subEnhancer);
    this.subEnhancer.connect(this.airExciter);
    this.airExciter.connect(this.warmthInput);
    this.warmthInput.connect(this.warmthDry);
    this.warmthDry.connect(this.warmthOutput);
    if (this.warmthShaper) {
      this.warmthInput.connect(this.warmthShaper);
      this.warmthShaper.connect(this.warmthWet);
      this.warmthWet.connect(this.warmthOutput);
    }
    this.warmthOutput.connect(this.bitInput);
    this.bitInput.connect(this.bitDry);
    this.bitDry.connect(this.bitOutput);
    if (this.bitShaper) {
      this.bitInput.connect(this.bitShaper);
      this.bitShaper.connect(this.bitWet);
      this.bitWet.connect(this.bitOutput);
    }
    this.bitOutput.connect(this.masterFilter);
    this.masterFilter.connect(this.flangerIn);
    this.flangerOut.connect(this.phaserIn);
    this.phaserOut.connect(this.tremGain);
    if (this.chorusDelayL && this.chorusDelayR && typeof this.ctx.createChannelMerger === 'function') {
      const cMerger = this.ctx.createChannelMerger(2);
      this.phaserOut.connect(this.chorusDelayL);
      this.phaserOut.connect(this.chorusDelayR);
      this.chorusDelayL.connect(cMerger, 0, 0);
      this.chorusDelayR.connect(cMerger, 0, 1);
      cMerger.connect(this.chorusWet);
      this.chorusWet.connect(this.tremGain);
    }
    this.tremGain.connect(this.widenerIn);
    if (typeof this.ctx.createChannelSplitter === 'function' && typeof this.ctx.createChannelMerger === 'function') {
      const sp = this.ctx.createChannelSplitter(2);
      const mg = this.ctx.createChannelMerger(2);
      const lToM = this.ctx.createGain(); lToM.gain.value = 0.5;
      const rToM = this.ctx.createGain(); rToM.gain.value = 0.5;
      const lToS = this.ctx.createGain(); lToS.gain.value = 0.5;
      const rToS = this.ctx.createGain(); rToS.gain.value = -0.5;
      const sInv = this.ctx.createGain(); sInv.gain.value = -1;
      this.widenerIn.connect(sp);
      sp.connect(lToM, 0); sp.connect(rToM, 1);
      lToM.connect(this.midGain); rToM.connect(this.midGain);
      sp.connect(lToS, 0); sp.connect(rToS, 1);
      lToS.connect(this.sideGain); rToS.connect(this.sideGain);
      this.midGain.connect(mg, 0, 0); this.midGain.connect(mg, 0, 1);
      this.sideGain.connect(mg, 0, 0);
      this.sideGain.connect(sInv); sInv.connect(mg, 0, 1);
      mg.connect(this.widenerOut);
    } else {
      this.widenerIn.connect(this.widenerOut);
    }
    this.widenerOut.connect(this.rumbleHP);
    this.rumbleHP.connect(this.midEQ);
    this.midEQ.connect(this.deEss);
    this.deEss.connect(this.tiltLow);
    this.tiltLow.connect(this.tiltHigh);
    this.tiltHigh.connect(this.transBody);
    this.transBody.connect(this.transSnap);
    this.transSnap.connect(this.clip2In);
    this.clip2In.connect(this.clip2Dry); this.clip2Dry.connect(this.clip2Out);
    if (this.clip2Shaper) {
      this.clip2In.connect(this.clip2Shaper);
      this.clip2Shaper.connect(this.clip2Wet);
      this.clip2Wet.connect(this.clip2Out);
    }
    this.clip2Out.connect(this.doublerIn);
    this.doublerOut.connect(this.wowIn);
    this.wowOut.connect(this.wahIn);
    this.wahOut.connect(this.ringIn);
    this.ringOut.connect(this.bmIn);
    if (this.autoPanNode) {
      this.bmOut.connect(this.autoPanNode);
      this.autoPanNode.connect(this.masterLimiter);
    } else {
      this.bmOut.connect(this.masterLimiter);
    }
    if (this.vinylSrc) {
      this.vinylFilt.connect(this.vinylGain);
      this.vinylGain.connect(this.masterLimiter);
    }
    this.masterLimiter.connect(this.haasIn);
    this.haasOut.connect(this.exciterIn);
    this.exciterOut.connect(this.hpSweep);
    this.hpSweep.connect(this.notchFilt);
    this.notchFilt.connect(this.tubeIn);
    this.tubeOut.connect(this.combIn);
    this.combOut.connect(this.gluePunch);
    this.gluePunch.connect(this.glueScoop);
    this.glueScoop.connect(this.contourLow);
    this.contourLow.connect(this.contourHigh);
    this.contourHigh.connect(this.erIn);
    this.erOut.connect(this.ppIn);
    this.ppOut.connect(this.shimIn);
    this.shimOut.connect(this.pvIn);
    this.pvOut.connect(this.optoComp);
    this.optoComp.connect(this.bglueComp);
    this.bglueComp.connect(this.maxGain);
    this.maxGain.connect(this.gateGain);
    if (this.rotPan) { this.gateGain.connect(this.rotPan); this.rotPan.connect(this.ensIn); }
    else { this.gateGain.connect(this.ensIn); }
    this.ensOut.connect(this.vibIn);
    this.vibOut.connect(this.sfilt);
    this.sfilt.connect(this.cassLP);
    this.cassLP.connect(this.cassBump);
    this.cassBump.connect(this.teleIn);
    this.teleOut.connect(this.lsubFilt);
    this.lsubFilt.connect(this.presFilt);
    this.presFilt.connect(this.postFxGuard);
    this.postFxGuard.connect(this.trimGain);
    this.trimGain.connect(this.masterGain);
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

  _startVinylLoop() {
    if (!this.ctx || typeof this.ctx.createBufferSource !== 'function') return;
    const sr = this.ctx.sampleRate || 44100;
    const len = sr * 2;
    const buf = this.ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      lp = lp * 0.92 + (Math.random() * 2 - 1) * 0.08;
      const pop = Math.random() < 0.00055 ? (Math.random() * 2 - 1) * 0.9 : 0;
      d[i] = lp * 0.35 + pop;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.vinylFilt);
    src.start();
    this.vinylSrc = src;
  }

  _makeBitcrushCurve(bits = 16) {
    const n = 512;
    const curve = new Float32Array(n);
    const levels = Math.pow(2, Math.max(2, Math.min(16, bits)) - 1);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = Math.round(x * levels) / levels;
    }
    return curve;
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

  setBitcrushParams({ preset = null, bits, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && BITCRUSH_PRESETS[preset]) {
      const p = BITCRUSH_PRESETS[preset];
      bits = p.bits; mix = p.mix; on = preset !== 'off';
      if (fx) fx.bitPreset = preset;
    }
    if (fx) {
      if (on != null) fx.bitOn = !!on;
      if (bits != null) fx.bitDepth = bits;
      if (mix != null) fx.bitMix = mix;
    }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (bits != null && this.bitShaper) this.bitShaper.curve = this._makeBitcrushCurve(bits);
    const effMix = fx?.bitOn ? Math.max(0, Math.min(1, fx?.bitMix ?? 0)) : 0;
    if (this.bitDry) this._setParam(this.bitDry.gain, 1 - effMix * 0.65, t, 0.02);
    if (this.bitWet) this._setParam(this.bitWet.gain, effMix, t, 0.02);
  }

  setFlangerParams({ preset = null, rate, depth, feedback, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && FLANGER_PRESETS[preset]) {
      const p = FLANGER_PRESETS[preset];
      rate = p.rate; depth = p.depth; feedback = p.feedback; mix = p.mix; on = preset !== 'off';
      if (fx) fx.flangerPreset = preset;
    }
    if (fx) {
      if (on != null) fx.flangerOn = !!on;
      if (rate != null) fx.flangerRate = rate;
      if (depth != null) fx.flangerDepth = depth;
      if (feedback != null) fx.flangerFeedback = feedback;
      if (mix != null) fx.flangerMix = mix;
    }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (rate != null && this.flangerLfo) this._setParam(this.flangerLfo.frequency, Math.max(0.05, Math.min(6, rate)), t, 0.02);
    if (depth != null && this.flangerDepth) this._setParam(this.flangerDepth.gain, Math.max(0, Math.min(0.008, depth)), t, 0.02);
    if (feedback != null && this.flangerFb) this._setParam(this.flangerFb.gain, Math.max(0, Math.min(0.85, feedback)), t, 0.02);
    if (this.flangerWet) this._setParam(this.flangerWet.gain, fx?.flangerOn ? (fx?.flangerMix ?? 0) * 0.65 : 0, t, 0.02);
  }

  setPhaserParams({ preset = null, rate, depth, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && PHASER_PRESETS[preset]) {
      const p = PHASER_PRESETS[preset];
      rate = p.rate; depth = p.depth; mix = p.mix; on = preset !== 'off';
      if (fx) fx.phaserPreset = preset;
    }
    if (fx) {
      if (on != null) fx.phaserOn = !!on;
      if (rate != null) fx.phaserRate = rate;
      if (depth != null) fx.phaserDepth = depth;
      if (mix != null) fx.phaserMix = mix;
    }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (rate != null && this.phaserLfo) this._setParam(this.phaserLfo.frequency, Math.max(0.05, Math.min(8, rate)), t, 0.02);
    if (depth != null && this.phaserDepth) this._setParam(this.phaserDepth.gain, Math.max(0, Math.min(2000, depth)), t, 0.02);
    if (this.phaserWet) this._setParam(this.phaserWet.gain, fx?.phaserOn ? (fx?.phaserMix ?? 0) * 0.72 : 0, t, 0.02);
  }

  setTremoloParams({ preset = null, rate, depth, on } = {}) {
    const fx = this.store?.fx;
    if (preset && TREMOLO_PRESETS[preset]) {
      const p = TREMOLO_PRESETS[preset];
      rate = p.rate; depth = p.depth; on = preset !== 'off';
      if (fx) fx.tremPreset = preset;
    }
    if (fx) {
      if (on != null) fx.tremOn = !!on;
      if (rate != null) fx.tremRate = rate;
      if (depth != null) fx.tremDepth = depth;
    }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (rate != null && this.tremLfo) this._setParam(this.tremLfo.frequency, Math.max(0.1, Math.min(16, rate)), t, 0.02);
    if (this.tremDepth) this._setParam(this.tremDepth.gain, fx?.tremOn ? Math.max(0, Math.min(1, fx?.tremDepth ?? 0)) * 0.45 : 0, t, 0.02);
  }

  setWidthParams({ preset = null, width, on } = {}) {
    const fx = this.store?.fx;
    if (preset && WIDTH_PRESETS[preset]) {
      width = WIDTH_PRESETS[preset].width; on = true;
      if (fx) fx.widthPreset = preset;
    }
    if (fx) {
      if (on != null) fx.widthOn = !!on;
      if (width != null) fx.widthAmount = width;
    }
    if (!this.ctx || !this.sideGain) return;
    const t = this.ctx.currentTime || 0;
    this._setParam(this.sideGain.gain, fx?.widthOn !== false ? Math.max(0, Math.min(2.0, fx?.widthAmount ?? 1.0)) : 1.0, t, 0.02);
  }

  setSubParams({ preset = null, freq, gain, on } = {}) {
    const fx = this.store?.fx;
    if (preset && SUB_PRESETS[preset]) {
      const p = SUB_PRESETS[preset];
      freq = p.freq; gain = p.gain; on = preset !== 'off';
      if (fx) fx.subPreset = preset;
    }
    if (fx) {
      if (on != null) fx.subOn = !!on;
      if (freq != null) fx.subFreq = freq;
      if (gain != null) fx.subGain = gain;
    }
    if (!this.ctx || !this.subEnhancer) return;
    const t = this.ctx.currentTime || 0;
    if (freq != null) this._setParam(this.subEnhancer.frequency, Math.max(35, Math.min(140, freq)), t, 0.02);
    this._setParam(this.subEnhancer.gain, fx?.subOn ? Math.max(0, Math.min(10, fx?.subGain ?? 0)) : 0, t, 0.02);
  }

  setAirParams({ preset = null, freq, gain, on } = {}) {
    const fx = this.store?.fx;
    if (preset && AIR_PRESETS[preset]) {
      const p = AIR_PRESETS[preset];
      freq = p.freq; gain = p.gain; on = preset !== 'off';
      if (fx) fx.airPreset = preset;
    }
    if (fx) {
      if (on != null) fx.airOn = !!on;
      if (freq != null) fx.airFreq = freq;
      if (gain != null) fx.airGain = gain;
    }
    if (!this.ctx || !this.airExciter) return;
    const t = this.ctx.currentTime || 0;
    if (freq != null) this._setParam(this.airExciter.frequency, Math.max(3500, Math.min(16000, freq)), t, 0.02);
    this._setParam(this.airExciter.gain, fx?.airOn ? Math.max(0, Math.min(10, fx?.airGain ?? 0)) : 0, t, 0.02);
  }

  setLimiterParams({ preset = null, ceiling, release, on } = {}) {
    const fx = this.store?.fx;
    if (preset && LIMITER_PRESETS[preset]) {
      const p = LIMITER_PRESETS[preset];
      ceiling = p.ceiling; release = p.release; on = true;
      if (fx) fx.limiterPreset = preset;
    }
    if (fx) {
      if (on != null) fx.limiterOn = !!on;
      if (ceiling != null) fx.limiterCeiling = ceiling;
      if (release != null) fx.limiterRelease = release;
    }
    if (!this.ctx || !this.masterLimiter) return;
    const t = this.ctx.currentTime || 0;
    if (fx?.limiterOn === false) {
      this._setParam(this.masterLimiter.threshold, 0, t, 0.02);
      this._setParam(this.masterLimiter.ratio, 1, t, 0.02);
    } else {
      this._setParam(this.masterLimiter.threshold, Math.max(-12, Math.min(0, fx?.limiterCeiling ?? -1.0)), t, 0.02);
      this._setParam(this.masterLimiter.ratio, 20.0, t, 0.02);
      this._setParam(this.masterLimiter.release, Math.max(0.015, Math.min(0.4, fx?.limiterRelease ?? 0.06)), t, 0.02);
    }
  }

  setAutoPanParams({ preset = null, rate, depth, on } = {}) {
    const fx = this.store?.fx;
    if (preset && AUTOPAN_PRESETS[preset]) {
      const p = AUTOPAN_PRESETS[preset]; rate = p.rate; depth = p.depth; on = preset !== 'off';
      if (fx) fx.autopanPreset = preset;
    }
    if (fx) { if (on != null) fx.autopanOn = !!on; if (rate != null) fx.autopanRate = rate; if (depth != null) fx.autopanDepth = depth; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (rate != null && this.autoPanLfo) this._setParam(this.autoPanLfo.frequency, Math.max(0.1, Math.min(14, rate)), t, 0.02);
    if (this.autoPanDepth) this._setParam(this.autoPanDepth.gain, fx?.autopanOn ? Math.max(0, Math.min(1, fx?.autopanDepth ?? 0)) : 0, t, 0.02);
  }

  setRingModParams({ preset = null, freq, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && RINGMOD_PRESETS[preset]) {
      const p = RINGMOD_PRESETS[preset]; freq = p.freq; mix = p.mix; on = preset !== 'off';
      if (fx) fx.ringPreset = preset;
    }
    if (fx) { if (on != null) fx.ringOn = !!on; if (freq != null) fx.ringFreq = freq; if (mix != null) fx.ringMix = mix; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (freq != null && this.ringOsc) this._setParam(this.ringOsc.frequency, Math.max(20, Math.min(1600, freq)), t, 0.02);
    const m = fx?.ringOn ? Math.max(0, Math.min(1, fx?.ringMix ?? 0)) : 0;
    if (this.ringDry) this._setParam(this.ringDry.gain, 1 - m * 0.6, t, 0.02);
    if (this.ringWet) this._setParam(this.ringWet.gain, m, t, 0.02);
  }

  setAutoWahParams({ preset = null, rate, freq, depth, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && AUTOWAH_PRESETS[preset]) {
      const p = AUTOWAH_PRESETS[preset]; rate = p.rate; freq = p.freq; depth = p.depth; mix = p.mix; on = preset !== 'off';
      if (fx) fx.wahPreset = preset;
    }
    if (fx) { if (on != null) fx.wahOn = !!on; if (rate != null) fx.wahRate = rate; if (freq != null) fx.wahFreq = freq; if (depth != null) fx.wahDepth = depth; if (mix != null) fx.wahMix = mix; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (rate != null && this.wahLfo) this._setParam(this.wahLfo.frequency, Math.max(0.1, Math.min(8, rate)), t, 0.02);
    if (freq != null && this.wahFilt) this._setParam(this.wahFilt.frequency, Math.max(200, Math.min(4000, freq)), t, 0.02);
    if (this.wahDepth) this._setParam(this.wahDepth.gain, fx?.wahOn ? Math.max(0, Math.min(2000, fx?.wahDepth ?? 0)) : 0, t, 0.02);
    const m = fx?.wahOn ? Math.max(0, Math.min(1, fx?.wahMix ?? 0)) : 0;
    if (this.wahDry) this._setParam(this.wahDry.gain, 1 - m * 0.55, t, 0.02);
    if (this.wahWet) this._setParam(this.wahWet.gain, m, t, 0.02);
  }

  setDoublerParams({ preset = null, time, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && DOUBLER_PRESETS[preset]) {
      const p = DOUBLER_PRESETS[preset]; time = p.time; mix = p.mix; on = preset !== 'off';
      if (fx) fx.doublerPreset = preset;
    }
    if (fx) { if (on != null) fx.doublerOn = !!on; if (time != null) fx.doublerTime = time; if (mix != null) fx.doublerMix = mix; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (time != null && this.doublerDelay) this._setParam(this.doublerDelay.delayTime, Math.max(0.008, Math.min(0.06, time)), t, 0.02);
    if (this.doublerWet) this._setParam(this.doublerWet.gain, fx?.doublerOn ? (fx?.doublerMix ?? 0) * 0.65 : 0, t, 0.02);
  }

  setWowParams({ preset = null, rate, depth, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && WOW_PRESETS[preset]) {
      const p = WOW_PRESETS[preset]; rate = p.rate; depth = p.depth; mix = p.mix; on = preset !== 'off';
      if (fx) fx.wowPreset = preset;
    }
    if (fx) { if (on != null) fx.wowOn = !!on; if (rate != null) fx.wowRate = rate; if (depth != null) fx.wowDepth = depth; if (mix != null) fx.wowMix = mix; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (rate != null && this.wowLfo) this._setParam(this.wowLfo.frequency, Math.max(0.1, Math.min(5, rate)), t, 0.02);
    if (this.wowDepth) this._setParam(this.wowDepth.gain, fx?.wowOn ? Math.max(0, Math.min(0.006, fx?.wowDepth ?? 0)) : 0, t, 0.02);
    const m = fx?.wowOn ? Math.max(0, Math.min(1, fx?.wowMix ?? 0)) : 0;
    if (this.wowDry) this._setParam(this.wowDry.gain, 1 - m * 0.7, t, 0.02);
    if (this.wowWet) this._setParam(this.wowWet.gain, m, t, 0.02);
  }

  setVinylParams({ preset = null, level, tone, on } = {}) {
    const fx = this.store?.fx;
    if (preset && VINYL_PRESETS[preset]) {
      const p = VINYL_PRESETS[preset]; level = p.level; tone = p.tone; on = preset !== 'off';
      if (fx) fx.vinylPreset = preset;
    }
    if (fx) { if (on != null) fx.vinylOn = !!on; if (level != null) fx.vinylLevel = level; if (tone != null) fx.vinylTone = tone; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (tone != null && this.vinylFilt) this._setParam(this.vinylFilt.frequency, Math.max(800, Math.min(10000, tone)), t, 0.02);
    if (this.vinylGain) this._setParam(this.vinylGain.gain, fx?.vinylOn ? Math.max(0, Math.min(1, fx?.vinylLevel ?? 0)) * 0.08 : 0, t, 0.03);
  }

  setDeEssParams({ preset = null, freq, cut, on } = {}) {
    const fx = this.store?.fx;
    if (preset && DEESS_PRESETS[preset]) {
      const p = DEESS_PRESETS[preset]; freq = p.freq; cut = p.cut; on = preset !== 'off';
      if (fx) fx.deessPreset = preset;
    }
    if (fx) { if (on != null) fx.deessOn = !!on; if (freq != null) fx.deessFreq = freq; if (cut != null) fx.deessCut = cut; }
    if (!this.ctx || !this.deEss) return;
    const t = this.ctx.currentTime || 0;
    if (freq != null) this._setParam(this.deEss.frequency, Math.max(3500, Math.min(12000, freq)), t, 0.02);
    this._setParam(this.deEss.gain, fx?.deessOn ? Math.max(-12, Math.min(0, fx?.deessCut ?? 0)) : 0, t, 0.02);
  }

  setMidEQParams({ preset = null, freq, gain, on } = {}) {
    const fx = this.store?.fx;
    if (preset && MIDEQ_PRESETS[preset]) {
      const p = MIDEQ_PRESETS[preset]; freq = p.freq; gain = p.gain; on = preset !== 'off';
      if (fx) fx.mideqPreset = preset;
    }
    if (fx) { if (on != null) fx.mideqOn = !!on; if (freq != null) fx.mideqFreq = freq; if (gain != null) fx.mideqGain = gain; }
    if (!this.ctx || !this.midEQ) return;
    const t = this.ctx.currentTime || 0;
    if (freq != null) this._setParam(this.midEQ.frequency, Math.max(200, Math.min(5000, freq)), t, 0.02);
    this._setParam(this.midEQ.gain, fx?.mideqOn ? Math.max(-10, Math.min(10, fx?.mideqGain ?? 0)) : 0, t, 0.02);
  }

  setRumbleParams({ preset = null, freq, on } = {}) {
    const fx = this.store?.fx;
    if (preset && RUMBLE_PRESETS[preset]) {
      freq = RUMBLE_PRESETS[preset].freq; on = preset !== 'off';
      if (fx) fx.rumblePreset = preset;
    }
    if (fx) { if (on != null) fx.rumbleOn = !!on; if (freq != null) fx.rumbleFreq = freq; }
    if (!this.ctx || !this.rumbleHP) return;
    this._setParam(this.rumbleHP.frequency, fx?.rumbleOn ? Math.max(18, Math.min(200, fx?.rumbleFreq ?? 28)) : 12, this.ctx.currentTime || 0, 0.02);
  }

  setTiltParams({ preset = null, amount, on } = {}) {
    const fx = this.store?.fx;
    if (preset && TILT_PRESETS[preset]) {
      amount = TILT_PRESETS[preset].amount; on = preset !== 'flat';
      if (fx) fx.tiltPreset = preset;
    }
    if (fx) { if (on != null) fx.tiltOn = !!on; if (amount != null) fx.tiltAmount = amount; }
    if (!this.ctx) return;
    const a = fx?.tiltOn ? Math.max(-8, Math.min(8, fx?.tiltAmount ?? 0)) : 0;
    if (this.tiltLow) this._setParam(this.tiltLow.gain, -a, this.ctx.currentTime || 0, 0.02);
    if (this.tiltHigh) this._setParam(this.tiltHigh.gain, a, this.ctx.currentTime || 0, 0.02);
  }

  setBassMonoParams({ preset = null, freq, on } = {}) {
    const fx = this.store?.fx;
    if (preset && BASSMONO_PRESETS[preset]) {
      freq = BASSMONO_PRESETS[preset].freq; on = preset !== 'off';
      if (fx) fx.bassmonoPreset = preset;
    }
    if (fx) { if (on != null) fx.bassmonoOn = !!on; if (freq != null) fx.bassmonoFreq = freq; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (freq != null) {
      if (this.bmLP) this._setParam(this.bmLP.frequency, Math.max(50, Math.min(260, freq)), t, 0.02);
      if (this.bmHP) this._setParam(this.bmHP.frequency, Math.max(50, Math.min(260, freq)), t, 0.02);
    }
    if (this.bmBypass) this._setParam(this.bmBypass.gain, fx?.bassmonoOn ? 0 : 1, t, 0.02);
    if (this.bmActive) this._setParam(this.bmActive.gain, fx?.bassmonoOn ? 1 : 0, t, 0.02);
  }

  setTransientParams({ preset = null, snap, body, on } = {}) {
    const fx = this.store?.fx;
    if (preset && TRANSIENT_PRESETS[preset]) {
      const p = TRANSIENT_PRESETS[preset]; snap = p.snap; body = p.body; on = preset !== 'off';
      if (fx) fx.transPreset = preset;
    }
    if (fx) { if (on != null) fx.transOn = !!on; if (snap != null) fx.transSnap = snap; if (body != null) fx.transBody = body; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (this.transSnap) this._setParam(this.transSnap.gain, fx?.transOn ? Math.max(-8, Math.min(8, fx?.transSnap ?? 0)) : 0, t, 0.02);
    if (this.transBody) this._setParam(this.transBody.gain, fx?.transOn ? Math.max(-8, Math.min(8, fx?.transBody ?? 0)) : 0, t, 0.02);
  }

  setClip2Params({ preset = null, drive, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && CLIPPER2_PRESETS[preset]) {
      const p = CLIPPER2_PRESETS[preset]; drive = p.drive; mix = p.mix; on = preset !== 'off';
      if (fx) fx.clip2Preset = preset;
    }
    if (fx) { if (on != null) fx.clip2On = !!on; if (drive != null) fx.clip2Drive = drive; if (mix != null) fx.clip2Mix = mix; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (drive != null && this.clip2Shaper) this.clip2Shaper.curve = this._makeSoftSatCurve(10 + drive * 50);
    const m = fx?.clip2On ? Math.max(0, Math.min(1, fx?.clip2Mix ?? 0)) : 0;
    if (this.clip2Dry) this._setParam(this.clip2Dry.gain, 1 - m * 0.65, t, 0.02);
    if (this.clip2Wet) this._setParam(this.clip2Wet.gain, m, t, 0.02);
  }

  setTrimParams({ preset = null, db, flip, on } = {}) {
    const fx = this.store?.fx;
    if (preset && TRIM_PRESETS[preset]) {
      const p = TRIM_PRESETS[preset]; db = p.db; flip = p.flip; on = true;
      if (fx) fx.trimPreset = preset;
    }
    if (fx) { if (on != null) fx.trimOn = !!on; if (db != null) fx.trimDb = db; if (flip != null) fx.phaseFlip = !!flip; }
    if (!this.ctx || !this.trimGain) return;
    const pol = fx?.phaseFlip ? -1 : 1;
    const gain = fx?.trimOn !== false ? Math.pow(10, Math.max(-12, Math.min(6, fx?.trimDb ?? 0)) / 20) * pol : 1;
    this._setParam(this.trimGain.gain, gain, this.ctx.currentTime || 0, 0.02);
  }

  setHaasParams({ preset = null, ms, on } = {}) {
    const fx = this.store?.fx;
    if (preset && HAAS_PRESETS[preset]) { ms = HAAS_PRESETS[preset].ms; on = preset !== 'off'; if (fx) fx.haasPreset = preset; }
    if (fx) { if (on != null) fx.haasOn = !!on; if (ms != null) fx.haasMs = ms; }
    if (!this.ctx || !this.haasDelayR) return;
    this._setParam(this.haasDelayR.delayTime, fx?.haasOn ? Math.max(0.0005, Math.min(0.025, fx?.haasMs ?? 0.009)) : 0.0005, this.ctx.currentTime || 0, 0.02);
  }

  setExciterParams({ preset = null, drive, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && EXCITER_PRESETS[preset]) { const p = EXCITER_PRESETS[preset]; drive = p.drive; mix = p.mix; on = preset !== 'off'; if (fx) fx.exciterPreset = preset; }
    if (fx) { if (on != null) fx.exciterOn = !!on; if (drive != null) fx.exciterDrive = drive; if (mix != null) fx.exciterMix = mix; }
    if (!this.ctx) return;
    if (drive != null && this.exciterShaper) this.exciterShaper.curve = getSatCurve(6 + drive * 36);
    if (this.exciterWet) this._setParam(this.exciterWet.gain, fx?.exciterOn ? (fx?.exciterMix ?? 0) * 0.45 : 0, this.ctx.currentTime || 0, 0.02);
  }

  setHpSweepParams({ preset = null, freq, q, on } = {}) {
    const fx = this.store?.fx;
    if (preset && HPSWEEP_PRESETS[preset]) { const p = HPSWEEP_PRESETS[preset]; freq = p.freq; q = p.q; on = preset !== 'off'; if (fx) fx.hpsweepPreset = preset; }
    if (fx) { if (on != null) fx.hpsweepOn = !!on; if (freq != null) fx.hpsweepFreq = freq; if (q != null) fx.hpsweepQ = q; }
    if (!this.ctx || !this.hpSweep) return;
    const t = this.ctx.currentTime || 0;
    this._setParam(this.hpSweep.frequency, fx?.hpsweepOn ? Math.max(18, Math.min(5000, fx?.hpsweepFreq ?? 20)) : 12, t, 0.02);
    this._setParam(this.hpSweep.Q, fx?.hpsweepOn ? Math.max(0.5, Math.min(8, fx?.hpsweepQ ?? 0.7)) : 0.7, t, 0.02);
  }

  setNotchParams({ preset = null, freq, q, on } = {}) {
    const fx = this.store?.fx;
    if (preset && NOTCH_PRESETS[preset]) { const p = NOTCH_PRESETS[preset]; freq = p.freq; q = p.q; on = preset !== 'off'; if (fx) fx.notchPreset = preset; }
    if (fx) { if (on != null) fx.notchOn = !!on; if (freq != null) fx.notchFreq = freq; if (q != null) fx.notchQ = q; }
    if (!this.ctx || !this.notchFilt) return;
    this.notchFilt.type = fx?.notchOn ? 'notch' : 'allpass';
    if (freq != null) this._setParam(this.notchFilt.frequency, Math.max(30, Math.min(12000, freq)), this.ctx.currentTime || 0, 0.02);
    if (q != null) this._setParam(this.notchFilt.Q, Math.max(1, Math.min(20, q)), this.ctx.currentTime || 0, 0.02);
  }

  setTubeParams({ preset = null, drive, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && TUBE_PRESETS[preset]) { const p = TUBE_PRESETS[preset]; drive = p.drive; mix = p.mix; on = preset !== 'off'; if (fx) fx.tubePreset = preset; }
    if (fx) { if (on != null) fx.tubeOn = !!on; if (drive != null) fx.tubeDrive = drive; if (mix != null) fx.tubeMix = mix; }
    if (!this.ctx) return;
    if (drive != null && this.tubeShaper) this.tubeShaper.curve = getSatCurve(8 + drive * 44);
    const m = fx?.tubeOn ? Math.max(0, Math.min(1, fx?.tubeMix ?? 0)) : 0;
    const t = this.ctx.currentTime || 0;
    if (this.tubeDry) this._setParam(this.tubeDry.gain, 1 - m * 0.6, t, 0.02);
    if (this.tubeWet) this._setParam(this.tubeWet.gain, m, t, 0.02);
  }

  setCombParams({ preset = null, ms, feedback, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && COMB_PRESETS[preset]) { const p = COMB_PRESETS[preset]; ms = p.ms; feedback = p.feedback; mix = p.mix; on = preset !== 'off'; if (fx) fx.combPreset = preset; }
    if (fx) { if (on != null) fx.combOn = !!on; if (ms != null) fx.combMs = ms; if (feedback != null) fx.combFeedback = feedback; if (mix != null) fx.combMix = mix; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (ms != null && this.combDelay) this._setParam(this.combDelay.delayTime, Math.max(0.002, Math.min(0.035, ms)), t, 0.02);
    if (feedback != null && this.combFb) this._setParam(this.combFb.gain, Math.max(0, Math.min(0.75, feedback)), t, 0.02);
    if (this.combWet) this._setParam(this.combWet.gain, fx?.combOn ? (fx?.combMix ?? 0) * 0.6 : 0, t, 0.02);
  }

  setGlue2Params({ preset = null, punch, scoop, on } = {}) {
    const fx = this.store?.fx;
    if (preset && GLUE2_PRESETS[preset]) { const p = GLUE2_PRESETS[preset]; punch = p.punch; scoop = p.scoop; on = preset !== 'off'; if (fx) fx.glue2Preset = preset; }
    if (fx) { if (on != null) fx.glue2On = !!on; if (punch != null) fx.glue2Punch = punch; if (scoop != null) fx.glue2Scoop = scoop; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (this.gluePunch) this._setParam(this.gluePunch.gain, fx?.glue2On ? Math.max(-6, Math.min(8, fx?.glue2Punch ?? 0)) : 0, t, 0.02);
    if (this.glueScoop) this._setParam(this.glueScoop.gain, fx?.glue2On ? Math.max(-8, Math.min(4, fx?.glue2Scoop ?? 0)) : 0, t, 0.02);
  }

  setContourParams({ preset = null, amount, on } = {}) {
    const fx = this.store?.fx;
    if (preset && CONTOUR_PRESETS[preset]) { amount = CONTOUR_PRESETS[preset].amount; on = preset !== 'off'; if (fx) fx.contourPreset = preset; }
    if (fx) { if (on != null) fx.contourOn = !!on; if (amount != null) fx.contourAmt = amount; }
    if (!this.ctx) return;
    const a = fx?.contourOn ? Math.max(0, Math.min(7, fx?.contourAmt ?? 0)) : 0;
    const t = this.ctx.currentTime || 0;
    if (this.contourLow) this._setParam(this.contourLow.gain, a, t, 0.02);
    if (this.contourHigh) this._setParam(this.contourHigh.gain, a * 0.85, t, 0.02);
  }

  setErRoomParams({ preset = null, ms, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && ER_ROOM_PRESETS[preset]) { const p = ER_ROOM_PRESETS[preset]; ms = p.ms; mix = p.mix; on = preset !== 'off'; if (fx) fx.erPreset = preset; }
    if (fx) { if (on != null) fx.erOn = !!on; if (ms != null) fx.erMs = ms; if (mix != null) fx.erMix = mix; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (ms != null && this.erDelay) this._setParam(this.erDelay.delayTime, Math.max(0.002, Math.min(0.06, ms)), t, 0.02);
    if (this.erWet) this._setParam(this.erWet.gain, fx?.erOn ? (fx?.erMix ?? 0) * 0.65 : 0, t, 0.02);
  }

  setPingPongTapParams({ preset = null, ms, feedback, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && PINGPONG_TAP_PRESETS[preset]) { const p = PINGPONG_TAP_PRESETS[preset]; ms = p.ms; feedback = p.feedback; mix = p.mix; on = preset !== 'off'; if (fx) fx.pptapPreset = preset; }
    if (fx) { if (on != null) fx.pptapOn = !!on; if (ms != null) fx.pptapMs = ms; if (feedback != null) fx.pptapFeedback = feedback; if (mix != null) fx.pptapMix = mix; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (ms != null && this.ppDelay) this._setParam(this.ppDelay.delayTime, Math.max(0.03, Math.min(0.65, ms)), t, 0.02);
    if (feedback != null && this.ppFb) this._setParam(this.ppFb.gain, Math.max(0, Math.min(0.75, feedback)), t, 0.02);
    if (this.ppWet) this._setParam(this.ppWet.gain, fx?.pptapOn ? (fx?.pptapMix ?? 0) * 0.55 : 0, t, 0.02);
  }

  setShimmerParams({ preset = null, freq, gain, ms, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && SHIMMER_AIR_PRESETS[preset]) { const p = SHIMMER_AIR_PRESETS[preset]; freq = p.freq; gain = p.gain; ms = p.ms; mix = p.mix; on = preset !== 'off'; if (fx) fx.shimPreset = preset; }
    if (fx) { if (on != null) fx.shimOn = !!on; if (freq != null) fx.shimFreq = freq; if (gain != null) fx.shimGain = gain; if (ms != null) fx.shimMs = ms; if (mix != null) fx.shimMix = mix; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (this.shimShelf) { this._setParam(this.shimShelf.frequency, fx?.shimFreq ?? 5200, t, 0.02); this._setParam(this.shimShelf.gain, fx?.shimOn ? (fx?.shimGain ?? 0) : 0, t, 0.02); }
    if (ms != null && this.shimDelay) this._setParam(this.shimDelay.delayTime, Math.max(0.005, Math.min(0.06, ms)), t, 0.02);
    if (this.shimWet) this._setParam(this.shimWet.gain, fx?.shimOn ? (fx?.shimMix ?? 0) * 0.55 : 0, t, 0.02);
  }

  setPlateVerbParams({ preset = null, ms, feedback, tone, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && PLATE_VERB_PRESETS[preset]) { const p = PLATE_VERB_PRESETS[preset]; ms = p.ms; feedback = p.feedback; tone = p.tone; mix = p.mix; on = preset !== 'off'; if (fx) fx.pverbPreset = preset; }
    if (fx) { if (on != null) fx.pverbOn = !!on; if (ms != null) fx.pverbMs = ms; if (feedback != null) fx.pverbFeedback = feedback; if (tone != null) fx.pverbTone = tone; if (mix != null) fx.pverbMix = mix; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (ms != null && this.pvDelay) this._setParam(this.pvDelay.delayTime, Math.max(0.006, Math.min(0.06, ms)), t, 0.02);
    if (feedback != null && this.pvFb) this._setParam(this.pvFb.gain, Math.max(0, Math.min(0.72, feedback)), t, 0.02);
    if (tone != null && this.pvFilt) this._setParam(this.pvFilt.frequency, Math.max(800, Math.min(12000, tone)), t, 0.02);
    if (this.pvWet) this._setParam(this.pvWet.gain, fx?.pverbOn ? (fx?.pverbMix ?? 0) * 0.5 : 0, t, 0.02);
  }

  setOptoParams({ preset = null, threshold, ratio, on } = {}) {
    const fx = this.store?.fx;
    if (preset && OPTO_PRESETS[preset]) { const p = OPTO_PRESETS[preset]; threshold = p.threshold; ratio = p.ratio; on = preset !== 'off'; if (fx) fx.optoPreset = preset; }
    if (fx) { if (on != null) fx.optoOn = !!on; if (threshold != null) fx.optoThreshold = threshold; if (ratio != null) fx.optoRatio = ratio; }
    if (!this.ctx || !this.optoComp) return;
    const t = this.ctx.currentTime || 0;
    this._setParam(this.optoComp.threshold, fx?.optoOn ? (fx?.optoThreshold ?? -14) : 0, t, 0.02);
    this._setParam(this.optoComp.ratio, fx?.optoOn ? (fx?.optoRatio ?? 2.5) : 1, t, 0.02);
  }

  setBusGlueParams({ preset = null, threshold, ratio, attack, on } = {}) {
    const fx = this.store?.fx;
    if (preset && BUSGLUE_PRESETS[preset]) { const p = BUSGLUE_PRESETS[preset]; threshold = p.threshold; ratio = p.ratio; attack = p.attack; on = preset !== 'off'; if (fx) fx.bgluePreset = preset; }
    if (fx) { if (on != null) fx.bglueOn = !!on; if (threshold != null) fx.bglueThreshold = threshold; if (ratio != null) fx.bglueRatio = ratio; if (attack != null) fx.bglueAttack = attack; }
    if (!this.ctx || !this.bglueComp) return;
    const t = this.ctx.currentTime || 0;
    this._setParam(this.bglueComp.threshold, fx?.bglueOn ? (fx?.bglueThreshold ?? -16) : 0, t, 0.02);
    this._setParam(this.bglueComp.ratio, fx?.bglueOn ? (fx?.bglueRatio ?? 4.0) : 1, t, 0.02);
    if (attack != null) this._setParam(this.bglueComp.attack, Math.max(0.001, Math.min(0.1, attack)), t, 0.02);
  }

  setMaximizerParams({ preset = null, db, on } = {}) {
    const fx = this.store?.fx;
    if (preset && MAXIMIZER_PRESETS[preset]) { db = MAXIMIZER_PRESETS[preset].db; on = preset !== 'off'; if (fx) fx.maxPreset = preset; }
    if (fx) { if (on != null) fx.maxOn = !!on; if (db != null) fx.maxDb = db; }
    if (!this.ctx || !this.maxGain) return;
    this._setParam(this.maxGain.gain, fx?.maxOn ? Math.pow(10, Math.max(0, Math.min(6, fx?.maxDb ?? 0)) / 20) : 1, this.ctx.currentTime || 0, 0.02);
  }

  setGateChopParams({ preset = null, rate, depth, on } = {}) {
    const fx = this.store?.fx;
    if (preset && GATE_CHOP_PRESETS[preset]) { const p = GATE_CHOP_PRESETS[preset]; rate = p.rate; depth = p.depth; on = preset !== 'off'; if (fx) fx.gatePreset = preset; }
    if (fx) { if (on != null) fx.gateOn = !!on; if (rate != null) fx.gateRate = rate; if (depth != null) fx.gateDepth = depth; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (rate != null && this.gateLfo) this._setParam(this.gateLfo.frequency, Math.max(0.5, Math.min(20, rate)), t, 0.02);
    if (this.gateDepth) this._setParam(this.gateDepth.gain, fx?.gateOn ? (fx?.gateDepth ?? 0) * 0.48 : 0, t, 0.02);
  }

  setRotaryParams({ preset = null, rate, depth, on } = {}) {
    const fx = this.store?.fx;
    if (preset && ROTARY_PRESETS[preset]) { const p = ROTARY_PRESETS[preset]; rate = p.rate; depth = p.depth; on = preset !== 'off'; if (fx) fx.rotPreset = preset; }
    if (fx) { if (on != null) fx.rotOn = !!on; if (rate != null) fx.rotRate = rate; if (depth != null) fx.rotDepth = depth; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (rate != null && this.rotLfo) this._setParam(this.rotLfo.frequency, Math.max(0.2, Math.min(12, rate)), t, 0.02);
    if (this.rotDepth) this._setParam(this.rotDepth.gain, fx?.rotOn ? Math.max(0, Math.min(1, fx?.rotDepth ?? 0)) : 0, t, 0.02);
  }

  setEnsembleParams({ preset = null, rate, depth, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && ENSEMBLE_PRESETS[preset]) { const p = ENSEMBLE_PRESETS[preset]; rate = p.rate; depth = p.depth; mix = p.mix; on = preset !== 'off'; if (fx) fx.ensPreset = preset; }
    if (fx) { if (on != null) fx.ensOn = !!on; if (rate != null) fx.ensRate = rate; if (depth != null) fx.ensDepth = depth; if (mix != null) fx.ensMix = mix; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (rate != null && this.ensLfo) this._setParam(this.ensLfo.frequency, Math.max(0.1, Math.min(5, rate)), t, 0.02);
    if (depth != null && this.ensDepth) this._setParam(this.ensDepth.gain, Math.max(0, Math.min(0.008, depth)), t, 0.02);
    if (this.ensWet) this._setParam(this.ensWet.gain, fx?.ensOn ? (fx?.ensMix ?? 0) * 0.6 : 0, t, 0.02);
  }

  setVibratoParams({ preset = null, rate, depth, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && VIBRATO_PRESETS[preset]) { const p = VIBRATO_PRESETS[preset]; rate = p.rate; depth = p.depth; mix = p.mix; on = preset !== 'off'; if (fx) fx.vibPreset = preset; }
    if (fx) { if (on != null) fx.vibOn = !!on; if (rate != null) fx.vibRate = rate; if (depth != null) fx.vibDepth = depth; if (mix != null) fx.vibMix = mix; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (rate != null && this.vibLfo) this._setParam(this.vibLfo.frequency, Math.max(0.4, Math.min(10, rate)), t, 0.02);
    if (depth != null && this.vibDepth) this._setParam(this.vibDepth.gain, Math.max(0, Math.min(0.006, depth)), t, 0.02);
    const m = fx?.vibOn ? Math.max(0, Math.min(1, fx?.vibMix ?? 0)) : 0;
    if (this.vibDry) this._setParam(this.vibDry.gain, 1 - m * 0.65, t, 0.02);
    if (this.vibWet) this._setParam(this.vibWet.gain, m, t, 0.02);
  }

  setStepFiltParams({ preset = null, rate, depth, freq, on } = {}) {
    const fx = this.store?.fx;
    if (preset && STEPFILT_PRESETS[preset]) { const p = STEPFILT_PRESETS[preset]; rate = p.rate; depth = p.depth; freq = p.freq; on = preset !== 'off'; if (fx) fx.sfiltPreset = preset; }
    if (fx) { if (on != null) fx.sfiltOn = !!on; if (rate != null) fx.sfiltRate = rate; if (depth != null) fx.sfiltDepth = depth; if (freq != null) fx.sfiltFreq = freq; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (this.sfilt) this._setParam(this.sfilt.frequency, fx?.sfiltOn ? Math.max(250, Math.min(18000, fx?.sfiltFreq ?? 2400)) : 20000, t, 0.02);
    if (rate != null && this.sfiltLfo) this._setParam(this.sfiltLfo.frequency, Math.max(0.2, Math.min(10, rate)), t, 0.02);
    if (this.sfiltDepth) this._setParam(this.sfiltDepth.gain, fx?.sfiltOn ? (fx?.sfiltDepth ?? 0) : 0, t, 0.02);
  }

  setCassetteParams({ preset = null, cutoff, bump, on } = {}) {
    const fx = this.store?.fx;
    if (preset && CASSETTE_PRESETS[preset]) { const p = CASSETTE_PRESETS[preset]; cutoff = p.cutoff; bump = p.bump; on = preset !== 'off'; if (fx) fx.cassPreset = preset; }
    if (fx) { if (on != null) fx.cassOn = !!on; if (cutoff != null) fx.cassCutoff = cutoff; if (bump != null) fx.cassBump = bump; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (this.cassLP) this._setParam(this.cassLP.frequency, fx?.cassOn ? Math.max(1200, Math.min(20000, fx?.cassCutoff ?? 7800)) : 20000, t, 0.02);
    if (this.cassBump) this._setParam(this.cassBump.gain, fx?.cassOn ? (fx?.cassBump ?? 0) : 0, t, 0.02);
  }

  setTelephoneParams({ preset = null, freq, q, mix, on } = {}) {
    const fx = this.store?.fx;
    if (preset && TELEPHONE_PRESETS[preset]) { const p = TELEPHONE_PRESETS[preset]; freq = p.freq; q = p.q; mix = p.mix; on = preset !== 'off'; if (fx) fx.telePreset = preset; }
    if (fx) { if (on != null) fx.teleOn = !!on; if (freq != null) fx.teleFreq = freq; if (q != null) fx.teleQ = q; if (mix != null) fx.teleMix = mix; }
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    if (freq != null && this.teleBP) this._setParam(this.teleBP.frequency, Math.max(300, Math.min(4500, freq)), t, 0.02);
    if (q != null && this.teleBP) this._setParam(this.teleBP.Q, Math.max(0.5, Math.min(8, q)), t, 0.02);
    const m = fx?.teleOn ? Math.max(0, Math.min(1, fx?.teleMix ?? 0)) : 0;
    if (this.teleDry) this._setParam(this.teleDry.gain, 1 - m * 0.85, t, 0.02);
    if (this.teleWet) this._setParam(this.teleWet.gain, m, t, 0.02);
  }

  setLoFiSubParams({ preset = null, freq, gain, on } = {}) {
    const fx = this.store?.fx;
    if (preset && LOFI_SUB_PRESETS[preset]) { const p = LOFI_SUB_PRESETS[preset]; freq = p.freq; gain = p.gain; on = preset !== 'off'; if (fx) fx.lsubPreset = preset; }
    if (fx) { if (on != null) fx.lsubOn = !!on; if (freq != null) fx.lsubFreq = freq; if (gain != null) fx.lsubGain = gain; }
    if (!this.ctx || !this.lsubFilt) return;
    const t = this.ctx.currentTime || 0;
    this._setParam(this.lsubFilt.frequency, Math.max(40, Math.min(160, fx?.lsubFreq ?? 82)), t, 0.02);
    this._setParam(this.lsubFilt.gain, fx?.lsubOn ? Math.max(0, Math.min(8, fx?.lsubGain ?? 0)) : 0, t, 0.02);
  }

  setPresenceParams({ preset = null, freq, gain, on } = {}) {
    const fx = this.store?.fx;
    if (preset && PRESENCE_PRESETS[preset]) { const p = PRESENCE_PRESETS[preset]; freq = p.freq; gain = p.gain; on = preset !== 'off'; if (fx) fx.presPreset = preset; }
    if (fx) { if (on != null) fx.presOn = !!on; if (freq != null) fx.presFreq = freq; if (gain != null) fx.presGain = gain; }
    if (!this.ctx || !this.presFilt) return;
    const t = this.ctx.currentTime || 0;
    this._setParam(this.presFilt.frequency, Math.max(1200, Math.min(8500, fx?.presFreq ?? 3600)), t, 0.02);
    this._setParam(this.presFilt.gain, fx?.presOn ? Math.max(-6, Math.min(8, fx?.presGain ?? 0)) : 0, t, 0.02);
  }

  async playPattern() {
    if (this.store) this.store.playbackMode = 'pattern';
    if (this.isPlaying) {
      this.store?.emit('transport', { playing: true, step: this.currentStep, songStep: this.songStep });
      return;
    }
    await this.play();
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
    if (mc.bit) this.setBitcrushParams({ preset: mc.bit });
    if (mc.flanger) this.setFlangerParams({ preset: mc.flanger });
    if (mc.phaser) this.setPhaserParams({ preset: mc.phaser });
    if (mc.trem) this.setTremoloParams({ preset: mc.trem });
    if (mc.width) this.setWidthParams({ preset: mc.width });
    if (mc.sub) this.setSubParams({ preset: mc.sub });
    if (mc.air) this.setAirParams({ preset: mc.air });
    if (mc.limiter) this.setLimiterParams({ preset: mc.limiter });
    this.store?.emit('mixer-changed');
    return true;
  }

  ensureTrack(idx) {
    const key = String(idx);
    if (!this.ctx) return null;
    if (this.tracks[key]) return this.tracks[key];

    const input = this.ctx.createGain();
    const hpf = this.ctx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.value = 20;
    hpf.Q.value = 0.707;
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

    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 18000;
    lpf.Q.value = 0.707;

    const driveShaper = typeof this.ctx.createWaveShaper === 'function' ? this.ctx.createWaveShaper() : null;
    if (driveShaper) driveShaper.curve = getSatCurve(2);

    const gain = this.ctx.createGain();
    const muteGate = this.ctx.createGain();
    const pan = typeof this.ctx.createStereoPanner === 'function' ? this.ctx.createStereoPanner() : null;
    const analyser = typeof this.ctx.createAnalyser === 'function' ? this.ctx.createAnalyser() : null;
    if (analyser) {
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;
    }

    input.connect(hpf);
    hpf.connect(eqLow);
    eqLow.connect(eqMid);
    eqMid.connect(eqHigh);
    eqHigh.connect(lpf);
    if (driveShaper) {
      lpf.connect(driveShaper);
      driveShaper.connect(gain);
    } else {
      lpf.connect(gain);
    }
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

    this.tracks[key] = { input, hpf, eqLow, eqMid, eqHigh, lpf, driveShaper, gain, muteGate, pan, analyser, reverbSend, delaySend };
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
      if (tr.hpf) this._setParam(tr.hpf.frequency, Math.max(16, Math.min(2000, ch.hpFreq ?? 20)), t, 0.02);
      this._setParam(tr.eqLow.gain, ch.eq?.low || 0, t, 0.02);
      this._setParam(tr.eqMid.gain, ch.eq?.mid || 0, t, 0.02);
      this._setParam(tr.eqHigh.gain, ch.eq?.high || 0, t, 0.02);
      if (tr.lpf) {
        this._setParam(tr.lpf.frequency, Math.max(180, Math.min(20000, ch.filterFreq ?? 18000)), t, 0.02);
        this._setParam(tr.lpf.Q, Math.max(0.5, Math.min(8, ch.filterQ ?? 0.7)), t, 0.02);
      }
      if (tr.driveShaper) tr.driveShaper.curve = getSatCurve(Math.max(0.5, (ch.drive || 0) * 32));
    });
  }

  getScopeData() {
    if (!this.analyser || typeof this.analyser.getFloatTimeDomainData !== 'function') return null;
    if (!this._scopeBuf || this._scopeBuf.length !== this.analyser.fftSize) {
      this._scopeBuf = new Float32Array(this.analyser.fftSize);
    }
    this.analyser.getFloatTimeDomainData(this._scopeBuf);
    return this._scopeBuf;
  }

  getSpectrumData() {
    if (!this.analyser || typeof this.analyser.getByteFrequencyData !== 'function') return null;
    if (!this._specBuf || this._specBuf.length !== this.analyser.frequencyBinCount) {
      this._specBuf = new Uint8Array(this.analyser.frequencyBinCount);
    }
    this.analyser.getByteFrequencyData(this._specBuf);
    return this._specBuf;
  }

  getMasterStats() {
    const scope = this.getScopeData();
    if (!scope) return { peak: 0, rms: 0, db: -60 };
    let peak = 0; let sumSq = 0;
    for (let i = 0; i < scope.length; i++) {
      const a = Math.abs(scope[i]);
      if (a > peak) peak = a;
      sumSq += scope[i] * scope[i];
    }
    const rms = Math.sqrt(sumSq / scope.length);
    const db = rms > 0.0005 ? Math.max(-60, Math.round(20 * Math.log10(rms) * 10) / 10) : -60;
    return { peak, rms, db, clipped: peak >= 0.98 };
  }

  setMonoCheck(enabled) {
    if (enabled && !this._monoActive) {
      this._monoActive = true;
      this._prevWidth = this.store?.fx?.widthAmount ?? 1.0;
      if (this.sideGain && this.ctx) this._setParam(this.sideGain.gain, 0, this.ctx.currentTime || 0, 0.015);
    } else if (!enabled && this._monoActive) {
      this._monoActive = false;
      const restore = this.store?.fx?.widthOn !== false ? (this._prevWidth ?? 1.0) : 1.0;
      if (this.sideGain && this.ctx) this._setParam(this.sideGain.gain, restore, this.ctx.currentTime || 0, 0.015);
    }
  }

  async playReferenceTone(freq = 440, dur = 1.0) {
    await this.resume();
    if (!this.ctx) return;
    const t = this.ctx.currentTime || 0;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.02);
    g.gain.setValueAtTime(0.22, t + Math.max(0.1, dur - 0.06));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.masterLimiter || this.ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  stopFoleyBed() {
    if (this._foleySrc) {
      try { this._foleySrc.stop(); } catch (_) {}
      try { this._foleySrc.disconnect(); } catch (_) {}
      this._foleySrc = null;
    }
    if (this._foleyDrone) {
      try { this._foleyDrone.stop(); } catch (_) {}
      try { this._foleyDrone.disconnect(); } catch (_) {}
      this._foleyDrone = null;
    }
    if (this._foleyGain) {
      try { this._foleyGain.disconnect(); } catch (_) {}
      this._foleyGain = null;
    }
  }

  async setFoleyBed(type = 'off', level = 0.25) {
    this._foleyType = type;
    this._foleyLevel = level;
    if (type === 'off' || level <= 0.005) {
      this.stopFoleyBed();
      return;
    }
    await this.resume();
    if (!this.ctx) return;
    this.stopFoleyBed();
    const sr = this.ctx.sampleRate || 44100;
    const len = sr * 3;
    const gain = this.ctx.createGain();
    gain.gain.value = Math.min(0.45, level * 0.22);
    gain.connect(this.masterLimiter || this.ctx.destination);
    this._foleyGain = gain;

    if (type === 'warm_drone') {
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 110;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 260;
      o.connect(lp); lp.connect(gain);
      o.start();
      this._foleyDrone = o;
      return;
    }

    const buf = this.ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const arr = buf.getChannelData(c);
      let b0 = 0; let b1 = 0; let b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (type === 'vinyl') {
          arr[i] = w * 0.06 + (Math.random() < 0.002 ? (Math.random() * 2 - 1) * 0.55 : 0);
        } else if (type === 'tape') {
          b0 = 0.92 * b0 + w * 0.08;
          arr[i] = b0 * 0.45 + w * 0.04;
        } else if (type === 'ocean') {
          b0 = 0.99 * b0 + w * 0.025;
          arr[i] = b0 * (0.55 + 0.45 * Math.sin((2 * Math.PI * i) / len));
        } else if (type === 'night_air') {
          b0 = 0.96 * b0 + w * 0.04;
          arr[i] = b0 * 0.35;
        } else {
          // rain
          b0 = 0.997 * b0 + w * 0.029;
          b1 = 0.985 * b1 + w * 0.032;
          b2 = 0.950 * b2 + w * 0.048;
          arr[i] = (b0 + b1 + b2 + w * 0.09) * 0.25;
        }
      }
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filt = this.ctx.createBiquadFilter();
    filt.type = type === 'vinyl' ? 'highpass' : 'lowpass';
    filt.frequency.value = type === 'rain' ? 4200 : (type === 'vinyl' ? 1600 : (type === 'ocean' ? 900 : 2800));
    src.connect(filt); filt.connect(gain);
    src.start();
    this._foleySrc = src;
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

    const isDrum = ch.type === 'drum' || /^(kick|rim|shaker|cowbell|conga|snare|clap|hihat|hi-hat|open|hat|tom|tabla|bongo|djembe|timbale|tambourine|triangle|ride|guiro|woodblock|sub_drop|riser|crash|rev_swell|vinyl|laser|impact|whoosh)/.test(inst);
    const pitchRatio = Math.pow(2, (ch.pitchShift || 0) / 12);
    const decayScale = Math.max(0.25, Math.min(2.5, ch.decayScale ?? 1.0));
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
        freq: (opts.midi ? midiToFreq(opts.midi) : 238) * pitchRatio,
        onOpenHat: (handle) => { this._activeOpenHihat = handle; },
      });
    }

    if (inst === '808') {
      return this._play808(t, vel, (opts.freq || midiToFreq(opts.midi || 36)) * pitchRatio, (opts.duration || 0.48) * decayScale, !!opts.slide, trackIdx, opts);
    }

    const defaultMidi = ['bass', 'acid', 'funk_bass', 'reese', 'upright', 'sub_sine', 'fretless_bass', 'moog_bass', 'synth_bass_pluck', 'sub_growl', 'pick_bass', 'contrabass', 'bass_808_glide', 'organ_bass', 'tuba_bass', 'bassoon'].some((k) => inst.includes(k)) ? 36 : 60;
    return triggerRealisticSynth(
      this.ctx,
      dest,
      t,
      vel,
      (opts.freq || midiToFreq(opts.midi || defaultMidi)) * pitchRatio,
      (opts.duration || 0.38) * decayScale,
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
