/**
 * BeYou Studio — 28-Plugin Studio FX Rack & Presets Console
 * Dynamically renders all 28 live DSP plugins with presets, bypass LEDs,
 * search bar, category filters, Reset All FX, and live Master peak readout.
 */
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
  EQ_PRESETS,
  MASTER_CHAIN_PRESETS,
} from '../audio/fx-presets.js';
import { bindSlider, syncSlider, showToast } from './utils.js';

const CATEGORIES = [
  { id: 'all',   label: 'All (28)' },
  { id: 'space', label: 'Space' },
  { id: 'dyn',   label: 'Dynamics' },
  { id: 'mod',   label: 'Modulation' },
  { id: 'color', label: 'Color & Tone' },
];

const fmtHz = (v) => (Number(v) >= 1000 ? `${(Number(v) / 1000).toFixed(1)}k` : `${Math.round(Number(v))}Hz`);
const fmtPct = (v) => `${Math.round(Number(v) * 100)}%`;
const fmtDb = (v) => `${Number(v) > 0 ? '+' : ''}${Number(v).toFixed(1)}dB`;

function fillSelect(sel, map, currentKey) {
  if (!sel) return;
  sel.innerHTML = '';
  Object.entries(map).forEach(([key, cfg]) => {
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = cfg.name;
    sel.appendChild(opt);
  });
  if (currentKey && map[currentKey]) sel.value = currentKey;
}

export function initFXRackUI({ store, engine }) {
  const masterSel = document.getElementById('fx-master-preset');
  const eqPresetSel = document.getElementById('fx-eq-preset');
  const mxMasterPreset = document.getElementById('mx-master-preset');
  const mxReverbPreset = document.getElementById('mx-reverb-preset');
  const catBar = document.getElementById('fx-cat-bar');
  const searchInp = document.getElementById('fx-search');
  const resetAllBtn = document.getElementById('fx-reset-all');
  const grid = document.getElementById('fx-rack-grid');
  const meterOut = document.getElementById('fx-master-meter');

  if (!masterSel || !grid) return {};

  let activeCat = 'all';
  let searchText = '';

  const PLUGINS = [
    // ── SPACE (5) ──
    {
      id: 'reverb', name: 'Studio Reverb', cat: 'space', presets: REVERB_PRESETS,
      presetKey: () => store.fx.reverbPreset, isOn: () => store.fx.reverbOn !== false,
      toggle: (on) => { store.fx.reverbOn = on; engine.setReverbParams({ mix: on ? (store.fx.reverbMix || 0.62) : 0 }); },
      onPreset: (k) => { store.fx.reverbOn = k !== 'off'; engine.setReverbParams({ preset: k }); },
      params: [
        { label: 'Decay', min: 0.3, max: 5.5, step: 0.05, get: () => store.fx.reverbDecay, fmt: (v) => `${Number(v).toFixed(1)}s`, set: (v) => engine.setReverbParams({ decay: v }) },
        { label: 'Damp',  min: 600, max: 14000, step: 100, get: () => store.fx.reverbDamp, fmt: fmtHz, set: (v) => engine.setReverbParams({ damp: v }) },
        { label: 'Wet',   min: 0, max: 1, step: 0.01, get: () => store.fx.reverbMix, fmt: fmtPct, set: (v) => engine.setReverbParams({ mix: v }) },
      ],
    },
    {
      id: 'delay', name: 'Studio Delay', cat: 'space', presets: DELAY_PRESETS,
      presetKey: () => store.fx.delayPreset, isOn: () => store.fx.delayOn !== false,
      toggle: (on) => { store.fx.delayOn = on; engine.setDelayParams({ mix: on ? (store.fx.delayMix || 0.55) : 0 }); },
      onPreset: (k) => { store.fx.delayOn = k !== 'off'; engine.setDelayParams({ preset: k }); },
      params: [
        { label: 'Fdbk', min: 0, max: 0.82, step: 0.01, get: () => store.fx.delayFeedback, fmt: fmtPct, set: (v) => engine.setDelayParams({ feedback: v }) },
        { label: 'Tone', min: 500, max: 10000, step: 100, get: () => store.fx.delayTone, fmt: fmtHz, set: (v) => engine.setDelayParams({ tone: v }) },
        { label: 'Wet',  min: 0, max: 1, step: 0.01, get: () => store.fx.delayMix, fmt: fmtPct, set: (v) => engine.setDelayParams({ mix: v }) },
      ],
    },
    {
      id: 'doubler', name: 'Slapback Doubler', cat: 'space', presets: DOUBLER_PRESETS,
      presetKey: () => store.fx.doublerPreset, isOn: () => !!store.fx.doublerOn,
      toggle: (on) => engine.setDoublerParams({ on }),
      onPreset: (k) => engine.setDoublerParams({ preset: k }),
      params: [
        { label: 'Time', min: 0.01, max: 0.055, step: 0.002, get: () => store.fx.doublerTime, fmt: (v) => `${Math.round(v * 1000)}ms`, set: (v) => engine.setDoublerParams({ time: v, on: true }) },
        { label: 'Mix',  min: 0, max: 0.9, step: 0.01, get: () => store.fx.doublerMix, fmt: fmtPct, set: (v) => engine.setDoublerParams({ mix: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'width', name: 'Stereo Widener (M/S)', cat: 'space', presets: WIDTH_PRESETS,
      presetKey: () => store.fx.widthPreset, isOn: () => store.fx.widthOn !== false,
      toggle: (on) => engine.setWidthParams({ on }),
      onPreset: (k) => engine.setWidthParams({ preset: k }),
      params: [
        { label: 'Width', min: 0, max: 2.0, step: 0.02, get: () => store.fx.widthAmount, fmt: fmtPct, set: (v) => engine.setWidthParams({ width: v, on: true }) },
      ],
    },
    {
      id: 'bassmono', name: 'Bass Mono Maker', cat: 'space', presets: BASSMONO_PRESETS,
      presetKey: () => store.fx.bassmonoPreset, isOn: () => !!store.fx.bassmonoOn,
      toggle: (on) => engine.setBassMonoParams({ on }),
      onPreset: (k) => engine.setBassMonoParams({ preset: k }),
      params: [
        { label: 'Xover', min: 50, max: 240, step: 5, get: () => store.fx.bassmonoFreq, fmt: fmtHz, set: (v) => engine.setBassMonoParams({ freq: v, on: true }) },
      ],
    },

    // ── DYNAMICS (5) ──
    {
      id: 'comp', name: 'Studio Compressor', cat: 'dyn', presets: COMP_PRESETS,
      presetKey: () => store.fx.compPreset, isOn: () => store.fx.compOn !== false,
      toggle: (on) => { store.fx.compOn = on; engine.setCompressorParams({ ratio: on ? (store.fx.compRatio || 3.5) : 1, threshold: on ? (store.fx.compThreshold ?? -10) : 0 }); },
      onPreset: (k) => { store.fx.compOn = true; engine.setCompressorParams({ preset: k }); },
      params: [
        { label: 'Thr',   min: -36, max: 0, step: 1, get: () => store.fx.compThreshold, fmt: (v) => `${Math.round(v)}dB`, set: (v) => engine.setCompressorParams({ threshold: v }) },
        { label: 'Ratio', min: 1, max: 16, step: 0.5, get: () => store.fx.compRatio, fmt: (v) => `${Number(v).toFixed(1)}:1`, set: (v) => engine.setCompressorParams({ ratio: v }) },
        { label: 'Atk',   min: 0.001, max: 0.12, step: 0.002, get: () => store.fx.compAttack, fmt: (v) => `${Math.round(v * 1000)}ms`, set: (v) => engine.setCompressorParams({ attack: v }) },
      ],
    },
    {
      id: 'limiter', name: 'Brickwall Limiter', cat: 'dyn', presets: LIMITER_PRESETS,
      presetKey: () => store.fx.limiterPreset, isOn: () => store.fx.limiterOn !== false,
      toggle: (on) => engine.setLimiterParams({ on }),
      onPreset: (k) => engine.setLimiterParams({ preset: k }),
      params: [
        { label: 'Ceil', min: -12, max: 0, step: 0.1, get: () => store.fx.limiterCeiling, fmt: fmtDb, set: (v) => engine.setLimiterParams({ ceiling: v }) },
        { label: 'Rel',  min: 0.02, max: 0.35, step: 0.01, get: () => store.fx.limiterRelease, fmt: (v) => `${Math.round(v * 1000)}ms`, set: (v) => engine.setLimiterParams({ release: v }) },
      ],
    },
    {
      id: 'deess', name: 'De-Esser (HF Tame)', cat: 'dyn', presets: DEESS_PRESETS,
      presetKey: () => store.fx.deessPreset, isOn: () => !!store.fx.deessOn,
      toggle: (on) => engine.setDeEssParams({ on }),
      onPreset: (k) => engine.setDeEssParams({ preset: k }),
      params: [
        { label: 'Freq', min: 4000, max: 11000, step: 200, get: () => store.fx.deessFreq, fmt: fmtHz, set: (v) => engine.setDeEssParams({ freq: v, on: true }) },
        { label: 'Cut',  min: -10, max: 0, step: 0.5, get: () => store.fx.deessCut, fmt: fmtDb, set: (v) => engine.setDeEssParams({ cut: v, on: v < 0 }) },
      ],
    },
    {
      id: 'clip2', name: 'Multiband Soft Clipper', cat: 'dyn', presets: CLIPPER2_PRESETS,
      presetKey: () => store.fx.clip2Preset, isOn: () => !!store.fx.clip2On,
      toggle: (on) => engine.setClip2Params({ on }),
      onPreset: (k) => engine.setClip2Params({ preset: k }),
      params: [
        { label: 'Drive', min: 0, max: 1, step: 0.02, get: () => store.fx.clip2Drive, fmt: fmtPct, set: (v) => engine.setClip2Params({ drive: v, on: true }) },
        { label: 'Mix',   min: 0, max: 1, step: 0.02, get: () => store.fx.clip2Mix, fmt: fmtPct, set: (v) => engine.setClip2Params({ mix: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'trans', name: 'Transient Punch Shaper', cat: 'dyn', presets: TRANSIENT_PRESETS,
      presetKey: () => store.fx.transPreset, isOn: () => !!store.fx.transOn,
      toggle: (on) => engine.setTransientParams({ on }),
      onPreset: (k) => engine.setTransientParams({ preset: k }),
      params: [
        { label: 'Snap', min: -6, max: 7, step: 0.5, get: () => store.fx.transSnap, fmt: fmtDb, set: (v) => engine.setTransientParams({ snap: v, on: true }) },
        { label: 'Body', min: -6, max: 7, step: 0.5, get: () => store.fx.transBody, fmt: fmtDb, set: (v) => engine.setTransientParams({ body: v, on: true }) },
      ],
    },

    // ── MODULATION (8) ──
    {
      id: 'chorus', name: 'Studio Chorus', cat: 'mod', presets: CHORUS_PRESETS,
      presetKey: () => store.fx.chorusPreset, isOn: () => store.fx.chorusOn !== false,
      toggle: (on) => { store.fx.chorusOn = on; engine.setChorusParams({ mix: on ? (store.fx.chorusMix || 0.24) : 0 }); },
      onPreset: (k) => { store.fx.chorusOn = k !== 'off'; engine.setChorusParams({ preset: k }); },
      params: [
        { label: 'Rate', min: 0.1, max: 6, step: 0.1, get: () => store.fx.chorusRate, fmt: (v) => `${Number(v).toFixed(1)}Hz`, set: (v) => engine.setChorusParams({ rate: v }) },
        { label: 'Mix',  min: 0, max: 0.85, step: 0.01, get: () => store.fx.chorusMix, fmt: fmtPct, set: (v) => engine.setChorusParams({ mix: v }) },
      ],
    },
    {
      id: 'flanger', name: 'Studio Flanger', cat: 'mod', presets: FLANGER_PRESETS,
      presetKey: () => store.fx.flangerPreset, isOn: () => !!store.fx.flangerOn,
      toggle: (on) => engine.setFlangerParams({ on }),
      onPreset: (k) => engine.setFlangerParams({ preset: k }),
      params: [
        { label: 'Rate', min: 0.05, max: 4, step: 0.05, get: () => store.fx.flangerRate, fmt: (v) => `${Number(v).toFixed(2)}Hz`, set: (v) => engine.setFlangerParams({ rate: v, on: true }) },
        { label: 'Fdbk', min: 0, max: 0.82, step: 0.01, get: () => store.fx.flangerFeedback, fmt: fmtPct, set: (v) => engine.setFlangerParams({ feedback: v, on: true }) },
        { label: 'Mix',  min: 0, max: 0.9, step: 0.01, get: () => store.fx.flangerMix, fmt: fmtPct, set: (v) => engine.setFlangerParams({ mix: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'phaser', name: '4-Stage Phaser', cat: 'mod', presets: PHASER_PRESETS,
      presetKey: () => store.fx.phaserPreset, isOn: () => !!store.fx.phaserOn,
      toggle: (on) => engine.setPhaserParams({ on }),
      onPreset: (k) => engine.setPhaserParams({ preset: k }),
      params: [
        { label: 'Rate',  min: 0.1, max: 6, step: 0.05, get: () => store.fx.phaserRate, fmt: (v) => `${Number(v).toFixed(2)}Hz`, set: (v) => engine.setPhaserParams({ rate: v, on: true }) },
        { label: 'Depth', min: 100, max: 1800, step: 20, get: () => store.fx.phaserDepth, fmt: (v) => `${Math.round(v)}`, set: (v) => engine.setPhaserParams({ depth: v, on: true }) },
        { label: 'Mix',   min: 0, max: 0.9, step: 0.01, get: () => store.fx.phaserMix, fmt: fmtPct, set: (v) => engine.setPhaserParams({ mix: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'tremolo', name: 'Tremolo / Chopper', cat: 'mod', presets: TREMOLO_PRESETS,
      presetKey: () => store.fx.tremPreset, isOn: () => !!store.fx.tremOn,
      toggle: (on) => engine.setTremoloParams({ on }),
      onPreset: (k) => engine.setTremoloParams({ preset: k }),
      params: [
        { label: 'Rate',  min: 0.2, max: 14, step: 0.1, get: () => store.fx.tremRate, fmt: (v) => `${Number(v).toFixed(1)}Hz`, set: (v) => engine.setTremoloParams({ rate: v, on: true }) },
        { label: 'Depth', min: 0, max: 1, step: 0.01, get: () => store.fx.tremDepth, fmt: fmtPct, set: (v) => engine.setTremoloParams({ depth: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'autopan', name: 'Auto-Pan Stereo', cat: 'mod', presets: AUTOPAN_PRESETS,
      presetKey: () => store.fx.autopanPreset, isOn: () => !!store.fx.autopanOn,
      toggle: (on) => engine.setAutoPanParams({ on }),
      onPreset: (k) => engine.setAutoPanParams({ preset: k }),
      params: [
        { label: 'Rate',  min: 0.1, max: 10, step: 0.1, get: () => store.fx.autopanRate, fmt: (v) => `${Number(v).toFixed(1)}Hz`, set: (v) => engine.setAutoPanParams({ rate: v, on: true }) },
        { label: 'Depth', min: 0, max: 1, step: 0.02, get: () => store.fx.autopanDepth, fmt: fmtPct, set: (v) => engine.setAutoPanParams({ depth: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'ring', name: 'Ring Modulator', cat: 'mod', presets: RINGMOD_PRESETS,
      presetKey: () => store.fx.ringPreset, isOn: () => !!store.fx.ringOn,
      toggle: (on) => engine.setRingModParams({ on }),
      onPreset: (k) => engine.setRingModParams({ preset: k }),
      params: [
        { label: 'Freq', min: 30, max: 1200, step: 10, get: () => store.fx.ringFreq, fmt: fmtHz, set: (v) => engine.setRingModParams({ freq: v, on: true }) },
        { label: 'Mix',  min: 0, max: 1, step: 0.02, get: () => store.fx.ringMix, fmt: fmtPct, set: (v) => engine.setRingModParams({ mix: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'wah', name: 'Resonant Auto-Wah', cat: 'mod', presets: AUTOWAH_PRESETS,
      presetKey: () => store.fx.wahPreset, isOn: () => !!store.fx.wahOn,
      toggle: (on) => engine.setAutoWahParams({ on }),
      onPreset: (k) => engine.setAutoWahParams({ preset: k }),
      params: [
        { label: 'Rate', min: 0.2, max: 6, step: 0.1, get: () => store.fx.wahRate, fmt: (v) => `${Number(v).toFixed(1)}Hz`, set: (v) => engine.setAutoWahParams({ rate: v, on: true }) },
        { label: 'Mix',  min: 0, max: 1, step: 0.02, get: () => store.fx.wahMix, fmt: fmtPct, set: (v) => engine.setAutoWahParams({ mix: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'wow', name: 'Tape Wow & Flutter', cat: 'mod', presets: WOW_PRESETS,
      presetKey: () => store.fx.wowPreset, isOn: () => !!store.fx.wowOn,
      toggle: (on) => engine.setWowParams({ on }),
      onPreset: (k) => engine.setWowParams({ preset: k }),
      params: [
        { label: 'Rate', min: 0.2, max: 4, step: 0.1, get: () => store.fx.wowRate, fmt: (v) => `${Number(v).toFixed(1)}Hz`, set: (v) => engine.setWowParams({ rate: v, on: true }) },
        { label: 'Mix',  min: 0, max: 1, step: 0.02, get: () => store.fx.wowMix, fmt: fmtPct, set: (v) => engine.setWowParams({ mix: v, on: v > 0.01 }) },
      ],
    },

    // ── COLOR & TONE (10) ──
    {
      id: 'warmth', name: 'Soft Clipper / Tape', cat: 'color', presets: WARMTH_PRESETS,
      presetKey: () => store.fx.warmthPreset, isOn: () => store.fx.warmthOn !== false,
      toggle: (on) => { store.fx.warmthOn = on; engine.setWarmth(on ? (store.warmth.amount || 0.22) : 0); },
      onPreset: (k) => { store.fx.warmthOn = k !== 'clean'; engine.setWarmthPreset(k); store.emit('mixer-changed'); },
      params: [
        { label: 'Drive', min: 0, max: 1, step: 0.01, get: () => store.warmth.amount, fmt: fmtPct, set: (v) => { engine.setWarmth(v); store.emit('mixer-changed'); } },
      ],
    },
    {
      id: 'bitcrush', name: 'Lo-Fi Bitcrusher', cat: 'color', presets: BITCRUSH_PRESETS,
      presetKey: () => store.fx.bitPreset, isOn: () => !!store.fx.bitOn,
      toggle: (on) => engine.setBitcrushParams({ on }),
      onPreset: (k) => engine.setBitcrushParams({ preset: k }),
      params: [
        { label: 'Bits', min: 4, max: 16, step: 1, get: () => store.fx.bitDepth, fmt: (v) => `${Math.round(v)}b`, set: (v) => engine.setBitcrushParams({ bits: v, on: true }) },
        { label: 'Mix',  min: 0, max: 1, step: 0.01, get: () => store.fx.bitMix, fmt: fmtPct, set: (v) => engine.setBitcrushParams({ mix: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'vinyl', name: 'Vinyl Lo-Fi Texture', cat: 'color', presets: VINYL_PRESETS,
      presetKey: () => store.fx.vinylPreset, isOn: () => !!store.fx.vinylOn,
      toggle: (on) => engine.setVinylParams({ on }),
      onPreset: (k) => engine.setVinylParams({ preset: k }),
      params: [
        { label: 'Level', min: 0, max: 0.8, step: 0.02, get: () => store.fx.vinylLevel, fmt: fmtPct, set: (v) => engine.setVinylParams({ level: v, on: v > 0.01 }) },
        { label: 'Tone',  min: 1000, max: 9000, step: 200, get: () => store.fx.vinylTone, fmt: fmtHz, set: (v) => engine.setVinylParams({ tone: v, on: true }) },
      ],
    },
    {
      id: 'filter', name: 'Master Filter', cat: 'color', presets: FILTER_PRESETS,
      presetKey: () => store.fx.filterPreset, isOn: () => store.fx.filterOn !== false,
      toggle: (on) => { store.fx.filterOn = on; engine.setMasterFilter({ freq: on ? (store.fx.filterFreq ?? 20000) : 20000, q: on ? (store.fx.filterQ ?? 0.7) : 0.7 }); },
      onPreset: (k) => { store.fx.filterOn = true; engine.setMasterFilter({ preset: k }); },
      params: [
        { label: 'Cut', min: 120, max: 20000, step: 40, get: () => store.fx.filterFreq, fmt: fmtHz, set: (v) => engine.setMasterFilter({ freq: v }) },
        { label: 'Res', min: 0.5, max: 8, step: 0.1, get: () => store.fx.filterQ, fmt: (v) => Number(v).toFixed(1), set: (v) => engine.setMasterFilter({ q: v }) },
      ],
    },
    {
      id: 'sub', name: 'Sub-Bass Enhancer', cat: 'color', presets: SUB_PRESETS,
      presetKey: () => store.fx.subPreset, isOn: () => !!store.fx.subOn,
      toggle: (on) => engine.setSubParams({ on }),
      onPreset: (k) => engine.setSubParams({ preset: k }),
      params: [
        { label: 'Freq',  min: 40, max: 130, step: 2, get: () => store.fx.subFreq, fmt: fmtHz, set: (v) => engine.setSubParams({ freq: v, on: true }) },
        { label: 'Boost', min: 0, max: 9, step: 0.5, get: () => store.fx.subGain, fmt: fmtDb, set: (v) => engine.setSubParams({ gain: v, on: v > 0 }) },
      ],
    },
    {
      id: 'air', name: 'Air / Presence Exciter', cat: 'color', presets: AIR_PRESETS,
      presetKey: () => store.fx.airPreset, isOn: () => !!store.fx.airOn,
      toggle: (on) => engine.setAirParams({ on }),
      onPreset: (k) => engine.setAirParams({ preset: k }),
      params: [
        { label: 'Freq', min: 4000, max: 15000, step: 200, get: () => store.fx.airFreq, fmt: fmtHz, set: (v) => engine.setAirParams({ freq: v, on: true }) },
        { label: 'Air',  min: 0, max: 9, step: 0.5, get: () => store.fx.airGain, fmt: fmtDb, set: (v) => engine.setAirParams({ gain: v, on: v > 0 }) },
      ],
    },
    {
      id: 'mideq', name: 'Mid-Range Presence EQ', cat: 'color', presets: MIDEQ_PRESETS,
      presetKey: () => store.fx.mideqPreset, isOn: () => !!store.fx.mideqOn,
      toggle: (on) => engine.setMidEQParams({ on }),
      onPreset: (k) => engine.setMidEQParams({ preset: k }),
      params: [
        { label: 'Freq', min: 250, max: 4500, step: 50, get: () => store.fx.mideqFreq, fmt: fmtHz, set: (v) => engine.setMidEQParams({ freq: v, on: true }) },
        { label: 'Gain', min: -8, max: 8, step: 0.5, get: () => store.fx.mideqGain, fmt: fmtDb, set: (v) => engine.setMidEQParams({ gain: v, on: Math.abs(v) > 0 }) },
      ],
    },
    {
      id: 'rumble', name: 'DC & Rumble High-Pass', cat: 'color', presets: RUMBLE_PRESETS,
      presetKey: () => store.fx.rumblePreset, isOn: () => !!store.fx.rumbleOn,
      toggle: (on) => engine.setRumbleParams({ on }),
      onPreset: (k) => engine.setRumbleParams({ preset: k }),
      params: [
        { label: 'Cut', min: 20, max: 180, step: 2, get: () => store.fx.rumbleFreq, fmt: fmtHz, set: (v) => engine.setRumbleParams({ freq: v, on: true }) },
      ],
    },
    {
      id: 'tilt', name: 'Tilt Tone EQ', cat: 'color', presets: TILT_PRESETS,
      presetKey: () => store.fx.tiltPreset, isOn: () => !!store.fx.tiltOn,
      toggle: (on) => engine.setTiltParams({ on }),
      onPreset: (k) => engine.setTiltParams({ preset: k }),
      params: [
        { label: 'Tilt', min: -6, max: 6, step: 0.5, get: () => store.fx.tiltAmount, fmt: fmtDb, set: (v) => engine.setTiltParams({ amount: v, on: Math.abs(v) > 0 }) },
      ],
    },
    {
      id: 'trim', name: 'Output Trim & Phase', cat: 'color', presets: TRIM_PRESETS,
      presetKey: () => store.fx.trimPreset, isOn: () => store.fx.trimOn !== false,
      toggle: (on) => engine.setTrimParams({ on }),
      onPreset: (k) => engine.setTrimParams({ preset: k }),
      params: [
        { label: 'Gain', min: -12, max: 6, step: 0.5, get: () => store.fx.trimDb, fmt: fmtDb, set: (v) => engine.setTrimParams({ db: v, on: true }) },
      ],
    },
  ];

  fillSelect(masterSel, MASTER_CHAIN_PRESETS, store.fx.masterPreset);
  fillSelect(mxMasterPreset, MASTER_CHAIN_PRESETS, store.fx.masterPreset);
  fillSelect(eqPresetSel, EQ_PRESETS, store.fx.eqPreset);
  fillSelect(mxReverbPreset, REVERB_PRESETS, store.fx.reverbPreset);

  function renderCatBar() {
    if (!catBar) return;
    catBar.innerHTML = '';
    CATEGORIES.forEach((cat) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `era-filter-btn${activeCat === cat.id ? ' active' : ''}`;
      btn.textContent = cat.label;
      btn.addEventListener('click', () => {
        activeCat = cat.id;
        renderCatBar();
        renderPlugins();
      });
      catBar.appendChild(btn);
    });
  }

  function renderPlugins() {
    grid.innerHTML = '';
    const list = PLUGINS.filter((p) => {
      if (activeCat !== 'all' && p.cat !== activeCat) return false;
      if (searchText && !p.name.toLowerCase().includes(searchText) && !p.id.includes(searchText)) return false;
      return true;
    });

    list.forEach((plug) => {
      const card = document.createElement('div');
      card.className = `rack-fx-card fx-unit${plug.isOn() ? '' : ' is-bypassed'}`;
      card.dataset.plugin = plug.id;

      const head = document.createElement('div');
      head.className = 'rack-fx-head';

      const left = document.createElement('div');
      left.className = 'fx-title-wrap';
      const bypassBtn = document.createElement('button');
      bypassBtn.type = 'button';
      bypassBtn.className = `fx-bypass-btn${plug.isOn() ? ' on' : ''}`;
      bypassBtn.setAttribute('aria-pressed', String(plug.isOn()));
      bypassBtn.title = `Bypass / Enable ${plug.name}`;
      bypassBtn.textContent = plug.isOn() ? 'ON' : 'OFF';
      bypassBtn.addEventListener('click', () => {
        plug.toggle(!plug.isOn());
        renderPlugins();
      });
      const h3 = document.createElement('h3');
      h3.textContent = plug.name;
      left.append(bypassBtn, h3);

      const sel = document.createElement('select');
      sel.id = `fx-${plug.id}-preset`;
      sel.className = 'tb-select';
      sel.setAttribute('aria-label', `${plug.name} Preset`);
      fillSelect(sel, plug.presets, plug.presetKey());
      sel.addEventListener('change', () => {
        plug.onPreset(sel.value);
        syncAll();
        showToast(`${plug.name}: ${plug.presets[sel.value]?.name || sel.value}`);
      });

      head.append(left, sel);
      card.appendChild(head);

      plug.params.forEach((pr) => {
        const row = document.createElement('label');
        row.className = 'fx-slider-row';
        const sp = document.createElement('span');
        sp.textContent = pr.label;
        const inp = document.createElement('input');
        inp.type = 'range';
        inp.className = 'studio-slider';
        inp.min = String(pr.min);
        inp.max = String(pr.max);
        inp.step = String(pr.step);
        inp.value = String(pr.get() ?? pr.min);
        const out = document.createElement('output');
        out.textContent = pr.fmt(inp.value);
        bindSlider(inp, (v) => {
          pr.set(v);
          out.textContent = pr.fmt(v);
        });
        syncSlider(inp);
        row.append(sp, inp, out);
        card.appendChild(row);
      });

      grid.appendChild(card);
    });
  }

  function syncAll() {
    masterSel.value = store.fx.masterPreset;
    if (mxMasterPreset) mxMasterPreset.value = store.fx.masterPreset;
    eqPresetSel.value = store.fx.eqPreset;
    if (mxReverbPreset) mxReverbPreset.value = store.fx.reverbPreset;
    renderPlugins();
  }

  const applyMaster = (key) => {
    engine.applyMasterChainPreset(key);
    syncAll();
    showToast(`Applied FX Chain: ${MASTER_CHAIN_PRESETS[key]?.name || key}`, 'ok');
  };

  masterSel.addEventListener('change', () => applyMaster(masterSel.value));
  mxMasterPreset?.addEventListener('change', () => applyMaster(mxMasterPreset.value));
  mxReverbPreset?.addEventListener('change', () => {
    store.fx.reverbOn = mxReverbPreset.value !== 'off';
    engine.setReverbParams({ preset: mxReverbPreset.value });
    syncAll();
    showToast(`Reverb: ${REVERB_PRESETS[mxReverbPreset.value]?.name || mxReverbPreset.value}`);
  });
  eqPresetSel.addEventListener('change', () => {
    engine.setEQPreset(eqPresetSel.value);
    store.emit('mixer-changed');
    showToast(`EQ Preset: ${EQ_PRESETS[eqPresetSel.value]?.name || eqPresetSel.value}`);
  });

  searchInp?.addEventListener('input', () => {
    searchText = searchInp.value.trim().toLowerCase();
    renderPlugins();
  });

  resetAllBtn?.addEventListener('click', () => {
    engine.setAutoPanParams({ preset: 'off' });
    engine.setRingModParams({ preset: 'off' });
    engine.setAutoWahParams({ preset: 'off' });
    engine.setDoublerParams({ preset: 'off' });
    engine.setWowParams({ preset: 'off' });
    engine.setVinylParams({ preset: 'off' });
    engine.setDeEssParams({ preset: 'off' });
    engine.setMidEQParams({ preset: 'off' });
    engine.setRumbleParams({ preset: 'off' });
    engine.setTiltParams({ preset: 'flat' });
    engine.setBassMonoParams({ preset: 'off' });
    engine.setTransientParams({ preset: 'off' });
    engine.setClip2Params({ preset: 'off' });
    engine.setTrimParams({ preset: 'unity' });
    engine.applyMasterChainPreset('balanced');
    syncAll();
    showToast('Reset all 28 plugins to Balanced Studio', 'ok');
  });

  function tickMeter() {
    if (meterOut) {
      const peak = engine.isPlaying || engine.initialized ? engine.getTrackPeak('master') : 0;
      meterOut.textContent = `PK ${peak}%`;
    }
    requestAnimationFrame(tickMeter);
  }
  requestAnimationFrame(tickMeter);

  store.on('mixer-changed', syncAll);
  store.on('reset', syncAll);
  renderCatBar();
  renderPlugins();
  return { syncAll };
}
