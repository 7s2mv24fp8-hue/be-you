/**
 * BeYou Studio — 52-Plugin Studio FX Rack & Presets Console
 * Dynamically renders all 52 live DSP plugins with presets, bypass LEDs,
 * search bar, category filters, A/B compare, Save/Load Custom Chain, Reset All FX, and live Master peak readout.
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
} from '../audio/fx-presets.js';
import { bindSlider, syncSlider, showToast } from './utils.js';

const CATEGORIES = [
  { id: 'all',   label: 'All (52)' },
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
  const abBtn = document.getElementById('fx-ab-btn');
  const saveChainBtn = document.getElementById('fx-save-chain');
  const loadChainBtn = document.getElementById('fx-load-chain');
  const grid = document.getElementById('fx-rack-grid');
  const meterOut = document.getElementById('fx-master-meter');
  const CUSTOM_CHAIN_KEY = 'beyou_custom_fx_chain_v1';

  let abState = 'A';
  let abSnapshot = null;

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

    // ── 8 MORE PRO PLUGINS (Total: 36) ──
    {
      id: 'haas', name: 'Stereo Haas Expander', cat: 'space', presets: HAAS_PRESETS,
      presetKey: () => store.fx.haasPreset, isOn: () => !!store.fx.haasOn,
      toggle: (on) => engine.setHaasParams({ on }),
      onPreset: (k) => engine.setHaasParams({ preset: k }),
      params: [
        { label: 'Delay', min: 0.001, max: 0.022, step: 0.001, get: () => store.fx.haasMs, fmt: (v) => `${Math.round(v * 1000)}ms`, set: (v) => engine.setHaasParams({ ms: v, on: true }) },
      ],
    },
    {
      id: 'comb', name: 'Comb Resonator', cat: 'space', presets: COMB_PRESETS,
      presetKey: () => store.fx.combPreset, isOn: () => !!store.fx.combOn,
      toggle: (on) => engine.setCombParams({ on }),
      onPreset: (k) => engine.setCombParams({ preset: k }),
      params: [
        { label: 'Time', min: 0.003, max: 0.028, step: 0.001, get: () => store.fx.combMs, fmt: (v) => `${Math.round(v * 1000)}ms`, set: (v) => engine.setCombParams({ ms: v, on: true }) },
        { label: 'Fdbk', min: 0, max: 0.72, step: 0.02, get: () => store.fx.combFeedback, fmt: fmtPct, set: (v) => engine.setCombParams({ feedback: v, on: true }) },
        { label: 'Mix',  min: 0, max: 0.9, step: 0.02, get: () => store.fx.combMix, fmt: fmtPct, set: (v) => engine.setCombParams({ mix: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'glue2', name: 'Sub Octave Glue', cat: 'dyn', presets: GLUE2_PRESETS,
      presetKey: () => store.fx.glue2Preset, isOn: () => !!store.fx.glue2On,
      toggle: (on) => engine.setGlue2Params({ on }),
      onPreset: (k) => engine.setGlue2Params({ preset: k }),
      params: [
        { label: 'Punch', min: 0, max: 7, step: 0.5, get: () => store.fx.glue2Punch, fmt: fmtDb, set: (v) => engine.setGlue2Params({ punch: v, on: true }) },
        { label: 'Scoop', min: -6, max: 0, step: 0.5, get: () => store.fx.glue2Scoop, fmt: fmtDb, set: (v) => engine.setGlue2Params({ scoop: v, on: true }) },
      ],
    },
    {
      id: 'exciter', name: 'Harmonic Air Exciter', cat: 'color', presets: EXCITER_PRESETS,
      presetKey: () => store.fx.exciterPreset, isOn: () => !!store.fx.exciterOn,
      toggle: (on) => engine.setExciterParams({ on }),
      onPreset: (k) => engine.setExciterParams({ preset: k }),
      params: [
        { label: 'Drive', min: 0, max: 1, step: 0.02, get: () => store.fx.exciterDrive, fmt: fmtPct, set: (v) => engine.setExciterParams({ drive: v, on: true }) },
        { label: 'Mix',   min: 0, max: 1, step: 0.02, get: () => store.fx.exciterMix, fmt: fmtPct, set: (v) => engine.setExciterParams({ mix: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'hpsweep', name: 'Resonant HP Sweep', cat: 'mod', presets: HPSWEEP_PRESETS,
      presetKey: () => store.fx.hpsweepPreset, isOn: () => !!store.fx.hpsweepOn,
      toggle: (on) => engine.setHpSweepParams({ on }),
      onPreset: (k) => engine.setHpSweepParams({ preset: k }),
      params: [
        { label: 'Cut', min: 20, max: 3500, step: 20, get: () => store.fx.hpsweepFreq, fmt: fmtHz, set: (v) => engine.setHpSweepParams({ freq: v, on: true }) },
        { label: 'Res', min: 0.5, max: 6, step: 0.1, get: () => store.fx.hpsweepQ, fmt: (v) => Number(v).toFixed(1), set: (v) => engine.setHpSweepParams({ q: v, on: true }) },
      ],
    },
    {
      id: 'notch', name: 'Notch Hum Killer', cat: 'color', presets: NOTCH_PRESETS,
      presetKey: () => store.fx.notchPreset, isOn: () => !!store.fx.notchOn,
      toggle: (on) => engine.setNotchParams({ on }),
      onPreset: (k) => engine.setNotchParams({ preset: k }),
      params: [
        { label: 'Freq', min: 40, max: 6000, step: 10, get: () => store.fx.notchFreq, fmt: fmtHz, set: (v) => engine.setNotchParams({ freq: v, on: true }) },
      ],
    },
    {
      id: 'tube', name: 'Warm Tube Preamp', cat: 'color', presets: TUBE_PRESETS,
      presetKey: () => store.fx.tubePreset, isOn: () => !!store.fx.tubeOn,
      toggle: (on) => engine.setTubeParams({ on }),
      onPreset: (k) => engine.setTubeParams({ preset: k }),
      params: [
        { label: 'Drive', min: 0, max: 1, step: 0.02, get: () => store.fx.tubeDrive, fmt: fmtPct, set: (v) => engine.setTubeParams({ drive: v, on: true }) },
        { label: 'Mix',   min: 0, max: 1, step: 0.02, get: () => store.fx.tubeMix, fmt: fmtPct, set: (v) => engine.setTubeParams({ mix: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'contour', name: 'Loudness Contour', cat: 'color', presets: CONTOUR_PRESETS,
      presetKey: () => store.fx.contourPreset, isOn: () => !!store.fx.contourOn,
      toggle: (on) => engine.setContourParams({ on }),
      onPreset: (k) => engine.setContourParams({ preset: k }),
      params: [
        { label: 'Curve', min: 0, max: 6, step: 0.5, get: () => store.fx.contourAmt, fmt: fmtDb, set: (v) => engine.setContourParams({ amount: v, on: v > 0 }) },
      ],
    },

    // ── 16 MORE PRO PLUGINS (Total: 52) ──
    {
      id: 'er_room', name: 'Early Reflections', cat: 'space', presets: ER_ROOM_PRESETS,
      presetKey: () => store.fx.erPreset, isOn: () => !!store.fx.erOn,
      toggle: (on) => engine.setErRoomParams({ on }), onPreset: (k) => engine.setErRoomParams({ preset: k }),
      params: [
        { label: 'Size', min: 0.004, max: 0.055, step: 0.002, get: () => store.fx.erMs, fmt: (v) => `${Math.round(v * 1000)}ms`, set: (v) => engine.setErRoomParams({ ms: v, on: true }) },
        { label: 'Mix',  min: 0, max: 0.9, step: 0.02, get: () => store.fx.erMix, fmt: fmtPct, set: (v) => engine.setErRoomParams({ mix: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'pingpong_tap', name: 'Stereo Tap Delay', cat: 'space', presets: PINGPONG_TAP_PRESETS,
      presetKey: () => store.fx.pptapPreset, isOn: () => !!store.fx.pptapOn,
      toggle: (on) => engine.setPingPongTapParams({ on }), onPreset: (k) => engine.setPingPongTapParams({ preset: k }),
      params: [
        { label: 'Time', min: 0.05, max: 0.6, step: 0.01, get: () => store.fx.pptapMs, fmt: (v) => `${Math.round(v * 1000)}ms`, set: (v) => engine.setPingPongTapParams({ ms: v, on: true }) },
        { label: 'Fdbk', min: 0, max: 0.72, step: 0.02, get: () => store.fx.pptapFeedback, fmt: fmtPct, set: (v) => engine.setPingPongTapParams({ feedback: v, on: true }) },
        { label: 'Mix',  min: 0, max: 0.9, step: 0.02, get: () => store.fx.pptapMix, fmt: fmtPct, set: (v) => engine.setPingPongTapParams({ mix: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'shimmer_air', name: 'Shimmer Air Diffuser', cat: 'space', presets: SHIMMER_AIR_PRESETS,
      presetKey: () => store.fx.shimPreset, isOn: () => !!store.fx.shimOn,
      toggle: (on) => engine.setShimmerParams({ on }), onPreset: (k) => engine.setShimmerParams({ preset: k }),
      params: [
        { label: 'Air', min: 0, max: 7, step: 0.5, get: () => store.fx.shimGain, fmt: fmtDb, set: (v) => engine.setShimmerParams({ gain: v, on: true }) },
        { label: 'Mix', min: 0, max: 0.9, step: 0.02, get: () => store.fx.shimMix, fmt: fmtPct, set: (v) => engine.setShimmerParams({ mix: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'plate_verb', name: 'Studio Plate Tone', cat: 'space', presets: PLATE_VERB_PRESETS,
      presetKey: () => store.fx.pverbPreset, isOn: () => !!store.fx.pverbOn,
      toggle: (on) => engine.setPlateVerbParams({ on }), onPreset: (k) => engine.setPlateVerbParams({ preset: k }),
      params: [
        { label: 'Tone', min: 1000, max: 9000, step: 150, get: () => store.fx.pverbTone, fmt: fmtHz, set: (v) => engine.setPlateVerbParams({ tone: v, on: true }) },
        { label: 'Mix',  min: 0, max: 0.9, step: 0.02, get: () => store.fx.pverbMix, fmt: fmtPct, set: (v) => engine.setPlateVerbParams({ mix: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'opto', name: 'Optical Leveler', cat: 'dyn', presets: OPTO_PRESETS,
      presetKey: () => store.fx.optoPreset, isOn: () => !!store.fx.optoOn,
      toggle: (on) => engine.setOptoParams({ on }), onPreset: (k) => engine.setOptoParams({ preset: k }),
      params: [
        { label: 'Thr',   min: -34, max: 0, step: 1, get: () => store.fx.optoThreshold, fmt: (v) => `${Math.round(v)}dB`, set: (v) => engine.setOptoParams({ threshold: v, on: true }) },
        { label: 'Ratio', min: 1, max: 8, step: 0.5, get: () => store.fx.optoRatio, fmt: (v) => `${Number(v).toFixed(1)}:1`, set: (v) => engine.setOptoParams({ ratio: v, on: true }) },
      ],
    },
    {
      id: 'busglue', name: 'Bus Glue Comp', cat: 'dyn', presets: BUSGLUE_PRESETS,
      presetKey: () => store.fx.bgluePreset, isOn: () => !!store.fx.bglueOn,
      toggle: (on) => engine.setBusGlueParams({ on }), onPreset: (k) => engine.setBusGlueParams({ preset: k }),
      params: [
        { label: 'Thr',   min: -34, max: 0, step: 1, get: () => store.fx.bglueThreshold, fmt: (v) => `${Math.round(v)}dB`, set: (v) => engine.setBusGlueParams({ threshold: v, on: true }) },
        { label: 'Ratio', min: 1, max: 12, step: 0.5, get: () => store.fx.bglueRatio, fmt: (v) => `${Number(v).toFixed(1)}:1`, set: (v) => engine.setBusGlueParams({ ratio: v, on: true }) },
      ],
    },
    {
      id: 'maximizer', name: 'Loudness Maximizer', cat: 'dyn', presets: MAXIMIZER_PRESETS,
      presetKey: () => store.fx.maxPreset, isOn: () => !!store.fx.maxOn,
      toggle: (on) => engine.setMaximizerParams({ on }), onPreset: (k) => engine.setMaximizerParams({ preset: k }),
      params: [
        { label: 'Boost', min: 0, max: 6, step: 0.5, get: () => store.fx.maxDb, fmt: fmtDb, set: (v) => engine.setMaximizerParams({ db: v, on: v > 0 }) },
      ],
    },
    {
      id: 'gate_chop', name: 'Rhythmic Gate Chop', cat: 'dyn', presets: GATE_CHOP_PRESETS,
      presetKey: () => store.fx.gatePreset, isOn: () => !!store.fx.gateOn,
      toggle: (on) => engine.setGateChopParams({ on }), onPreset: (k) => engine.setGateChopParams({ preset: k }),
      params: [
        { label: 'Rate',  min: 0.5, max: 16, step: 0.5, get: () => store.fx.gateRate, fmt: (v) => `${Number(v).toFixed(1)}Hz`, set: (v) => engine.setGateChopParams({ rate: v, on: true }) },
        { label: 'Depth', min: 0, max: 1, step: 0.02, get: () => store.fx.gateDepth, fmt: fmtPct, set: (v) => engine.setGateChopParams({ depth: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'rotary', name: 'Rotary Horn Spin', cat: 'mod', presets: ROTARY_PRESETS,
      presetKey: () => store.fx.rotPreset, isOn: () => !!store.fx.rotOn,
      toggle: (on) => engine.setRotaryParams({ on }), onPreset: (k) => engine.setRotaryParams({ preset: k }),
      params: [
        { label: 'Speed', min: 0.3, max: 10, step: 0.1, get: () => store.fx.rotRate, fmt: (v) => `${Number(v).toFixed(1)}Hz`, set: (v) => engine.setRotaryParams({ rate: v, on: true }) },
        { label: 'Depth', min: 0, max: 1, step: 0.02, get: () => store.fx.rotDepth, fmt: fmtPct, set: (v) => engine.setRotaryParams({ depth: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'ensemble', name: 'String Ensemble', cat: 'mod', presets: ENSEMBLE_PRESETS,
      presetKey: () => store.fx.ensPreset, isOn: () => !!store.fx.ensOn,
      toggle: (on) => engine.setEnsembleParams({ on }), onPreset: (k) => engine.setEnsembleParams({ preset: k }),
      params: [
        { label: 'Rate', min: 0.15, max: 3.5, step: 0.05, get: () => store.fx.ensRate, fmt: (v) => `${Number(v).toFixed(2)}Hz`, set: (v) => engine.setEnsembleParams({ rate: v, on: true }) },
        { label: 'Mix',  min: 0, max: 0.9, step: 0.02, get: () => store.fx.ensMix, fmt: fmtPct, set: (v) => engine.setEnsembleParams({ mix: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'vibrato', name: 'Tape Pitch Vibrato', cat: 'mod', presets: VIBRATO_PRESETS,
      presetKey: () => store.fx.vibPreset, isOn: () => !!store.fx.vibOn,
      toggle: (on) => engine.setVibratoParams({ on }), onPreset: (k) => engine.setVibratoParams({ preset: k }),
      params: [
        { label: 'Rate', min: 0.5, max: 8, step: 0.1, get: () => store.fx.vibRate, fmt: (v) => `${Number(v).toFixed(1)}Hz`, set: (v) => engine.setVibratoParams({ rate: v, on: true }) },
        { label: 'Mix',  min: 0, max: 1, step: 0.02, get: () => store.fx.vibMix, fmt: fmtPct, set: (v) => engine.setVibratoParams({ mix: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'stepfilt', name: 'Auto-Sweep Filter', cat: 'mod', presets: STEPFILT_PRESETS,
      presetKey: () => store.fx.sfiltPreset, isOn: () => !!store.fx.sfiltOn,
      toggle: (on) => engine.setStepFiltParams({ on }), onPreset: (k) => engine.setStepFiltParams({ preset: k }),
      params: [
        { label: 'Rate', min: 0.2, max: 8, step: 0.1, get: () => store.fx.sfiltRate, fmt: (v) => `${Number(v).toFixed(1)}Hz`, set: (v) => engine.setStepFiltParams({ rate: v, on: true }) },
        { label: 'Cut',  min: 300, max: 9000, step: 100, get: () => store.fx.sfiltFreq, fmt: fmtHz, set: (v) => engine.setStepFiltParams({ freq: v, on: true }) },
      ],
    },
    {
      id: 'cassette', name: 'Cassette Warm Deck', cat: 'color', presets: CASSETTE_PRESETS,
      presetKey: () => store.fx.cassPreset, isOn: () => !!store.fx.cassOn,
      toggle: (on) => engine.setCassetteParams({ on }), onPreset: (k) => engine.setCassetteParams({ preset: k }),
      params: [
        { label: 'Tone', min: 2000, max: 18000, step: 200, get: () => store.fx.cassCutoff, fmt: fmtHz, set: (v) => engine.setCassetteParams({ cutoff: v, on: true }) },
        { label: 'Bump', min: 0, max: 6, step: 0.2, get: () => store.fx.cassBump, fmt: fmtDb, set: (v) => engine.setCassetteParams({ bump: v, on: true }) },
      ],
    },
    {
      id: 'telephone', name: 'Telephone / Radio', cat: 'color', presets: TELEPHONE_PRESETS,
      presetKey: () => store.fx.telePreset, isOn: () => !!store.fx.teleOn,
      toggle: (on) => engine.setTelephoneParams({ on }), onPreset: (k) => engine.setTelephoneParams({ preset: k }),
      params: [
        { label: 'Freq', min: 500, max: 3500, step: 50, get: () => store.fx.teleFreq, fmt: fmtHz, set: (v) => engine.setTelephoneParams({ freq: v, on: true }) },
        { label: 'Mix',  min: 0, max: 1, step: 0.02, get: () => store.fx.teleMix, fmt: fmtPct, set: (v) => engine.setTelephoneParams({ mix: v, on: v > 0.01 }) },
      ],
    },
    {
      id: 'lofi_sub', name: 'Lo-Fi Sub Weight', cat: 'color', presets: LOFI_SUB_PRESETS,
      presetKey: () => store.fx.lsubPreset, isOn: () => !!store.fx.lsubOn,
      toggle: (on) => engine.setLoFiSubParams({ on }), onPreset: (k) => engine.setLoFiSubParams({ preset: k }),
      params: [
        { label: 'Freq',  min: 45, max: 140, step: 5, get: () => store.fx.lsubFreq, fmt: fmtHz, set: (v) => engine.setLoFiSubParams({ freq: v, on: true }) },
        { label: 'Boost', min: 0, max: 7, step: 0.5, get: () => store.fx.lsubGain, fmt: fmtDb, set: (v) => engine.setLoFiSubParams({ gain: v, on: v > 0 }) },
      ],
    },
    {
      id: 'presence', name: 'Vocal Presence EQ', cat: 'color', presets: PRESENCE_PRESETS,
      presetKey: () => store.fx.presPreset, isOn: () => !!store.fx.presOn,
      toggle: (on) => engine.setPresenceParams({ on }), onPreset: (k) => engine.setPresenceParams({ preset: k }),
      params: [
        { label: 'Freq',  min: 1800, max: 7500, step: 100, get: () => store.fx.presFreq, fmt: fmtHz, set: (v) => engine.setPresenceParams({ freq: v, on: true }) },
        { label: 'Focus', min: -5, max: 7, step: 0.5, get: () => store.fx.presGain, fmt: fmtDb, set: (v) => engine.setPresenceParams({ gain: v, on: Math.abs(v) > 0 }) },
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

  function applySnapshot(snap) {
    Object.assign(store.fx, JSON.parse(JSON.stringify(snap)));
    engine.setReverbParams({ decay: snap.reverbDecay, damp: snap.reverbDamp, mix: snap.reverbOn ? snap.reverbMix : 0 });
    engine.setDelayParams({ feedback: snap.delayFeedback, tone: snap.delayTone, mix: snap.delayOn ? snap.delayMix : 0 });
    engine.setCompressorParams({ threshold: snap.compOn ? snap.compThreshold : 0, ratio: snap.compOn ? snap.compRatio : 1, attack: snap.compAttack });
    engine.setChorusParams({ rate: snap.chorusRate, depth: snap.chorusDepth, mix: snap.chorusOn ? snap.chorusMix : 0 });
    engine.setMasterFilter({ type: snap.filterType, freq: snap.filterOn ? snap.filterFreq : 20000, q: snap.filterOn ? snap.filterQ : 0.7 });
    engine.setBitcrushParams({ bits: snap.bitDepth, mix: snap.bitMix, on: snap.bitOn });
    engine.setFlangerParams({ rate: snap.flangerRate, feedback: snap.flangerFeedback, mix: snap.flangerMix, on: snap.flangerOn });
    engine.setPhaserParams({ rate: snap.phaserRate, depth: snap.phaserDepth, mix: snap.phaserMix, on: snap.phaserOn });
    engine.setTremoloParams({ rate: snap.tremRate, depth: snap.tremDepth, on: snap.tremOn });
    engine.setWidthParams({ width: snap.widthAmount, on: snap.widthOn });
    engine.setSubParams({ freq: snap.subFreq, gain: snap.subGain, on: snap.subOn });
    engine.setAirParams({ freq: snap.airFreq, gain: snap.airGain, on: snap.airOn });
    engine.setLimiterParams({ ceiling: snap.limiterCeiling, release: snap.limiterRelease, on: snap.limiterOn });
    engine.setAutoPanParams({ rate: snap.autopanRate, depth: snap.autopanDepth, on: snap.autopanOn });
    engine.setRingModParams({ freq: snap.ringFreq, mix: snap.ringMix, on: snap.ringOn });
    engine.setAutoWahParams({ rate: snap.wahRate, freq: snap.wahFreq, depth: snap.wahDepth, mix: snap.wahMix, on: snap.wahOn });
    engine.setDoublerParams({ time: snap.doublerTime, mix: snap.doublerMix, on: snap.doublerOn });
    engine.setWowParams({ rate: snap.wowRate, depth: snap.wowDepth, mix: snap.wowMix, on: snap.wowOn });
    engine.setVinylParams({ level: snap.vinylLevel, tone: snap.vinylTone, on: snap.vinylOn });
    engine.setDeEssParams({ freq: snap.deessFreq, cut: snap.deessCut, on: snap.deessOn });
    engine.setMidEQParams({ freq: snap.mideqFreq, gain: snap.mideqGain, on: snap.mideqOn });
    engine.setRumbleParams({ freq: snap.rumbleFreq, on: snap.rumbleOn });
    engine.setTiltParams({ amount: snap.tiltAmount, on: snap.tiltOn });
    engine.setBassMonoParams({ freq: snap.bassmonoFreq, on: snap.bassmonoOn });
    engine.setTransientParams({ snap: snap.transSnap, body: snap.transBody, on: snap.transOn });
    engine.setClip2Params({ drive: snap.clip2Drive, mix: snap.clip2Mix, on: snap.clip2On });
    engine.setTrimParams({ db: snap.trimDb, flip: snap.phaseFlip, on: snap.trimOn });
    engine.setHaasParams({ ms: snap.haasMs, on: snap.haasOn });
    engine.setExciterParams({ drive: snap.exciterDrive, mix: snap.exciterMix, on: snap.exciterOn });
    engine.setHpSweepParams({ freq: snap.hpsweepFreq, q: snap.hpsweepQ, on: snap.hpsweepOn });
    engine.setNotchParams({ freq: snap.notchFreq, q: snap.notchQ, on: snap.notchOn });
    engine.setTubeParams({ drive: snap.tubeDrive, mix: snap.tubeMix, on: snap.tubeOn });
    engine.setCombParams({ ms: snap.combMs, feedback: snap.combFeedback, mix: snap.combMix, on: snap.combOn });
    engine.setGlue2Params({ punch: snap.glue2Punch, scoop: snap.glue2Scoop, on: snap.glue2On });
    engine.setContourParams({ amount: snap.contourAmt, on: snap.contourOn });
    engine.setErRoomParams({ ms: snap.erMs, mix: snap.erMix, on: snap.erOn });
    engine.setPingPongTapParams({ ms: snap.pptapMs, feedback: snap.pptapFeedback, mix: snap.pptapMix, on: snap.pptapOn });
    engine.setShimmerParams({ freq: snap.shimFreq, gain: snap.shimGain, ms: snap.shimMs, mix: snap.shimMix, on: snap.shimOn });
    engine.setPlateVerbParams({ ms: snap.pverbMs, feedback: snap.pverbFeedback, tone: snap.pverbTone, mix: snap.pverbMix, on: snap.pverbOn });
    engine.setOptoParams({ threshold: snap.optoThreshold, ratio: snap.optoRatio, on: snap.optoOn });
    engine.setBusGlueParams({ threshold: snap.bglueThreshold, ratio: snap.bglueRatio, attack: snap.bglueAttack, on: snap.bglueOn });
    engine.setMaximizerParams({ db: snap.maxDb, on: snap.maxOn });
    engine.setGateChopParams({ rate: snap.gateRate, depth: snap.gateDepth, on: snap.gateOn });
    engine.setRotaryParams({ rate: snap.rotRate, depth: snap.rotDepth, on: snap.rotOn });
    engine.setEnsembleParams({ rate: snap.ensRate, depth: snap.ensDepth, mix: snap.ensMix, on: snap.ensOn });
    engine.setVibratoParams({ rate: snap.vibRate, depth: snap.vibDepth, mix: snap.vibMix, on: snap.vibOn });
    engine.setStepFiltParams({ rate: snap.sfiltRate, depth: snap.sfiltDepth, freq: snap.sfiltFreq, on: snap.sfiltOn });
    engine.setCassetteParams({ cutoff: snap.cassCutoff, bump: snap.cassBump, on: snap.cassOn });
    engine.setTelephoneParams({ freq: snap.teleFreq, q: snap.teleQ, mix: snap.teleMix, on: snap.teleOn });
    engine.setLoFiSubParams({ freq: snap.lsubFreq, gain: snap.lsubGain, on: snap.lsubOn });
    engine.setPresenceParams({ freq: snap.presFreq, gain: snap.presGain, on: snap.presOn });
  }

  saveChainBtn?.addEventListener('click', () => {
    try {
      const payload = { fx: store.fx, warmth: store.warmth, eqBands: store.eqBands };
      localStorage.setItem(CUSTOM_CHAIN_KEY, JSON.stringify(payload));
      showToast('Saved custom 52-plugin FX chain', 'ok');
    } catch (_) { showToast('Could not save FX chain', 'error'); }
  });

  loadChainBtn?.addEventListener('click', () => {
    try {
      const raw = localStorage.getItem(CUSTOM_CHAIN_KEY);
      if (!raw) { showToast('No saved custom FX chain yet', 'info'); return; }
      const parsed = JSON.parse(raw);
      if (parsed?.fx) applySnapshot(parsed.fx);
      if (parsed?.warmth) { store.warmth = { ...parsed.warmth }; engine.setWarmth(store.fx.warmthOn === false ? 0 : (store.warmth.amount ?? 0.22)); }
      if (Array.isArray(parsed?.eqBands)) parsed.eqBands.forEach((b, i) => engine.setEQBand(i, b.gain || 0));
      syncAll();
      store.emit('mixer-changed');
      showToast('Loaded saved custom FX chain', 'ok');
    } catch (_) { showToast('Saved FX chain unreadable', 'error'); }
  });

  abBtn?.addEventListener('click', () => {
    if (abState === 'A') {
      abSnapshot = JSON.parse(JSON.stringify(store.fx));
      abSnapshot._warmthAmt = store.warmth?.amount ?? 0.22;
      abState = 'B';
      abBtn.textContent = 'B (Raw)';
      abBtn.setAttribute('aria-pressed', 'true');
      const bypass = { ...abSnapshot, reverbOn: false, delayOn: false, compOn: false, warmthOn: false, chorusOn: false, filterOn: false, bitOn: false, flangerOn: false, phaserOn: false, tremOn: false, widthOn: false, subOn: false, airOn: false, limiterOn: true, autopanOn: false, ringOn: false, wahOn: false, doublerOn: false, wowOn: false, vinylOn: false, deessOn: false, mideqOn: false, rumbleOn: false, tiltOn: false, bassmonoOn: false, transOn: false, clip2On: false, haasOn: false, exciterOn: false, hpsweepOn: false, notchOn: false, tubeOn: false, combOn: false, glue2On: false, contourOn: false, erOn: false, pptapOn: false, shimOn: false, pverbOn: false, optoOn: false, bglueOn: false, maxOn: false, gateOn: false, rotOn: false, ensOn: false, vibOn: false, sfiltOn: false, cassOn: false, teleOn: false, lsubOn: false, presOn: false };
      applySnapshot(bypass);
      engine.setWarmth(0);
      showToast('A/B: Raw Bypass (B)');
    } else {
      abState = 'A';
      abBtn.textContent = 'A/B';
      abBtn.setAttribute('aria-pressed', 'false');
      if (abSnapshot) {
        const savedWarmth = abSnapshot._warmthAmt;
        const cleanSnap = { ...abSnapshot };
        delete cleanSnap._warmthAmt;
        applySnapshot(cleanSnap);
        engine.setWarmth(cleanSnap.warmthOn === false ? 0 : (savedWarmth ?? 0.22));
      }
      showToast('A/B: Active FX Chain (A)', 'ok');
    }
    syncAll();
  });

  resetAllBtn?.addEventListener('click', () => {
    abState = 'A';
    if (abBtn) { abBtn.textContent = 'A/B'; abBtn.setAttribute('aria-pressed', 'false'); }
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
    engine.setHaasParams({ preset: 'off' });
    engine.setExciterParams({ preset: 'off' });
    engine.setHpSweepParams({ preset: 'off' });
    engine.setNotchParams({ preset: 'off' });
    engine.setTubeParams({ preset: 'off' });
    engine.setCombParams({ preset: 'off' });
    engine.setGlue2Params({ preset: 'off' });
    engine.setContourParams({ preset: 'off' });
    engine.setErRoomParams({ preset: 'off' });
    engine.setPingPongTapParams({ preset: 'off' });
    engine.setShimmerParams({ preset: 'off' });
    engine.setPlateVerbParams({ preset: 'off' });
    engine.setOptoParams({ preset: 'off' });
    engine.setBusGlueParams({ preset: 'off' });
    engine.setMaximizerParams({ preset: 'off' });
    engine.setGateChopParams({ preset: 'off' });
    engine.setRotaryParams({ preset: 'off' });
    engine.setEnsembleParams({ preset: 'off' });
    engine.setVibratoParams({ preset: 'off' });
    engine.setStepFiltParams({ preset: 'off' });
    engine.setCassetteParams({ preset: 'off' });
    engine.setTelephoneParams({ preset: 'off' });
    engine.setLoFiSubParams({ preset: 'off' });
    engine.setPresenceParams({ preset: 'off' });
    engine.applyMasterChainPreset('balanced');
    syncAll();
    showToast('Reset all 52 plugins to Balanced Studio', 'ok');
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
