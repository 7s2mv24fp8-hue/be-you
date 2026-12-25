/**
 * BeYou Studio — Multi-Track Mixer, Real-Time VU Meters, 3-Band Channel EQ & Master Processor
 */
import { bindSlider, formatDb } from './utils.js';

export function initMixerUI({ store, engine }) {
  const stripsContainer = document.getElementById('mixer-strips');
  const eqBandsRow = document.getElementById('mx-eq-bands');
  const eqResetBtn = document.getElementById('mx-eq-reset');
  const warmthModeSelect = document.getElementById('mx-warmth-mode');
  const warmthAmountInput = document.getElementById('mx-warmth-amount');
  const warmthReadout = document.getElementById('mx-warmth-readout');

  const meterElements = new Map();

  function renderMasterRack() {
    warmthModeSelect.value = store.warmth?.mode || 'warm';
    warmthAmountInput.value = String(store.warmth?.amount ?? 0.22);
    warmthReadout.textContent = `${Math.round((store.warmth?.amount ?? 0.22) * 100)}%`;

    eqBandsRow.innerHTML = '';
    (store.eqBands || []).forEach((band, idx) => {
      const col = document.createElement('div');
      col.className = 'eq-band-col';

      const lbl = document.createElement('span');
      lbl.className = 'eq-band-label';
      lbl.textContent = band.label;

      const slider = document.createElement('input');
      slider.type = 'range';
      slider.className = 'vertical-range';
      slider.min = '-12';
      slider.max = '12';
      slider.step = '0.5';
      slider.value = String(band.gain || 0);
      slider.setAttribute('aria-label', `${band.label} ${band.freq} Hz gain`);

      const dbOut = document.createElement('span');
      dbOut.className = 'eq-band-db';
      dbOut.textContent = `${band.gain > 0 ? '+' : ''}${Number(band.gain || 0).toFixed(1)}`;

      const freqEl = document.createElement('span');
      freqEl.className = 'eq-band-freq';
      freqEl.textContent = band.freq >= 1000 ? `${(band.freq / 1000).toFixed(1)}k` : `${band.freq}`;

      slider.addEventListener('input', () => {
        const db = Number(slider.value);
        engine.setEQBand(idx, db);
        dbOut.textContent = `${db > 0 ? '+' : ''}${db.toFixed(1)}`;
      });

      col.append(lbl, slider, dbOut, freqEl);
      eqBandsRow.appendChild(col);
    });
  }

  warmthModeSelect.addEventListener('change', () => {
    const mode = warmthModeSelect.value;
    store.warmth.mode = mode;
    if (engine.warmthShaper) {
      const driveMap = { soft: 12, warm: 20, crunch: 40 };
      engine.warmthShaper.curve = engine._makeSoftSatCurve(driveMap[mode] || 18);
    }
  });

  bindSlider(warmthAmountInput, (val) => {
    engine.setWarmth(val);
    warmthReadout.textContent = `${Math.round(val * 100)}%`;
  });

  eqResetBtn.addEventListener('click', () => {
    (store.eqBands || []).forEach((_b, idx) => engine.setEQBand(idx, 0));
    renderMasterRack();
  });

  function renderStrips() {
    stripsContainer.innerHTML = '';
    meterElements.clear();

    // Master Strip
    const master = document.createElement('div');
    master.className = 'mixer-strip master-strip';
    master.style.setProperty('--strip-color', '#ff7a18');

    const mTitle = document.createElement('div');
    mTitle.className = 'strip-title';
    mTitle.textContent = 'Master';

    const mCenter = document.createElement('div');
    mCenter.className = 'strip-meter-fader';

    const mRail = document.createElement('div');
    mRail.className = 'vu-rail';
    const mVu = document.createElement('div');
    mVu.className = 'vu-bar';
    mRail.appendChild(mVu);
    meterElements.set('master', mVu);

    const mFader = document.createElement('input');
    mFader.type = 'range';
    mFader.className = 'fader-tall';
    mFader.min = '0';
    mFader.max = '1.2';
    mFader.step = '0.01';
    mFader.value = String(store.masterVolume);
    mFader.setAttribute('aria-label', 'Master Fader');

    const mDb = document.createElement('div');
    mDb.className = 'strip-readout';
    mDb.textContent = formatDb(store.masterVolume);

    mFader.addEventListener('input', () => {
      const v = Number(mFader.value);
      engine.setMasterVolume(v);
      mDb.textContent = formatDb(v);
      store.emit('mixer-changed');
    });

    mCenter.append(mRail, mFader);
    master.append(mTitle, mCenter, mDb);
    stripsContainer.appendChild(master);

    // Track Strips
    store.channels.forEach((ch, idx) => {
      const strip = document.createElement('div');
      strip.className = 'mixer-strip';
      strip.style.setProperty('--strip-color', ch.color || '#38bdf8');

      const title = document.createElement('div');
      title.className = 'strip-title';
      title.textContent = ch.name;

      const center = document.createElement('div');
      center.className = 'strip-meter-fader';

      const rail = document.createElement('div');
      rail.className = 'vu-rail';
      const vu = document.createElement('div');
      vu.className = 'vu-bar';
      rail.appendChild(vu);
      meterElements.set(String(idx), vu);

      const fader = document.createElement('input');
      fader.type = 'range';
      fader.className = 'fader-tall';
      fader.min = '0';
      fader.max = '1.25';
      fader.step = '0.01';
      fader.value = String(ch.volume ?? 0.85);
      fader.setAttribute('aria-label', `${ch.name} volume`);

      const dbEl = document.createElement('div');
      dbEl.className = 'strip-readout';
      dbEl.textContent = formatDb(ch.volume ?? 0.85);

      fader.addEventListener('input', () => {
        ch.volume = Number(fader.value);
        dbEl.textContent = formatDb(ch.volume);
        engine.syncTracksFromStore();
      });

      center.append(rail, fader);

      const controls = document.createElement('div');
      controls.className = 'strip-controls';

      const mkMiniSlider = (labelText, min, max, step, val, onInput) => {
        const row = document.createElement('label');
        row.className = 'strip-mini-row';
        const span = document.createElement('span');
        span.textContent = labelText;
        const inp = document.createElement('input');
        inp.type = 'range';
        inp.className = 'studio-slider';
        inp.min = String(min);
        inp.max = String(max);
        inp.step = String(step);
        inp.value = String(val);
        bindSlider(inp, onInput);
        row.append(span, inp);
        return row;
      };

      if (!ch.eq) ch.eq = { low: 0, mid: 0, high: 0 };

      controls.append(
        mkMiniSlider('PAN', -1, 1, 0.02, ch.pan || 0, (v) => { ch.pan = v; engine.syncTracksFromStore(); }),
        mkMiniSlider('LOW', -12, 12, 0.5, ch.eq.low || 0, (v) => { ch.eq.low = v; engine.syncTracksFromStore(); }),
        mkMiniSlider('MID', -12, 12, 0.5, ch.eq.mid || 0, (v) => { ch.eq.mid = v; engine.syncTracksFromStore(); }),
        mkMiniSlider('HI',  -12, 12, 0.5, ch.eq.high || 0, (v) => { ch.eq.high = v; engine.syncTracksFromStore(); }),
        mkMiniSlider('CUT', 200, 18000, 100, ch.filterFreq ?? 18000, (v) => { ch.filterFreq = v; engine.syncTracksFromStore(); }),
        mkMiniSlider('DRV', 0, 1, 0.02, ch.drive || 0, (v) => { ch.drive = v; engine.syncTracksFromStore(); }),
        mkMiniSlider('REV', 0, 1, 0.02, ch.reverbSend || 0, (v) => { ch.reverbSend = v; engine.syncTracksFromStore(); }),
        mkMiniSlider('DLY', 0, 1, 0.02, ch.delaySend || 0, (v) => { ch.delaySend = v; engine.syncTracksFromStore(); })
      );

      const btnRow = document.createElement('div');
      btnRow.className = 'strip-btn-row';
      const muteBtn = document.createElement('button');
      muteBtn.type = 'button';
      muteBtn.className = `rack-ms-btn${ch.muted ? ' muted' : ''}`;
      muteBtn.textContent = 'M';
      muteBtn.addEventListener('click', () => {
        ch.muted = !ch.muted;
        engine.syncTracksFromStore();
        store.emit('mixer-changed');
        renderStrips();
      });
      const soloBtn = document.createElement('button');
      soloBtn.type = 'button';
      soloBtn.className = `rack-ms-btn${ch.solo ? ' soloed' : ''}`;
      soloBtn.textContent = 'S';
      soloBtn.addEventListener('click', () => {
        ch.solo = !ch.solo;
        engine.syncTracksFromStore();
        store.emit('mixer-changed');
        renderStrips();
      });
      btnRow.append(muteBtn, soloBtn);

      strip.append(title, center, dbEl, controls, btnRow);
      stripsContainer.appendChild(strip);
    });
  }

  function meterTick() {
    meterElements.forEach((barEl, id) => {
      const peak = engine.isPlaying || engine.initialized ? engine.getTrackPeak(id) : 0;
      barEl.style.setProperty('--level', String((peak / 100).toFixed(3)));
    });
    requestAnimationFrame(meterTick);
  }
  requestAnimationFrame(meterTick);

  store.on('channels-changed', renderStrips);
  store.on('mixer-changed', () => {
    renderMasterRack();
    renderStrips();
  });
  store.on('reset', () => {
    renderMasterRack();
    renderStrips();
  });

  renderMasterRack();
  renderStrips();
  return { renderStrips };
}
