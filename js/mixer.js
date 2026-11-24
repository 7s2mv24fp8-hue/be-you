/**
 * FL Studio Clone — Mixer
 * Canvas knobs, faders, VU meters, mute/solo
 */

class Mixer {
  constructor(containerEl, sequencer, audioEngine) {
    this.container = containerEl;
    this.sequencer = sequencer;
    this.engine = audioEngine;

    // Mixer channels (one per sequencer channel + master)
    this.channels = this._buildChannels();

    // VU animation
    this._vuLevels = Array(this.channels.length).fill(0);
    this._vuTargets = Array(this.channels.length).fill(0);
    this._vuAnimId = null;

    this.render();
    this._startVUAnimation();
  }

  _buildChannels() {
    const seqChannels = this.sequencer.channels.map((c, i) => ({
      name: c.name,
      color: c.color,
      volume: c.volume !== undefined ? Math.round(c.volume * 100) : 80,
      pan: c.pan !== undefined ? Math.round(c.pan * 100) : 0,
      muted: !!c.muted,
      solo: !!c.solo,
      seqIdx: i,
    }));
    const master = {
      name: 'Master',
      color: '#ffffff',
      volume: 85,
      pan: 0,
      muted: false,
      solo: false,
      seqIdx: -1,
      isMaster: true,
    };
    return [master, ...seqChannels];
  }

  syncChannels() {
    if (!this.sequencer) return;
    const existing = new Map();
    this.channels.forEach(c => {
      if (!c.isMaster) existing.set(c.seqIdx, c);
    });
    const master = this.channels.find(c => c.isMaster) || {
      name: 'Master',
      color: '#ffffff',
      volume: 85,
      pan: 0,
      muted: false,
      solo: false,
      seqIdx: -1,
      isMaster: true,
    };
    const seqChannels = this.sequencer.channels.map((c, i) => {
      const prev = existing.get(i);
      return {
        name: c.name,
        color: c.color || '#ffffff',
        volume: c.volume !== undefined ? Math.round(c.volume * 100) : (prev ? prev.volume : 80),
        pan: c.pan !== undefined ? Math.round(c.pan * 100) : (prev ? prev.pan : 0),
        muted: c.muted !== undefined ? !!c.muted : (prev ? prev.muted : false),
        solo: c.solo !== undefined ? !!c.solo : (prev ? prev.solo : false),
        seqIdx: i,
      };
    });
    this.channels = [master, ...seqChannels];
    this._vuLevels = Array(this.channels.length).fill(0);
    this._vuTargets = Array(this.channels.length).fill(0);
    this.render();
  }

  // ── Render ─────────────────────────────────────────────────────
  render() {
    this.container.innerHTML = '';

    this.channels.forEach((ch, idx) => {
      const strip = this._buildStrip(ch, idx);
      this.container.appendChild(strip);
    });
  }

  _buildStrip(ch, idx) {
    const strip = document.createElement('div');
    strip.className = `mixer-channel${ch.isMaster ? ' master' : ''}`;
    strip.dataset.idx = idx;

    // Color stripe
    const colorStripe = document.createElement('div');
    colorStripe.className = 'ch-color-stripe';
    colorStripe.style.background = ch.color;
    strip.appendChild(colorStripe);

    // Name
    const name = document.createElement('div');
    name.className = 'mixer-ch-name';
    name.textContent = ch.name;
    strip.appendChild(name);

    // VU meter
    const vuWrap = document.createElement('div');
    vuWrap.className = 'vu-wrap';
    const vuL = document.createElement('div');
    vuL.className = 'vu-bar';
    const vuFillL = document.createElement('div');
    vuFillL.className = 'vu-fill';
    vuFillL.id = `vu-${idx}-l`;
    vuL.appendChild(vuFillL);
    const vuR = document.createElement('div');
    vuR.className = 'vu-bar';
    const vuFillR = document.createElement('div');
    vuFillR.className = 'vu-fill';
    vuFillR.id = `vu-${idx}-r`;
    vuR.appendChild(vuFillR);
    vuWrap.appendChild(vuL);
    vuWrap.appendChild(vuR);
    strip.appendChild(vuWrap);

    // Pan knob
    const panWrap = document.createElement('div');
    panWrap.className = 'pan-wrap';
    const panLabel = document.createElement('div');
    panLabel.className = 'pan-label';
    panLabel.textContent = 'PAN';
    const panCanvas = document.createElement('canvas');
    panCanvas.width = 32; panCanvas.height = 32;
    panCanvas.style.cursor = 'ns-resize';
    panCanvas.dataset.idx = idx;
    panCanvas.dataset.type = 'pan';
    this._renderKnob(panCanvas, ch.pan, -100, 100, '#666');
    this._attachKnobDrag(panCanvas, ch, 'pan', -100, 100, () => {
      this._renderKnob(panCanvas, ch.pan, -100, 100, '#666');
      this._updatePanDisplay(panLabel, ch.pan);
    });
    panWrap.appendChild(panLabel);
    panWrap.appendChild(panCanvas);
    const panVal = document.createElement('div');
    panVal.className = 'pan-label';
    this._updatePanDisplay(panVal, ch.pan);
    panWrap.appendChild(panVal);
    strip.appendChild(panWrap);

    // Fader
    const faderWrap = document.createElement('div');
    faderWrap.className = 'fader-wrap';
    faderWrap.style.minHeight = '80px';

    const faderTrack = document.createElement('div');
    faderTrack.className = 'fader-track';
    faderTrack.style.height = '80px';

    const faderFill = document.createElement('div');
    faderFill.className = 'fader-fill';
    faderFill.id = `fader-fill-${idx}`;
    faderFill.style.height = `${ch.volume}%`;

    const faderThumb = document.createElement('div');
    faderThumb.className = 'fader-thumb';
    faderThumb.id = `fader-thumb-${idx}`;
    faderThumb.style.bottom = `calc(${ch.volume}% - 5px)`;

    faderTrack.appendChild(faderFill);
    faderTrack.appendChild(faderThumb);
    this._attachFaderDrag(faderTrack, faderThumb, faderFill, ch, idx);

    const faderValue = document.createElement('div');
    faderValue.className = 'fader-value';
    faderValue.id = `fader-val-${idx}`;
    faderValue.textContent = `${ch.volume}%`;

    this._updateFaderUI(faderFill, faderThumb, ch, idx);

    faderWrap.appendChild(faderTrack);
    faderWrap.appendChild(faderValue);
    strip.appendChild(faderWrap);

    // Mute/Solo
    const btns = document.createElement('div');
    btns.className = 'mixer-ch-btns';

    const muteBtn = document.createElement('button');
    muteBtn.className = `mix-btn${ch.muted ? ' muted' : ''}`;
    muteBtn.textContent = 'M';
    muteBtn.title = 'Mute';
    muteBtn.addEventListener('click', () => {
      ch.muted = !ch.muted;
      muteBtn.classList.toggle('muted', ch.muted);
      if (ch.seqIdx >= 0) this.sequencer.setChannelMute(ch.seqIdx, ch.muted);
      if (this.engine) {
        if (!this.engine.initialized && typeof this.engine.init === 'function') this.engine.init();
        if (ch.isMaster && this.engine.masterGain) {
          this.engine.masterGain.gain.value = ch.muted ? 0 : (ch.volume / 100) * 0.85;
        }
      }
    });

    const soloBtn = document.createElement('button');
    soloBtn.className = `mix-btn${ch.solo ? ' soloed' : ''}`;
    soloBtn.textContent = 'S';
    soloBtn.title = 'Solo';
    soloBtn.addEventListener('click', () => {
      ch.solo = !ch.solo;
      if (ch.seqIdx >= 0) {
        this.sequencer.setChannelSolo(ch.seqIdx, ch.solo);
        // Sync solo buttons visually across all channels in the mixer
        this.channels.forEach((otherCh, otherIdx) => {
          if (otherIdx !== idx && !otherCh.isMaster) otherCh.solo = false;
        });
        const allSoloBtns = this.container.querySelectorAll('.mixer-channel .mix-btn:last-child');
        allSoloBtns.forEach((btn, i) => {
          btn.classList.toggle('soloed', !!(this.channels[i] && this.channels[i].solo));
        });
      }
    });

    // Compact Send FX Controls (Reverb & Delay) for channel strips
    if (!ch.isMaster && ch.seqIdx >= 0) {
      if (typeof ch.reverbSend !== 'number') ch.reverbSend = 0;
      if (typeof ch.delaySend !== 'number') ch.delaySend = 0;
      if (this.engine && typeof this.engine.addTrack === 'function' && this.engine.ctx) {
        this.engine.addTrack(String(ch.seqIdx));
      }

      const sendBox = document.createElement('div');
      sendBox.className = 'mixer-sends';
      sendBox.style.cssText = 'display:flex;flex-direction:column;gap:3px;width:100%;padding:2px 4px;margin-top:2px;';

      const makeSendRow = (label, prop, sendKey) => {
        const row = document.createElement('label');
        row.style.cssText = 'display:flex;align-items:center;gap:4px;font-size:9px;color:var(--text-muted);cursor:pointer;';
        row.title = `${label} Send Amount`;
        const tag = document.createElement('span');
        tag.textContent = label;
        tag.style.cssText = 'min-width:22px;font-family:var(--font-mono);letter-spacing:0.4px;';
        const slider = document.createElement('input');
        slider.type = 'range';
        slider.min = '0';
        slider.max = '100';
        slider.value = String(ch[prop]);
        slider.style.cssText = 'width:100%;height:3px;accent-color:var(--accent-coral,#ff6e40);cursor:pointer;';
        slider.addEventListener('input', () => {
          ch[prop] = Number(slider.value);
          const seqCh = this.sequencer.channels[ch.seqIdx];
          if (seqCh) seqCh[prop] = ch[prop];
          if (this.engine && typeof this.engine.init === 'function' && !this.engine.initialized) {
            this.engine.init();
          }
          if (this.engine && typeof this.engine.setTrackSend === 'function') {
            this.engine.setTrackSend(String(ch.seqIdx), sendKey, ch[prop] / 100);
          }
        });
        row.appendChild(tag);
        row.appendChild(slider);
        return row;
      };

      sendBox.appendChild(makeSendRow('REV', 'reverbSend', 'reverb'));
      sendBox.appendChild(makeSendRow('DLY', 'delaySend', 'delay'));
      strip.appendChild(sendBox);
    }

    btns.appendChild(muteBtn);
    btns.appendChild(soloBtn);
    strip.appendChild(btns);

    return strip;
  }

  _updatePanDisplay(el, pan) {
    if (pan === 0) el.textContent = 'C';
    else if (pan < 0) el.textContent = `L${Math.abs(pan)}`;
    else el.textContent = `R${pan}`;
  }

  // ── Knob rendering ─────────────────────────────────────────────
  _renderKnob(canvas, value, min, max, color) {
    const ctx = canvas.getContext('2d');
    const cx = canvas.width / 2, cy = canvas.height / 2;
    const r = cx - 3;
    const normalized = (value - min) / (max - min);
    const startAngle = Math.PI * 0.75;
    const endAngle = Math.PI * 2.25;
    const angle = startAngle + normalized * (endAngle - startAngle);

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Track
    ctx.beginPath();
    ctx.arc(cx, cy, r, startAngle, endAngle);
    ctx.strokeStyle = '#2d2d2d';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Fill
    const fillColor = value === 0 ? '#555' : (color || '#ffffff');
    ctx.beginPath();
    ctx.arc(cx, cy, r, startAngle, angle);
    ctx.strokeStyle = fillColor;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Center dot
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#888';
    ctx.fill();

    // Indicator line
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + (r - 2) * Math.cos(angle), cy + (r - 2) * Math.sin(angle));
    ctx.strokeStyle = '#ddd';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  _attachKnobDrag(canvas, ch, prop, min, max, onChange) {
    let startY, startVal;

    const startDrag = (clientY) => {
      startY = clientY;
      startVal = ch[prop];
      if (this.engine && !this.engine.initialized && typeof this.engine.init === 'function') {
        this.engine.init();
      }
    };

    const moveDrag = (clientY) => {
      const delta = (startY - clientY) * 0.8;
      ch[prop] = Math.max(min, Math.min(max, Math.round(startVal + delta)));
      if (prop === 'volume') {
        if (ch.isMaster) {
          if (this.engine && !this.engine.initialized && typeof this.engine.init === 'function') this.engine.init();
          if (this.engine && this.engine.masterGain) {
            this.engine.masterGain.gain.value = (ch.volume / 100) * 0.85;
          }
          const masterValEl = document.getElementById('master-vol-val');
          if (masterValEl) masterValEl.textContent = `${ch.volume}%`;
        } else if (ch.seqIdx >= 0) {
          this.sequencer.setChannelVolume(ch.seqIdx, ch.volume / 100);
        }
      } else if (prop === 'pan' && ch.seqIdx >= 0) {
        this.sequencer.setChannelPan(ch.seqIdx, ch.pan / 100);
      }
      onChange();
    };

    canvas.addEventListener('mousedown', e => {
      startDrag(e.clientY);
      e.preventDefault();

      const onMove = (me) => moveDrag(me.clientY);
      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });

    canvas.addEventListener('touchstart', e => {
      if (e.touches.length > 0) startDrag(e.touches[0].clientY);
    }, { passive: true });
    canvas.addEventListener('touchmove', e => {
      if (e.touches.length > 0) moveDrag(e.touches[0].clientY);
    }, { passive: true });

    canvas.addEventListener('dblclick', () => {
      ch[prop] = prop === 'pan' ? 0 : 85;
      if (prop === 'volume') {
        if (ch.isMaster && this.engine.masterGain) {
          this.engine.masterGain.gain.value = (ch.volume / 100) * 0.85;
        } else if (ch.seqIdx >= 0) {
          this.sequencer.setChannelVolume(ch.seqIdx, ch.volume / 100);
        }
      } else if (prop === 'pan' && ch.seqIdx >= 0) {
        this.sequencer.setChannelPan(ch.seqIdx, ch.pan / 100);
      }
      onChange();
    });
  }

  _attachFaderDrag(track, thumb, fill, ch, idx) {
    let dragging = false;
    let startY, startVal;

    const startDrag = (clientY) => {
      dragging = true;
      startY = clientY;
      startVal = ch.volume;
      if (this.engine && !this.engine.initialized && typeof this.engine.init === 'function') {
        this.engine.init();
      }
    };

    const moveDrag = (clientY) => {
      if (!dragging) return;
      const trackRect = track.getBoundingClientRect();
      const trackH = trackRect.height || 80;
      const dy = startY - clientY;
      const pctDelta = (dy / trackH) * 100;
      ch.volume = Math.max(0, Math.min(130, Math.round(startVal + pctDelta)));
      this._updateFaderUI(fill, thumb, ch, idx);

      if (ch.isMaster) {
        if (this.engine && !this.engine.initialized && typeof this.engine.init === 'function') this.engine.init();
        if (this.engine && this.engine.masterGain) {
          this.engine.masterGain.gain.value = (ch.volume / 100) * 0.85;
        }
        const masterValEl = document.getElementById('master-vol-val');
        if (masterValEl) masterValEl.textContent = `${ch.volume}%`;
      } else if (ch.seqIdx >= 0) {
        this.sequencer.setChannelVolume(ch.seqIdx, ch.volume / 100);
        const row = document.querySelector(`.channel-row[data-channel-idx="${ch.seqIdx}"]`);
        const slider = row?.querySelector('.ch-vol-slider');
        if (slider) slider.value = ch.volume / 100;
      }
    };

    const endDrag = () => { dragging = false; };

    thumb.addEventListener('mousedown', e => {
      e.preventDefault();
      startDrag(e.clientY);

      const onMove = (me) => moveDrag(me.clientY);
      const onUp = () => {
        endDrag();
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });

    thumb.addEventListener('touchstart', e => {
      if (e.touches.length > 0) startDrag(e.touches[0].clientY);
    }, { passive: true });
    thumb.addEventListener('touchmove', e => {
      if (e.touches.length > 0) moveDrag(e.touches[0].clientY);
    }, { passive: true });
    thumb.addEventListener('touchend', endDrag);

    // Click on track
    track.addEventListener('click', e => {
      const rect = track.getBoundingClientRect();
      const y = e.clientY - rect.top;
      const h = rect.height || 80;
      ch.volume = Math.round((1 - y / h) * 130);
      ch.volume = Math.max(0, Math.min(130, ch.volume));
      this._updateFaderUI(fill, thumb, ch, idx);

      if (ch.isMaster) {
        if (this.engine && !this.engine.initialized && typeof this.engine.init === 'function') this.engine.init();
        if (this.engine && this.engine.masterGain) {
          this.engine.masterGain.gain.value = (ch.volume / 100) * 0.85;
        }
        const masterValEl = document.getElementById('master-vol-val');
        if (masterValEl) masterValEl.textContent = `${ch.volume}%`;
      } else if (ch.seqIdx >= 0) {
        this.sequencer.setChannelVolume(ch.seqIdx, ch.volume / 100);
        const row = document.querySelector(`.channel-row[data-channel-idx="${ch.seqIdx}"]`);
        const slider = row?.querySelector('.ch-vol-slider');
        if (slider) slider.value = ch.volume / 100;
      }
    });
  }

  _updateFaderUI(fill, thumb, ch, idx) {
    const pct = (ch.volume / 130) * 100;
    fill.style.height = `${pct}%`;
    thumb.style.bottom = `calc(${pct}% - 5px)`;
    const valEl = document.getElementById(`fader-val-${idx}`);
    if (valEl) valEl.textContent = `${ch.volume}%`;
  }

  // ── VU meter animation (Real AnalyserNode metering) ─────────────
  _startVUAnimation() {
    this.stopVU();
    const update = () => {
      this.channels.forEach((ch, idx) => {
        let target = 0;
        if (this.engine && typeof this.engine.getTrackPeak === 'function' && this.engine.ctx && (!ch.muted || ch.isMaster)) {
          const trackKey = ch.isMaster ? 'master' : String(ch.seqIdx);
          target = this.engine.getTrackPeak(trackKey);
          if (ch.isMaster) {
            target = Math.min(100, Math.round(target * ((ch.volume || 100) / 100)));
          }
        }
        this._vuTargets[idx] = target;
        const prev = this._vuLevels[idx] || 0;
        // Fast attack, smooth ballistics decay
        this._vuLevels[idx] = target >= prev ? target : Math.max(0, prev * 0.84);

        const lvl = Math.max(0, Math.min(100, this._vuLevels[idx]));
        const lEl = document.getElementById(`vu-${idx}-l`);
        const rEl = document.getElementById(`vu-${idx}-r`);
        if (lEl) lEl.style.height = `${lvl}%`;
        if (rEl) rEl.style.height = `${lvl}%`;
      });

      this._vuAnimId = requestAnimationFrame(update);
    };
    this._vuAnimId = requestAnimationFrame(update);
  }

  stopVU() {
    if (this._vuAnimId) cancelAnimationFrame(this._vuAnimId);
  }
}

window.Mixer = Mixer;
