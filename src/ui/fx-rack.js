/**
 * BeYou Studio — Studio FX Rack & Presets Console
 * Reverb, Delay, Compressor/Glue, Soft Clipper/Warmth, Chorus, Master Filter,
 * Parametric EQ Presets & 1-Click Master Chain Presets.
 */
import {
  REVERB_PRESETS,
  DELAY_PRESETS,
  COMP_PRESETS,
  WARMTH_PRESETS,
  CHORUS_PRESETS,
  FILTER_PRESETS,
  EQ_PRESETS,
  MASTER_CHAIN_PRESETS,
} from '../audio/fx-presets.js';
import { bindSlider, syncSlider, showToast } from './utils.js';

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

  const revSel = document.getElementById('fx-reverb-preset');
  const revDecay = document.getElementById('fx-reverb-decay');
  const revDamp = document.getElementById('fx-reverb-damp');
  const revMix = document.getElementById('fx-reverb-mix');
  const revDecayOut = document.getElementById('fx-reverb-decay-out');
  const revDampOut = document.getElementById('fx-reverb-damp-out');
  const revMixOut = document.getElementById('fx-reverb-mix-out');

  const dlySel = document.getElementById('fx-delay-preset');
  const dlyFb = document.getElementById('fx-delay-fb');
  const dlyTone = document.getElementById('fx-delay-tone');
  const dlyMix = document.getElementById('fx-delay-mix');
  const dlyFbOut = document.getElementById('fx-delay-fb-out');
  const dlyToneOut = document.getElementById('fx-delay-tone-out');
  const dlyMixOut = document.getElementById('fx-delay-mix-out');

  const compSel = document.getElementById('fx-comp-preset');
  const compThr = document.getElementById('fx-comp-thresh');
  const compRatio = document.getElementById('fx-comp-ratio');
  const compThrOut = document.getElementById('fx-comp-thresh-out');
  const compRatioOut = document.getElementById('fx-comp-ratio-out');

  const warmSel = document.getElementById('fx-warmth-preset');
  const warmAmt = document.getElementById('fx-warmth-amt');
  const warmAmtOut = document.getElementById('fx-warmth-amt-out');

  const chSel = document.getElementById('fx-chorus-preset');
  const chRate = document.getElementById('fx-chorus-rate');
  const chMix = document.getElementById('fx-chorus-mix');
  const chRateOut = document.getElementById('fx-chorus-rate-out');
  const chMixOut = document.getElementById('fx-chorus-mix-out');

  const fltSel = document.getElementById('fx-filter-preset');
  const fltFreq = document.getElementById('fx-filter-freq');
  const fltQ = document.getElementById('fx-filter-q');
  const fltFreqOut = document.getElementById('fx-filter-freq-out');
  const fltQOut = document.getElementById('fx-filter-q-out');

  // Also keep Mixer quick preset selectors synced
  const mxMasterPreset = document.getElementById('mx-master-preset');
  const mxReverbPreset = document.getElementById('mx-reverb-preset');

  if (!masterSel) return {};

  fillSelect(masterSel, MASTER_CHAIN_PRESETS, store.fx.masterPreset);
  fillSelect(mxMasterPreset, MASTER_CHAIN_PRESETS, store.fx.masterPreset);
  fillSelect(eqPresetSel, EQ_PRESETS, store.fx.eqPreset);
  fillSelect(revSel, REVERB_PRESETS, store.fx.reverbPreset);
  fillSelect(mxReverbPreset, REVERB_PRESETS, store.fx.reverbPreset);
  fillSelect(dlySel, DELAY_PRESETS, store.fx.delayPreset);
  fillSelect(compSel, COMP_PRESETS, store.fx.compPreset);
  fillSelect(warmSel, WARMTH_PRESETS, store.fx.warmthPreset);
  fillSelect(chSel, CHORUS_PRESETS, store.fx.chorusPreset);
  fillSelect(fltSel, FILTER_PRESETS, store.fx.filterPreset);

  function fmtHz(v) {
    const n = Number(v) || 0;
    return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${Math.round(n)}Hz`;
  }

  function syncAll() {
    const fx = store.fx;
    masterSel.value = fx.masterPreset;
    if (mxMasterPreset) mxMasterPreset.value = fx.masterPreset;
    eqPresetSel.value = fx.eqPreset;
    revSel.value = fx.reverbPreset;
    if (mxReverbPreset) mxReverbPreset.value = fx.reverbPreset;
    dlySel.value = fx.delayPreset;
    compSel.value = fx.compPreset;
    warmSel.value = fx.warmthPreset;
    chSel.value = fx.chorusPreset;
    fltSel.value = fx.filterPreset;

    revDecay.value = String(fx.reverbDecay); syncSlider(revDecay); revDecayOut.textContent = `${Number(fx.reverbDecay).toFixed(1)}s`;
    revDamp.value = String(fx.reverbDamp); syncSlider(revDamp); revDampOut.textContent = fmtHz(fx.reverbDamp);
    revMix.value = String(fx.reverbMix); syncSlider(revMix); revMixOut.textContent = `${Math.round(fx.reverbMix * 100)}%`;

    dlyFb.value = String(fx.delayFeedback); syncSlider(dlyFb); dlyFbOut.textContent = `${Math.round(fx.delayFeedback * 100)}%`;
    dlyTone.value = String(fx.delayTone); syncSlider(dlyTone); dlyToneOut.textContent = fmtHz(fx.delayTone);
    dlyMix.value = String(fx.delayMix); syncSlider(dlyMix); dlyMixOut.textContent = `${Math.round(fx.delayMix * 100)}%`;

    compThr.value = String(fx.compThreshold); syncSlider(compThr); compThrOut.textContent = `${Math.round(fx.compThreshold)}dB`;
    compRatio.value = String(fx.compRatio); syncSlider(compRatio); compRatioOut.textContent = `${Number(fx.compRatio).toFixed(1)}:1`;

    warmAmt.value = String(store.warmth.amount); syncSlider(warmAmt); warmAmtOut.textContent = `${Math.round(store.warmth.amount * 100)}%`;

    chRate.value = String(fx.chorusRate); syncSlider(chRate); chRateOut.textContent = `${Number(fx.chorusRate).toFixed(1)}Hz`;
    chMix.value = String(fx.chorusMix); syncSlider(chMix); chMixOut.textContent = `${Math.round(fx.chorusMix * 100)}%`;

    fltFreq.value = String(fx.filterFreq); syncSlider(fltFreq); fltFreqOut.textContent = fmtHz(fx.filterFreq);
    fltQ.value = String(fx.filterQ); syncSlider(fltQ); fltQOut.textContent = Number(fx.filterQ).toFixed(1);
  }

  const applyMaster = (key) => {
    engine.applyMasterChainPreset(key);
    syncAll();
    const nm = MASTER_CHAIN_PRESETS[key]?.name || key;
    showToast(`Applied FX Chain: ${nm}`, 'ok');
  };

  masterSel.addEventListener('change', () => applyMaster(masterSel.value));
  mxMasterPreset?.addEventListener('change', () => applyMaster(mxMasterPreset.value));

  eqPresetSel.addEventListener('change', () => {
    engine.setEQPreset(eqPresetSel.value);
    store.emit('mixer-changed');
    showToast(`EQ Preset: ${EQ_PRESETS[eqPresetSel.value]?.name || eqPresetSel.value}`);
  });

  const applyReverb = (key) => {
    engine.setReverbParams({ preset: key });
    syncAll();
    showToast(`Reverb: ${REVERB_PRESETS[key]?.name || key}`);
  };
  revSel.addEventListener('change', () => applyReverb(revSel.value));
  mxReverbPreset?.addEventListener('change', () => applyReverb(mxReverbPreset.value));

  bindSlider(revDecay, (v) => { engine.setReverbParams({ decay: v }); revDecayOut.textContent = `${v.toFixed(1)}s`; });
  bindSlider(revDamp, (v) => { engine.setReverbParams({ damp: v }); revDampOut.textContent = fmtHz(v); });
  bindSlider(revMix, (v) => { engine.setReverbParams({ mix: v }); revMixOut.textContent = `${Math.round(v * 100)}%`; });

  dlySel.addEventListener('change', () => {
    engine.setDelayParams({ preset: dlySel.value });
    syncAll();
    showToast(`Delay: ${DELAY_PRESETS[dlySel.value]?.name || dlySel.value}`);
  });
  bindSlider(dlyFb, (v) => { engine.setDelayParams({ feedback: v }); dlyFbOut.textContent = `${Math.round(v * 100)}%`; });
  bindSlider(dlyTone, (v) => { engine.setDelayParams({ tone: v }); dlyToneOut.textContent = fmtHz(v); });
  bindSlider(dlyMix, (v) => { engine.setDelayParams({ mix: v }); dlyMixOut.textContent = `${Math.round(v * 100)}%`; });

  compSel.addEventListener('change', () => {
    engine.setCompressorParams({ preset: compSel.value });
    syncAll();
    showToast(`Compressor: ${COMP_PRESETS[compSel.value]?.name || compSel.value}`);
  });
  bindSlider(compThr, (v) => { engine.setCompressorParams({ threshold: v }); compThrOut.textContent = `${Math.round(v)}dB`; });
  bindSlider(compRatio, (v) => { engine.setCompressorParams({ ratio: v }); compRatioOut.textContent = `${v.toFixed(1)}:1`; });

  warmSel.addEventListener('change', () => {
    engine.setWarmthPreset(warmSel.value);
    store.emit('mixer-changed');
    syncAll();
    showToast(`Saturation: ${WARMTH_PRESETS[warmSel.value]?.name || warmSel.value}`);
  });
  bindSlider(warmAmt, (v) => {
    engine.setWarmth(v);
    store.emit('mixer-changed');
    warmAmtOut.textContent = `${Math.round(v * 100)}%`;
  });

  chSel.addEventListener('change', () => {
    engine.setChorusParams({ preset: chSel.value });
    syncAll();
    showToast(`Chorus: ${CHORUS_PRESETS[chSel.value]?.name || chSel.value}`);
  });
  bindSlider(chRate, (v) => { engine.setChorusParams({ rate: v }); chRateOut.textContent = `${v.toFixed(1)}Hz`; });
  bindSlider(chMix, (v) => { engine.setChorusParams({ mix: v }); chMixOut.textContent = `${Math.round(v * 100)}%`; });

  fltSel.addEventListener('change', () => {
    engine.setMasterFilter({ preset: fltSel.value });
    syncAll();
    showToast(`Filter: ${FILTER_PRESETS[fltSel.value]?.name || fltSel.value}`);
  });
  bindSlider(fltFreq, (v) => { engine.setMasterFilter({ freq: v }); fltFreqOut.textContent = fmtHz(v); });
  bindSlider(fltQ, (v) => { engine.setMasterFilter({ q: v }); fltQOut.textContent = v.toFixed(1); });

  store.on('mixer-changed', syncAll);
  store.on('reset', syncAll);
  syncAll();
  return { syncAll };
}
