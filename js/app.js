/**
 * FL Studio Clone — App Bootstrap
 * Wires all modules together, manages global state
 */

class FLStudioApp {
  constructor() {
    // Core modules
    this.audioEngine = window.audioEngine || new AudioEngine();
    this.sequencer   = new Sequencer(this.audioEngine);
    this.pianoRoll   = null;
    this.mixer       = null;
    this.playlist    = null;
    this.autoTune    = null;
    this.recorder    = null;
    this.musicAI     = null;
    this.aiProducer  = null;
    this.drumMachine = null;
    this.audioEditor = null;

    // UI state
    this.activeTab    = 'piano-roll';
    this.isRecording  = false;
    this.playbarPos   = 0;
    this._recTimerInterval = null;
    this._micLevelRafId    = null;
    this._pitchGraphRafId  = null;
    this._formantOn        = true;

    this._init();
  }


  _init() {
    this._renderStepHeaders(this.sequencer.steps);
    this._buildChannelRack();
    this._buildPianoRoll();
    this._buildMixer();
    this._buildPlaylist();
    this._initRecording();
    this._bindTransport();
    this._bindTabs();
    this._bindBPM();
    this._bindProjectTitle();
    this._bindMasterKnobs();
    this._bindKeyboard();
    this._bindChannelContextMenu();
    this._bindBottomResize();
    this._initAIMusic();
    this._initAIProducer();
    this._initBackendIntegration();
    this._initDrumMachine();
    this._initAudioEditor();
    this._initGlobalDropZone();
    this._bindStudioTools();

    this._bindExtendPatternModal();
    this._bindQuickStartLauncher();
    this._bindFileMenu();
    this._bindAICopilotDrawer();
    this._bindRackQuickBarToggles();
    this._bindPlaylistAutoArrange();
    this._initElectronIntegration();

    // Sequencer callbacks
    this.sequencer.onStep = (step, songStep) => this._onStep(step, songStep);
    this.sequencer.onStop = () => this._onStop();
    this.sequencer.onPause = (step, songStep) => this._onPause(step, songStep);
    this.sequencer.onResume = (step, songStep) => this._onResume(step, songStep);
    this.sequencer.onPatternChange = () => this._refreshChannelRack();

    // Init position display
    this._updatePositionDisplay(0);

    // Bind Audio Engine Status & Universal Audio Unlocker
    this._bindAudioStatus();

    // Sync Channel Rack horizontal scroll with step headers
    const channelsList = document.getElementById('channels-list');
    const rackStepHeadersWrap = document.getElementById('rack-step-headers-wrap') || document.getElementById('rack-step-headers');
    if (channelsList && rackStepHeadersWrap) {
      channelsList.addEventListener('scroll', () => {
        rackStepHeadersWrap.scrollLeft = channelsList.scrollLeft;
      }, { passive: true });
    }

    showToast('BeYou Studio loaded — Press Space to play!', 3000);
  }

  // ── Step Headers & Pattern Length ──────────────────────────────
  _renderStepHeaders(numSteps) {
    const container = document.getElementById('rack-step-headers');
    if (!container) return;
    numSteps = numSteps || (this.sequencer ? this.sequencer.steps : 16);
    const curCount = container.children.length;

    if (curCount < numSteps) {
      for (let i = curCount + 1; i <= numSteps; i++) {
        const d = document.createElement('div');
        const isBeatStart = (i % 4 === 1);
        d.style.cssText = `min-width:20px;max-width:26px;width:22px;height:12px;display:flex;align-items:center;justify-content:center;flex-shrink:0;${isBeatStart ? 'border-left:1px solid rgba(255,255,255,0.18);' : ''}`;
        d.className = 'rack-step-num-slide-in';
        if (isBeatStart) {
          const dot = document.createElement('span');
          dot.style.cssText = 'width:4px;height:4px;border-radius:50%;background:#ff7700;display:inline-block;opacity:0.85;';
          d.appendChild(dot);
        }
        container.appendChild(d);
      }
    } else if (curCount > numSteps) {
      while (container.children.length > numSteps) {
        container.removeChild(container.lastElementChild || container.lastChild);
      }
    } else if (curCount === 0) {
      container.innerHTML = '';
      container.style.cssText = 'display:flex;gap:2px;padding:0 4px;width:max-content;';
      for (let i = 1; i <= numSteps; i++) {
        const d = document.createElement('div');
        const isBeatStart = (i % 4 === 1);
        d.style.cssText = `min-width:20px;max-width:26px;width:22px;height:12px;display:flex;align-items:center;justify-content:center;flex-shrink:0;${isBeatStart ? 'border-left:1px solid rgba(255,255,255,0.18);' : ''}`;
        if (isBeatStart) {
          const dot = document.createElement('span');
          dot.style.cssText = 'width:4px;height:4px;border-radius:50%;background:#ff7700;display:inline-block;opacity:0.85;';
          d.appendChild(dot);
        }
        container.appendChild(d);
      }
    }
  }

  _updateChannelRackStepsSmoothly(newSteps, oldSteps, isRepeat) {
    this.sequencer.channels.forEach((ch, ci) => {
      const row = document.querySelector(`.channel-row[data-channel-idx="${ci}"]`);
      if (!row) return;
      const stepsContainer = row.querySelector('.steps-container');
      if (!stepsContainer) return;

      const currentCount = stepsContainer.children.length;

      if (newSteps > currentCount) {
        // Append new step buttons smoothly with keyframe animation
        const frag = document.createDocumentFragment();
        for (let si = currentCount; si < newSteps; si++) {
          const btn = document.createElement('button');
          btn.className = `step-btn${si % 4 === 0 ? ' beat-marker' : ''} step-btn-slide-in`;
          btn.dataset.step = si;
          btn.dataset.channelIdx = ci;
          this._updateStepBtn(btn, ch, si);

          // Right-click for velocity
          btn.addEventListener('contextmenu', e => {
            e.preventDefault();
            showContextMenu([
              { label: `Velocity: High (100%)`, action: () => { this.sequencer.setStepVelocity(ci, si, 1.0);  this._updateStepBtn(btn, ch, si); } },
              { label: `Velocity: Med (65%)`,   action: () => { this.sequencer.setStepVelocity(ci, si, 0.65); this._updateStepBtn(btn, ch, si); } },
              { label: `Velocity: Low (35%)`,   action: () => { this.sequencer.setStepVelocity(ci, si, 0.35); this._updateStepBtn(btn, ch, si); } },
              'separator',
              { label: ' Randomize channel', action: () => { this.sequencer.randomizeChannel(ci); this._refreshChannelRack(); } },
              { label: ' Clear channel',     action: () => { this.sequencer.clearChannel(ci); this._refreshChannelRack(); } },
              { label: ' Clone channel',     action: () => { this.cloneChannel(ci); } },
            ], e.clientX, e.clientY);
          });

          // Click toggles step
          btn.addEventListener('click', () => {
            if (this.audioEngine) this.audioEngine.resume();
            const wasOn = ch.steps[si];
            this.sequencer.toggleStep(ci, si);
            this._updateStepBtn(btn, ch, si);
            if (!wasOn && ch.steps[si] && this.audioEngine) {
              this.audioEngine.triggerChannel(ch.name, 0, (ch.velocity[si] || 0.8) * (ch.volume || 1));
            }
          });

          frag.appendChild(btn);
        }
        stepsContainer.appendChild(frag);
      } else if (newSteps < currentCount) {
        // Remove excess buttons from end
        while (stepsContainer.children.length > newSteps) {
          stepsContainer.removeChild(stepsContainer.lastElementChild || stepsContainer.lastChild);
        }
      }

      // If repeat was used or existing buttons need state refresh
      for (let si = 0; si < Math.min(newSteps, currentCount); si++) {
        const btn = stepsContainer.children[si];
        if (btn) this._updateStepBtn(btn, ch, si);
      }
    });
  }

  setPatternLength(newSteps, options = {}) {
    newSteps = parseInt(newSteps, 10) || 16;
    newSteps = Math.max(8, Math.min(128, newSteps));
    const oldSteps = this.sequencer.steps || 16;

    const duplicateToggle = document.getElementById('rack-extend-duplicate-toggle');
    const isRepeat = options.repeat !== undefined ? !!options.repeat : (duplicateToggle ? duplicateToggle.checked : true);

    this.sequencer.extendPattern(newSteps, { ...options, repeat: isRepeat, skipDOMRebuild: true });
    this._renderStepHeaders(newSteps);

    const channelsList = document.getElementById('channels-list');
    const rows = channelsList ? channelsList.querySelectorAll('.channel-row') : [];

    if (rows.length === this.sequencer.channels.length && rows.length > 0) {
      this._updateChannelRackStepsSmoothly(newSteps, oldSteps, isRepeat);
    } else {
      this._buildChannelRack();
    }

    if (this.pianoRoll && typeof this.pianoRoll.setSteps === 'function') {
      this.pianoRoll.setSteps(newSteps);
    }

    const select = document.getElementById('rack-step-length-select');
    if (select) {
      let opt = select.querySelector(`option[value="${newSteps}"]`);
      if (!opt) {
        opt = document.createElement('option');
        opt.value = String(newSteps);
        opt.textContent = `${newSteps} Steps (${(newSteps / 16).toFixed(1).replace('.0','')} Bars)`;
        const customOpt = select.querySelector('option[value="custom"]');
        if (customOpt) {
          select.insertBefore(opt, customOpt);
        } else {
          select.appendChild(opt);
        }
      }
      select.value = String(newSteps);
    }

    // Update 1x / 2x / 4x quick bar toggle buttons
    const barCount = Math.round(newSteps / 16);
    document.querySelectorAll('.rack-bar-toggle-btn').forEach(b => {
      b.classList.toggle('active', parseInt(b.dataset.bars, 10) === barCount);
    });

    // Smooth scroll to reveal newly added steps seamlessly
    if (newSteps > oldSteps && channelsList) {
      const scrollTarget = Math.max(0, (newSteps - 16) * 24);
      setTimeout(() => {
        channelsList.scrollTo({ left: scrollTarget, behavior: 'smooth' });
      }, 40);
    }

    const bars = (newSteps / 16).toFixed(1).replace('.0', '');
    showToast(`Pattern: ${newSteps} steps (${bars} bar${newSteps === 16 ? '' : 's'})${isRepeat ? ' • Groove duplicated' : ''}`);
  }

  openExtendPatternModal() {
    const modal = document.getElementById('modal-extend-pattern');
    if (!modal) return;
    const curSteps = this.sequencer.steps || 16;
    const curBars = (curSteps / 16).toFixed(1).replace('.0', '');
    const patName = this.sequencer.patternName || 'Pattern A';

    const nameEl = document.getElementById('extend-modal-pattern-name');
    if (nameEl) nameEl.textContent = patName;

    const badgeEl = document.getElementById('extend-modal-current-steps-badge');
    if (badgeEl) badgeEl.textContent = `${curSteps} Steps (${curBars} Bar${curSteps === 16 ? '' : 's'})`;

    const targetStepsInput = document.getElementById('extend-target-steps');
    const targetBarsInput = document.getElementById('extend-target-bars');

    const nextSteps = curSteps < 128 ? (curSteps >= 64 ? 128 : Math.min(128, curSteps * 2)) : 128;
    if (targetStepsInput) targetStepsInput.value = nextSteps;
    if (targetBarsInput) targetBarsInput.value = (nextSteps / 16).toFixed(1).replace('.0', '');

    document.querySelectorAll('.extend-preset-btn[data-steps]').forEach(b => {
      b.classList.toggle('active', parseInt(b.dataset.steps, 10) === nextSteps);
    });

    modal.classList.remove('hidden');
  }

  _bindExtendPatternModal() {
    const modal = document.getElementById('modal-extend-pattern');
    if (!modal) return;

    const targetStepsInput = document.getElementById('extend-target-steps');
    const targetBarsInput = document.getElementById('extend-target-bars');

    const syncPresetHighlight = (steps) => {
      document.querySelectorAll('.extend-preset-btn[data-steps]').forEach(b => {
        b.classList.toggle('active', parseInt(b.dataset.steps, 10) === steps);
      });
    };

    targetStepsInput?.addEventListener('input', () => {
      const s = Math.min(128, Math.max(8, parseInt(targetStepsInput.value, 10) || 16));
      if (targetBarsInput) targetBarsInput.value = (s / 16).toFixed(1).replace('.0', '');
      syncPresetHighlight(s);
    });

    targetBarsInput?.addEventListener('input', () => {
      const b = Math.min(8, Math.max(0.5, parseFloat(targetBarsInput.value) || 1));
      const s = Math.min(128, Math.max(8, Math.round(b * 16)));
      if (targetStepsInput) targetStepsInput.value = s;
      syncPresetHighlight(s);
    });

    // Preset buttons
    document.querySelectorAll('.extend-preset-btn[data-steps]').forEach(b => {
      b.addEventListener('click', () => {
        const s = parseInt(b.dataset.steps, 10);
        if (targetStepsInput) targetStepsInput.value = s;
        if (targetBarsInput) targetBarsInput.value = (s / 16).toFixed(1).replace('.0', '');
        syncPresetHighlight(s);
      });
    });

    document.getElementById('extend-preset-add-bar')?.addEventListener('click', () => {
      const cur = parseInt(targetStepsInput?.value, 10) || this.sequencer.steps || 16;
      const s = Math.min(128, cur + 16);
      if (targetStepsInput) targetStepsInput.value = s;
      if (targetBarsInput) targetBarsInput.value = (s / 16).toFixed(1).replace('.0', '');
      syncPresetHighlight(s);
    });

    document.getElementById('extend-preset-double')?.addEventListener('click', () => {
      const cur = parseInt(targetStepsInput?.value, 10) || this.sequencer.steps || 16;
      const s = Math.min(128, cur * 2);
      if (targetStepsInput) targetStepsInput.value = s;
      if (targetBarsInput) targetBarsInput.value = (s / 16).toFixed(1).replace('.0', '');
      syncPresetHighlight(s);
    });

    // Confirm button
    document.getElementById('btn-extend-pattern-confirm')?.addEventListener('click', () => {
      const targetSteps = parseInt(targetStepsInput?.value, 10) || 16;
      const modeRadio = document.querySelector('input[name="extend-content-mode"]:checked');
      const isRepeat = modeRadio ? modeRadio.value === 'repeat' : true;
      this.setPatternLength(targetSteps, { repeat: isRepeat });
      modal.classList.add('hidden');
    });
  }

  cloneChannel(ci) {
    const orig = this.sequencer.channels[ci];
    if (!orig) return;
    const cloned = {
      name: `${orig.name} (Copy)`,
      color: orig.color,
      type: orig.type,
      sampleFileName: orig.sampleFileName,
      audioBuffer: orig.audioBuffer,
      soundType: orig.soundType,
      preset: orig.preset,
      volume: orig.volume !== undefined ? orig.volume : 0.8,
      pan: orig.pan !== undefined ? orig.pan : 0,
      pitch: orig.pitch || 0,
      cutoff: orig.cutoff || 2000,
      muted: false,
      solo: false,
      isPaused: false,
      steps: [...(orig.steps || new Array(this.sequencer.steps).fill(false))],
      velocity: [...(orig.velocity || new Array(this.sequencer.steps).fill(0.8))],
      stepPitch: orig.stepPitch ? [...orig.stepPitch] : new Array(this.sequencer.steps).fill(0),
      stepPan: orig.stepPan ? [...orig.stepPan] : new Array(this.sequencer.steps).fill(0),
      stepCutoff: orig.stepCutoff ? [...orig.stepCutoff] : new Array(this.sequencer.steps).fill(2000),
      notes: orig.notes ? JSON.parse(JSON.stringify(orig.notes)) : []
    };
    this.sequencer.channels.splice(ci + 1, 0, cloned);
    this._buildChannelRack();
    if (this.mixer) this.mixer.syncChannels(this.sequencer.channels);
    if (this.playlist) this.playlist.syncWithChannels(this.sequencer.channels);
    showToast(`Cloned channel: ${cloned.name}`);
  }

  toggleChannelPause(ci) {
    const ch = this.sequencer.channels[ci];
    if (!ch) return;
    ch.isPaused = !ch.isPaused;

    // Immediately halt active audio on this specific channel
    if (ch.isPaused && this.audioEngine && typeof this.audioEngine.stopChannel === 'function') {
      this.audioEngine.stopChannel(ch.name, ci);
    }

    const row = document.querySelector(`.channel-row[data-channel-idx="${ci}"]`);
    if (row) {
      row.classList.toggle('rack-paused', ch.isPaused);
      const pauseBtn = row.querySelector('.ch-pause-btn');
      if (pauseBtn) {
        pauseBtn.classList.toggle('paused', ch.isPaused);
        pauseBtn.title = ch.isPaused ? `Resume ${ch.name} (Rack is Paused)` : `Pause ${ch.name} Rack`;
        pauseBtn.innerHTML = ch.isPaused
          ? `<svg viewBox="0 0 16 16" width="7" height="7" fill="currentColor"><polygon points="3,2 14,8 3,14"/></svg>`
          : `<svg viewBox="0 0 16 16" width="7" height="7" fill="currentColor"><rect x="2.5" y="2" width="3.5" height="12" rx="1"/><rect x="10" y="2" width="3.5" height="12" rx="1"/></svg>`;
      }
    }

    showToast(ch.isPaused ? `Paused ${ch.name} rack` : `Resumed ${ch.name} rack`, 1800);
  }

  pauseAllChannels() {
    this.sequencer.channels.forEach((ch, ci) => {
      ch.isPaused = true;
      if (this.audioEngine && typeof this.audioEngine.stopChannel === 'function') {
        this.audioEngine.stopChannel(ch.name, ci);
      }
      const row = document.querySelector(`.channel-row[data-channel-idx="${ci}"]`);
      if (row) {
        row.classList.add('rack-paused');
        const pauseBtn = row.querySelector('.ch-pause-btn');
        if (pauseBtn) {
          pauseBtn.classList.add('paused');
          pauseBtn.title = `Resume ${ch.name} (Rack is Paused)`;
          pauseBtn.innerHTML = `<svg viewBox="0 0 16 16" width="7" height="7" fill="currentColor"><polygon points="3,2 14,8 3,14"/></svg>`;
        }
      }
    });
    showToast('Paused all individual racks', 2000);
  }

  resumeAllChannels() {
    this.sequencer.channels.forEach((ch, ci) => {
      ch.isPaused = false;
      const row = document.querySelector(`.channel-row[data-channel-idx="${ci}"]`);
      if (row) {
        row.classList.remove('rack-paused');
        const pauseBtn = row.querySelector('.ch-pause-btn');
        if (pauseBtn) {
          pauseBtn.classList.remove('paused');
          pauseBtn.title = `Pause ${ch.name} Rack`;
          pauseBtn.innerHTML = `<svg viewBox="0 0 16 16" width="7" height="7" fill="currentColor"><rect x="2.5" y="2" width="3.5" height="12" rx="1"/><rect x="10" y="2" width="3.5" height="12" rx="1"/></svg>`;
        }
      }
    });
    showToast('▶ Resumed all racks', 2000);
  }

  unmuteAll() {
    this.sequencer.channels.forEach((ch, ci) => {
      ch.muted = false;
      ch.solo = false;
      ch.isPaused = false;
      if (ch.volume === 0 || ch.volume === undefined) ch.volume = 0.85;
      const row = document.querySelector(`.channel-row[data-channel-idx="${ci}"]`);
      if (row) {
        row.classList.remove('rack-paused');
        const pauseBtn = row.querySelector('.ch-pause-btn');
        if (pauseBtn) {
          pauseBtn.classList.remove('paused');
          pauseBtn.title = `Pause ${ch.name} Rack`;
        }
      }
    });
    if (this.audioEngine && this.audioEngine.masterGain) {
      this.audioEngine.setMasterVolume(0.85);
    }
    const volDisplay = document.getElementById('master-vol-val');
    if (volDisplay) volDisplay.textContent = '85%';
    const volCanvas = document.getElementById('master-vol-knob');
    if (volCanvas && typeof drawKnob === 'function') drawKnob(volCanvas, 85, 0, 130, '#ffffff');

    this._buildChannelRack();
    if (this.mixer) this.mixer.syncChannels();
    showToast('Unmuted: all channels & master volume active (85%)');
  }

  async exportAllStems() {
    if (!this.audioEngine.initialized) this.audioEngine.init();
    const btn = document.getElementById('tb-btn-export-stems');
    if (btn) {
      btn.disabled = true;
      btn.style.opacity = '0.5';
    }
    showToast('Rendering multi-track stems (WAV)…', 4000);
    try {
      const eng = this.recorder || new RecorderEngine(this.audioEngine,
        this.autoTune || new AutoTuneEngine(this.audioEngine.ctx));
      const count = await eng.exportStems(this.sequencer, 4);
      showToast(`Exported ${count} track stems to Downloads!`, 4000);
    } catch (e) {
      showToast('Stem export failed: ' + e.message, 4000);
      console.error(e);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.style.opacity = '';
      }
    }
  }

  // ── Channel Rack ───────────────────────────────────────────────
  _buildChannelRack() {
    const list = document.getElementById('channels-list');
    list.innerHTML = '';

    this.sequencer.channels.forEach((ch, ci) => {
      const row = this._buildChannelRow(ch, ci);
      list.appendChild(row);
    });
    this._updatePianoRollChannelSelect();
    if (this.mixer)    this.mixer.syncChannels();
    if (this.playlist) this.playlist.syncWithChannels();
  }

  _auditionChannel(ch) {
    if (!this.audioEngine) return;
    this.audioEngine.resume();
    if (ch.type === 'audio' && ch.audioBuffer) {
      try {
        const src = this.audioEngine.ctx.createBufferSource();
        src.buffer = ch.audioBuffer;
        src.connect(this.audioEngine.masterCompressor || this.audioEngine.masterGain || this.audioEngine.ctx.destination);
        src.start(0);
      } catch (e) {
        console.warn(e);
      }
    } else if (ch.type === 'drum') {
      this.audioEngine.triggerChannel(ch.name, 0, (ch.volume || 1) * 0.9);
    } else if (ch.name === 'Bass') {
      this.audioEngine.playBass(0, { freq: 110, gain: (ch.volume || 1) * 0.55, duration: 0.35 });
    } else {
      this.audioEngine.playSynth(0, { freq: 440, gain: (ch.volume || 1) * 0.4, duration: 0.35 });
    }
  }

  _buildChannelRow(ch, ci) {
    const row = document.createElement('div');
    row.className = 'channel-row' + (ch.isPaused ? ' rack-paused' : '');
    row.dataset.channelIdx = ci;

    // Color bar - clicking auditions the channel
    const bar = document.createElement('div');
    bar.className = 'channel-color-bar';
    bar.style.background = ch.color;
    bar.title = `Audition ${ch.name} (Click)`;
    bar.style.cursor = 'pointer';
    bar.addEventListener('click', (e) => {
      e.stopPropagation();
      this._auditionChannel(ch);
    });
    row.appendChild(bar);

    // Dedicated Audition Play Button (▶)
    const auditionBtn = document.createElement('button');
    auditionBtn.className = 'ch-audition-btn';
    auditionBtn.textContent = '▶';
    auditionBtn.title = `Audition / Play ${ch.name}`;
    auditionBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (ch.isPaused) {
        this.toggleChannelPause(ci);
      }
      this._auditionChannel(ch);
      auditionBtn.classList.add('auditioning');
      setTimeout(() => auditionBtn.classList.remove('auditioning'), 180);
    });
    row.appendChild(auditionBtn);

    // Dedicated Pause Button for this specific rack
    const pauseBtn = document.createElement('button');
    pauseBtn.className = 'ch-pause-btn' + (ch.isPaused ? ' paused' : '');
    pauseBtn.title = ch.isPaused ? `Resume ${ch.name} (Rack is Paused)` : `Pause ${ch.name} Rack`;
    pauseBtn.setAttribute('data-action', 'pause');
    pauseBtn.setAttribute('data-channel-idx', ci);
    pauseBtn.innerHTML = ch.isPaused
      ? `<svg viewBox="0 0 16 16" width="7" height="7" fill="currentColor"><polygon points="3,2 14,8 3,14"/></svg>`
      : `<svg viewBox="0 0 16 16" width="7" height="7" fill="currentColor"><rect x="2.5" y="2" width="3.5" height="12" rx="1"/><rect x="10" y="2" width="3.5" height="12" rx="1"/></svg>`;
    pauseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleChannelPause(ci);
    });
    row.appendChild(pauseBtn);

    // 1-Click Sample Swap Arrows (< >)
    const swapWrap = document.createElement('div');
    swapWrap.className = 'ch-swap-controls';
    const prevSwapBtn = document.createElement('button');
    prevSwapBtn.className = 'ch-swap-btn';
    prevSwapBtn.textContent = '<';
    prevSwapBtn.title = `Previous sample for ${ch.name}`;
    prevSwapBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.swapChannelSample(ci, -1);
    });
    const nextSwapBtn = document.createElement('button');
    nextSwapBtn.className = 'ch-swap-btn';
    nextSwapBtn.textContent = '>';
    nextSwapBtn.title = `Next sample for ${ch.name}`;
    nextSwapBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.swapChannelSample(ci, 1);
    });
    swapWrap.appendChild(prevSwapBtn);
    swapWrap.appendChild(nextSwapBtn);
    row.appendChild(swapWrap);

    // Label (click → audition & open piano roll for synth, or preview for audio)
    const label = document.createElement('div');
    label.className = 'channel-label';
    label.textContent = ch.name;
    label.title = ch.type === 'audio' ? 'Recorded Audio Track (Click to audition)' : 'Click to audition & edit in Piano Roll';
    label.style.color = ch.color;
    label.style.cursor = 'pointer';

    if (ch.type === 'audio') {
      const audioBadge = document.createElement('span');
      audioBadge.className = 'channel-audio-badge';
      audioBadge.textContent = ch.sampleFileName ? 'SAMPLE' : 'VOCAL';
      label.appendChild(audioBadge);
    }

    label.addEventListener('click', () => {
      this._auditionChannel(ch);
      if (ch.type === 'audio' && ch.audioBuffer) {
        // already played by _auditionChannel
      } else {
        this._selectPianoRollChannel(ci);
        this._switchTab('piano-roll');
      }
    });
    row.appendChild(label);

    // Mini controls (mute, solo, volume slider, clone)
    const miniCtrl = document.createElement('div');
    miniCtrl.className = 'channel-mini-controls';

    const muteBtn = document.createElement('button');
    muteBtn.className = 'ch-btn' + (ch.muted ? ' muted' : '');
    muteBtn.textContent = 'M';
    muteBtn.title = 'Mute';
    muteBtn.dataset.channelIdx = ci;
    muteBtn.dataset.action = 'mute';
    muteBtn.addEventListener('click', () => {
      ch.muted = !ch.muted;
      muteBtn.classList.toggle('muted', ch.muted);
      this.sequencer.setChannelMute(ci, ch.muted);
    });

    const soloBtn = document.createElement('button');
    soloBtn.className = 'ch-btn' + (ch.solo ? ' soloed' : '');
    soloBtn.textContent = 'S';
    soloBtn.title = 'Solo';
    soloBtn.dataset.channelIdx = ci;
    soloBtn.dataset.action = 'solo';
    soloBtn.addEventListener('click', () => {
      const newSolo = !ch.solo;
      this.sequencer.setChannelSolo(ci, newSolo);
      // Update UI for all rows
      document.querySelectorAll('.ch-btn[data-action="solo"]').forEach((b, i) => {
        b.classList.toggle('soloed', this.sequencer.channels[i]?.solo);
      });
    });

    const volSlider = document.createElement('input');
    volSlider.type = 'range';
    volSlider.className = 'ch-vol-slider';
    volSlider.min = '0';
    volSlider.max = '1';
    volSlider.step = '0.05';
    volSlider.value = ch.volume !== undefined ? ch.volume : 0.85;
    volSlider.title = `Volume: ${Math.round((ch.volume !== undefined ? ch.volume : 0.85) * 100)}%`;
    volSlider.addEventListener('input', (e) => {
      e.stopPropagation();
      const val = parseFloat(volSlider.value);
      ch.volume = val;
      volSlider.title = `Volume: ${Math.round(val * 100)}%`;
    });
    volSlider.addEventListener('click', (e) => e.stopPropagation());

    const cloneBtn = document.createElement('button');
    cloneBtn.className = 'ch-btn';
    cloneBtn.textContent = 'C';
    cloneBtn.title = 'Clone Channel';
    cloneBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cloneChannel(ci);
    });

    miniCtrl.appendChild(muteBtn);
    miniCtrl.appendChild(soloBtn);
    miniCtrl.appendChild(volSlider);
    miniCtrl.appendChild(cloneBtn);
    row.appendChild(miniCtrl);

    // Step buttons
    const stepsContainer = document.createElement('div');
    stepsContainer.className = 'steps-container';
    stepsContainer.dataset.channelIdx = ci;

    for (let si = 0; si < this.sequencer.steps; si++) {
      const btn = document.createElement('button');
      btn.className = `step-btn${si % 4 === 0 ? ' beat-marker' : ''}`;
      btn.dataset.step = si;
      btn.dataset.channelIdx = ci;

      this._updateStepBtn(btn, ch, si);

      // Right-click for velocity
      btn.addEventListener('contextmenu', e => {
        e.preventDefault();
        showContextMenu([
          { label: `Velocity: High (100%)`,  action: () => { this.sequencer.setStepVelocity(ci, si, 1.0);  this._updateStepBtn(btn, ch, si); } },
          { label: `Velocity: Med (65%)`,    action: () => { this.sequencer.setStepVelocity(ci, si, 0.65); this._updateStepBtn(btn, ch, si); } },
          { label: `Velocity: Low (35%)`,    action: () => { this.sequencer.setStepVelocity(ci, si, 0.35); this._updateStepBtn(btn, ch, si); } },
          'separator',
          { label: ' Randomize channel',   action: () => { this.sequencer.randomizeChannel(ci); this._refreshChannelRack(); } },
          { label: ' Clear channel',        action: () => { this.sequencer.clearChannel(ci); this._refreshChannelRack(); } },
          { label: ' Clone channel',        action: () => { this.cloneChannel(ci); } },
        ], e.clientX, e.clientY);
      });

      btn.addEventListener('click', () => {
        this.audioEngine.resume();
        const wasOn = ch.steps[si];
        this.sequencer.toggleStep(ci, si);
        this._updateStepBtn(btn, ch, si);
        if (!wasOn && ch.steps[si]) {
          this.audioEngine.triggerChannel(ch.name, 0, (ch.velocity[si] || 0.8) * (ch.volume || 1));
        }
      });

      stepsContainer.appendChild(btn);
    }

    row.appendChild(stepsContainer);
     row.addEventListener('contextmenu', e => {
      if (e.target === row || e.target === label) {
        e.preventDefault();
        showContextMenu([
          { label: ch.isPaused ? `Resume ${ch.name} Rack` : `Pause ${ch.name} Rack`, action: () => this.toggleChannelPause(ci) },
          'separator',
          { label: ' Send Rack Pattern to Piano Roll', action: () => this.sendRackPatternToPianoRoll(ci) },
          { label: ' Send Pattern to Audio Editor (Bounce)', action: () => this.sendRackPatternToAudioEditor(ci) },
          { label: ' Edit in Graph Editor (F4)', action: () => {
            if (window.flGraphEditor) {
              window.flGraphEditor.setChannel(ci);
              if (!window.flGraphEditor.visible) window.flGraphEditor.toggle(ci);
              else window.flGraphEditor.render();
            }
          }},
          'separator',
          { label: ' Duplicate / Clone Channel', action: () => this.cloneChannel(ci) },
          { label: ' Randomize', action: () => { this.sequencer.randomizeChannel(ci); this._refreshChannelRack(); } },
          { label: ' Clear',     action: () => { this.sequencer.clearChannel(ci); this._refreshChannelRack(); } },
          { label: ' Open in Piano Roll', action: () => { this._selectPianoRollChannel(ci); this._switchTab('piano-roll'); } },
          'separator',
          { label: ' Channel FX (Reverb · Delay · EQ…)', action: () => {
            if (window.flFeatures) { window.flFeatures.channelFX.getChainInput(ci); window.flFeatures.fxUI.open(ci, row); }
            else showToast('Loading Studio tools…');
          }},
          { label: ' Slice Sample (8 parts)', action: () => {
            if (window.flFeatures) window.flFeatures.slicer.slice(this.sequencer, ci, 8, this.audioEngine);
            else showToast('Loading Studio tools…');
          }},
          'separator',
          { label: ' Set Pattern: 16 Steps (1 Bar)', action: () => this.setPatternLength(16) },
          { label: ' Set Pattern: 32 Steps (2 Bars)', action: () => this.setPatternLength(32) },
          { label: ' Set Pattern: 48 Steps (3 Bars)', action: () => this.setPatternLength(48) },
          { label: ' Set Pattern: 64 Steps (4 Bars)', action: () => this.setPatternLength(64) },
          'separator',
          { label: 'Pause All Racks', action: () => this.pauseAllChannels() },
          { label: 'Resume All Racks', action: () => this.resumeAllChannels() },
          { label: ' Unmute All Channels & Reset Master', action: () => this.unmuteAll() },
          'separator',
          { label: ' Import Sound to this slot', action: () => {
            if (window.soundImporter) window.soundImporter.open();
            else showToast('Sound importer not ready');
          }},
        ], e.clientX, e.clientY);
      }
    });


    return row;
  }

  _updateStepBtn(btn, ch, si) {
    const isOn = ch.steps[si];
    const vel  = (ch.velocity && ch.velocity[si] !== undefined) ? ch.velocity[si] : 0.8;
    btn.classList.toggle('active', isOn);
    if (isOn) {
      btn.style.background = ch.color;
      btn.style.opacity = 0.4 + vel * 0.6;
      btn.style.boxShadow = `0 0 6px ${ch.color}88, inset 0 1px 0 rgba(255,255,255,0.2)`;
    } else {
      btn.style.background = '';
      btn.style.opacity = '';
      btn.style.boxShadow = '';
    }
  }

  _refreshChannelRack() {
    const rows = document.querySelectorAll('.channel-row');
    rows.forEach((row, ci) => {
      const ch = this.sequencer.channels[ci];
      if (!ch) return;
      row.classList.toggle('rack-paused', !!ch.isPaused);
      const pauseBtn = row.querySelector('.ch-pause-btn');
      if (pauseBtn) {
        pauseBtn.classList.toggle('paused', !!ch.isPaused);
        pauseBtn.title = ch.isPaused ? `Resume ${ch.name} (Rack is Paused)` : `Pause ${ch.name} Rack`;
      }
      const stepsContainer = row.querySelector('.steps-container');
      if (!stepsContainer) return;
      stepsContainer.querySelectorAll('.step-btn').forEach((btn, si) => {
        this._updateStepBtn(btn, ch, si);
      });
    });
    if (this.pianoRoll) this.pianoRoll.render();
    if (this.playlist)  this.playlist.render();
  }

  // ── Piano Roll ────────────────────────────────────────────────
  _buildPianoRoll() {
    const canvas = document.getElementById('piano-roll-canvas');
    const keysCanvas = document.getElementById('piano-keys-canvas');

    // Size wrap
    const wrap = document.getElementById('piano-roll-canvas-wrap');
    canvas.style.display = 'block';

    this.pianoRoll = new PianoRoll(canvas, keysCanvas, this.sequencer);

    // Sync canvas height to keys
    document.getElementById('piano-keys').style.overflowY = 'hidden';

    // Tool buttons
    document.getElementById('pr-draw-btn').addEventListener('click', () => {
      this.pianoRoll.setTool('draw');
      document.querySelectorAll('.pr-tool-btn').forEach(b => b.classList.remove('active'));
      document.getElementById('pr-draw-btn').classList.add('active');
    });
    document.getElementById('pr-erase-btn').addEventListener('click', () => {
      this.pianoRoll.setTool('erase');
      document.querySelectorAll('.pr-tool-btn').forEach(b => b.classList.remove('active'));
      document.getElementById('pr-erase-btn').classList.add('active');
    });
    document.getElementById('pr-clear-btn').addEventListener('click', () => {
      this.pianoRoll.clear();
      this._refreshChannelRack();
      showToast('Piano roll cleared');
    });

    // Quantize select
    document.getElementById('pr-quantize').addEventListener('change', e => {
      this.pianoRoll.setQuantize(parseInt(e.target.value, 10));
    });

    // Channel select
    document.getElementById('pr-channel-select').addEventListener('change', e => {
      const idx = parseInt(e.target.value, 10);
      this._selectPianoRollChannel(idx);
    });

    // Toolbar extra tools
    document.getElementById('pr-oct-down')?.addEventListener('click', () => {
      this.pianoRoll.shiftOctave(-1);
    });
    document.getElementById('pr-oct-up')?.addEventListener('click', () => {
      this.pianoRoll.shiftOctave(1);
    });
    document.getElementById('pr-ghost-btn')?.addEventListener('click', (e) => {
      this.pianoRoll.toggleGhostNotes();
      e.currentTarget.classList.toggle('active', this.pianoRoll.showGhostNotes);
    });
    document.getElementById('pr-zoom-in')?.addEventListener('click', () => {
      this.pianoRoll.zoom(1.2);
    });
    document.getElementById('pr-zoom-out')?.addEventListener('click', () => {
      this.pianoRoll.zoom(0.8);
    });

    // Fold-to-Scale, Progression Builder & AI Melody in Piano Roll Toolbar
    document.getElementById('pr-btn-fold-scale')?.addEventListener('click', () => {
      this.pianoRoll.toggleFoldScale();
    });
    document.getElementById('pr-btn-stamp-prog')?.addEventListener('click', () => {
      const sel = document.getElementById('pr-progression-select');
      this.pianoRoll.stampProgression(sel ? sel.value : 'i-VI-III-VII');
    });
    document.getElementById('pr-btn-ai-melody')?.addEventListener('click', () => {
      this.generateCounterMelody();
    });

    this._updatePianoRollChannelSelect();

    // Sync scroll between piano keys and grid
    wrap.addEventListener('scroll', () => {
      const keysEl = document.getElementById('piano-keys');
      keysEl.scrollTop = wrap.scrollTop;
    });

    // Scroll piano roll to middle (C4 area)
    setTimeout(() => {
      const midY = (this.pianoRoll.totalH / 2) - (wrap.clientHeight / 2);
      wrap.scrollTop = midY;
    }, 100);
  }

  _updatePianoRollChannelSelect() {
    const sel = document.getElementById('pr-channel-select');
    if (!sel || !this.sequencer || !this.sequencer.channels) return;
    const curVal = (this.sequencer.pianoRollChannel !== undefined) ? this.sequencer.pianoRollChannel : 0;
    sel.innerHTML = '';
    this.sequencer.channels.forEach((ch, i) => {
      const opt = document.createElement('option');
      opt.value = i;
      opt.textContent = ch.name;
      sel.appendChild(opt);
    });
    sel.value = Math.max(0, Math.min(curVal, this.sequencer.channels.length - 1));
  }

  _selectPianoRollChannel(idx) {
    if (idx < 0 || !this.sequencer.channels || !this.sequencer.channels[idx]) return;
    this.sequencer.pianoRollChannel = idx;
    if (this.pianoRoll) {
      this.pianoRoll.setChannel(idx);
    }
    const sel = document.getElementById('pr-channel-select');
    if (sel) {
      if (sel.options.length !== this.sequencer.channels.length) {
        this._updatePianoRollChannelSelect();
      }
      sel.value = idx;
    }

    // Update piano roll label
    const ch = this.sequencer.channels[idx];
    if (ch) {
      showToast(`Editing: ${ch.name}`);
    }
  }

  // ── Mixer ─────────────────────────────────────────────────────
  _buildMixer() {
    const container = document.getElementById('mixer-channels');
    this.mixer = new Mixer(container, this.sequencer, this.audioEngine);
  }

  // ── Playlist ──────────────────────────────────────────────────
  _buildPlaylist() {
    const canvas = document.getElementById('playlist-canvas');
    const labels = document.getElementById('playlist-track-labels');
    this.playlist = new Playlist(canvas, labels, this.sequencer);
    this.sequencer.playlist = this.playlist;

    // Sync vertical scroll between grid and track labels
    const gridWrap = document.getElementById('playlist-grid-wrap');
    if (gridWrap && labels) {
      gridWrap.addEventListener('scroll', () => {
        labels.scrollTop = gridWrap.scrollTop;
      }, { passive: true });
    }

    // Tool buttons
    document.getElementById('pl-draw-btn').addEventListener('click', () => {
      this.playlist.setTool('draw');
      document.getElementById('pl-draw-btn').classList.add('active');
      document.getElementById('pl-erase-btn').classList.remove('active');
    });
    document.getElementById('pl-erase-btn').addEventListener('click', () => {
      this.playlist.setTool('erase');
      document.getElementById('pl-erase-btn').classList.add('active');
      document.getElementById('pl-draw-btn').classList.remove('active');
    });
    document.getElementById('pl-loop-btn').addEventListener('click', e => {
      this.playlist.toggleLoop();
      e.currentTarget.classList.toggle('active', this.playlist.isLooping);
    });
  }

  setPlaybackMode(mode) {
    if (mode !== 'pattern' && mode !== 'song') return;
    if (this.sequencer) {
      this.sequencer.setPlaybackMode(mode);
    }
    const patBtn = document.getElementById('mode-pattern');
    const songBtn = document.getElementById('mode-song');
    if (patBtn) patBtn.classList.toggle('active', mode === 'pattern');
    if (songBtn) songBtn.classList.toggle('active', mode === 'song');
    const statusMode = document.getElementById('status-mode');
    if (statusMode) {
      statusMode.textContent = mode === 'pattern' ? 'Pattern Mode' : 'Song Mode (Arrangement)';
    }
    showToast(mode === 'pattern' ? 'Pattern Mode (Loops channel rack)' : 'Song Mode (Plays playlist arrangement)');
  }

  // ── Transport ─────────────────────────────────────────────────
  _updateTransportUI(state) {
    const playBtns = [document.getElementById('btn-play'), document.getElementById('rack-play-btn')].filter(Boolean);
    const pauseBtns = [document.getElementById('btn-pause'), document.getElementById('rack-pause-btn')].filter(Boolean);
    const stopBtns = [document.getElementById('btn-stop'), document.getElementById('rack-stop-btn')].filter(Boolean);

    if (state === 'playing') {
      playBtns.forEach(b => b.classList.add('active', 'playing-glow'));
      pauseBtns.forEach(b => b.classList.remove('active', 'paused-glow'));
      stopBtns.forEach(b => b.classList.remove('active'));
    } else if (state === 'paused') {
      playBtns.forEach(b => b.classList.remove('active', 'playing-glow'));
      pauseBtns.forEach(b => b.classList.add('active', 'paused-glow'));
      stopBtns.forEach(b => b.classList.remove('active'));
    } else if (state === 'stopped') {
      playBtns.forEach(b => b.classList.remove('active', 'playing-glow'));
      pauseBtns.forEach(b => b.classList.remove('active', 'paused-glow'));
      stopBtns.forEach(b => b.classList.add('active'));
      setTimeout(() => stopBtns.forEach(b => b.classList.remove('active')), 220);
    }
  }

  togglePause() {
    if (this.sequencer.isPlaying) {
      this.sequencer.pause();
      this._updateTransportUI('paused');
      showToast('Paused');
    } else if (this.sequencer.isPaused) {
      this.sequencer.resume();
      this._updateTransportUI('playing');
      showToast('Resuming');
    } else {
      showToast('Playback stopped');
    }
  }

  _bindTransport() {
    const playBtn   = document.getElementById('btn-play');
    const pauseBtn  = document.getElementById('btn-pause');
    const stopBtn   = document.getElementById('btn-stop');
    const recordBtn = document.getElementById('btn-record');

    const rackPlayBtn   = document.getElementById('rack-play-btn');
    const rackPauseBtn  = document.getElementById('rack-pause-btn');
    const rackStopBtn   = document.getElementById('rack-stop-btn');
    const rackExtendBtn = document.getElementById('rack-extend-btn');
    const rackExtendDropdownBtn = document.getElementById('rack-extend-dropdown-btn');
    const rackExtendMenu = document.getElementById('rack-extend-menu');
    const rackDoubleBtn = document.getElementById('rack-double-btn');

    const handlePlay = async (preferredMode) => {
      if (!this.audioEngine.initialized) this.audioEngine.init();
      await this.audioEngine.resume();
      if (preferredMode) this.setPlaybackMode(preferredMode);
      if (this.sequencer.isPaused) {
        this.sequencer.resume();
        this._updateTransportUI('playing');
        showToast('Resuming Playback ▶');
      } else {
        this.sequencer.play();
        this._updateTransportUI('playing');
        showToast('Playing');
      }
    };

    const handlePause = () => {
      this.togglePause();
    };

    const handleStop = () => {
      this.sequencer.stop();
      this._updateTransportUI('stopped');
      if (this.recorder && this.recorder.isRecording) {
        this._stopVoiceRecording();
      }
      document.querySelectorAll('.step-btn.playing').forEach(b => b.classList.remove('playing'));
      if (this.pianoRoll) { this.pianoRoll.playhead = 0; this.pianoRoll.render(); }
      if (this.playlist)  { this.playlist.updatePlayhead(0); }
      this._updatePositionDisplay(0, 1, 1);
    };

    playBtn?.addEventListener('click', () => handlePlay());
    pauseBtn?.addEventListener('click', () => handlePause());
    stopBtn?.addEventListener('click', () => handleStop());

    rackPlayBtn?.addEventListener('click', () => handlePlay('pattern'));
    rackPauseBtn?.addEventListener('click', () => handlePause());
    rackStopBtn?.addEventListener('click', () => handleStop());

    const handleQuickExtend = (stepIncrement = 16) => {
      const curSteps = this.sequencer.steps || 16;
      if (curSteps >= 128) {
        showToast('Maximum pattern length reached (128 steps / 8 Bars)');
        return;
      }
      const nextSteps = Math.min(128, curSteps + stepIncrement);
      rackExtendBtn?.classList.add('extending');
      setTimeout(() => rackExtendBtn?.classList.remove('extending'), 220);
      this.setPatternLength(nextSteps);
    };

    rackExtendBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      handleQuickExtend(16);
    });

    rackExtendDropdownBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (rackExtendMenu) {
        const isHidden = rackExtendMenu.classList.contains('hidden');
        rackExtendMenu.classList.toggle('hidden', !isHidden);
        rackExtendDropdownBtn.classList.toggle('active', isHidden);
      }
    });

    rackExtendBtn?.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (rackExtendMenu) {
        rackExtendMenu.classList.remove('hidden');
        rackExtendDropdownBtn?.classList.add('active');
      }
    });

    document.addEventListener('click', (e) => {
      if (rackExtendMenu && !rackExtendMenu.classList.contains('hidden')) {
        if (!e.target.closest('.rack-extend-group')) {
          rackExtendMenu.classList.add('hidden');
          rackExtendDropdownBtn?.classList.remove('active');
        }
      }
    });

    rackExtendMenu?.addEventListener('click', (e) => {
      const btn = e.target.closest('.rack-extend-menu-item');
      if (!btn) return;
      const action = btn.dataset.action;
      if (!action) return;

      rackExtendMenu.classList.add('hidden');
      rackExtendDropdownBtn?.classList.remove('active');

      if (action === 'extend-16') {
        handleQuickExtend(16);
      } else if (action === 'extend-32') {
        handleQuickExtend(32);
      } else if (action === 'double') {
        const curSteps = this.sequencer.steps || 16;
        const nextSteps = Math.min(128, curSteps * 2);
        if (nextSteps > curSteps) {
          rackExtendBtn?.classList.add('extending');
          setTimeout(() => rackExtendBtn?.classList.remove('extending'), 220);
          this.setPatternLength(nextSteps, { repeat: true });
        } else {
          showToast('Maximum pattern length reached (128 steps)');
        }
      } else if (action === 'custom') {
        this.openExtendPatternModal();
      }
    });

    rackDoubleBtn?.addEventListener('click', () => {
      const curSteps = this.sequencer.steps || 16;
      const nextSteps = Math.min(128, curSteps * 2);
      if (nextSteps > curSteps) {
        rackDoubleBtn.classList.add('extending');
        setTimeout(() => rackDoubleBtn.classList.remove('extending'), 220);
        this.setPatternLength(nextSteps, { repeat: true });
      } else {
        showToast('Maximum pattern length reached (128 steps)');
      }
    });

    recordBtn?.addEventListener('click', () => {
      this._toggleVoiceRecording();
    });

    // Pattern vs Song mode buttons
    const patBtn = document.getElementById('mode-pattern');
    const songBtn = document.getElementById('mode-song');
    if (patBtn) {
      patBtn.addEventListener('click', () => this.setPlaybackMode('pattern'));
    }
    if (songBtn) {
      songBtn.addEventListener('click', () => this.setPlaybackMode('song'));
    }

    // Floating recording HUD stop button
    document.getElementById('btn-hud-stop-rec')?.addEventListener('click', () => {
      this._stopVoiceRecording();
    });

    // Step length selector
    document.getElementById('rack-step-length-select')?.addEventListener('change', e => {
      if (e.target.value === 'custom') {
        this.openExtendPatternModal();
        e.target.value = String(this.sequencer.steps);
      } else {
        this.setPatternLength(parseInt(e.target.value, 10), { repeat: false });
      }
    });

    // Pattern select dropdown
    document.getElementById('rack-pattern-select')?.addEventListener('change', e => {
      const patName = e.target.value;
      if (typeof this.sequencer.switchPattern === 'function') {
        this.sequencer.switchPattern(patName);
      } else {
        this.sequencer.patternName = patName;
      }
      this._refreshChannelRack();
      this.pianoRoll?.render?.();
      if (window.flPatternPicker) {
        const found = window.flPatternPicker.patterns.find(p => p.name === patName);
        if (found) {
          window.flPatternPicker.activePatternId = found.id;
        }
        window.flPatternPicker._renderList();
      }
      showToast(`Selected ${patName}`);
    });

    // Stems export button
    document.getElementById('tb-btn-export-stems')?.addEventListener('click', () => {
      this.exportAllStems();
    });
  }

  // ── Step callback ─────────────────────────────────────────────
  _onStep(step, songStep) {
    // Highlight current step in channel rack (skip paused racks)
    document.querySelectorAll('.channel-row').forEach((row, ci) => {
      const ch = this.sequencer.channels[ci];
      const isPaused = ch && ch.isPaused;
      row.querySelectorAll('.step-btn').forEach(btn => {
        const s = parseInt(btn.dataset.step, 10);
        btn.classList.toggle('playing', !isPaused && s === step);
      });
    });

    // Update piano roll playhead
    if (this.pianoRoll && this.activeTab === 'piano-roll') {
      this.pianoRoll.updatePlayhead(step);
    }

    // Update playlist playhead
    if (this.playlist) {
      if (this.sequencer.playbackMode === 'song') {
        const curSongStep = songStep !== undefined ? songStep : (this.sequencer.songStep || 0);
        this.playlist.updatePlayhead(curSongStep / 16);
      } else if (this.activeTab === 'playlist') {
        this.playlist.updatePlayhead(step / 16);
      }
    }

    // Update position display
    const activeStep = (this.sequencer.playbackMode === 'song' && songStep !== undefined) ? songStep : step;
    const bar = Math.floor(activeStep / 16) + 1;
    const beat = Math.floor((activeStep % 16) / 4) + 1;
    const subdivBeat = (activeStep % 4) + 1;
    this._updatePositionDisplay(activeStep, beat, subdivBeat);
  }

  _onStop() {
    this._updateTransportUI('stopped');
    document.querySelectorAll('.step-btn.playing').forEach(b => b.classList.remove('playing'));
    this.playbarPos = 0;
  }

  _onPause(step, songStep) {
    this._updateTransportUI('paused');
    const effectiveStep = (step !== undefined) ? step : this.sequencer.currentStep;
    const effectiveSongStep = (songStep !== undefined) ? songStep : this.sequencer.songStep;
    this._onStep(effectiveStep, effectiveSongStep);
  }

  _onResume(step, songStep) {
    this._updateTransportUI('playing');
  }

  _updatePositionDisplay(step, beat = 1, subdiv = 1) {
    const el = document.getElementById('position-display');
    if (el) {
      const bar = Math.floor(step / 16) + 1;
      el.textContent = `${bar}:${beat}:${subdiv}`;
    }
  }

  // ── BPM ───────────────────────────────────────────────────────
  _bindBPM() {
    const display = document.getElementById('bpm-display');
    display.value = this.sequencer.bpm;

    const syncDrumBPM = (bpm) => {
      if (this.drumMachine) this.drumMachine.syncBPM(bpm);
    };

    makeBPMDrag(display, bpm => {
      this.sequencer.setBPM(bpm);
      display.value = bpm;
      syncDrumBPM(bpm);
    });

    display.addEventListener('change', e => {
      const bpm = parseInt(e.target.value, 10);
      if (!isNaN(bpm)) {
        this.sequencer.setBPM(bpm);
        display.value = this.sequencer.bpm;
        syncDrumBPM(this.sequencer.bpm);
      }
    });

    document.getElementById('bpm-up').addEventListener('click', () => {
      this.sequencer.setBPM(this.sequencer.bpm + 1);
      display.value = this.sequencer.bpm;
      syncDrumBPM(this.sequencer.bpm);
    });
    document.getElementById('bpm-down').addEventListener('click', () => {
      this.sequencer.setBPM(this.sequencer.bpm - 1);
      display.value = this.sequencer.bpm;
      syncDrumBPM(this.sequencer.bpm);
    });
  }

  // ── Master knobs ──────────────────────────────────────────────
  _bindMasterKnobs() {
    const volCanvas = document.getElementById('master-vol-knob');
    const pitchCanvas = document.getElementById('master-pitch-knob');

    if (volCanvas) {
      makeInteractiveKnob(volCanvas, 85, 0, 130, '#ffffff', val => {
        if (this.audioEngine.masterGain) {
          this.audioEngine.setMasterVolume(val / 100);
        }
        document.getElementById('master-vol-val').textContent = `${Math.round(val)}%`;
      });
    }

    if (pitchCanvas) {
      makeInteractiveKnob(pitchCanvas, 0, -24, 24, '#ffffff', val => {
        document.getElementById('master-pitch-val').textContent = `${val > 0 ? '+' : ''}${Math.round(val)} st`;
      });
    }

    const swingSlider = document.getElementById('tb-swing-slider');
    const swingVal = document.getElementById('tb-swing-val');
    if (swingSlider) {
      swingSlider.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10) || 0;
        this.sequencer.setSwing(val / 100);
        if (swingVal) swingVal.textContent = `${val}%`;
      });
    }
  }

  // ── Audio Engine Status & Unmute Controller ───────────────────
  _bindAudioStatus() {
    const btn = document.getElementById('tb-audio-status-btn');
    const label = document.getElementById('tb-audio-status-text');

    const updateStatus = () => {
      const state = this.audioEngine?.ctx?.state;
      if (state === 'running') {
        if (btn) {
          btn.classList.remove('needs-unmute');
          btn.title = 'Audio Engine Running — Click to test sound';
        }
        if (label) label.textContent = 'Audio ON';
      } else {
        if (btn) {
          btn.classList.add('needs-unmute');
          btn.title = 'Audio is Suspended by Browser — Click to Unmute';
        }
        if (label) label.textContent = 'Unmute';
      }
    };

    if (btn) {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (this.audioEngine) {
          await this.audioEngine.resume();
          this.unmuteAll();
          if (typeof this.audioEngine.testAudio === 'function') {
            this.audioEngine.testAudio();
          }
          updateStatus();
          showToast('Audio Engine Unmuted — Sound Active!', 2500);
        }
      });
    }

    // Global listeners on all user gestures to immediately wake up AudioContext
    const onUserGesture = () => {
      if (this.audioEngine) {
        if (!this.audioEngine.initialized) this.audioEngine.init();
        this.audioEngine.resume().then(() => updateStatus());
      }
    };

    ['click', 'keydown', 'mousedown', 'touchstart', 'pointerdown'].forEach(evt => {
      window.addEventListener(evt, onUserGesture, { passive: true });
    });

    setInterval(updateStatus, 1000);
    updateStatus();
  }

  // ── Tab switching ─────────────────────────────────────────────
  _bindTabs() {
    document.querySelectorAll('.right-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        this._switchTab(tab.dataset.tab);
      });
    });
  }

  _switchTab(tabId) {
    this.activeTab = tabId;
    document.querySelectorAll('.right-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tabId));

    if (tabId === 'channel-rack') {
      const rack = document.getElementById('channel-rack');
      if (rack) {
        rack.scrollIntoView({ behavior: 'smooth' });
        rack.classList.add('rack-highlight-pulse');
        setTimeout(() => rack.classList.remove('rack-highlight-pulse'), 1200);
      }
      document.querySelectorAll('.tab-content').forEach(c => c.classList.toggle('visible', c.id === 'tab-piano-roll'));
    } else {
      document.querySelectorAll('.tab-content').forEach(c => c.classList.toggle('visible', c.id === `tab-${tabId}`));
    }

    // Re-render active panel
    if ((tabId === 'piano-roll' || tabId === 'channel-rack') && this.pianoRoll) this.pianoRoll.render();
    if (tabId === 'playlist'   && this.playlist) {
      this.playlist._initCanvas();
      this.playlist._renderLabels();
      this.playlist.render();
    }
    if (tabId === 'mixer') {
      if (this.mixer) this.mixer.syncChannels();
      if (window.flParametricEQ) {
        requestAnimationFrame(() => {
          window.flParametricEQ._resizeCanvas();
          window.flParametricEQ.render();
        });
      }
    }
    if (tabId === 'record')                       this._onSwitchToRecordTab();
    if (tabId === 'audio-editor')                 this._onSwitchToAudioEditorTab();
  }

  _onSwitchToRecordTab() {
    this._ensureRecordingEngines().then(() => {
      this._renderClipList();
      if (this.recorder && this.recorder.isArmed) {
        this._startMicLevelMeter();
      }
    });
  }

  _onSwitchToAudioEditorTab() {
    if (this.audioEditor) {
      if (!this.audioEditor.layers.length) {
        this.audioEditor.loadDemo808(false);
      }
      this.audioEditor._renderLayerList();
      requestAnimationFrame(() => {
        this.audioEditor._resize();
        this.audioEditor._draw();
      });
    }
  }

  // ── Keyboard shortcuts ────────────────────────────────────────
  _bindKeyboard() {
    document.addEventListener('keydown', e => {
      // Ignore if typing in an input
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      // If in Audio Editor tab, spacebar & edit keys control AudioEditor
      if (this.activeTab === 'audio-editor' && this.audioEditor) {
        if (e.code === 'Space') {
          e.preventDefault();
          this.audioEditor.togglePlay();
          return;
        }
        if (e.code === 'Escape') {
          e.preventDefault();
          this.audioEditor.pause();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.code === 'KeyC') {
          e.preventDefault();
          this.audioEditor.copyRegion();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.code === 'KeyV') {
          e.preventDefault();
          this.audioEditor.pasteRegion();
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.code === 'KeyX') {
          e.preventDefault();
          this.audioEditor.cutRegion();
          return;
        }
        if (e.code === 'Delete' || e.code === 'Backspace') {
          if (this.audioEditor.selEnd > this.audioEditor.selStart) {
            e.preventDefault();
            this.audioEditor.deleteRegion();
            return;
          }
        }
        if ((e.ctrlKey || e.metaKey) && e.code === 'KeyA') {
          e.preventDefault();
          this.audioEditor.selStart = 0;
          this.audioEditor.selEnd = this.audioEditor.duration;
          this.audioEditor._draw();
          return;
        }
      }

      // Piano Roll shortcuts and musical typing keyboard
      if (this.activeTab === 'piano-roll' && this.pianoRoll) {
        if ((e.ctrlKey || e.metaKey) && e.code === 'ArrowUp') {
          e.preventDefault();
          this.pianoRoll.shiftOctave(1);
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.code === 'ArrowDown') {
          e.preventDefault();
          this.pianoRoll.shiftOctave(-1);
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.code === 'KeyQ') {
          e.preventDefault();
          this.pianoRoll.quantizeNotes();
          return;
        }
        if (e.altKey && e.code === 'KeyV') {
          e.preventDefault();
          this.pianoRoll.toggleGhostNotes();
          document.getElementById('pr-ghost-btn')?.classList.toggle('active', this.pianoRoll.showGhostNotes);
          return;
        }

        // Musical typing keyboard (FL Studio layout: Z-M octave 4, Q-I octave 5)
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          const musicalKeys = {
            'KeyZ': 60, // C4
            'KeyS': 61, // C#4
            'KeyX': 62, // D4
            'KeyD': 63, // D#4
            'KeyC': 64, // E4
            'KeyV': 65, // F4
            'KeyG': 66, // F#4
            'KeyB': 67, // G4
            'KeyH': 68, // G#4
            'KeyN': 69, // A4
            'KeyJ': 70, // A#4
            'KeyM': 71, // B4
            'Comma': 72, // C5
            'KeyQ': 72, // C5
            'Digit2': 73, // C#5
            'KeyW': 74, // D5
            'Digit3': 75, // D#5
            'KeyE': 76, // E5
            'KeyR': 77, // F5
            'Digit5': 78, // F#5
            'KeyT': 79, // G5
            'Digit6': 80, // G#5
            'KeyY': 81, // A5
            'Digit7': 82, // A#5
            'KeyU': 83, // B5
            'KeyI': 84  // C6
          };

          if (musicalKeys[e.code] !== undefined) {
            e.preventDefault();
            const midi = musicalKeys[e.code];
            this.pianoRoll._previewNote(midi, 0.35);
            const keyEl = document.querySelector(`.piano-key[data-midi="${midi}"]`);
            if (keyEl) {
              keyEl.classList.add('playing');
              setTimeout(() => keyEl.classList.remove('playing'), 200);
            }
            return;
          }
        }
      }

      switch (e.code) {
        case 'Space':
          e.preventDefault();
          if (e.shiftKey) {
            // Shift+Space toggles pause/resume
            this.togglePause();
          } else {
            // Normal spacebar
            if (this.sequencer.isPlaying) {
              this.sequencer.stop();
              this._updateTransportUI('stopped');
              document.querySelectorAll('.step-btn.playing').forEach(b => b.classList.remove('playing'));
              if (this.pianoRoll) { this.pianoRoll.playhead = 0; this.pianoRoll.render(); }
              if (this.playlist)  { this.playlist.updatePlayhead(0); }
              this._updatePositionDisplay(0, 1, 1);
            } else if (this.sequencer.isPaused) {
              this.sequencer.resume();
              this._updateTransportUI('playing');
              showToast('Resuming ▶');
            } else {
              if (!this.audioEngine.initialized) this.audioEngine.init();
              this.audioEngine.resume();
              this.sequencer.play();
              this._updateTransportUI('playing');
              showToast('Playing');
            }
          }
          break;
        case 'Pause':
        case 'KeyP':
          if (!e.ctrlKey && !e.metaKey && !['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)) {
            e.preventDefault();
            this.togglePause();
          }
          break;
        case 'Escape':
          this.sequencer.stop();
          this._updateTransportUI('stopped');
          break;
        case 'KeyZ':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            if (e.shiftKey) {
              this.sequencer?.redo?.();
            } else {
              this.sequencer?.undo?.();
            }
          }
          break;
        case 'F5':
          e.preventDefault();
          document.getElementById('btn-play')?.click();
          break;
        case 'F6':
          e.preventDefault();
          document.getElementById('btn-stop')?.click();
          break;
        case 'F7':
          e.preventDefault();
          document.getElementById('btn-pause')?.click();
          break;
        case 'F9':
          e.preventDefault();
          this._switchTab('mixer');
          break;
        case 'KeyP':
          if (e.ctrlKey || e.metaKey) { e.preventDefault(); this._switchTab('piano-roll'); }
          break;
        case 'KeyM':
          if (e.ctrlKey || e.metaKey) { e.preventDefault(); this._switchTab('mixer'); }
          break;
        case 'Equal': case 'NumpadAdd':
          if (e.ctrlKey) { e.preventDefault(); this.sequencer.setBPM(this.sequencer.bpm + 5); document.getElementById('bpm-display').value = this.sequencer.bpm; }
          break;
        case 'Minus': case 'NumpadSubtract':
          if (e.ctrlKey) { e.preventDefault(); this.sequencer.setBPM(this.sequencer.bpm - 5); document.getElementById('bpm-display').value = this.sequencer.bpm; }
          break;
      }
    });
  }

  // ── Channel right-click menu ──────────────────────────────────
  _bindChannelContextMenu() {
    const addBtn = document.getElementById('add-channel-btn');
    if (!addBtn) return;
    addBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this._openAddInstrumentMenu(addBtn);
    });
  }

  _openAddInstrumentMenu(anchorEl) {
    document.getElementById('beyou-add-channel-popover')?.remove();
    const presets = [
      { name: '808 Sub',    type: 'synth', instrument: '808',      color: '#ff4757', steps: [0, 3, 8, 10] },
      { name: 'Rhodes Keys',type: 'synth', instrument: 'rhodes',   color: '#a29bfe', steps: [0, 8] },
      { name: 'Felt Piano', type: 'synth', instrument: 'piano',    color: '#70a1ff', steps: [0, 4, 8, 12] },
      { name: 'Lush Pad',   type: 'synth', instrument: 'pad',      color: '#5352ed', steps: [0, 8] },
      { name: 'Bell Pluck', type: 'synth', instrument: 'pluck',    color: '#2ed573', steps: [0, 3, 6, 10, 12] },
      { name: 'SuperSaw',   type: 'synth', instrument: 'supersaw', color: '#ffa502', steps: [0, 4, 8, 12] },
      { name: 'Percussion', type: 'drum',  instrument: 'tom',      color: '#eccc68', steps: [2, 6, 10, 14] },
      { name: 'Import Audio Sample...', action: 'import', color: '#1e90ff' },
    ];

    const pop = document.createElement('div');
    pop.id = 'beyou-add-channel-popover';
    pop.style.cssText = 'position:fixed;z-index:9999;min-width:210px;background:#1a1c23;border:1px solid #353946;border-radius:8px;padding:6px;box-shadow:0 12px 30px rgba(0,0,0,0.55);font-family:var(--font-sans,sans-serif);';
    const rect = anchorEl.getBoundingClientRect();
    pop.style.left = `${Math.min(window.innerWidth - 225, Math.max(8, rect.left))}px`;
    pop.style.top = `${Math.min(window.innerHeight - 280, rect.bottom + 6)}px`;

    presets.forEach(p => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.style.cssText = 'display:flex;align-items:center;gap:8px;width:100%;padding:7px 10px;background:transparent;border:none;color:#eef1f6;font-size:12px;text-align:left;border-radius:5px;cursor:pointer;';
      const dot = document.createElement('span');
      dot.style.cssText = `width:8px;height:8px;border-radius:50%;background:${p.color};flex-shrink:0;`;
      const lbl = document.createElement('span');
      lbl.textContent = p.name;
      btn.appendChild(dot);
      btn.appendChild(lbl);
      btn.addEventListener('mouseenter', () => { btn.style.background = '#2a2e39'; });
      btn.addEventListener('mouseleave', () => { btn.style.background = 'transparent'; });
      btn.addEventListener('click', () => {
        pop.remove();
        if (p.action === 'import') {
          document.getElementById('sound-lib-import-btn')?.click() || document.getElementById('audio-import-input')?.click();
          return;
        }
        this.sequencer?.pushUndo?.(`Add ${p.name}`);
        const newCh = this.sequencer.addChannel({
          name: p.name,
          type: p.type,
          instrument: p.instrument,
          color: p.color,
          defaults: p.steps,
        });
        if (newCh && p.type === 'synth') {
          const baseMidi = p.instrument === '808' ? 36 : (p.instrument === 'pad' || p.instrument === 'rhodes' ? 60 : 64);
          newCh.notes = p.steps.map(st => ({ step: st, midi: baseMidi, length: p.instrument === 'pad' ? 4 : 2, velocity: 0.82 }));
          this.sequencer.syncChannelStepsFromNotes(this.sequencer.channels.length - 1);
        }
        this._refreshChannelRack();
        this.mixer?.syncChannels?.();
        this.playlist?.syncWithChannels?.();
        if (window.showToast) window.showToast(`Added instrument: ${p.name}`);
      });
      pop.appendChild(btn);
    });

    document.body.appendChild(pop);
    const closeHandler = (ev) => {
      if (!pop.contains(ev.target) && ev.target !== anchorEl) {
        pop.remove();
        document.removeEventListener('mousedown', closeHandler);
      }
    };
    setTimeout(() => document.addEventListener('mousedown', closeHandler), 10);
  }

  // ── Resize bottom panel ───────────────────────────────────────
  _bindBottomResize() {
    const handle = document.getElementById('bottom-resize');
    const mainContent = document.getElementById('main-content');
    const bottomArea = document.getElementById('bottom-area');
    if (!handle || !bottomArea) return;

    let dragging = false;
    let startY, startH;

    handle.addEventListener('mousedown', e => {
      dragging = true;
      startY = e.clientY;
      startH = bottomArea.getBoundingClientRect().height;
      e.preventDefault();
      document.body.style.cursor = 'ns-resize';
    });

    document.addEventListener('mousemove', e => {
      if (!dragging) return;
      const dy = startY - e.clientY;
      const newH = Math.max(160, Math.min(500, startH + dy));
      bottomArea.style.height = newH + 'px';
    });

    document.addEventListener('mouseup', () => {
      if (dragging) { dragging = false; document.body.style.cursor = ''; }
    });
  }

  // ── Recording Panel ─────────────────────────────────────────────────────
  _initRecording() {
    // Lazy init — only create engines when tab is first visited
    // to avoid AudioContext init before user gesture requirement.

    // ── ARM button ──
    document.getElementById('btn-arm').addEventListener('click', async () => {
      await this._ensureRecordingEngines();
      if (!this.recorder.isArmed) {
        const ok = await this.recorder.requestMic();
        if (ok) {
          document.getElementById('btn-arm').classList.add('armed');
          document.getElementById('btn-rec').disabled = false;
          this._startMicLevelMeter();
          showToast('Microphone armed! Click Record to start singing/speaking.');
        }
      } else {
        // Dis-arm
        this.recorder.destroy();
        this.recorder    = null;
        this.autoTune    = null;
        document.getElementById('btn-arm').classList.remove('armed');
        document.getElementById('btn-rec').disabled = true;
        this._updateRecState('idle');
        this._stopMicLevelMeter();
      }
    });

    // ── RECORD button ──
    document.getElementById('btn-rec').addEventListener('click', () => {
      this._toggleVoiceRecording();
    });

    // ── STOP button ──
    document.getElementById('btn-rec-stop').addEventListener('click', () => {
      this._stopVoiceRecording();
    });

    // ── MONITOR button ──
    document.getElementById('btn-monitor').addEventListener('click', async () => {
      await this._ensureRecordingEngines();
      if (!this.recorder.isArmed) {
        showToast('Arm the mic first ');
        return;
      }
      if (this.recorder.isMonitoring) {
        this.recorder.stopMonitoring();
        document.getElementById('btn-monitor').classList.remove('active');
      } else {
        await this.recorder.startMonitoring();
        document.getElementById('btn-monitor').classList.add('active');
      }
    });

    // ── AUTO-TUNE CONTROLS ──
    document.getElementById('at-key').addEventListener('change', e => {
      if (this.autoTune) this.autoTune.setKey(e.target.value);
    });
    document.getElementById('at-scale').addEventListener('change', e => {
      if (this.autoTune) this.autoTune.setScale(e.target.value);
    });
    document.getElementById('at-strength').addEventListener('input', e => {
      const v = parseInt(e.target.value, 10);
      document.getElementById('at-strength-val').textContent = `${v}%`;
      if (this.autoTune) this.autoTune.setStrength(v / 100);
    });
    document.getElementById('at-speed').addEventListener('input', e => {
      const v = parseInt(e.target.value, 10);
      // Map 1-100 slider → speed labels + actual value
      const speed = 0.02 + (v / 100) * 0.45;
      const label = v < 20 ? 'Fast' : v < 50 ? 'Medium' : v < 80 ? 'Slow' : 'Natural';
      document.getElementById('at-speed-val').textContent = label;
      if (this.autoTune) this.autoTune.setSpeed(speed);
    });
    document.getElementById('at-mic-gain').addEventListener('input', e => {
      const v = parseInt(e.target.value, 10);
      document.getElementById('at-mic-gain-val').textContent = `${v}%`;
      if (this.autoTune) this.autoTune.setMicGain(v / 100);
    });
    // Formant toggle
    document.getElementById('at-formant-toggle').addEventListener('click', () => {
      this._formantOn = !this._formantOn;
      const track = document.getElementById('at-formant-track');
      const label = document.getElementById('at-formant-label');
      track.classList.toggle('on', this._formantOn);
      label.textContent = this._formantOn ? 'Preserve' : 'Off';
    });

    // ── EXPORT ──
    document.getElementById('btn-export').addEventListener('click', async () => {
      if (!this.audioEngine.initialized) this.audioEngine.init();
      const bars = parseInt(document.getElementById('export-bars').value, 10) || 8;
      const btn  = document.getElementById('btn-export');
      btn.classList.add('exporting');
      btn.disabled = true;
      showToast(`Rendering ${bars} bars…`, 5000);
      try {
        const eng = this.recorder || new RecorderEngine(this.audioEngine,
          this.autoTune || new AutoTuneEngine(this.audioEngine.ctx));
        await eng.exportMix(this.sequencer, bars);
        showToast('studio-mix.wav downloaded!', 3000);
      } catch (e) {
        showToast('Export failed: ' + e.message, 4000);
        console.error(e);
      } finally {
        btn.classList.remove('exporting');
        btn.disabled = false;
      }
    });
  }

  // ── Recording state UI ──────────────────────────────────────────────────
  _updateRecState(state) {
    const badge = document.getElementById('rec-status');
    if (!badge) return;
    badge.className = `rec-status-badge ${state}`;
    const labels = { idle:'● Idle', armed:'● Armed', monitoring:'● Monitoring', recording:'● Recording', error:' Error' };
    badge.textContent = labels[state] || state;
  }

  // ── Live pitch UI ────────────────────────────────────────────────────────
  _updatePitchUI() {
    if (!this.autoTune) return;

    // Large note name
    const detected  = this.autoTune.getDetectedNote();
    const corrected = this.autoTune.getTargetNote();
    const freq      = this.autoTune.detectedFreq;
    const cents     = this.autoTune.getCentOffset();
    const isSilent  = this.autoTune.isSilent;

    const noteEl = document.getElementById('pitch-note-detected');
    const freqEl = document.getElementById('pitch-freq-label');
    const rawEl  = document.getElementById('pitch-raw-note');
    const corrEl = document.getElementById('pitch-corrected-note');
    const needle = document.getElementById('cents-needle');
    const graph  = document.getElementById('pitch-graph-canvas');

    if (noteEl) {
      noteEl.textContent = isSilent ? '—' : corrected;
      noteEl.classList.toggle('corrected', !isSilent);
    }
    if (freqEl) freqEl.textContent = isSilent ? 'Sing or play…' : `${Math.round(freq)} Hz`;
    if (rawEl)  rawEl.textContent  = isSilent ? '—' : detected;
    if (corrEl) corrEl.textContent = isSilent ? '—' : corrected;

    // Cents needle (0 cents = center = 50%)
    if (needle) {
      const pct = Math.max(5, Math.min(95, 50 + cents * 0.4));
      needle.style.left = `${pct}%`;
      needle.style.background = Math.abs(cents) < 5 ? '#ffffff' : Math.abs(cents) < 20 ? '#e4e4e7' : '#ffffff';
    }

    // Pitch graph
    if (graph && this.recorder) {
      this.recorder.drawPitchGraph(graph);
    }
  }

  // ── Mic level meter animation ────────────────────────────────────────────
  _startMicLevelMeter() {
    const fill = document.getElementById('mic-level-fill');
    const update = () => {
      if (this.recorder && fill) {
        const lvl = this.recorder.getMicLevel() * 100;
        fill.style.width = `${lvl}%`;
      }
      this._micLevelRafId = requestAnimationFrame(update);
    };
    this._micLevelRafId = requestAnimationFrame(update);
  }
  _stopMicLevelMeter() {
    if (this._micLevelRafId) {
      cancelAnimationFrame(this._micLevelRafId);
      this._micLevelRafId = null;
    }
    const fill = document.getElementById('mic-level-fill');
    if (fill) fill.style.width = '0%';
  }

  // ── Clip card rendering ──────────────────────────────────────────────────
  _renderClipList() {
    const list    = document.getElementById('clips-list');
    const noMsg   = document.getElementById('no-clips-msg');
    const countEl = document.getElementById('clips-count');
    if (!list || !this.recorder) return;

    const clips = this.recorder.clips;
    if (countEl) countEl.textContent = `${clips.length} clip${clips.length !== 1 ? 's' : ''}`;

    // Clear and re-render
    list.innerHTML = '';

    if (clips.length === 0) {
      const msg = document.getElementById('no-clips-msg');
      if (msg) list.appendChild(msg);
      return;
    }

    clips.slice().reverse().forEach(clip => {
      const card = document.createElement('div');
      card.className = 'clip-card';
      card.dataset.clipId = clip.id;

      const dur = clip.duration.toFixed(1);
      const atDone = !clip.processing && clip.processedBuffer;

      card.innerHTML = `
        <div class="clip-header">
          <span class="clip-name">${clip.name}</span>
          <span class="clip-duration">${dur}s</span>
          <span class="at-badge ${atDone ? '' : 'raw'}">${atDone ? ' Auto-Tune' : clip.processing ? '⟳ Processing…' : 'Raw'}</span>
          <span class="clip-time">${clip.timestamp}</span>
        </div>
        ${clip.processing ? '<div class="clip-processing"><span class="spin-icon">⟳</span> Applying auto-tune…</div>' : ''}
        <canvas class="clip-waveform" data-clip-id="${clip.id}" width="500" height="52"></canvas>
        <div class="clip-controls">
          <button class="clip-btn play-btn" data-clip-id="${clip.id}">▶ Play</button>
          <button class="clip-btn play-btn" data-clip-id="${clip.id}" data-raw="1">▶ Raw</button>
          <button class="clip-btn add-to-rack-btn" data-clip-id="${clip.id}" style="color:#ffffff;font-weight:600;">+ Add to Rack</button>
          <button class="clip-btn add-to-pl-btn" data-clip-id="${clip.id}" style="color:#ffffff;font-weight:600;">+ Playlist</button>
          <button class="clip-btn delete-btn" data-clip-id="${clip.id}" data-delete="1" title="Delete Clip">&times;</button>
        </div>
      `;

      list.appendChild(card);

      // Draw waveform
      setTimeout(() => {
        const canvas = card.querySelector(`.clip-waveform[data-clip-id="${clip.id}"]`);
        if (canvas && this.recorder) {
          const ch = this.sequencer.channels[7]; // Lead color for vocals
          this.recorder.drawWaveform(canvas, clip, '#ffffff');
        }
      }, 50);

      // Add to Rack / Playlist buttons
      card.querySelector('.add-to-rack-btn')?.addEventListener('click', () => {
        this._addVocalClipToProject(clip);
      });
      card.querySelector('.add-to-pl-btn')?.addEventListener('click', () => {
        this._addVocalClipToProject(clip);
        this._switchTab('playlist');
      });

      // Play buttons
      card.querySelectorAll('.play-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const raw  = btn.dataset.raw === '1';
          const allCards = document.querySelectorAll('.clip-card');
          allCards.forEach(c => c.classList.remove('playing'));
          card.classList.add('playing');
          if (this.recorder) {
            this.recorder.playClip(clip, !raw);
            setTimeout(() => card.classList.remove('playing'), clip.duration * 1000 + 200);
          }
        });
      });

      // Delete button
      card.querySelector('[data-delete]')?.addEventListener('click', () => {
        if (this.recorder) this.recorder.deleteClip(clip.id);
        this._renderClipList();
      });
    });
  }

  // ── AI Music Studio ──────────────────────────────────────────
  _initAIMusic() {
    if (typeof MusicAI === 'undefined') return;
    this.musicAI = new MusicAI();

    // Refs
    const keyToggle  = document.getElementById('ai-music-key-toggle');
    const keyPanel   = document.getElementById('ai-music-key-panel');
    const keyInput   = document.getElementById('ai-music-key-input');
    const keySave    = document.getElementById('ai-music-key-save');
    const keyStatus  = document.getElementById('ai-music-key-status');
    const promptArea = document.getElementById('ai-music-prompt');
    const charCount  = document.getElementById('ai-prompt-char-count');
    const smartBtn   = document.getElementById('ai-music-smart-prompt');
    const presetsEl  = document.getElementById('ai-music-presets');
    const moodsEl    = document.getElementById('ai-music-moods');
    const instEl     = document.getElementById('ai-music-instruments');
    const genBtn     = document.getElementById('ai-music-generate');
    const cancelBtn  = document.getElementById('ai-music-cancel');
    const statusEl   = document.getElementById('ai-music-status');
    const statusText = statusEl?.querySelector('.ai-status-text');
    const loadingEl  = document.getElementById('ai-music-loading');
    const loadingTxt = document.getElementById('ai-loading-text');
    const resultCard = document.getElementById('ai-music-result');
    const playBtn    = document.getElementById('ai-result-play');
    const stopBtn    = document.getElementById('ai-result-stop');
    const dlBtn      = document.getElementById('ai-result-download');
    const extendBtn  = document.getElementById('ai-result-extend');
    const importBtn  = document.getElementById('ai-result-import');
    const waveCanvas = document.getElementById('ai-result-waveform-canvas');
    const progressEl = document.getElementById('ai-result-progress');
    const resultPromptEl = document.getElementById('ai-result-prompt');
    const resultTimeEl   = document.getElementById('ai-result-time');
    const historyList = document.getElementById('ai-music-history');
    const historyClear = document.getElementById('ai-history-clear');

    // State
    let currentResult = null;  // { blob, url, entry }
    let playingAudio  = null;
    let progressRaf   = null;

    // ── Audio Generator Provider Setup ──
    const audioTabs       = keyPanel?.querySelectorAll('.ai-audio-tab') || [];
    const audioContents   = keyPanel?.querySelectorAll('.ai-audio-content') || [];
    const beyouSaveBtn    = document.getElementById('ai-music-beyou-save');
    const localUrlInput   = document.getElementById('ai-music-local-url');
    const localTestBtn    = document.getElementById('ai-music-local-test');
    const localSaveBtn    = document.getElementById('ai-music-local-save');
    const audioFeedback   = document.getElementById('ai-music-status-feedback');

    const showAudioFeedback = (msg, type = 'info') => {
      if (!audioFeedback) return;
      audioFeedback.textContent = msg;
      audioFeedback.className = `ai-status-feedback ${type}`;
      audioFeedback.classList.remove('hidden');
    };

    const updateAudioKeyUI = () => {
      const provider = this.musicAI.getProvider();
      const has = this.musicAI.hasApiKey();

      if (keyStatus) {
        if (provider === 'beyou') keyStatus.textContent = 'BeYou Engine';
        else if (provider === 'local') keyStatus.textContent = 'Local Server';
        else keyStatus.textContent = has ? 'HF Connected' : 'No Key';
      }

      if (keyToggle) {
        keyToggle.classList.toggle('has-key', has);
      }
      if (genBtn) genBtn.disabled = !has;

      audioTabs.forEach(t => t.classList.toggle('active', t.dataset.audioProvider === provider));
      audioContents.forEach(c => c.classList.toggle('active', c.id === `ai-audio-tab-${provider}`));

      if (localUrlInput) localUrlInput.value = this.musicAI.localAudio.baseUrl;
      if (keyInput) keyInput.value = this.musicAI.getApiKey();
    };

    updateAudioKeyUI();

    audioTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        const p = tab.dataset.audioProvider;
        this.musicAI.setProvider(p);
        updateAudioKeyUI();
        if (audioFeedback) audioFeedback.classList.add('hidden');
      });
    });

    beyouSaveBtn?.addEventListener('click', () => {
      this.musicAI.setProvider('beyou');
      updateAudioKeyUI();
      keyPanel?.classList.add('hidden');
      showToast('BeYou Built-in AI Engine selected (Instant Offline)');
    });

    localTestBtn?.addEventListener('click', async () => {
      showAudioFeedback('Testing connection to local music server...', 'loading');
      const url = localUrlInput?.value.trim() || 'http://localhost:8000';
      this.musicAI.localAudio.setUrl(url);
      const res = await this.musicAI.localAudio.testConnection();
      showAudioFeedback(res.message, res.ok ? 'success' : 'error');
    });

    localSaveBtn?.addEventListener('click', () => {
      const url = localUrlInput?.value.trim() || 'http://localhost:8000';
      this.musicAI.localAudio.setUrl(url);
      this.musicAI.setProvider('local');
      updateAudioKeyUI();
      keyPanel?.classList.add('hidden');
      showToast('Local music server selected');
    });

    keyToggle?.addEventListener('click', () => {
      keyPanel?.classList.toggle('hidden');
    });

    keySave?.addEventListener('click', () => {
      const key = keyInput?.value.trim();
      if (key) {
        this.musicAI.setApiKey(key);
        this.musicAI.setProvider('hf');
        updateAudioKeyUI();
        keyPanel?.classList.add('hidden');
        showToast('Hugging Face API key saved!');
      }
    });

    // ── Char count ──
    promptArea?.addEventListener('input', () => {
      if (charCount) charCount.textContent = `${promptArea.value.length} chars`;
    });

    // ── Populate presets ──
    if (presetsEl && typeof PromptBuilder !== 'undefined') {
      PromptBuilder.presets().forEach(p => {
        const chip = document.createElement('button');
        chip.className = 'ai-preset-chip';
        chip.textContent = p.label;
        chip.title = p.prompt;
        chip.addEventListener('click', () => {
          if (promptArea) {
            promptArea.value = p.prompt;
            promptArea.dispatchEvent(new Event('input'));
          }
        });
        presetsEl.appendChild(chip);
      });
    }

    // ── Populate mood tags ──
    if (moodsEl && typeof MOOD_TAGS !== 'undefined') {
      MOOD_TAGS.forEach(tag => {
        const chip = document.createElement('button');
        chip.className = 'ai-tag-chip mood';
        chip.textContent = tag;
        chip.addEventListener('click', () => {
          chip.classList.toggle('selected');
          const idx = this.musicAI.selectedMoods.indexOf(tag);
          if (idx >= 0) this.musicAI.selectedMoods.splice(idx, 1);
          else this.musicAI.selectedMoods.push(tag);
        });
        moodsEl.appendChild(chip);
      });
    }

    // ── Populate instrument tags ──
    if (instEl && typeof INSTRUMENT_TAGS !== 'undefined') {
      INSTRUMENT_TAGS.forEach(tag => {
        const chip = document.createElement('button');
        chip.className = 'ai-tag-chip instrument';
        chip.textContent = tag;
        chip.addEventListener('click', () => {
          chip.classList.toggle('selected');
          const idx = this.musicAI.selectedInstruments.indexOf(tag);
          if (idx >= 0) this.musicAI.selectedInstruments.splice(idx, 1);
          else this.musicAI.selectedInstruments.push(tag);
        });
        instEl.appendChild(chip);
      });
    }

    // ── Smart Prompt ──
    smartBtn?.addEventListener('click', () => {
      if (!this.sequencer || typeof PromptBuilder === 'undefined') return;
      // Build analysis if AISuggester available
      let analysis = { genre: 'Unknown', density: 50, syncopation: 30 };
      if (window.AISuggester) {
        const suggester = new AISuggester();
        analysis = suggester.analyze(this.sequencer.channels);
      }
      const prompt = PromptBuilder.fromAnalysis(
        analysis, this.sequencer.bpm,
        this.musicAI.selectedMoods, this.musicAI.selectedInstruments, ''
      );
      if (promptArea) {
        promptArea.value = prompt;
        promptArea.dispatchEvent(new Event('input'));
      }
      showToast('Smart prompt generated from your pattern!');
    });

    // ── Status helpers ──
    const showStatus = (msg, type = '') => {
      if (!statusEl || !statusText) return;
      statusEl.classList.remove('hidden', 'error', 'success');
      if (type) statusEl.classList.add(type);
      statusText.textContent = msg;
    };
    const hideStatus = () => statusEl?.classList.add('hidden');

    // ── Waveform drawing ──
    const drawWaveform = (audioUrl) => {
      if (!waveCanvas) return;
      const ctx = waveCanvas.getContext('2d');
      const w = waveCanvas.parentElement?.offsetWidth || 400;
      waveCanvas.width = w;
      const h = waveCanvas.height;
      ctx.clearRect(0, 0, w, h);

      // Decode and draw
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      fetch(audioUrl)
        .then(r => r.arrayBuffer())
        .then(buf => audioCtx.decodeAudioData(buf))
        .then(buffer => {
          const data = buffer.getChannelData(0);
          const step = Math.ceil(data.length / w);
          ctx.fillStyle = '#0d0d14';
          ctx.fillRect(0, 0, w, h);

          const gradient = ctx.createLinearGradient(0, 0, w, 0);
          gradient.addColorStop(0, '#a1a1aa');
          gradient.addColorStop(0.5, '#6366f1');
          gradient.addColorStop(1, '#52525b');
          ctx.strokeStyle = gradient;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (let i = 0; i < w; i++) {
            let min = 1, max = -1;
            for (let j = 0; j < step; j++) {
              const val = data[i * step + j] || 0;
              if (val < min) min = val;
              if (val > max) max = val;
            }
            const yMin = ((1 + min) / 2) * h;
            const yMax = ((1 + max) / 2) * h;
            ctx.moveTo(i, yMin);
            ctx.lineTo(i, yMax);
          }
          ctx.stroke();
          audioCtx.close();
        })
        .catch(() => {
          // Fallback: draw placeholder bars
          ctx.fillStyle = '#1a1a2e';
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#a1a1aa';
          for (let i = 0; i < w; i += 3) {
            const barH = Math.random() * h * 0.6 + h * 0.1;
            ctx.fillRect(i, (h - barH) / 2, 2, barH);
          }
        });
    };

    // ── Generate ──
    genBtn?.addEventListener('click', async () => {
      const prompt = promptArea?.value.trim();
      if (!prompt) {
        showStatus('Please enter a prompt describing the music you want.', 'error');
        return;
      }
      if (!this.musicAI.hasApiKey()) {
        showStatus('Please set your Hugging Face API key in Audio Setup, or select BeYou Built-in.', 'error');
        keyPanel?.classList.remove('hidden');
        return;
      }

      // UI: generating state
      genBtn.classList.add('generating');
      cancelBtn?.classList.remove('hidden');
      resultCard?.classList.add('hidden');
      loadingEl?.classList.remove('hidden');
      hideStatus();

      try {
        currentResult = await this.musicAI.generate(prompt, {
          onStatus: (status) => {
            if (loadingTxt) {
              const msgs = {
                generating:   'Generating music...',
                synthesizing: 'Synthesizing multi-track audio...',
                loading:      'Model is warming up... please wait',
                extending:    'Extending continuation audio...',
                fallback:     'Connecting to Built-in Engine...',
                done:         'Done!',
                error:        'Generation failed',
                cancelled:    'Cancelled',
              };
              loadingTxt.textContent = msgs[status] || 'Processing...';
            }
          },
        });

        // Show result
        loadingEl?.classList.add('hidden');
        resultCard?.classList.remove('hidden');
        if (resultPromptEl) resultPromptEl.textContent = `"${prompt}"`;
        if (resultTimeEl) resultTimeEl.textContent = new Date().toLocaleTimeString();
        drawWaveform(currentResult.url);
        this._renderAIHistory();

        if (currentResult.fallbackUsed) {
          showStatus(`Music generated with BeYou Built-in Engine (${currentResult.fallbackReason || 'Server fallback'})`, 'success');
          showToast('Generated using BeYou Studio Built-in Engine!', 3000);
        } else {
          showStatus(`Music generated successfully! (${currentResult.engine || 'BeYou AI'})`, 'success');
        }

      } catch (err) {
        loadingEl?.classList.add('hidden');
        showStatus(`Error: ${err.message}`, 'error');
        showToast(`AI Music Error: ${err.message}`, 3500);
      } finally {
        genBtn.classList.remove('generating');
        cancelBtn?.classList.add('hidden');
      }
    });

    // ── Cancel ──
    cancelBtn?.addEventListener('click', () => {
      this.musicAI.cancel();
      loadingEl?.classList.add('hidden');
      genBtn?.classList.remove('generating');
      cancelBtn?.classList.add('hidden');
      showStatus('Generation cancelled.', 'error');
    });

    // ── Playback ──
    const stopPlayback = () => {
      if (playingAudio) {
        playingAudio.pause();
        playingAudio.currentTime = 0;
        playingAudio = null;
      }
      if (progressRaf) cancelAnimationFrame(progressRaf);
      if (progressEl) progressEl.style.width = '0%';
      playBtn?.classList.remove('playing');
    };

    playBtn?.addEventListener('click', () => {
      if (!currentResult) return;
      stopPlayback();
      playingAudio = new Audio(currentResult.url);
      playBtn.classList.add('playing');

      playingAudio.play().catch(() => {});
      playingAudio.addEventListener('ended', stopPlayback);

      // Progress tracking
      const updateProgress = () => {
        if (!playingAudio) return;
        const pct = playingAudio.duration
          ? (playingAudio.currentTime / playingAudio.duration) * 100 : 0;
        if (progressEl) progressEl.style.width = `${pct}%`;
        if (playingAudio && !playingAudio.paused) {
          progressRaf = requestAnimationFrame(updateProgress);
        }
      };
      progressRaf = requestAnimationFrame(updateProgress);
    });

    stopBtn?.addEventListener('click', stopPlayback);

    // ── Download ──
    dlBtn?.addEventListener('click', () => {
      if (!currentResult) return;
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      this.musicAI.download(currentResult.url, `ai-music-${timestamp}.wav`);
      showToast('Download started!');
    });

    // ── Import to Playlist ──
    importBtn?.addEventListener('click', async () => {
      if (!currentResult) return;
      try {
        let blob = currentResult.blob;
        if (!blob && currentResult.url) {
          const resp = await fetch(currentResult.url);
          blob = await resp.blob();
        }
        if (blob) {
          const timestamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');
          const file = blob instanceof File
            ? blob
            : new File([blob], `AI_Music_${timestamp}.wav`, { type: 'audio/wav' });
          await this._importFileToApp(file);
          showToast(' AI track imported into DAW & Playlist!', 2500);
        }
      } catch (err) {
        console.error('Failed to import AI track:', err);
        showToast(`Import failed: ${err.message}`, 3000);
      }
    });

    // ── Extend Track Pattern ──
    const handleExtend = async (entryId) => {
      if (!this.musicAI) return;
      const targetId = entryId || (currentResult && currentResult.entry && currentResult.entry.id);
      if (!targetId) {
        showToast('Please generate or select a track to extend first.', 2500);
        return;
      }
      if (!this.musicAI.hasApiKey()) {
        showStatus('Please set your Hugging Face API key in Audio Setup, or switch to BeYou Built-in.', 'error');
        keyPanel?.classList.remove('hidden');
        return;
      }

      stopPlayback();
      genBtn?.classList.add('generating');
      extendBtn?.classList.add('extending');
      cancelBtn?.classList.remove('hidden');
      loadingEl?.classList.remove('hidden');
      if (loadingTxt) loadingTxt.textContent = 'Extending track pattern & concatenating audio...';
      hideStatus();

      try {
        const extResult = await this.musicAI.extendPattern(targetId, {
          onStatus: (status) => {
            if (loadingTxt) {
              const msgs = {
                extending: 'Generating extension audio...',
                loading: 'Model is loading, please wait...',
                done: 'Concatenating and finalizing...',
              };
              loadingTxt.textContent = msgs[status] || 'Processing extension...';
            }
          }
        });

        currentResult = extResult;
        if (resultPromptEl) resultPromptEl.textContent = extResult.entry.prompt;
        if (resultTimeEl) {
          resultTimeEl.textContent = new Date(extResult.entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }
        drawWaveform(extResult.url);
        resultCard?.classList.remove('hidden');
        this._renderAIHistory();
        showToast(' Pattern extended with seamless continuation!', 3500);
      } catch (err) {
        console.error('Failed to extend pattern:', err);
        showStatus(err.message || 'Failed to extend track', 'error');
        showToast(`Extension error: ${err.message}`, 3500);
      } finally {
        genBtn?.classList.remove('generating');
        extendBtn?.classList.remove('extending');
        cancelBtn?.classList.add('hidden');
        loadingEl?.classList.add('hidden');
      }
    };

    extendBtn?.addEventListener('click', () => handleExtend());

    // ── History ──
    this._renderAIHistory = () => {
      if (!historyList || !this.musicAI) return;
      const items = this.musicAI.history.items;
      if (items.length === 0) {
        historyList.innerHTML = '<div class="ai-history-empty">No generations yet — try a preset above!</div>';
        return;
      }
      historyList.innerHTML = '';
      items.forEach(item => {
        const url = this.musicAI.history.getUrl(item.id);
        const el = document.createElement('div');
        el.className = 'ai-history-item';
        const time = new Date(item.timestamp);
        const timeStr = time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        el.innerHTML = `
          <div class="ai-history-item-prompt" title="${item.prompt}">${item.prompt}</div>
          <div class="ai-history-item-time">${timeStr}</div>
          ${url ? '<button class="ai-history-item-play" data-play title="Play">Play</button>' : ''}
          <button class="ai-history-item-extend" data-extend title="Extend this pattern">Extend</button>
          <button class="ai-history-item-delete" data-delete title="Remove">&times;</button>
        `;
        // Play from history
        el.querySelector('[data-play]')?.addEventListener('click', (e) => {
          e.stopPropagation();
          if (url) {
            stopPlayback();
            playingAudio = new Audio(url);
            playingAudio.play().catch(() => {});
            playingAudio.addEventListener('ended', () => { playingAudio = null; });
          }
        });
        // Extend from history
        el.querySelector('[data-extend]')?.addEventListener('click', (e) => {
          e.stopPropagation();
          handleExtend(item.id);
        });
        // Delete from history
        el.querySelector('[data-delete]')?.addEventListener('click', (e) => {
          e.stopPropagation();
          this.musicAI.history.remove(item.id);
          this._renderAIHistory();
        });
        // Click to load prompt
        el.addEventListener('click', () => {
          if (promptArea) {
            promptArea.value = item.prompt;
            promptArea.dispatchEvent(new Event('input'));
          }
        });
        historyList.appendChild(el);
      });
    };
    this._renderAIHistory();

    historyClear?.addEventListener('click', () => {
      this.musicAI.history.clear();
      this._renderAIHistory();
      showToast('History cleared');
    });
  }

  // ── AI Producer (LLM Chat) ───────────────────────────────────────────────
  _initAIProducer() {
    if (typeof AIProducer === 'undefined') return;
    this.aiProducer = new AIProducer();

    // Refs
    const keyToggle   = document.getElementById('ai-producer-key-toggle');
    const keyPanel    = document.getElementById('ai-producer-key-panel');
    const keyInput    = document.getElementById('ai-producer-key-input');
    const keySave     = document.getElementById('ai-producer-key-save');
    const keyStatus   = document.getElementById('ai-producer-key-status');
    const undoBtn     = document.getElementById('ai-producer-undo');
    const clearBtn    = document.getElementById('ai-producer-clear-chat');
    const actionsEl   = document.getElementById('ai-producer-actions');
    const genresEl    = document.getElementById('ai-producer-genres');
    const moodsEl     = document.getElementById('ai-producer-moods');
    const statusEl    = document.getElementById('ai-producer-status');
    const statusText  = statusEl?.querySelector('.aip-status-text');
    const messagesEl  = document.getElementById('ai-producer-messages');
    const typingEl    = document.getElementById('ai-producer-typing');
    const inputEl     = document.getElementById('ai-producer-input');
    const sendBtn     = document.getElementById('ai-producer-send');

    // ── Multi-Provider Settings ──
    const providerBadge    = document.getElementById('ai-producer-provider-badge');
    const feedbackBanner   = document.getElementById('ai-producer-status-feedback');
    const providerTabs     = keyPanel?.querySelectorAll('.aip-provider-tab') || [];
    const providerContents = keyPanel?.querySelectorAll('.aip-provider-pane') || [];

    // Ollama controls
    const ollamaUrlInput   = document.getElementById('ai-ollama-url');
    const ollamaModelInput = document.getElementById('ai-ollama-model');
    const ollamaModelSelect= document.getElementById('ai-ollama-model-select');
    const ollamaScanBtn    = document.getElementById('ai-ollama-scan-btn');
    const ollamaTestBtn    = document.getElementById('ai-ollama-test-btn');
    const ollamaSaveBtn    = document.getElementById('ai-ollama-save-btn');
    const ollamaChips      = keyPanel?.querySelectorAll('#ai-tab-ollama .aip-model-chip') || [];

    // Local OpenAI controls
    const localOAUrlInput   = document.getElementById('ai-local-openai-url');
    const localOAModelInput = document.getElementById('ai-local-openai-model');
    const localOATestBtn    = document.getElementById('ai-local-openai-test-btn');
    const localOASaveBtn    = document.getElementById('ai-local-openai-save-btn');

    // Gemini controls
    const geminiTestBtn    = document.getElementById('ai-gemini-test-btn');

    const showFeedback = (msg, type = 'info') => {
      if (!feedbackBanner) return;
      feedbackBanner.textContent = msg;
      feedbackBanner.className = `aip-feedback ${type}`;
      feedbackBanner.classList.remove('hidden');
    };

    const updateKeyUI = () => {
      const provider = this.aiProducer.getProvider();
      const has = this.aiProducer.hasActiveConnection();

      if (providerBadge) {
        if (provider === 'beyou') providerBadge.textContent = 'BeYou AI';
        else if (provider === 'ollama') providerBadge.textContent = 'Ollama';
        else if (provider === 'local-openai') providerBadge.textContent = 'Local LM';
        else providerBadge.textContent = 'Gemini';
      }

      if (keyStatus) {
        keyStatus.textContent = this.aiProducer.getActiveDisplayName();
      }

      if (keyToggle) {
        keyToggle.classList.toggle('has-key', has);
      }
      if (sendBtn) {
        sendBtn.disabled = false;  // BeYou AI is always available
      }

      // Sync active tab
      providerTabs.forEach(tab => {
        tab.classList.toggle('active', tab.dataset.provider === provider);
      });
      providerContents.forEach(content => {
        content.classList.toggle('active', content.id === `ai-tab-${provider}`);
      });

      // Populate current values
      if (ollamaUrlInput) ollamaUrlInput.value = this.aiProducer.ollama.base;
      if (ollamaModelInput) ollamaModelInput.value = this.aiProducer.ollama.model;
      if (localOAUrlInput) localOAUrlInput.value = this.aiProducer.localOpenAI.base;
      if (localOAModelInput) localOAModelInput.value = this.aiProducer.localOpenAI.model;
      if (keyInput) keyInput.value = this.aiProducer.getApiKey();

      // Highlight active model chip
      ollamaChips.forEach(chip => {
        chip.classList.toggle('active', chip.dataset.model === this.aiProducer.ollama.model);
      });
    };

    updateKeyUI();

    // Tab switcher
    providerTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        const p = tab.dataset.provider;
        this.aiProducer.setProvider(p);
        updateKeyUI();
        if (feedbackBanner) feedbackBanner.classList.add('hidden');
      });
    });

    // Model quick chips
    ollamaChips.forEach(chip => {
      chip.addEventListener('click', () => {
        const m = chip.dataset.model;
        if (ollamaModelInput) ollamaModelInput.value = m;
        this.aiProducer.ollama.setConfig(undefined, m);
        updateKeyUI();
      });
    });

    // Ollama scan models
    ollamaScanBtn?.addEventListener('click', async () => {
      showFeedback('Scanning local Ollama models...', 'loading');
      try {
        const url = ollamaUrlInput?.value.trim() || 'http://localhost:11434';
        this.aiProducer.ollama.setConfig(url, undefined);
        const models = await this.aiProducer.ollama.fetchModels();
        if (models.length === 0) {
          showFeedback('Ollama connected, but no models found. Run "ollama pull chatmusician" in your terminal.', 'info');
        } else {
          if (ollamaModelSelect) {
            ollamaModelSelect.innerHTML = '<option value="">Select installed model...</option>' +
              models.map(m => `<option value="${escapeHTML(m)}">${escapeHTML(m)}</option>`).join('');
            ollamaModelSelect.classList.remove('hidden');
          }
          showFeedback(` Found ${models.length} installed model(s): ${models.slice(0, 4).join(', ')}${models.length > 4 ? '...' : ''}`, 'success');
        }
      } catch (err) {
        showFeedback(` ${err.message}`, 'error');
      }
    });

    // Ollama select model
    ollamaModelSelect?.addEventListener('change', () => {
      const val = ollamaModelSelect.value;
      if (val && ollamaModelInput) {
        ollamaModelInput.value = val;
        this.aiProducer.ollama.setConfig(undefined, val);
        updateKeyUI();
      }
    });

    // Ollama test ping
    ollamaTestBtn?.addEventListener('click', async () => {
      showFeedback('Pinging Ollama server...', 'loading');
      const url = ollamaUrlInput?.value.trim() || 'http://localhost:11434';
      const model = ollamaModelInput?.value.trim() || 'chatmusician';
      this.aiProducer.ollama.setConfig(url, model);
      const res = await this.aiProducer.ollama.testConnection();
      showFeedback(res.message, res.ok ? 'success' : 'error');
    });

    // Ollama save
    ollamaSaveBtn?.addEventListener('click', async () => {
      const url = ollamaUrlInput?.value.trim() || 'http://localhost:11434';
      const model = ollamaModelInput?.value.trim() || 'chatmusician';
      this.aiProducer.ollama.setConfig(url, model);
      this.aiProducer.setProvider('ollama');
      updateKeyUI();
      showToast(` Ollama active: ${model}`);
      keyPanel?.classList.add('hidden');
    });

    // Local OpenAI test ping
    localOATestBtn?.addEventListener('click', async () => {
      showFeedback('Pinging Local OpenAI server...', 'loading');
      const url = localOAUrlInput?.value.trim() || 'http://localhost:1234/v1';
      const model = localOAModelInput?.value.trim() || 'local-model';
      this.aiProducer.localOpenAI.setConfig(url, model);
      const res = await this.aiProducer.localOpenAI.testConnection();
      showFeedback(res.message, res.ok ? 'success' : 'error');
    });

    // Local OpenAI save
    localOASaveBtn?.addEventListener('click', () => {
      const url = localOAUrlInput?.value.trim() || 'http://localhost:1234/v1';
      const model = localOAModelInput?.value.trim() || 'local-model';
      this.aiProducer.localOpenAI.setConfig(url, model);
      this.aiProducer.setProvider('local-openai');
      updateKeyUI();
      showToast(` Local LLM active: ${model}`);
      keyPanel?.classList.add('hidden');
    });

    // Gemini test ping
    geminiTestBtn?.addEventListener('click', async () => {
      const key = keyInput?.value.trim();
      if (!key) {
        showFeedback('Please enter a Gemini API key first.', 'error');
        return;
      }
      showFeedback('Testing Gemini API key...', 'loading');
      this.aiProducer.setApiKey(key);
      const res = await this.aiProducer.gemini.testConnection();
      showFeedback(res.message, res.ok ? 'success' : 'error');
    });

    // Gemini save
    keySave?.addEventListener('click', () => {
      const key = keyInput?.value.trim();
      if (key) {
        this.aiProducer.setApiKey(key);
        this.aiProducer.setProvider('gemini');
        updateKeyUI();
        keyPanel?.classList.add('hidden');
        showToast('Gemini API key saved!');
      }
    });

    keyToggle?.addEventListener('click', () => {
      keyPanel?.classList.toggle('hidden');
      keyToggle.classList.toggle('active', !keyPanel?.classList.contains('hidden'));
    });

    // ── Undo ──
    const updateUndoBtn = () => {
      if (undoBtn) undoBtn.disabled = !this.aiProducer.canUndo();
    };
    undoBtn?.addEventListener('click', () => {
      const ok = this.aiProducer.undo(this.sequencer, this.audioEngine);
      if (ok) {
        this._refreshChannelRack();
        if (this.mixer) this.mixer.render();
        document.getElementById('bpm-display').value = this.sequencer.bpm;
        showToast('↩ Reverted to previous state');
        addAIMsg('ai', 'Reverted. Pattern is back to where it was.', {});
      }
      updateUndoBtn();
    });

    // ── Render welcome screen ──
    const renderWelcome = () => {
      if (!messagesEl) return;
      const starters = (typeof PROMPT_STARTERS !== 'undefined') ? PROMPT_STARTERS : [];
      messagesEl.innerHTML = `
        <div class="aip-welcome">
          <div class="aip-welcome-avatar"></div>
          <div class="aip-welcome-name">Max the Producer</div>
          <div class="aip-welcome-tagline">Tell me what kind of beat you're after — genre, mood, BPM — and I'll build it. Or tap one of these:</div>
          <div class="aip-starters">${starters.map(s =>
            `<button class="aip-starter-btn" data-prompt="${s.text}">
              <span class="aip-starter-emoji">${s.emoji}</span>
              <span class="aip-starter-text">${s.text}</span>
            </button>`
          ).join('')}</div>
        </div>`;
      // Wire starters
      messagesEl.querySelectorAll('.aip-starter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          if (inputEl) { inputEl.value = btn.dataset.prompt; sendMessage(); }
        });
      });
    };

    // ── Clear chat ──
    clearBtn?.addEventListener('click', () => {
      this.aiProducer.clearConversation();
      renderWelcome();
      updateUndoBtn();
      showToast('Cleared — fresh start with Max');
    });

    // Show welcome on load
    renderWelcome();

    // ── Populate Quick Actions ──
    if (actionsEl && typeof AI_PRODUCER_ACTIONS !== 'undefined') {
      AI_PRODUCER_ACTIONS.forEach(action => {
        const btn = document.createElement('button');
        btn.className = 'aip-quick-btn';
        btn.dataset.action = action.id;
        btn.innerHTML = `<span>${action.icon}</span><span>${action.label}</span>`;
        btn.title = action.desc;
        btn.addEventListener('click', () => executeQuickAction(action.id, btn));
        actionsEl.appendChild(btn);
      });
    }

    // ── Populate Genre pills ──
    if (genresEl && typeof AI_PRODUCER_GENRES !== 'undefined') {
      AI_PRODUCER_GENRES.forEach(genre => {
        const pill = document.createElement('button');
        pill.className = 'aip-pill';
        pill.textContent = genre;
        pill.addEventListener('click', () => {
          pill.classList.toggle('selected');
          const idx = this.aiProducer.selectedGenres.indexOf(genre);
          if (idx >= 0) this.aiProducer.selectedGenres.splice(idx, 1);
          else this.aiProducer.selectedGenres.push(genre);
        });
        genresEl.appendChild(pill);
      });
    }

    // ── Populate Mood pills ──
    if (moodsEl && typeof AI_PRODUCER_MOODS !== 'undefined') {
      AI_PRODUCER_MOODS.forEach(mood => {
        const pill = document.createElement('button');
        pill.className = 'aip-pill mood';
        pill.textContent = mood;
        pill.addEventListener('click', () => {
          pill.classList.toggle('selected');
          const idx = this.aiProducer.selectedMoods.indexOf(mood);
          if (idx >= 0) this.aiProducer.selectedMoods.splice(idx, 1);
          else this.aiProducer.selectedMoods.push(mood);
        });
        moodsEl.appendChild(pill);
      });
    }

    // ── Chat message rendering ──
    const addAIMsg = (role, text, result) => {
      // Remove welcome screen when first real message comes in
      const welcome = messagesEl?.querySelector('.aip-welcome');
      if (welcome) welcome.remove();

      const el = document.createElement('div');
      el.className = `aip-msg ${role}`;

      if (role === 'user') {
        el.innerHTML = `
          <div class="aip-msg-avatar-img"></div>
          <div class="aip-msg-bubble">${escapeHTML(text)}</div>`;
      } else {
        // Build badges
        let badges = '';
        if (result?.hasBeat) badges += '<span class="aip-badge beat"> Beat</span>';
        if (result?.hasMix)  badges += '<span class="aip-badge mix"> Mix</span>';
        if (result?.bpm)     badges += `<span class="aip-badge bpm"> ${result.bpm}</span>`;

        let sugsHTML = '';
        if (result?.suggestions?.length > 0) {
          sugsHTML = '<div class="aip-suggestions">' +
            result.suggestions.map(s => `<button class="aip-sug-chip">${escapeHTML(s)}</button>`).join('') +
            '</div>';
        }

        el.innerHTML = `
          <div class="aip-msg-avatar-img"></div>
          <div class="aip-msg-bubble">
            ${escapeHTML(text)}
            ${badges ? '<div class="aip-msg-badges">' + badges + '</div>' : ''}
            ${sugsHTML}
          </div>`;

        // Wire suggestion chips → send as new message
        el.querySelectorAll('.aip-sug-chip').forEach(chip => {
          chip.addEventListener('click', () => {
            if (inputEl) { inputEl.value = chip.textContent; sendMessage(); }
          });
        });
      }

      messagesEl?.appendChild(el);
      if (messagesEl) messagesEl.scrollTop = messagesEl.scrollHeight;
    };

    // ── Escape HTML ──
    const escapeHTML = (str) => {
      const div = document.createElement('div');
      div.textContent = str;
      return div.innerHTML;
    };

    // ── Send message ──
    const sendMessage = async () => {
      const text = inputEl?.value.trim();
      if (!text || this.aiProducer.isProcessing) return;

      // Show user message
      addAIMsg('user', text, {});
      if (inputEl) inputEl.value = '';

      // Show typing
      typingEl?.classList.remove('hidden');
      if (messagesEl) messagesEl.scrollTop = messagesEl.scrollHeight;

      try {
        if (!this.audioEngine.initialized) this.audioEngine.init();
        const result = await this.aiProducer.produce(text, this.sequencer, this.audioEngine, {
          onStatus: (status) => {
            const msgs = {
              thinking:   ' AI is thinking...',
              composing:  ' BeYou AI is composing...',
              generating: ' Generating your beat...',
              done:       ' Done!',
              error:      ' Error',
              cancelled:  'Cancelled',
            };
            // No label needed — just dots in bubble
          },
        });

        typingEl?.classList.add('hidden');
        addAIMsg('ai', result.message, result);

        // Refresh DAW UI
        if (result.hasBeat) {
          this._refreshChannelRack();
          document.getElementById('bpm-display').value = this.sequencer.bpm;
        }
        if (result.hasMix && this.mixer) {
          this.mixer.render();
        }
        updateUndoBtn();

      } catch (err) {
        typingEl?.classList.add('hidden');
        addAIMsg('ai', `Error: ${err.message}`, {});
      }
    };

    // ── Quick action executor ──
    const executeQuickAction = async (actionId, card) => {
      if (this.aiProducer.isProcessing) return;

      if (!this.audioEngine.initialized) this.audioEngine.init();

      card?.classList.add('processing');
      card?.setAttribute('disabled', '');
      typingEl?.classList.remove('hidden');

      // Show action as user message
      const actionLabel = AI_PRODUCER_ACTIONS.find(a => a.id === actionId)?.label || actionId;
      addAIMsg('user', ` ${actionLabel}`, {});

      try {
        let result;
        switch (actionId) {
          case 'full':      result = await this.aiProducer.fullProduction(this.sequencer, this.audioEngine, { onStatus: () => {} }); break;
          case 'beat':      result = await this.aiProducer.generateBeat(this.sequencer, this.audioEngine, { onStatus: () => {} }); break;
          case 'mix':       result = await this.aiProducer.mixAndMaster(this.sequencer, this.audioEngine, { onStatus: () => {} }); break;
          case 'variation': result = await this.aiProducer.addVariation(this.sequencer, this.audioEngine, { onStatus: () => {} }); break;
          case 'analyze':   result = this.aiProducer.analyzeSession(this.sequencer); break;
          case 'random':    result = await this.aiProducer.surpriseMe(this.sequencer, this.audioEngine, { onStatus: () => {} }); break;
          default:          result = await this.aiProducer.produce(actionId, this.sequencer, this.audioEngine, { onStatus: () => {} });
        }

        typingEl?.classList.add('hidden');
        addAIMsg('ai', result.message, result);

        if (result.hasBeat) {
          this._refreshChannelRack();
          this.pianoRoll?.render?.();
          document.getElementById('bpm-display').value = this.sequencer.bpm;
        }
        if (result.hasMix && this.mixer) {
          this.mixer.syncChannels?.();
          this.mixer.render();
        }
        updateUndoBtn();

      } catch (err) {
        typingEl?.classList.add('hidden');
        addAIMsg('ai', `Error: ${err.message}`, {});
      } finally {
        card?.classList.remove('processing');
        card?.removeAttribute('disabled');
      }
    };

    // ── Input bindings ──
    sendBtn?.addEventListener('click', sendMessage);
    inputEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    // Auto-resize textarea
    inputEl?.addEventListener('input', () => {
      inputEl.style.height = 'auto';
      inputEl.style.height = Math.min(inputEl.scrollHeight, 100) + 'px';
    });
  }

  // ── Vocal & Voice Recording Engine ────────────────────────────────
  async _ensureRecordingEngines() {
    if (this.recorder) return this.recorder;
    if (!this.audioEngine.initialized) this.audioEngine.init();
    if (!this.autoTune) {
      this.autoTune = new AutoTuneEngine(this.audioEngine.ctx);
    }
    this.recorder = new RecorderEngine(this.audioEngine, this.autoTune);

    this.recorder.onStateChange = state => this._updateRecState(state);
    this.recorder.onClipAdded = clip => {
      this._renderClipList();
      this._addVocalClipToProject(clip);
    };
    this.recorder.onPitchUpdate = () => this._updatePitchUI();
    return this.recorder;
  }

  async _toggleVoiceRecording() {
    await this._ensureRecordingEngines();
    if (!this.recorder.isRecording) {
      await this._startVoiceRecording();
    } else {
      this._stopVoiceRecording();
    }
  }

  async _startVoiceRecording() {
    await this._ensureRecordingEngines();
    if (!this.recorder.isArmed) {
      showToast('Requesting microphone access...');
      const ok = await this.recorder.requestMic();
      if (!ok) {
        showToast('Microphone permission denied');
        return;
      }
      document.getElementById('btn-arm')?.classList.add('armed');
      document.getElementById('btn-rec')?.removeAttribute('disabled');
      this._startMicLevelMeter();
    }

    if (this.recorder.isRecording) return;
    await this.recorder.startRecording();

    this.isRecording = true;
    document.getElementById('btn-record')?.classList.add('active');
    document.getElementById('btn-rec')?.classList.add('recording');
    document.getElementById('btn-rec-stop')?.classList.add('visible');
    document.querySelector('.right-tab.record-tab')?.classList.add('is-recording');

    // Show floating top HUD
    const hud = document.getElementById('top-rec-hud');
    const hudTimer = document.getElementById('rec-hud-timer');
    const recTimeTab = document.getElementById('rec-time-display');
    hud?.classList.remove('hidden');

    const startMs = Date.now();
    clearInterval(this._recTimerInterval);
    this._recTimerInterval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startMs) / 1000);
      const m = Math.floor(elapsed / 60);
      const s = elapsed % 60;
      const str = `${m}:${String(s).padStart(2, '0')}`;
      if (hudTimer) hudTimer.textContent = str;
      if (recTimeTab) { recTimeTab.textContent = str; recTimeTab.classList.add('recording'); }
    }, 250);

    showToast('Recording voice... Click Record or Stop when done!');
  }

  _stopVoiceRecording() {
    if (!this.recorder || !this.recorder.isRecording) return;
    this.recorder.stopRecording();
    this.isRecording = false;

    document.getElementById('btn-record')?.classList.remove('active');
    document.getElementById('btn-rec')?.classList.remove('recording');
    document.getElementById('btn-rec-stop')?.classList.remove('visible');
    document.querySelector('.right-tab.record-tab')?.classList.remove('is-recording');
    document.getElementById('top-rec-hud')?.classList.add('hidden');

    clearInterval(this._recTimerInterval);
    const el = document.getElementById('rec-time-display');
    if (el) { el.textContent = '0:00'; el.classList.remove('recording'); }
  }

  _addVocalClipToProject(clip) {
    if (!clip) return;
    const buf = clip.processedBuffer || clip.rawBuffer;
    if (!buf) return;

    // Check if channel already exists
    const existing = this.sequencer.channels.find(ch => ch.clipId === clip.id);
    if (existing) {
      existing.audioBuffer = buf;
      this._buildChannelRack();
      return;
    }

    const steps = Array(16).fill(false);
    steps[0] = true; // Play on step 1

    const newChannel = {
      name: ` ${clip.name}`,
      color: '#ffffff',
      type: 'audio',
      audioBuffer: buf,
      clipId: clip.id,
      duration: clip.duration,
      steps: steps,
      velocity: Array(16).fill(0.95),
      volume: 1,
      pan: 0,
      muted: false,
      solo: false,
      isPaused: false,
      notes: []
    };

    this.sequencer.channels.push(newChannel);
    this._buildChannelRack();

    if (this.mixer)    this.mixer.syncChannels();
    if (this.playlist) {
      this.playlist.syncWithChannels();
    }

    showToast(` Recorded voice ("${clip.name}") added to Channel Rack & Playlist!`, 4000);
  }

  // ── Project Name Binding ──────────────────────────────────────────
  _bindProjectTitle() {
    const titlebarInput = document.getElementById('project-title-input');
    const tbInput = document.getElementById('tb-project-title-input');
    const saveTitleInput = document.getElementById('save-project-title');

    const updateTitle = (val) => {
      const cleanVal = val.trim() || 'Untitled Project';
      this.currentProjectTitle = cleanVal;
      document.title = `${cleanVal} — BeYou Studio`;
      if (titlebarInput && titlebarInput.value !== cleanVal) titlebarInput.value = cleanVal;
      if (tbInput && tbInput.value !== cleanVal) tbInput.value = cleanVal;
      if (saveTitleInput) saveTitleInput.value = cleanVal;
    };

    titlebarInput?.addEventListener('input', (e) => updateTitle(e.target.value));
    tbInput?.addEventListener('input', (e) => updateTitle(e.target.value));

    titlebarInput?.addEventListener('change', (e) => {
      updateTitle(e.target.value);
      showToast(` Project renamed: "${this.currentProjectTitle}"`);
    });
    tbInput?.addEventListener('change', (e) => {
      updateTitle(e.target.value);
      showToast(` Project renamed: "${this.currentProjectTitle}"`);
    });
  }

  // ── Project State Serialization ──────────────────────────────────
  serializeState() {
    if (this.sequencer && !this.sequencer.patterns) this.sequencer.patterns = {};
    if (this.sequencer && typeof this.sequencer._snapshotActivePattern === 'function') {
      this.sequencer.patterns[this.sequencer.patternName] = this.sequencer._snapshotActivePattern();
    }
    return {
      title: this.currentProjectTitle || 'Untitled Project',
      bpm: this.sequencer.bpm,
      patternName: this.sequencer.patternName,
      patterns: this.sequencer.patterns ? JSON.parse(JSON.stringify(this.sequencer.patterns)) : {},
      steps: this.sequencer.steps,
      channels: this.sequencer.channels.map(ch => ({
        name: ch.name,
        color: ch.color,
        type: ch.type,
        instrument: ch.instrument || ch.type,
        steps: [...ch.steps],
        velocity: [...ch.velocity],
        volume: ch.volume,
        pan: ch.pan,
        reverbSend: ch.reverbSend || 0,
        delaySend: ch.delaySend || 0,
        muted: !!ch.muted,
        solo: !!ch.solo,
        isPaused: !!ch.isPaused,
        notes: ch.notes ? JSON.parse(JSON.stringify(ch.notes)) : [],
        filterFreq: ch.filterFreq || 2000,
        filterRes: ch.filterRes || 1
      })),
      playlist: this.playlist ? {
        tracks: this.playlist.tracks.map(t => ({
          name: t.name,
          color: t.color,
          blocks: t.blocks ? JSON.parse(JSON.stringify(t.blocks)) : []
        }))
      } : null,
      savedAt: new Date().toISOString()
    };
  }

  loadState(state) {
    if (!state) return;
    if (typeof state === 'string') {
      try {
        state = JSON.parse(state);
      } catch (e) {
        console.error('Failed to parse project JSON:', e);
        showToast('Invalid project state file');
        return;
      }
    }

    if (state.title) {
      this.currentProjectTitle = state.title;
      document.title = `${state.title} — BeYou Studio`;
      const titleInput = document.getElementById('project-title-input');
      const tbInput = document.getElementById('tb-project-title-input');
      const saveTitleInput = document.getElementById('save-project-title');
      if (titleInput) titleInput.value = state.title;
      if (tbInput) tbInput.value = state.title;
      if (saveTitleInput) saveTitleInput.value = state.title;
    }

    if (state.bpm) {
      this.sequencer.bpm = state.bpm;
      const bpmEl = document.getElementById('bpm-display');
      if (bpmEl) bpmEl.value = state.bpm;
    }

    if (state.steps) {
      this.setPatternLength(state.steps, { repeat: false });
    }

    if (state.patternName) {
      this.sequencer.patternName = state.patternName;
      const sel = document.getElementById('rack-pattern-select');
      if (sel) sel.value = state.patternName;
    }
    if (state.patterns && typeof state.patterns === 'object') {
      this.sequencer.patterns = JSON.parse(JSON.stringify(state.patterns));
    }

    if (state.channels && Array.isArray(state.channels)) {
      this.sequencer.channels = state.channels.map(ch => ({
        name: ch.name,
        color: ch.color,
        type: ch.type || 'drum',
        instrument: ch.instrument || ch.type || 'drum',
        steps: ch.steps || Array(16).fill(false),
        velocity: ch.velocity || Array(16).fill(0.8),
        volume: ch.volume !== undefined ? ch.volume : 1,
        pan: ch.pan !== undefined ? ch.pan : 0,
        reverbSend: ch.reverbSend || 0,
        delaySend: ch.delaySend || 0,
        muted: !!ch.muted,
        solo: !!ch.solo,
        isPaused: !!ch.isPaused,
        notes: ch.notes || [],
        filterFreq: ch.filterFreq || 2000,
        filterRes: ch.filterRes || 1
      }));
      this._buildChannelRack();
      if (this.pianoRoll) {
        this.pianoRoll.render();
      }
    }

    if (state.playlist && state.playlist.tracks && this.playlist) {
      this.playlist.tracks = state.playlist.tracks;
      this.playlist.render();
    }

    if (this.mixer) {
      this.mixer.render();
    }

    showToast(` Loaded project: "${this.currentProjectTitle || 'Project'}"`, 3000);
  }

  // ── Backend API & Admin Integration ──────────────────────────────
  _updateUserUI(user) {
    const nameEl = document.getElementById('user-name-display');
    const roleEl = document.getElementById('user-role-tag');
    const adminBtn = document.getElementById('btn-admin-dash');

    if (user) {
      if (nameEl) nameEl.textContent = user.full_name || user.username;
      if (roleEl) {
        roleEl.textContent = user.role.toUpperCase();
        roleEl.className = `role-badge ${user.role === 'admin' ? 'admin' : 'user'}`;
      }
      if (adminBtn) {
        if (user.role === 'admin') {
          adminBtn.classList.remove('hidden');
        } else {
          adminBtn.classList.add('hidden');
        }
      }
    } else {
      if (nameEl) nameEl.textContent = 'Guest';
      if (roleEl) {
        roleEl.textContent = 'OFFLINE';
        roleEl.className = 'role-badge user';
      }
      if (adminBtn) adminBtn.classList.add('hidden');
    }
  }

  _initBackendIntegration() {
    if (!window.backendAPI) return;

    this.currentProjectId = null;
    this.currentProjectTitle = 'Untitled Project';

    // Auto-login session init
    backendAPI.initSession().then(user => {
      this._updateUserUI(user);
      if (user) {
        showToast(` Welcome back, ${user.full_name}! (Role: ${user.role})`, 3500);
      }
    });

    // Wire Modal Close Handlers
    document.querySelectorAll('.fl-modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.classList.add('hidden');
      });
    });
    document.querySelectorAll('[data-close]').forEach(btn => {
      btn.addEventListener('click', () => {
        const modalId = btn.dataset.close;
        const modal = document.getElementById(modalId);
        if (modal) modal.classList.add('hidden');
      });
    });

    // ── Save Project Modal ──
    const saveBtn = document.getElementById('btn-cloud-save');
    const saveModal = document.getElementById('modal-save-project');
    const saveTitleInput = document.getElementById('save-project-title');
    const saveConfirmBtn = document.getElementById('btn-save-project-confirm');
    const savePreviewBpm = document.getElementById('save-preview-bpm');
    const savePreviewChannels = document.getElementById('save-preview-channels');

    saveBtn?.addEventListener('click', () => {
      if (!backendAPI.currentUser) {
        document.getElementById('modal-auth')?.classList.remove('hidden');
        showToast('Please sign in to save projects to the database.');
        return;
      }
      if (saveTitleInput) saveTitleInput.value = this.currentProjectTitle || 'My Track';
      if (savePreviewBpm) savePreviewBpm.textContent = this.sequencer.bpm;
      if (savePreviewChannels) savePreviewChannels.textContent = this.sequencer.channels.length;
      saveModal?.classList.remove('hidden');
      saveTitleInput?.focus();
    });

    saveConfirmBtn?.addEventListener('click', async () => {
      const title = saveTitleInput?.value.trim() || 'Untitled Project';
      saveConfirmBtn.disabled = true;
      saveConfirmBtn.textContent = 'Saving...';
      try {
        const stateObj = this.serializeState();
        stateObj.title = title;
        const res = await backendAPI.saveProject(title, stateObj, this.sequencer.bpm, this.sequencer.channels.length);
        this.currentProjectId = res.id;
        this.currentProjectTitle = title;
        document.title = `${title} — BeYou Studio`;
        const titleInput = document.getElementById('project-title-input');
        const tbInput = document.getElementById('tb-project-title-input');
        if (titleInput) titleInput.value = title;
        if (tbInput) tbInput.value = title;
        saveModal?.classList.add('hidden');
        showToast(` Saved project "${title}" to database!`, 3000);
      } catch (err) {
        showToast(` Save error: ${err.message}`, 4000);
      } finally {
        saveConfirmBtn.disabled = false;
        saveConfirmBtn.textContent = 'Save to Cloud';
      }
    });

    // ── Open Cloud Projects Modal ──
    const openBtn = document.getElementById('btn-cloud-open');
    const openModal = document.getElementById('modal-cloud-projects');
    const projContainer = document.getElementById('cloud-proj-container');
    const searchInput = document.getElementById('cloud-proj-search');
    const modalNewSaveBtn = document.getElementById('btn-modal-new-save');

    modalNewSaveBtn?.addEventListener('click', () => {
      openModal?.classList.add('hidden');
      saveBtn?.click();
    });

    const loadProjectsList = async () => {
      if (!projContainer) return;
      projContainer.innerHTML = '<div style="text-align:center;padding:30px;color:var(--text-muted);font-size:12px;">Loading projects...</div>';
      try {
        const projects = await backendAPI.listProjects();
        if (!projects || projects.length === 0) {
          projContainer.innerHTML = `
            <div style="text-align:center;padding:36px;color:var(--text-muted);font-size:12px;">
              No saved projects yet in database.<br>
              <button onclick="document.getElementById('btn-cloud-save').click(); document.getElementById('modal-cloud-projects').classList.add('hidden');" class="fl-btn-primary" style="margin-top:10px;font-size:11px;"> Save Current DAW State</button>
            </div>`;
          return;
        }

        const renderItems = (items) => {
          projContainer.innerHTML = items.map(p => `
            <div class="cloud-proj-card" data-proj-id="${p.id}">
              <div class="cloud-proj-info">
                <div class="cloud-proj-title">${p.title}</div>
                <div class="cloud-proj-meta">
                  <span>BPM: ${p.bpm}</span>
                  <span>Channels: ${p.channel_count}</span>
                  <span>Updated: ${new Date(p.updated_at).toLocaleDateString()}</span>
                </div>
              </div>
              <div style="display:flex;gap:6px;">
                <button class="fl-btn-primary btn-load-proj" data-proj-id="${p.id}" style="padding:4px 12px;font-size:11px;">Load</button>
                <button class="admin-act-btn danger btn-delete-proj" data-proj-id="${p.id}">Delete</button>
              </div>
            </div>
          `).join('');

          projContainer.querySelectorAll('.btn-load-proj').forEach(b => {
            b.addEventListener('click', async () => {
              const pid = b.dataset.projId;
              try {
                const data = await backendAPI.getProject(pid);
                this.loadState(data.state_json);
                this.currentProjectId = data.id;
                this.currentProjectTitle = data.title;
                openModal?.classList.add('hidden');
              } catch (e) {
                showToast(` Failed to load project: ${e.message}`);
              }
            });
          });

          projContainer.querySelectorAll('.btn-delete-proj').forEach(b => {
            b.addEventListener('click', async (e) => {
              e.stopPropagation();
              const pid = b.dataset.projId;
              if (confirm('Delete this project from database?')) {
                try {
                  await backendAPI.deleteProject(pid);
                  showToast('Project deleted');
                  loadProjectsList();
                } catch (e) {
                  showToast(` Delete failed: ${e.message}`);
                }
              }
            });
          });
        };

        renderItems(projects);

        searchInput?.addEventListener('input', () => {
          const q = searchInput.value.toLowerCase();
          const filtered = projects.filter(p => p.title.toLowerCase().includes(q));
          renderItems(filtered);
        });

      } catch (err) {
        projContainer.innerHTML = `<div style="text-align:center;padding:20px;color:#ffffff;font-size:12px;">Failed to load: ${err.message}</div>`;
      }
    };

    openBtn?.addEventListener('click', () => {
      if (!backendAPI.currentUser) {
        document.getElementById('modal-auth')?.classList.remove('hidden');
        showToast('Please sign in to access your saved projects.');
        return;
      }
      openModal?.classList.remove('hidden');
      loadProjectsList();
    });

    // ── Super Admin Dashboard ──
    const adminBtn = document.getElementById('btn-admin-dash');
    const adminModal = document.getElementById('modal-admin-dashboard');

    const loadAdminData = async () => {
      try {
        const stats = await backendAPI.getAdminStats();
        document.getElementById('adm-stat-users').textContent = stats.total_users;
        document.getElementById('adm-stat-projects').textContent = stats.total_projects;
        document.getElementById('adm-stat-sessions').textContent = stats.active_sessions;
        document.getElementById('adm-stat-db').textContent = stats.db_size_formatted;
        document.getElementById('adm-stat-engine').textContent = stats.audio_engine;
        document.getElementById('adm-stat-uptime').textContent = `${Math.floor(stats.uptime_seconds / 60)}m ${stats.uptime_seconds % 60}s`;

        // Load users table
        const users = await backendAPI.getAdminUsers();
        const usersTbody = document.getElementById('admin-users-tbody');
        if (usersTbody) {
          usersTbody.innerHTML = users.map(u => `
            <tr>
              <td>${u.id}</td>
              <td style="font-weight:600;color:#fff;">${u.username}</td>
              <td>${u.full_name || '—'}</td>
              <td><span class="role-badge ${u.role}">${u.role.toUpperCase()}</span></td>
              <td>${u.project_count || 0}</td>
              <td>${u.last_login ? new Date(u.last_login).toLocaleTimeString() : 'Never'}</td>
              <td>
                ${u.username === 'rahul' ? '<span style="font-size:10px;color:var(--accent);font-weight:700;">Super Admin</span>' : `
                  <button class="admin-act-btn btn-toggle-role" data-user-id="${u.id}" data-role="${u.role === 'admin' ? 'user' : 'admin'}">
                    ${u.role === 'admin' ? 'Demote' : 'Make Admin'}
                  </button>
                  <button class="admin-act-btn danger btn-adm-del-user" data-user-id="${u.id}">Delete</button>
                `}
              </td>
            </tr>
          `).join('');

          usersTbody.querySelectorAll('.btn-toggle-role').forEach(btn => {
            btn.addEventListener('click', async () => {
              const uid = btn.dataset.userId;
              const newRole = btn.dataset.role;
              try {
                await backendAPI.updateUserRole(uid, newRole);
                showToast(`Role updated to ${newRole}`);
                loadAdminData();
              } catch (e) {
                showToast(`Error: ${e.message}`);
              }
            });
          });

          usersTbody.querySelectorAll('.btn-adm-del-user').forEach(btn => {
            btn.addEventListener('click', async () => {
              const uid = btn.dataset.userId;
              if (confirm('Permanently delete this user and their projects?')) {
                try {
                  await backendAPI.deleteUser(uid);
                  showToast('User deleted');
                  loadAdminData();
                } catch (e) {
                  showToast(`Error: ${e.message}`);
                }
              }
            });
          });
        }

        // Load all projects table
        const allProjects = await backendAPI.listProjects(true);
        const projTbody = document.getElementById('admin-projects-tbody');
        if (projTbody) {
          projTbody.innerHTML = allProjects.map(p => `
            <tr>
              <td style="font-family:var(--font-mono);font-size:10px;">${p.id}</td>
              <td style="font-weight:600;color:#fff;">${p.title}</td>
              <td>${p.full_name || p.username || 'User #' + p.user_id}</td>
              <td>${p.bpm}</td>
              <td>${new Date(p.updated_at).toLocaleDateString()}</td>
              <td>
                <button class="admin-act-btn danger btn-adm-del-proj" data-proj-id="${p.id}">Delete</button>
              </td>
            </tr>
          `).join('');

          projTbody.querySelectorAll('.btn-adm-del-proj').forEach(btn => {
            btn.addEventListener('click', async () => {
              const pid = btn.dataset.projId;
              if (confirm('Delete this project as Admin?')) {
                try {
                  await backendAPI.deleteProject(pid);
                  showToast('Project deleted by admin');
                  loadAdminData();
                } catch (e) {
                  showToast(`Error: ${e.message}`);
                }
              }
            });
          });
        }

        // Load audit logs
        const logs = await backendAPI.getAdminLogs();
        const logsTbody = document.getElementById('admin-logs-tbody');
        if (logsTbody) {
          logsTbody.innerHTML = logs.map(l => `
            <tr>
              <td style="font-family:var(--font-mono);font-size:10px;">${new Date(l.timestamp).toLocaleTimeString()}</td>
              <td style="color:#a1a1aa;font-weight:600;">${l.username || 'System'}</td>
              <td><span style="font-family:var(--font-mono);font-size:10px;color:var(--accent);">${l.action}</span></td>
              <td style="color:var(--text-muted);font-size:10px;">${l.details || '—'}</td>
            </tr>
          `).join('');
        }

      } catch (err) {
        showToast(`Admin error: ${err.message}`);
      }
    };

    adminBtn?.addEventListener('click', () => {
      adminModal?.classList.remove('hidden');
      loadAdminData();
    });

    // Admin Tab Switching
    document.querySelectorAll('[data-admin-tab]').forEach(tabBtn => {
      tabBtn.addEventListener('click', () => {
        const tabKey = tabBtn.dataset.adminTab;
        document.querySelectorAll('[data-admin-tab]').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.admin-tab-pane').forEach(p => p.classList.remove('active'));
        tabBtn.classList.add('active');
        document.getElementById(`admin-tab-${tabKey}`)?.classList.add('active');
      });
    });

    // Admin Add User Form
    const showAddUserBtn = document.getElementById('btn-admin-show-add-user');
    const addUserForm = document.getElementById('admin-add-user-form');
    const cancelAddUserBtn = document.getElementById('adm-cancel-add-user');
    const submitAddUserBtn = document.getElementById('adm-submit-add-user');

    showAddUserBtn?.addEventListener('click', () => {
      addUserForm?.classList.toggle('hidden');
    });
    cancelAddUserBtn?.addEventListener('click', () => {
      addUserForm?.classList.add('hidden');
    });
    submitAddUserBtn?.addEventListener('click', async () => {
      const username = document.getElementById('adm-new-username').value.trim();
      const email = document.getElementById('adm-new-email').value.trim();
      const password = document.getElementById('adm-new-password').value.trim();
      const fullName = document.getElementById('adm-new-fullname').value.trim();

      if (!username || !email || !password) {
        showToast('Please fill in required fields');
        return;
      }

      try {
        await backendAPI.createAdminUser({
          username,
          email,
          password,
          full_name: fullName,
          role: 'user'
        });
        showToast(` Created user: ${username}`);
        addUserForm?.classList.add('hidden');
        loadAdminData();
      } catch (e) {
        showToast(`Error: ${e.message}`);
      }
    });

    // ── Auth Modal & Account Switching ──
    const userBadge = document.getElementById('user-badge');
    const authModal = document.getElementById('modal-auth');
    const authTabLogin = document.getElementById('auth-tab-btn-login');
    const authTabReg = document.getElementById('auth-tab-btn-register');
    const authFormLogin = document.getElementById('auth-form-login');
    const authFormReg = document.getElementById('auth-form-register');
    const quickAdminBtn = document.getElementById('btn-quick-admin-login');
    const loginSubmitBtn = document.getElementById('btn-auth-login-submit');
    const regSubmitBtn = document.getElementById('btn-auth-register-submit');

    userBadge?.addEventListener('click', () => {
      authModal?.classList.remove('hidden');
    });

    authTabLogin?.addEventListener('click', () => {
      authTabLogin.classList.add('active');
      authTabReg.classList.remove('active');
      authFormLogin.classList.remove('hidden');
      authFormReg.classList.add('hidden');
    });

    authTabReg?.addEventListener('click', () => {
      authTabReg.classList.add('active');
      authTabLogin.classList.remove('active');
      authFormReg.classList.remove('hidden');
      authFormLogin.classList.add('hidden');
    });

    quickAdminBtn?.addEventListener('click', async () => {
      try {
        const user = await backendAPI.login('rahul', 'password123');
        this._updateUserUI(user);
        authModal?.classList.add('hidden');
        showToast(` Signed in as Super Admin: ${backendAPI.escapeHtml(user.full_name)}!`, 3500);
      } catch (e) {
        showToast(`Login failed: ${backendAPI.escapeHtml(e.message)}`);
      }
    });

    loginSubmitBtn?.addEventListener('click', async () => {
      const user = document.getElementById('auth-login-user').value.trim();
      const pass = document.getElementById('auth-login-pass').value.trim();
      const hp = document.getElementById('auth-login-hp')?.value || null;
      if (!user || !pass) {
        showToast('Please enter username and password');
        return;
      }
      try {
        const loggedUser = await backendAPI.login(user, pass, hp);
        this._updateUserUI(loggedUser);
        authModal?.classList.add('hidden');
        showToast(`Welcome back, ${backendAPI.escapeHtml(loggedUser.full_name || loggedUser.username)}!`);
      } catch (e) {
        showToast(`Login failed: ${backendAPI.escapeHtml(e.message)}`);
      }
    });

    regSubmitBtn?.addEventListener('click', async () => {
      const u = document.getElementById('auth-reg-user').value.trim();
      const fn = document.getElementById('auth-reg-fullname').value.trim();
      const em = document.getElementById('auth-reg-email').value.trim();
      const pw = document.getElementById('auth-reg-pass').value.trim();
      const hp = document.getElementById('auth-reg-hp')?.value || null;
      if (!u || !em || !pw) {
        showToast('Please fill in required registration fields');
        return;
      }
      try {
        const newUser = await backendAPI.register(u, em, pw, fn, hp);
        this._updateUserUI(newUser);
        authModal?.classList.add('hidden');
        showToast(`Account created! Welcome, ${backendAPI.escapeHtml(newUser.full_name || newUser.username)}!`);
      } catch (e) {
        showToast(`Registration failed: ${backendAPI.escapeHtml(e.message)}`);
      }
    });
  }

}

window.FLStudioApp = FLStudioApp;

// ── Drum Machine Initializer (added to FLStudioApp prototype) ──
FLStudioApp.prototype._initDrumMachine = function() {
  if (typeof DrumMachine === 'undefined') return;
  this.drumMachine = new DrumMachine(this.audioEngine);

  // QIB button
  document.getElementById('qib-drum-btn')?.addEventListener('click', () => {
    this._switchTab('drum-machine');
  });
};

// ── Audio Editor Initializer ────────────────────────────────────
FLStudioApp.prototype._initAudioEditor = function() {
  if (typeof AudioEditor === 'undefined') return;
  this.audioEditor = new AudioEditor(this.audioEngine);

  // Playback & loop controls
  document.getElementById('ae-play-btn')?.addEventListener('click', () => this.audioEditor.play());
  document.getElementById('ae-loop-btn')?.addEventListener('click', () => {
    if (this.audioEditor.selEnd > this.audioEditor.selStart) {
      this.audioEditor.play(this.audioEditor.selStart);
    } else {
      this.audioEditor.play(0);
    }
  });
  document.getElementById('ae-pause-btn')?.addEventListener('click', () => this.audioEditor.pause());

  // Editing & trimming tools
  document.getElementById('ae-cut-btn')?.addEventListener('click',   () => this.audioEditor.cutRegion());
  document.getElementById('ae-copy-btn')?.addEventListener('click',  () => this.audioEditor.copyRegion());
  document.getElementById('ae-paste-btn')?.addEventListener('click', () => this.audioEditor.pasteRegion());
  document.getElementById('ae-trim-btn')?.addEventListener('click',  () => this.audioEditor.trimRegion());
  document.getElementById('ae-del-btn')?.addEventListener('click',   () => this.audioEditor.deleteRegion());

  // DSP processing tools
  document.getElementById('ae-norm-btn')?.addEventListener('click',       () => this.audioEditor.normalize());
  document.getElementById('ae-fadein-btn')?.addEventListener('click',     () => this.audioEditor.fadeIn(0.5));
  document.getElementById('ae-fadeout-btn')?.addEventListener('click',    () => this.audioEditor.fadeOut(0.5));
  document.getElementById('ae-reverse-btn')?.addEventListener('click',    () => this.audioEditor.reverse());
  document.getElementById('ae-silence-btn')?.addEventListener('click',    () => this.audioEditor.silence());
  document.getElementById('ae-gain-up-btn')?.addEventListener('click',    () => this.audioEditor.adjustGain(3));
  document.getElementById('ae-gain-down-btn')?.addEventListener('click',  () => this.audioEditor.adjustGain(-3));
  document.getElementById('ae-pitch-up-btn')?.addEventListener('click',   () => this.audioEditor.pitchShift(1));
  document.getElementById('ae-pitch-down-btn')?.addEventListener('click', () => this.audioEditor.pitchShift(-1));
  document.getElementById('ae-send-channel-btn')?.addEventListener('click', () => this.audioEditor.sendToChannelRack());

  // Instant demo sound generators
  document.getElementById('ae-demo-808-btn')?.addEventListener('click',   () => this.audioEditor.loadDemo808());
  document.getElementById('ae-demo-snare-btn')?.addEventListener('click', () => this.audioEditor.loadDemoSnare());
  document.getElementById('ae-demo-hihat-btn')?.addEventListener('click', () => this.audioEditor.loadDemoHiHat());
  document.getElementById('ae-demo-vocal-btn')?.addEventListener('click', () => this.audioEditor.loadDemoVocal());
  document.getElementById('ae-load-project-channels')?.addEventListener('click', () => this.audioEditor.loadProjectTracks());

  // Import custom sound file (MP3, WAV, FLAC, OGG, M4A)
  document.getElementById('ae-main-add-layer')?.addEventListener('click', () => {
    const fi = document.createElement('input');
    fi.type = 'file';
    fi.accept = 'audio/*,audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/ogg,audio/flac,audio/aac,audio/m4a,.mp3,.wav,.ogg,.flac,.m4a,.aif,.aiff';
    fi.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      await this._importFileToApp(file);
    });
    fi.click();
  });

  document.getElementById('ae-main-export')?.addEventListener('click', () => {
    this.audioEditor.exportMix();
  });

  document.getElementById('ae-zoom-in-btn')?.addEventListener('click', () => {
    this.audioEditor.zoomIn();
  });

  document.getElementById('ae-zoom-out-btn')?.addEventListener('click', () => {
    this.audioEditor.zoomOut();
  });

  document.getElementById('ae-zoom-fit-btn')?.addEventListener('click', () => {
    this.audioEditor.zoomFit();
  });

  document.getElementById('ae-open-fullscreen')?.addEventListener('click', () => {
    this.audioEditor.toggleFullscreen();
  });
};

// ── Studio Tools Binder (Unconditionally bound on startup) ─────────
FLStudioApp.prototype._bindStudioTools = function() {
  // Tap tempo button
  let tapTimes = [];
  document.getElementById('btn-tap-tempo')?.addEventListener('click', () => {
    const now = performance.now();
    tapTimes.push(now);
    if (tapTimes.length > 5) tapTimes.shift();
    if (tapTimes.length >= 2) {
      const intervals = [];
      for (let i = 1; i < tapTimes.length; i++) {
        const diff = tapTimes[i] - tapTimes[i - 1];
        if (diff > 250 && diff < 2000) intervals.push(diff);
      }
      if (intervals.length) {
        const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
        const calculatedBpm = Math.round(60000 / avg);
        if (calculatedBpm >= 40 && calculatedBpm <= 280) {
          this.sequencer.bpm = calculatedBpm;
          const disp = document.getElementById('bpm-display');
          if (disp) disp.value = calculatedBpm;
          showToast(`Tap Tempo: ${calculatedBpm} BPM`, 1000);
        }
      }
    }
  });

  // Metronome toggle button
  const metroBtn = document.getElementById('btn-metronome');
  const toggleMetronome = () => {
    if (this.audioEngine) this.audioEngine.resume();
    this.sequencer.metronomeEnabled = !this.sequencer.metronomeEnabled;
    if (metroBtn) metroBtn.classList.toggle('active', this.sequencer.metronomeEnabled);
    if (this.sequencer.metronomeEnabled && this.audioEngine && this.audioEngine.playMetronome) {
      this.audioEngine.playMetronome(0);
    }
    showToast(this.sequencer.metronomeEnabled ? 'Metronome ON (Click Active)' : 'Metronome OFF', 1000);
  };
  if (metroBtn) {
    metroBtn.addEventListener('click', toggleMetronome);
  }
  // Keyboard shortcut Ctrl+T / Cmd+T for Metronome
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 't' || e.key === 'T')) {
      e.preventDefault();
      toggleMetronome();
    }
  });

  // Graph Editor launcher (Toolbar & Rack buttons)
  const toggleGraphEditor = () => {
    if (window.flGraphEditor) {
      const targetCi = (this.sequencer && this.sequencer.pianoRollChannel !== undefined && this.sequencer.pianoRollChannel !== null)
        ? this.sequencer.pianoRollChannel : 0;
      window.flGraphEditor.toggle(targetCi);
    }
  };
  document.getElementById('tb-btn-graph-editor')?.addEventListener('click', toggleGraphEditor);
  document.getElementById('rack-graph-editor-btn')?.addEventListener('click', toggleGraphEditor);

  // Send Rack to Piano Roll button
  document.getElementById('rack-to-piano-btn')?.addEventListener('click', () => {
    const ci = (this.sequencer && this.sequencer.pianoRollChannel !== undefined && this.sequencer.pianoRollChannel !== null)
      ? this.sequencer.pianoRollChannel : 0;
    this.sendRackPatternToPianoRoll(ci);
  });

  // Send Rack to Audio Editor button
  document.getElementById('rack-to-editor-btn')?.addEventListener('click', () => {
    this.sendRackPatternToAudioEditor();
  });

  // Soundgoodizer launcher
  document.getElementById('tb-btn-soundgoodizer')?.addEventListener('click', () => {
    if (window.flSoundgoodizer) window.flSoundgoodizer.toggle();
  });

  // Parametric EQ 2 launcher
  document.getElementById('tb-btn-param-eq')?.addEventListener('click', () => {
    if (window.flParametricEQ) window.flParametricEQ.toggleFloating();
  });
};

FLStudioApp.prototype._updateInlineLayerList = function() {
  if (!this.audioEditor) return;
  const container = document.getElementById('ae-inline-layers');
  if (!container) return;
  const emptyEl = document.getElementById('ae-inline-empty');
  if (!this.audioEditor.layers.length) {
    if (emptyEl) emptyEl.style.display = '';
    return;
  }
  if (emptyEl) emptyEl.style.display = 'none';

  // Remove old inline layer cards (not the empty msg)
  container.querySelectorAll('.ae-inline-layer-card').forEach(el => el.remove());

  this.audioEditor.layers.forEach(layer => {
    const card = document.createElement('div');
    card.className = 'ae-inline-layer-card';
    card.style.cssText = `
      display:flex;align-items:center;gap:8px;padding:8px 10px;
      background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);
      border-radius:7px;margin-bottom:4px;cursor:pointer;
      border-left: 3px solid ${layer.color};
    `;
    const dur = layer.buffer ? layer.buffer.duration.toFixed(2) : '0.00';
    card.innerHTML = `
      <div style="font-size:11px;font-weight:700;color:#fff;flex:1;">${layer.name}</div>
      <div style="font-size:9px;color:rgba(255,255,255,0.35);font-family:monospace;">${dur}s</div>
      <button style="background:rgba(239,68,68,0.15);border:1px solid rgba(239,68,68,0.3);border-radius:4px;
                     color:#ffffff;font-size:10px;padding:2px 7px;cursor:pointer;font-family:inherit;"
              data-id="${layer.id}" title="Delete layer">&times;</button>
    `;
    card.querySelector('button').addEventListener('click', (e) => {
      e.stopPropagation();
      this.audioEditor.layers = this.audioEditor.layers.filter(l => l.id !== layer.id);
      this._updateInlineLayerList();
    });
    card.addEventListener('click', () => this.audioEditor.selectLayer(layer.id));
    container.appendChild(card);
  });

  this._redrawMiniCanvas();
};

FLStudioApp.prototype._redrawMiniCanvas = function() {
  if (!this.audioEditor) return;
  const canvas = document.getElementById('ae-mini-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width  = canvas.offsetWidth  || 400;
  canvas.height = canvas.offsetHeight || 80;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#0a0c10';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const W = canvas.width; const H = canvas.height;
  const dur = Math.max(this.audioEditor.duration, 10);
  this.audioEditor.layers.forEach(layer => {
    if (!layer.buffer) return;
    const x = (layer.startSec / dur) * W;
    const w = Math.max(2, ((layer.trimEnd - layer.trimStart) / dur) * W);
    ctx.fillStyle = layer.color + '44';
    ctx.strokeStyle = layer.color;
    ctx.lineWidth = 1;
    const r = 3;
    ctx.beginPath();
    ctx.moveTo(x+r,4); ctx.lineTo(x+w-r,4); ctx.arcTo(x+w,4,x+w,4+r,r);
    ctx.lineTo(x+w,H-4-r); ctx.arcTo(x+w,H-4,x+w-r,H-4,r);
    ctx.lineTo(x+r,H-4); ctx.arcTo(x,H-4,x,H-4-r,r);
    ctx.lineTo(x,4+r); ctx.arcTo(x,4,x+r,4,r);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  });
};

// ── Global Drop Zone ────────────────────────────────────────────
FLStudioApp.prototype._initGlobalDropZone = function() {
  const dropZone = document.getElementById('global-drop-zone');
  const qib      = document.getElementById('quick-import-bar');
  const qibLabel = qib?.querySelector('.qib-label');
  let _dragCounter = 0;

  // QIB import file button
  document.getElementById('qib-import-btn')?.addEventListener('click', () => {
    const fi = document.createElement('input');
    fi.type = 'file';
    fi.accept = 'audio/*,audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/ogg,audio/flac,audio/aac,audio/m4a,.mp3,.wav,.ogg,.flac,.m4a,.aif,.aiff';
    fi.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (file) await this._importFileToApp(file);
    });
    fi.click();
  });

  // Global drag-over → show fullscreen drop zone
  document.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    _dragCounter++;
    if (_dragCounter === 1) {
      dropZone?.classList.remove('gdz-hidden');
      dropZone?.classList.add('gdz-active');
      qib?.classList.add('qib-dragging');
      if (qibLabel) qibLabel.textContent = ' Drop to import...';
    }
  });

  document.addEventListener('dragleave', (e) => {
    _dragCounter = Math.max(0, _dragCounter - 1);
    if (_dragCounter === 0) {
      dropZone?.classList.remove('gdz-active');
      dropZone?.classList.add('gdz-hidden');
      qib?.classList.remove('qib-dragging');
      if (qibLabel) qibLabel.textContent = 'Drop audio anywhere to import';
    }
  });

  document.addEventListener('dragover', (e) => e.preventDefault());

  document.addEventListener('drop', async (e) => {
    e.preventDefault();
    _dragCounter = 0;
    dropZone?.classList.remove('gdz-active');
    dropZone?.classList.add('gdz-hidden');
    qib?.classList.remove('qib-dragging');
    // Check if dragging an internal preset sample (e.g. Flute, Guitar, Piano, Drums, Bass)
    try {
      const rawText = e.dataTransfer?.getData('text/plain');
      if (rawText) {
        const data = JSON.parse(rawText);
        if (data.type === 'beyou-preset-sample' && window.presetLibrary) {
          const sample = { name: data.name, color: data.color, cat: data.cat };
          const catList = window.presetLibrary._categories[data.cat] || [];
          const found = catList.find(s => s.name === data.name);
          if (found) sample.fn = found.fn;
          await window.presetLibrary._addToRack(sample);
          return;
        }
      }
    } catch (_) {}

    const files = Array.from(e.dataTransfer?.files || []);
    const audioFiles = files.filter(f => f.type.startsWith('audio/') || /\.(wav|mp3|ogg|flac|aiff|aif|m4a)$/i.test(f.name));
    if (!audioFiles.length) {
      showToast('No supported audio files dropped', 2000);
      return;
    }
    for (const file of audioFiles) {
      await this._importFileToApp(file);
    }
  });
};

FLStudioApp.prototype._importFileToApp = async function(file) {
  try {
    const buf = await this.audioEngine.decodeAudio(file);
    const name = file.name.replace(/\.[^.]+$/, '');

    // Add to Audio Editor layers
    if (this.audioEditor) {
      this.audioEditor.addLayer(buf, name);
      this._updateInlineLayerList();
    }

    // Also add to sequencer as audio channel (existing behavior)
    const colors = ['#ffffff','#a1a1aa','#a1a1aa','#f59e0b','#52525b','#6366f1'];
    const color  = colors[this.sequencer.channels.length % colors.length];
    this.sequencer.addChannel({
      type: 'audio',
      name,
      color,
      audioBuffer: buf,
      sampleFileName: file.name,
      steps: new Array(16).fill(false),
      velocity: new Array(16).fill(1.0),
      volume: 0.8,
      pan: 0,
      muted: false,
    });
    this._buildChannelRack();
    if (this.mixer)    this.mixer.syncChannels();
    if (this.playlist) this.playlist.syncWithChannels();
    showToast(` Imported: ${file.name}`, 2500);

    // Switch to audio editor to show the imported file
    this._switchTab('audio-editor');
    this._redrawMiniCanvas();
  } catch(err) {
    console.error('Failed to import audio:', err);
    showToast(`Could not decode ${file.name || 'audio'}: ${err.message || 'unsupported format'}`, 3500);
  }
};

// ── Put Rack Patterns in Piano Roll ──────────────────────────────────────────
FLStudioApp.prototype.sendRackPatternToPianoRoll = function(channelIdx) {
  const ci = (channelIdx !== undefined && channelIdx !== null) ? channelIdx : (this.sequencer.pianoRollChannel || 0);
  const ch = this.sequencer.channels[ci];
  if (!ch) {
    showToast('No channel selected to send to Piano Roll', 2000);
    return;
  }

  // Determine appropriate root MIDI note for the instrument
  let baseMidi = 60; // C5 Middle C
  const nameLow = (ch.name || '').toLowerCase();
  if (nameLow.includes('bass') || nameLow.includes('808') || nameLow.includes('sub')) {
    baseMidi = 36; // C3
  } else if (nameLow.includes('kick') || nameLow.includes('bd')) {
    baseMidi = 36; // C3
  } else if (nameLow.includes('snare') || nameLow.includes('sd')) {
    baseMidi = 38; // D3
  } else if (nameLow.includes('clap') || nameLow.includes('cp')) {
    baseMidi = 39; // D#3
  } else if (nameLow.includes('hat') || nameLow.includes('hh')) {
    baseMidi = 42; // F#3
  } else if (nameLow.includes('tom')) {
    baseMidi = 45; // A3
  } else if (nameLow.includes('lead') || nameLow.includes('synth') || nameLow.includes('piano')) {
    baseMidi = 60; // C5
  }

  const stepCount = (ch.steps && ch.steps.length) || 16;
  const notes = [];
  for (let s = 0; s < stepCount; s++) {
    if (ch.steps[s]) {
      const pitchOffset = (ch.stepPitch && ch.stepPitch[s] !== undefined) ? ch.stepPitch[s] : 0;
      const vel = (ch.velocity && ch.velocity[s] !== undefined) ? ch.velocity[s] : 0.8;
      const noteMidi = Math.max(0, Math.min(95, baseMidi + pitchOffset));
      notes.push({
        step: s,
        midi: noteMidi,
        length: 1,
        velocity: vel
      });
    }
  }

  // Assign notes to channel
  ch.notes = notes;

  // Select channel in Piano Roll and switch tab
  this._selectPianoRollChannel(ci);
  this._switchTab('piano-roll');
  if (this.pianoRoll) {
    this.pianoRoll.setChannel(ci);
    this.pianoRoll.render();
  }

  // Auto-scroll Piano Roll viewport to center the notes
  requestAnimationFrame(() => {
    const wrap = document.getElementById('piano-roll-canvas-wrap');
    if (wrap && notes.length > 0) {
      const avgMidi = notes.reduce((sum, n) => sum + (n.midi || baseMidi), 0) / notes.length;
      const cellH = this.pianoRoll ? (this.pianoRoll.cellH || 14) : 14;
      const targetY = (95 - avgMidi) * cellH;
      const viewH = wrap.clientHeight || 350;
      wrap.scrollTop = Math.max(0, Math.floor(targetY - (viewH / 2)));
      const keysEl = document.getElementById('piano-keys');
      if (keysEl) keysEl.scrollTop = wrap.scrollTop;
    }
  });

  showToast(`Converted ${ch.name} rack pattern (${notes.length} notes) into Piano Roll!`, 2500);
};

// ── Put Rack Patterns in Audio Editor (Bounce) ──────────────────────────────
FLStudioApp.prototype.sendRackPatternToAudioEditor = async function(channelIdx = null) {
  if (!this.audioEngine.initialized) this.audioEngine.init();
  if (this.audioEngine.ctx && this.audioEngine.ctx.state === 'suspended') {
    try { await this.audioEngine.ctx.resume(); } catch (_) {}
  }

  showToast('Bouncing Rack Pattern to Audio Editor…', 2000);

  const bpm = this.sequencer.bpm || 140;
  const stepCount = this.sequencer.steps || 16;
  const stepDur = 60 / bpm / 4;
  const totalDur = stepDur * stepCount;
  const sampleRate = (this.audioEngine.ctx && this.audioEngine.ctx.sampleRate) ? this.audioEngine.ctx.sampleRate : 44100;

  // Determine target channels
  let targetChannels = [];
  let layerName = '';
  let layerColor = '#00ffff';

  if (channelIdx !== null && typeof channelIdx === 'number' && this.sequencer.channels[channelIdx]) {
    const ch = this.sequencer.channels[channelIdx];
    targetChannels = [ch];
    layerName = `${ch.name} Pattern Bounce`;
    layerColor = ch.color || '#ff8800';
  } else {
    // Entire rack mix
    targetChannels = this.sequencer.channels.filter(c => !c.muted && !c.isPaused && c.steps.some(Boolean));
    if (!targetChannels.length) targetChannels = this.sequencer.channels.filter(c => c.steps.some(Boolean));
    layerName = `Rack Mix (${stepCount} Steps)`;
    layerColor = '#ffaa00';
  }

  if (!targetChannels.length) {
    showToast('No active pattern steps found in Channel Rack to bounce', 2500);
    return;
  }

  try {
    const offlineCtx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(
      2,
      Math.max(1, Math.ceil(sampleRate * (totalDur + 0.35))),
      sampleRate
    );

    const masterGain = offlineCtx.createGain();
    masterGain.gain.value = 0.9;
    masterGain.connect(offlineCtx.destination);

    for (const ch of targetChannels) {
      const chGain = offlineCtx.createGain();
      chGain.gain.value = (ch.volume !== undefined ? ch.volume : 0.85);

      let destNode = chGain;
      if (ch.pan && offlineCtx.createStereoPanner) {
        try {
          const panner = offlineCtx.createStereoPanner();
          panner.pan.value = Math.max(-1, Math.min(1, ch.pan));
          chGain.connect(panner);
          destNode = panner;
        } catch (_) {}
      }
      destNode.connect(masterGain);

      for (let s = 0; s < stepCount; s++) {
        if (!ch.steps[s]) continue;
        const hitTime = s * stepDur;
        const vel = (ch.velocity && ch.velocity[s] !== undefined ? ch.velocity[s] : 0.8);
        const pitch = (ch.stepPitch && ch.stepPitch[s] !== undefined ? ch.stepPitch[s] : 0);

        if (ch.type === 'audio' && ch.audioBuffer) {
          const src = offlineCtx.createBufferSource();
          src.buffer = ch.audioBuffer;
          if (pitch !== 0) src.playbackRate.value = Math.pow(2, pitch / 12);
          src.connect(chGain);
          src.start(hitTime);
        } else {
          const n = (ch.name || '').toLowerCase();
          if (n.includes('kick') || n.includes('808')) {
            const osc = offlineCtx.createOscillator();
            const g = offlineCtx.createGain();
            osc.frequency.setValueAtTime(60 * Math.pow(2, pitch / 12), hitTime);
            osc.frequency.exponentialRampToValueAtTime(30, hitTime + 0.25);
            g.gain.setValueAtTime(0.9 * vel, hitTime);
            g.gain.exponentialRampToValueAtTime(0.001, hitTime + 0.35);
            osc.connect(g);
            g.connect(chGain);
            osc.start(hitTime);
            osc.stop(hitTime + 0.36);
          } else if (n.includes('snare') || n.includes('clap')) {
            const noiseLen = Math.floor(sampleRate * 0.2);
            const noiseBuf = offlineCtx.createBuffer(1, noiseLen, sampleRate);
            const data = noiseBuf.getChannelData(0);
            for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
            const noise = offlineCtx.createBufferSource();
            noise.buffer = noiseBuf;
            const g = offlineCtx.createGain();
            g.gain.setValueAtTime(0.7 * vel, hitTime);
            g.gain.exponentialRampToValueAtTime(0.001, hitTime + 0.18);
            noise.connect(g);
            g.connect(chGain);
            noise.start(hitTime);
            noise.stop(hitTime + 0.2);
          } else if (n.includes('hat')) {
            const noiseLen = Math.floor(sampleRate * 0.08);
            const noiseBuf = offlineCtx.createBuffer(1, noiseLen, sampleRate);
            const data = noiseBuf.getChannelData(0);
            for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
            const noise = offlineCtx.createBufferSource();
            noise.buffer = noiseBuf;
            const filt = offlineCtx.createBiquadFilter();
            filt.type = 'highpass';
            filt.frequency.value = 6000;
            const g = offlineCtx.createGain();
            g.gain.setValueAtTime(0.5 * vel, hitTime);
            g.gain.exponentialRampToValueAtTime(0.001, hitTime + 0.07);
            noise.connect(filt);
            filt.connect(g);
            g.connect(chGain);
            noise.start(hitTime);
            noise.stop(hitTime + 0.08);
          } else {
            const osc = offlineCtx.createOscillator();
            const g = offlineCtx.createGain();
            osc.type = n.includes('bass') ? 'sawtooth' : 'sine';
            const baseF = n.includes('bass') ? 110 : 440;
            osc.frequency.setValueAtTime(baseF * Math.pow(2, pitch / 12), hitTime);
            g.gain.setValueAtTime(0.4 * vel, hitTime);
            g.gain.exponentialRampToValueAtTime(0.001, hitTime + 0.3);
            osc.connect(g);
            g.connect(chGain);
            osc.start(hitTime);
            osc.stop(hitTime + 0.32);
          }
        }
      }
    }

    const renderedBuffer = await offlineCtx.startRendering();

    if (!this.audioEditor && window.AudioEditor) {
      const aeCanvas = document.getElementById('audio-editor-canvas');
      if (aeCanvas) this.audioEditor = new AudioEditor(aeCanvas);
    }

    if (this.audioEditor) {
      this.audioEditor.addLayer(renderedBuffer, layerName, layerColor);
      this._switchTab('audio-editor');
      if (this.audioEditor._renderLayerList) this.audioEditor._renderLayerList();
      if (this.audioEditor._draw) this.audioEditor._draw();
      if (typeof this._updateInlineLayerList === 'function') this._updateInlineLayerList();
      showToast(`Bounced to Audio Editor: "${layerName}"!`, 3000);
    } else {
      showToast('Audio Editor initialized and layer saved!', 2000);
    }
  } catch (err) {
    console.error('[App] Failed to bounce pattern to audio editor:', err);
    showToast('Error bouncing pattern: ' + err.message, 3000);
  }
};

// ── Sample Swapping (< >) ──────────────────────────────────────
FLStudioApp.prototype.swapChannelSample = async function(ci, direction = 1) {
  const ch = this.sequencer.channels[ci];
  if (!ch) return;

  const nameLower = (ch.preset || ch.sampleFileName || ch.name || '').toLowerCase();
  let targetCat = 'Kicks';
  if (nameLower.includes('kick')) {
    targetCat = 'Kicks';
  } else if (nameLower.includes('snare') || nameLower.includes('clap') || nameLower.includes('rim')) {
    targetCat = 'Snares';
  } else if (nameLower.includes('hat') || nameLower.includes('hh') || nameLower.includes('shaker') || nameLower.includes('cymbal')) {
    targetCat = 'Hi-Hats';
  } else if (nameLower.includes('808') || nameLower.includes('bass') || nameLower.includes('sub')) {
    targetCat = 'Bass';
  } else if (nameLower.includes('lead') || nameLower.includes('pluck') || nameLower.includes('synth') || nameLower.includes('saw') || nameLower.includes('keys') || nameLower.includes('piano') || nameLower.includes('rhodes')) {
    targetCat = 'Leads';
  } else if (nameLower.includes('perc') || nameLower.includes('tom') || nameLower.includes('conga')) {
    targetCat = 'Percussion';
  }

  if (window.presetLibrary && window.presetLibrary._categories) {
    let samples = window.presetLibrary._categories[targetCat];
    if (!samples || !samples.length) {
      for (const [catName, list] of Object.entries(window.presetLibrary._categories)) {
        if (catName.toLowerCase().includes(targetCat.toLowerCase())) {
          samples = list;
          break;
        }
      }
    }
    if (samples && samples.length) {
      const curIdx = samples.findIndex(s => s.name.toLowerCase() === (ch.sampleFileName || ch.preset || ch.name).toLowerCase());
      const nextIdx = (curIdx + direction + samples.length) % samples.length;
      const nextSample = samples[nextIdx];

      const buf = await window.presetLibrary._getBuffer(nextSample);
      if (buf) {
        ch.audioBuffer = buf;
        ch.type = 'audio';
        ch.sampleFileName = nextSample.name;
        ch.preset = nextSample.name;
        ch.name = nextSample.name;
        if (nextSample.color) ch.color = nextSample.color;
      } else {
        ch.name = nextSample.name;
        ch.preset = nextSample.name;
      }
      this._buildChannelRack();
      this._auditionChannel(ch);
      showToast(`Sample swapped: ${ch.name}`);
      return;
    }
  }

  // Fallback cycle when presetLibrary is not initialized
  const defaultCycle = {
    'Kicks': ['808 Kick', 'Punchy Kick', 'Sub Kick', 'Acoustic Kick', 'Distorted Kick'],
    'Snares': ['Crisp Snare', 'Fat Snare', 'Electronic Snare', 'Clap', 'Rimshot'],
    'Hi-Hats': ['Closed HH', 'Open HH', 'Pedal HH', 'Shaker'],
    'Bass': ['808 Bass', 'Sub Bass', 'Reese Bass', 'Pluck Bass'],
    'Leads': ['Saw Lead', 'Square Lead', 'Pluck Synth', 'Grand Piano', 'Rhodes EP']
  };
  const list = defaultCycle[targetCat] || defaultCycle['Kicks'];
  const curIdx = list.findIndex(item => item.toLowerCase() === (ch.name || '').toLowerCase());
  const nextIdx = (curIdx + direction + list.length) % list.length;
  ch.name = list[nextIdx];
  ch.preset = list[nextIdx];
  this._buildChannelRack();
  this._auditionChannel(ch);
  showToast(`Sample swapped: ${ch.name}`);
};

// ── Quick Start Launcher Onboarding ─────────────────────────────
FLStudioApp.prototype.openQuickStartModal = function() {
  const modal = document.getElementById('modal-quick-start');
  if (modal) modal.classList.remove('hidden');
};

FLStudioApp.prototype.closeQuickStartModal = function() {
  const modal = document.getElementById('modal-quick-start');
  if (modal) modal.classList.add('hidden');
};

FLStudioApp.prototype._bindQuickStartLauncher = function() {
  const modal = document.getElementById('modal-quick-start');
  if (!modal) return;

  let selectedPreset = { genre: 'trap', bpm: 150, scale: 'C Minor', name: 'Trap' };

  modal.querySelectorAll('.quick-genre-card').forEach(card => {
    card.addEventListener('click', () => {
      modal.querySelectorAll('.quick-genre-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      const root = card.dataset.scaleRoot || 'C';
      const type = card.dataset.scaleType || 'Minor';
      const scaleStr = card.dataset.scale || `${root} ${type}`;
      selectedPreset = {
        genre: (card.dataset.genre || 'trap').toLowerCase().replace('-', ''),
        bpm: parseInt(card.dataset.bpm, 10) || 140,
        scale: scaleStr,
        name: card.querySelector('.quick-genre-title')?.textContent.trim() || card.dataset.genre
      };
    });
  });

  document.getElementById('btn-close-quick-start')?.addEventListener('click', () => {
    this.closeQuickStartModal();
  });

  document.getElementById('btn-quick-start-generate')?.addEventListener('click', () => {
    this.applyStarterKit(selectedPreset, true);
  });

  document.getElementById('btn-quick-start-empty')?.addEventListener('click', () => {
    this.applyStarterKit(selectedPreset, false);
  });
};

FLStudioApp.prototype.applyStarterKit = function(preset, generateGroove = true) {
  if (!preset) preset = { genre: 'trap', bpm: 150, scale: 'C Minor', name: 'Trap' };

  // 1. Set BPM
  const bpm = parseInt(preset.bpm, 10) || 140;
  if (typeof this.sequencer.setBpm === 'function') this.sequencer.setBpm(bpm);
  else if (typeof this.sequencer.setBPM === 'function') this.sequencer.setBPM(bpm);
  else this.sequencer.bpm = bpm;
  const bpmInput = document.getElementById('bpm-input');
  if (bpmInput) bpmInput.value = bpm;
  const bpmSlider = document.getElementById('bpm-slider');
  if (bpmSlider) bpmSlider.value = bpm;
  const bpmDisplay = document.getElementById('tb-bpm-display');
  if (bpmDisplay) bpmDisplay.textContent = bpm;

  // 2. Set Scale & Key
  const scaleParts = (preset.scale || 'C Minor').split(' ');
  const root = scaleParts[0] || 'C';
  const type = scaleParts[1] || 'Minor';
  if (window.flPianoExtras) {
    window.flPianoExtras.scaleRoot = root;
    window.flPianoExtras.scaleType = type;
    if (typeof window.flPianoExtras.setScale === 'function') {
      window.flPianoExtras.setScale(type);
    }
  }
  const rootSelect = document.getElementById('pr-scale-root');
  if (rootSelect) rootSelect.value = root;
  const typeSelect = document.getElementById('pr-scale-type');
  if (typeSelect) typeSelect.value = type;

  // 3. Set standard 16 steps (1 bar)
  this.setPatternLength(16);

  // 4. Configure genre drum kit
  const kitConfigs = {
    boombap: {
      kick: 'Acoustic Kick', snare: 'Crisp Snare', hat: 'Closed HH', bass: 'Sub Bass', keys: 'Rhodes EP',
      kickSteps: [0, 10], snareSteps: [4, 12], hatSteps: [0, 2, 4, 6, 8, 10, 12, 14],
      progression: 'i-iv-VII-III'
    },
    drill: {
      kick: 'Sub Kick', snare: 'Rimshot', hat: 'Closed HH', bass: '808 Bass', keys: 'Grand Piano',
      kickSteps: [0, 6, 10], snareSteps: [6, 12], hatSteps: [0, 3, 6, 9, 12, 14],
      progression: 'i-VI-III-VII'
    },
    lofi: {
      kick: 'Sub Kick', snare: 'Fat Snare', hat: 'Shaker', bass: 'Sine Bass', keys: 'Rhodes EP',
      kickSteps: [0, 7, 10], snareSteps: [4, 12], hatSteps: [0, 2, 4, 6, 8, 10, 12, 14],
      progression: 'ii-V-I-vi'
    },
    trap: {
      kick: '808 Kick', snare: 'Clap', hat: 'Closed HH', bass: '808 Bass', keys: 'Pluck Synth',
      kickSteps: [0, 7, 10], snareSteps: [8], hatSteps: [0, 2, 4, 6, 8, 10, 12, 14],
      progression: 'i-VI-III-VII'
    },
    house: {
      kick: 'Punchy Kick', snare: 'Clap', hat: 'Open HH', bass: 'Pluck Bass', keys: 'Grand Piano',
      kickSteps: [0, 4, 8, 12], snareSteps: [4, 12], hatSteps: [2, 6, 10, 14],
      progression: 'I-V-vi-IV'
    },
    synthwave: {
      kick: 'Punchy Kick', snare: 'Electronic Snare', hat: 'Closed HH', bass: 'Reese Bass', keys: 'Saw Lead',
      kickSteps: [0, 8], snareSteps: [4, 12], hatSteps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
      progression: 'i-VI-III-VII'
    }
  };

  const cfg = kitConfigs[preset.genre.toLowerCase()] || kitConfigs.trap;

  // Reset channel steps
  this.sequencer.channels.forEach(ch => {
    ch.steps = new Array(16).fill(false);
    ch.notes = [];
  });

  // Assign names for channels
  if (this.sequencer.channels[0]) this.sequencer.channels[0].name = cfg.kick;
  if (this.sequencer.channels[1]) this.sequencer.channels[1].name = cfg.snare;
  if (this.sequencer.channels[2]) this.sequencer.channels[2].name = cfg.hat;
  if (this.sequencer.channels[3]) this.sequencer.channels[3].name = cfg.bass;
  if (this.sequencer.channels[4]) this.sequencer.channels[4].name = cfg.keys;

  if (generateGroove) {
    if (this.sequencer.channels[0]) cfg.kickSteps.forEach(s => { if (s < 16) this.sequencer.channels[0].steps[s] = true; });
    if (this.sequencer.channels[1]) cfg.snareSteps.forEach(s => { if (s < 16) this.sequencer.channels[1].steps[s] = true; });
    if (this.sequencer.channels[2]) cfg.hatSteps.forEach(s => { if (s < 16) this.sequencer.channels[2].steps[s] = true; });

    if (this.pianoRoll) {
      const keysIdx = this.sequencer.channels.findIndex(c => {
        const n = (c.name || '').toLowerCase();
        return n.includes('lead') || n.includes('key') || n.includes('piano') || n.includes('synth');
      });
      const targetCh = keysIdx >= 0 ? keysIdx : 4;
      this.pianoRoll.setChannel(targetCh);
      this.pianoRoll.stampProgression(cfg.progression || 'i-VI-III-VII');
    }
  }

  this._refreshChannelRack();
  if (this.pianoRoll) this.pianoRoll.render();
  if (this.playlist) this.playlist.syncWithChannels();

  this.closeQuickStartModal();
  showToast(`Loaded ${preset.name || preset.genre} starter kit (${bpm} BPM • ${preset.scale})`);
};

// ── File Dropdown Menu ──────────────────────────────────────────
FLStudioApp.prototype._bindFileMenu = function() {
  const fileBtn = document.getElementById('tb-btn-file');
  const fileMenu = document.getElementById('tb-file-menu');
  if (!fileBtn || !fileMenu) return;

  fileBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    fileMenu.classList.toggle('hidden');
  });

  document.addEventListener('click', (e) => {
    if (!fileMenu.contains(e.target) && e.target !== fileBtn) {
      fileMenu.classList.add('hidden');
    }
  });

  document.getElementById('menu-btn-new-project')?.addEventListener('click', () => {
    fileMenu.classList.add('hidden');
    this.openQuickStartModal();
  });

  const saveBtn = document.getElementById('menu-btn-save') || document.getElementById('menu-btn-save-cloud');
  saveBtn?.addEventListener('click', () => {
    fileMenu.classList.add('hidden');
    if (window.electronAPI) {
      const state = this.serializeState();
      const fname = `${(this.currentProjectTitle || 'Project').replace(/[^a-zA-Z0-9_-]/g, '_')}.beyou`;
      window.electronAPI.saveProject(state, fname).then((res) => {
        if (!res.canceled && res.filePath) {
          showToast(`Saved project: ${res.filePath.split('/').pop()}`);
        }
      });
    } else {
      document.getElementById('plat-cloud-save-btn')?.click();
    }
  });

  const openBtn = document.getElementById('menu-btn-projects') || document.getElementById('menu-btn-open-projects');
  openBtn?.addEventListener('click', () => {
    fileMenu.classList.add('hidden');
    if (window.electronAPI) {
      window.electronAPI.openProjectDialog();
    } else {
      document.getElementById('btn-cloud-open')?.click();
    }
  });

  document.getElementById('menu-btn-import')?.addEventListener('click', () => {
    fileMenu.classList.add('hidden');
    document.getElementById('btn-import-sound')?.click();
  });

  document.getElementById('menu-btn-preset-library')?.addEventListener('click', () => {
    fileMenu.classList.add('hidden');
    if (window.presetLibrary) window.presetLibrary.open();
  });

  document.getElementById('menu-btn-export-stems')?.addEventListener('click', () => {
    fileMenu.classList.add('hidden');
    this.exportAllStems();
  });

  document.getElementById('menu-btn-explore')?.addEventListener('click', () => {
    fileMenu.classList.add('hidden');
    if (window.presetLibrary) window.presetLibrary.open();
  });

  document.getElementById('menu-btn-train')?.addEventListener('click', () => {
    fileMenu.classList.add('hidden');
    document.getElementById('plat-train-btn')?.click();
  });

  document.getElementById('menu-btn-admin')?.addEventListener('click', () => {
    fileMenu.classList.add('hidden');
    document.getElementById('btn-admin-dash')?.click();
  });
};

// ── AI Co-Pilot Drawer ──────────────────────────────────────────
FLStudioApp.prototype._bindAICopilotDrawer = function() {
  const toggleBtn  = document.getElementById('btn-ai-copilot-toggle');
  const aiBeatsBtn = document.getElementById('tb-btn-ai-beats');
  const drawer     = document.getElementById('ai-copilot-drawer');
  const closeBtn   = document.getElementById('ai-drawer-close-btn');

  if (!drawer) return;

  const safeEscape = (str) => String(str || '').replace(/[&<>"']/g, m => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[m]);

  const openDrawer = (tabView) => {
    drawer.classList.remove('hidden');
    drawer.classList.add('open');
    toggleBtn?.classList.add('active');
    if (tabView) {
      document.querySelectorAll('.ai-drawer-tab').forEach(b => {
        b.classList.toggle('active', b.dataset.view === tabView);
      });
      document.querySelectorAll('.ai-drawer-pane').forEach(p => {
        p.classList.toggle('active', p.id === `ai-drawer-${tabView}-pane`);
      });
    }
  };

  const closeDrawer = () => {
    drawer.classList.remove('open');
    drawer.classList.add('hidden');
    toggleBtn?.classList.remove('active');
  };

  const toggleDrawer = () => {
    if (!drawer.classList.contains('open')) {
      openDrawer();
    } else {
      closeDrawer();
    }
  };

  toggleBtn?.addEventListener('click', toggleDrawer);
  closeBtn?.addEventListener('click', closeDrawer);

  aiBeatsBtn?.addEventListener('click', () => {
    openDrawer('producer');
    const input = document.getElementById('ai-drawer-prompt-input');
    if (input) {
      input.focus();
      if (!input.value) input.value = 'Trap beat with rolling 808s and punchy drums';
    }
    // Auto-trigger beat generation immediately after opening
    setTimeout(() => {
      document.getElementById('ai-drawer-send-btn')?.click();
    }, 80);
  });

  // Drawer tab switching (Beat Producer vs Audio Generator)
  document.querySelectorAll('.ai-drawer-tab').forEach(tabBtn => {
    tabBtn.addEventListener('click', () => {
      document.querySelectorAll('.ai-drawer-tab').forEach(b => b.classList.remove('active'));
      tabBtn.classList.add('active');
      const view = tabBtn.dataset.view || 'producer';
      document.querySelectorAll('.ai-drawer-pane').forEach(p => {
        p.classList.toggle('active', p.id === `ai-drawer-${view}-pane`);
      });
    });
  });

  // Quick prompt chips
  document.querySelectorAll('.ai-quick-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const promptText = chip.dataset.prompt || chip.textContent.trim();
      if (promptText === 'Counter-Melody') {
        this.generateCounterMelody();
        return;
      }
      const activePane = document.querySelector('.ai-drawer-pane.active');
      if (activePane && activePane.id === 'ai-drawer-music-pane') {
        const input = document.getElementById('ai-drawer-music-prompt-input');
        if (input) {
          input.value = promptText;
          document.getElementById('ai-drawer-music-gen-btn')?.click();
        }
      } else {
        const input = document.getElementById('ai-drawer-prompt-input');
        if (input) {
          input.value = promptText;
          document.getElementById('ai-drawer-send-btn')?.click();
        }
      }
    });
  });

  // Beat Producer Produce action
  const handleProduceBeat = async () => {
    const input = document.getElementById('ai-drawer-prompt-input');
    const sendBtn = document.getElementById('ai-drawer-send-btn');
    const chatHistory = document.getElementById('ai-drawer-chat-history');
    if (!input || !chatHistory) return;

    const userPrompt = input.value.trim() || 'Trap beat with rolling 808s and punchy drums';
    input.value = '';

    // Append user message
    const userMsg = document.createElement('div');
    userMsg.className = 'ai-chat-msg user';
    userMsg.innerHTML = `<div class="ai-msg-sender">You</div><div class="ai-msg-text">${safeEscape(userPrompt)}</div>`;
    chatHistory.appendChild(userMsg);

    // Append AI loading message
    const aiMsg = document.createElement('div');
    aiMsg.className = 'ai-chat-msg ai loading';
    aiMsg.innerHTML = `<div class="ai-msg-sender">Max AI Producer</div><div class="ai-msg-text">Cooking up "${safeEscape(userPrompt)}"...</div>`;
    chatHistory.appendChild(aiMsg);
    chatHistory.scrollTop = chatHistory.scrollHeight;

    if (sendBtn) {
      sendBtn.disabled = true;
      sendBtn.textContent = '...';
    }

    try {
      if (this.aiProducer && typeof this.aiProducer.produce === 'function') {
        const res = await this.aiProducer.produce(userPrompt, this.sequencer, this.audioEngine, {
          onStatus: (st) => {
            const textEl = aiMsg.querySelector('.ai-msg-text');
            if (textEl) textEl.textContent = `Status: ${st}...`;
          }
        });
        const textEl = aiMsg.querySelector('.ai-msg-text');
        if (textEl) {
          textEl.textContent = res.message || `Produced ${userPrompt}! Check the Channel Rack and Piano Roll.`;
        }
      } else {
        await this.generateAIDrums(userPrompt);
        const textEl = aiMsg.querySelector('.ai-msg-text');
        if (textEl) textEl.textContent = `Generated drum groove and 808s for ${userPrompt}!`;
      }

      this._refreshChannelRack();
      if (this.pianoRoll) this.pianoRoll.render();
      if (this.playlist) this.playlist.syncWithChannels();
      if (!this.sequencer.isPlaying && typeof this.sequencer.play === 'function') this.sequencer.play();
      showToast('AI Beat generated and playing!');
    } catch (err) {
      console.error('[AI Producer Drawer] Error:', err);
      const textEl = aiMsg.querySelector('.ai-msg-text');
      if (textEl) textEl.textContent = `Could not produce: ${err.message}. Applying fallback groove.`;
      this.generateAIDrums('trap');
    } finally {
      if (sendBtn) {
        sendBtn.disabled = false;
        sendBtn.textContent = 'Produce';
      }
      chatHistory.scrollTop = chatHistory.scrollHeight;
    }
  };

  document.getElementById('ai-drawer-send-btn')?.addEventListener('click', handleProduceBeat);
  document.getElementById('ai-drawer-prompt-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleProduceBeat();
    }
  });

  // Audio Generator Synthesize action
  let lastSynthesizedBuffer = null;
  const handleSynthesizeAudio = async () => {
    const input = document.getElementById('ai-drawer-music-prompt-input');
    const genBtn = document.getElementById('ai-drawer-music-gen-btn');
    const statusEl = document.getElementById('ai-drawer-music-status');
    const player = document.getElementById('ai-drawer-audio-player');
    const insertBtn = document.getElementById('ai-drawer-insert-audio-btn');

    const promptText = input?.value.trim() || 'chill lofi piano chords with vinyl warmth';
    if (statusEl) statusEl.textContent = `Synthesizing neural audio: "${promptText}"...`;
    if (genBtn) {
      genBtn.disabled = true;
      genBtn.textContent = '...';
    }

    try {
      if (this.musicAI && typeof this.musicAI.generate === 'function') {
        const res = await this.musicAI.generate(promptText, {
          duration: 8,
          onStatus: (st) => {
            if (statusEl) statusEl.textContent = `Synthesizing: ${st}...`;
          }
        });
        lastSynthesizedBuffer = res.buffer || null;
        if (statusEl) statusEl.textContent = 'Generated 8s audio preview!';
        if (player && res.url) {
          player.src = res.url;
          player.style.display = 'block';
          try { player.play(); } catch (_) {}
        }
        if (insertBtn) insertBtn.style.display = 'block';
      } else {
        if (statusEl) statusEl.textContent = 'Music AI engine ready.';
      }
    } catch (err) {
      console.error('[AI Audio Drawer] Error:', err);
      if (statusEl) statusEl.textContent = `Synthesis error: ${err.message}`;
    } finally {
      if (genBtn) {
        genBtn.disabled = false;
        genBtn.textContent = 'Synthesize';
      }
    }
  };

  document.getElementById('ai-drawer-music-gen-btn')?.addEventListener('click', handleSynthesizeAudio);
  document.getElementById('ai-drawer-music-prompt-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSynthesizeAudio();
    }
  });

  document.getElementById('ai-drawer-insert-audio-btn')?.addEventListener('click', () => {
    if (!lastSynthesizedBuffer) {
      showToast('No audio buffer to insert');
      return;
    }
    const input = document.getElementById('ai-drawer-music-prompt-input');
    const name = input?.value.trim() ? input.value.trim().slice(0, 16) : 'AI Audio Stem';
    const newCh = {
      name: name,
      color: '#ec4899',
      type: 'audio',
      sampleFileName: `${name}.wav`,
      audioBuffer: lastSynthesizedBuffer,
      volume: 0.85,
      pan: 0,
      muted: false,
      solo: false,
      isPaused: false,
      steps: new Array(this.sequencer.steps || 16).fill(false),
      velocity: new Array(this.sequencer.steps || 16).fill(0.85),
      notes: []
    };
    newCh.steps[0] = true;
    this.sequencer.channels.push(newCh);
    this._buildChannelRack();
    if (this.playlist) this.playlist.syncWithChannels();
    showToast(`Inserted "${name}" into Channel Rack!`);
  });
};

// ── Rack Bar Quick Toggles & AI Drums ───────────────────────────
FLStudioApp.prototype._bindRackQuickBarToggles = function() {
  document.querySelectorAll('.rack-bar-toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const bars = parseInt(btn.dataset.bars, 10) || 1;
      const steps = bars * 16;
      this.setPatternLength(steps);
      document.querySelectorAll('.rack-bar-toggle-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  const aiDrumsBtn = document.getElementById('rack-btn-ai-drums');
  if (aiDrumsBtn) {
    aiDrumsBtn.addEventListener('click', () => {
      this.generateAIDrums();
    });
  }

  const clearPatternBtn = document.getElementById('rack-btn-clear-pattern');
  if (clearPatternBtn) {
    clearPatternBtn.addEventListener('click', () => {
      this.clearCurrentPattern();
    });
  }
};

// ── Playlist Auto-Arrange Song (48 Bars) ────────────────────────
FLStudioApp.prototype._bindPlaylistAutoArrange = function() {
  const btn = document.getElementById('pl-auto-arrange-btn');
  if (btn) {
    btn.addEventListener('click', () => this.autoArrangeSong());
  }
};

FLStudioApp.prototype.autoArrangeSong = function() {
  if (!this.playlist) return;

  // 48 Bars full timeline
  this.playlist.setBars(48);

  const channels = this.sequencer.channels;
  const kickIdx = channels.findIndex(c => (c.name || '').toLowerCase().includes('kick'));
  const snareIdx = channels.findIndex(c => {
    const n = (c.name || '').toLowerCase();
    return n.includes('snare') || n.includes('clap') || n.includes('rim');
  });
  const hatIdx = channels.findIndex(c => {
    const n = (c.name || '').toLowerCase();
    return n.includes('hat') || n.includes('hh') || n.includes('shaker');
  });
  const bassIdx = channels.findIndex(c => {
    const n = (c.name || '').toLowerCase();
    return n.includes('808') || n.includes('bass') || n.includes('sub');
  });
  const chordsIdx = channels.findIndex(c => {
    const n = (c.name || '').toLowerCase();
    return n.includes('key') || n.includes('piano') || n.includes('chord') || n.includes('rhodes');
  });
  const leadIdx = channels.findIndex((c, i) => {
    const n = (c.name || '').toLowerCase();
    return i !== chordsIdx && (n.includes('lead') || n.includes('synth') || n.includes('pluck') || n.includes('bell'));
  });

  let crashIdx = channels.findIndex(c => {
    const n = (c.name || '').toLowerCase();
    return n.includes('crash') || n.includes('riser') || n.includes('fx');
  });

  if (crashIdx === -1) {
    const crashCh = {
      name: 'Crash / Riser',
      color: '#f59e0b',
      type: 'drum',
      soundType: 'crash',
      volume: 0.75,
      pan: 0,
      muted: false,
      solo: false,
      isPaused: false,
      steps: new Array(this.sequencer.steps || 16).fill(false),
      velocity: new Array(this.sequencer.steps || 16).fill(0.85),
      notes: []
    };
    crashCh.steps[0] = true;
    channels.push(crashCh);
    crashIdx = channels.length - 1;
    this._buildChannelRack();
  } else {
    channels[crashIdx].steps[0] = true;
  }

  if (this.playlist) this.playlist.syncWithChannels();

  const blocksByRole = {
    hat: [
      { bar: 0, length: 8 },
      { bar: 8, length: 8 },
      { bar: 16, length: 8 },
      { bar: 24, length: 8 },
      { bar: 32, length: 8 },
      { bar: 40, length: 8 },
    ],
    chords: [
      { bar: 0, length: 8 },
      { bar: 8, length: 8 },
      { bar: 32, length: 8 },
      { bar: 40, length: 8 },
    ],
    kick: [
      { bar: 8, length: 8 },
      { bar: 16, length: 8 },
      { bar: 24, length: 8 },
      { bar: 32, length: 8 },
    ],
    snare: [
      { bar: 8, length: 8 },
      { bar: 16, length: 8 },
      { bar: 24, length: 8 },
      { bar: 32, length: 8 },
    ],
    bass: [
      { bar: 8, length: 8 },
      { bar: 16, length: 8 },
      { bar: 24, length: 8 },
      { bar: 32, length: 8 },
      { bar: 40, length: 8 },
    ],
    lead: [
      { bar: 8, length: 8 },
      { bar: 32, length: 8 },
    ],
    crash: [
      { bar: 0, length: 1 },
      { bar: 8, length: 1 },
      { bar: 16, length: 1 },
      { bar: 32, length: 1 },
      { bar: 40, length: 1 },
    ]
  };

  this.playlist.tracks.forEach(t => t.blocks = []);

  const assignBlocks = (chIdx, blocks) => {
    if (chIdx >= 0 && this.playlist.tracks[chIdx]) {
      this.playlist.tracks[chIdx].blocks = blocks.map(b => ({
        ...b,
        patternName: b.patternName || (
          b.bar < 8 ? 'Pattern A' : (b.bar < 16 ? 'Pattern B' : (b.bar < 32 ? 'Pattern C' : (b.bar < 40 ? 'Pattern D' : 'Pattern B')))
        )
      }));
    }
  };

  // Populate distinct musical pattern variations A-D before arranging Song Mode blocks
  const seq = this.sequencer;
  if (seq && typeof seq._snapshotActivePattern === 'function' && typeof seq.switchPattern === 'function') {
    const origPat = seq.patternName || 'Pattern A';
    seq.patterns = seq.patterns || {};
    seq.patterns['Pattern B'] = seq._snapshotActivePattern();
    seq.patterns['Pattern B'].patternName = 'Pattern B';

    // Pattern A: Intro (keys + hats only)
    const patA = JSON.parse(JSON.stringify(seq.patterns['Pattern B']));
    patA.patternName = 'Pattern A';
    patA.channels.forEach(c => {
      if (/kick|snare|clap|bass|tom|lead/i.test(c.name)) { c.steps.fill(false); c.notes = []; }
    });
    seq.patterns['Pattern A'] = patA;

    // Pattern C: Verse (groove + bass + keys, spare lead)
    const patC = JSON.parse(JSON.stringify(seq.patterns['Pattern B']));
    patC.patternName = 'Pattern C';
    patC.channels.forEach(c => {
      if (/lead/i.test(c.name)) { c.steps.fill(false); c.notes = []; }
      if (/hi-hat o/i.test(c.name)) c.steps.fill(false);
    });
    seq.patterns['Pattern C'] = patC;

    // Pattern D: Breakdown/Bridge (keys + perc + halftime snare)
    const patD = JSON.parse(JSON.stringify(seq.patterns['Pattern B']));
    patD.patternName = 'Pattern D';
    patD.channels.forEach(c => {
      if (/kick|hi-hat/i.test(c.name)) c.steps.fill(false);
      if (/snare|clap/i.test(c.name)) { c.steps.fill(false); c.steps[8] = true; }
    });
    seq.patterns['Pattern D'] = patD;
    seq.patternName = origPat;
  }

  assignBlocks(hatIdx >= 0 ? hatIdx : 2, blocksByRole.hat);
  assignBlocks(chordsIdx >= 0 ? chordsIdx : 4, blocksByRole.chords);
  assignBlocks(kickIdx >= 0 ? kickIdx : 0, blocksByRole.kick);
  assignBlocks(snareIdx >= 0 ? snareIdx : 1, blocksByRole.snare);
  assignBlocks(bassIdx >= 0 ? bassIdx : 3, blocksByRole.bass);
  if (leadIdx >= 0) assignBlocks(leadIdx, blocksByRole.lead);
  assignBlocks(crashIdx, blocksByRole.crash);

  this.playlist.sectionMarkers = [
    { bar: 0, length: 8, name: 'INTRO', color: 'rgba(59, 130, 246, 0.15)', borderColor: 'rgba(59, 130, 246, 0.5)' },
    { bar: 8, length: 8, name: 'HOOK', color: 'rgba(239, 68, 68, 0.15)', borderColor: 'rgba(239, 68, 68, 0.5)' },
    { bar: 16, length: 16, name: 'VERSE', color: 'rgba(16, 185, 129, 0.15)', borderColor: 'rgba(16, 185, 129, 0.5)' },
    { bar: 32, length: 8, name: 'CHORUS', color: 'rgba(239, 68, 68, 0.15)', borderColor: 'rgba(239, 68, 68, 0.5)' },
    { bar: 40, length: 8, name: 'OUTRO', color: 'rgba(168, 85, 247, 0.15)', borderColor: 'rgba(168, 85, 247, 0.5)' }
  ];

  this.sequencer.setPlaybackMode('song');
  const songModeBtn = document.getElementById('mode-song') || document.getElementById('play-mode-song');
  const patModeBtn = document.getElementById('mode-pattern') || document.getElementById('play-mode-pat');
  if (songModeBtn) songModeBtn.classList.add('active');
  if (patModeBtn) patModeBtn.classList.remove('active');

  this._switchTab('playlist');
  this.playlist.render();
  showToast('Auto-Arranged 48-Bar Song Structure (Intro • Hook • Verse • Chorus • Outro)');
};

FLStudioApp.prototype.generateAIDrums = async function(genre) {
  if (!genre) {
    const activeGenreCard = document.querySelector('.quick-genre-card.active');
    genre = activeGenreCard ? (activeGenreCard.dataset.genre || 'trap') : 'trap';
  }
  const g = String(genre).toLowerCase().replace('-', '');

  showToast(`Generating ${genre.toUpperCase()} beat with AI Producer...`);

  // If AI Producer is active, use full intelligent generation
  if (this.aiProducer && typeof this.aiProducer.produce === 'function') {
    try {
      await this.aiProducer.produce(`${genre} beat with punchy drums and 808 bass`, this.sequencer, this.audioEngine);
      this._refreshChannelRack();
      if (this.pianoRoll) this.pianoRoll.render();
      if (this.playlist) this.playlist.syncWithChannels();
      if (!this.sequencer.isPlaying && typeof this.sequencer.play === 'function') this.sequencer.play();
      showToast(`AI generated ${genre.toUpperCase()} beat!`);
      return;
    } catch (e) {
      console.warn('AI Producer produce failed, using procedural fallback:', e);
    }
  }

  // Robust non-repetitive procedural groove generator across Kick, Snare, Hi-Hat, and 808
  // Use truly random variation so each press sounds different
  this._drumVarIdx = (this._drumVarIdx || 0) + 1;
  const _prev = (this._drumVarIdx - 1) % 8;
  let _r = Math.floor(Math.random() * 7);
  if (_r >= _prev) _r++; // skip previous to avoid instant repetition
  const v = _r % 8;

  const kickIdx = this.sequencer.channels.findIndex(c => (c.name || '').toLowerCase().includes('kick'));
  const snareIdx = this.sequencer.channels.findIndex(c => {
    const n = (c.name || '').toLowerCase();
    return n.includes('snare') || n.includes('clap') || n.includes('rim');
  });
  const hatIdx = this.sequencer.channels.findIndex(c => {
    const n = (c.name || '').toLowerCase();
    return n.includes('hat') || n.includes('hh') || n.includes('shaker');
  });
  const bassIdx = this.sequencer.channels.findIndex(c => {
    const n = (c.name || '').toLowerCase();
    return n.includes('808') || n.includes('bass') || n.includes('sub');
  });

  const totalSteps = this.sequencer.steps || 16;

  [kickIdx, snareIdx, hatIdx].forEach(idx => {
    if (idx >= 0 && this.sequencer.channels[idx]) {
      this.sequencer.channels[idx].steps.fill(false);
    }
  });

  const setSteps = (chIdx, stepList) => {
    if (chIdx >= 0 && this.sequencer.channels[chIdx]) {
      stepList.forEach(s => {
        for (let offset = 0; offset < totalSteps; offset += 16) {
          if (s + offset < totalSteps) this.sequencer.channels[chIdx].steps[s + offset] = true;
        }
      });
    }
  };

  if (g.includes('boombap') || g.includes('boom')) {
    const kPatterns = [
      [0, 10], [0, 6, 10], [0, 8, 11], [0, 3, 10],
      [0, 5, 10], [0, 9, 12], [0, 7, 11, 14], [0, 4, 8, 12]
    ];
    const sPatterns = [
      [4, 12], [4, 12, 15], [4, 12], [4, 11, 12],
      [4, 13], [3, 12], [4, 12, 14], [5, 12, 15]
    ];
    const hPatterns = [
      [0, 2, 4, 6, 8, 10, 12, 14],
      [0, 2, 4, 6, 7, 8, 10, 12, 14, 15],
      [0, 1, 2, 4, 6, 8, 9, 10, 12, 14],
      [0, 4, 8, 12],
      [0, 3, 6, 9, 12],
      [0, 2, 5, 8, 10, 13],
      [0, 2, 4, 8, 10, 12],
      [1, 3, 5, 7, 9, 11, 13, 15]
    ];
    setSteps(kickIdx  >= 0 ? kickIdx  : 0, kPatterns[v % kPatterns.length]);
    setSteps(snareIdx >= 0 ? snareIdx : 1, sPatterns[v % sPatterns.length]);
    setSteps(hatIdx   >= 0 ? hatIdx   : 2, hPatterns[v % hPatterns.length]);
  } else if (g.includes('drill')) {
    const kPatterns = [
      [0, 6, 10], [0, 7, 10, 14], [0, 10, 13], [0, 6, 11],
      [0, 5, 9, 13], [0, 8, 11, 14], [0, 6, 10, 15], [0, 7, 12]
    ];
    const sPatterns = [
      [6, 12], [6, 12, 15], [6, 12], [5, 12],
      [7, 12], [6, 11, 15], [5, 11, 14], [6, 13]
    ];
    const hPatterns = [
      [0, 3, 6, 9, 12, 14],
      [0, 2, 3, 6, 8, 9, 12, 14, 15],
      [0, 3, 5, 6, 9, 11, 12, 14],
      [0, 1, 3, 6, 7, 9, 12, 13, 14],
      [0, 2, 4, 6, 8, 10, 12, 14],
      [0, 3, 6, 9, 10, 12, 15],
      [1, 3, 5, 7, 9, 11, 13],
      [0, 2, 5, 7, 9, 12, 14]
    ];
    setSteps(kickIdx  >= 0 ? kickIdx  : 0, kPatterns[v % kPatterns.length]);
    setSteps(snareIdx >= 0 ? snareIdx : 1, sPatterns[v % sPatterns.length]);
    setSteps(hatIdx   >= 0 ? hatIdx   : 2, hPatterns[v % hPatterns.length]);
  } else if (g.includes('house')) {
    const kPatterns = [
      [0, 4, 8, 12], [0, 4, 8, 12], [0, 4, 8, 12, 14], [0, 4, 8, 12],
      [0, 4, 8, 11, 12], [0, 4, 7, 8, 12], [0, 4, 8, 13], [0, 4, 8, 12, 15]
    ];
    const sPatterns = [
      [4, 12], [4, 12], [4, 12, 15], [4, 11, 12],
      [2, 10], [4, 10, 12], [4, 12, 14], [3, 11]
    ];
    const hPatterns = [
      [2, 6, 10, 14],
      [0, 2, 4, 6, 8, 10, 12, 14],
      [2, 6, 10, 14],
      [2, 4, 6, 10, 12, 14],
      [0, 4, 8, 12],
      [1, 3, 5, 7, 9, 11, 13, 15],
      [2, 4, 6, 8, 10, 12, 14],
      [0, 2, 6, 8, 10, 14]
    ];
    setSteps(kickIdx  >= 0 ? kickIdx  : 0, kPatterns[v % kPatterns.length]);
    setSteps(snareIdx >= 0 ? snareIdx : 1, sPatterns[v % sPatterns.length]);
    setSteps(hatIdx   >= 0 ? hatIdx   : 2, hPatterns[v % hPatterns.length]);
  } else if (g.includes('lofi') || g.includes('lo-fi') || g.includes('chill')) {
    const kPatterns = [
      [0, 9], [0, 11], [0, 7, 11], [0, 6, 10],
      [0, 10, 13], [0, 8, 12], [0, 5, 9], [0, 7, 14]
    ];
    const sPatterns = [
      [4, 12], [4, 13], [4, 12, 15], [5, 12],
      [4, 11], [4, 12, 14], [3, 11], [4, 13, 15]
    ];
    const hPatterns = [
      [0, 3, 6, 9, 12],
      [0, 4, 8, 12],
      [0, 2, 6, 10, 14],
      [0, 3, 8, 11],
      [0, 5, 10],
      [2, 7, 12],
      [0, 4, 7, 11],
      [1, 6, 11]
    ];
    setSteps(kickIdx  >= 0 ? kickIdx  : 0, kPatterns[v % kPatterns.length]);
    setSteps(snareIdx >= 0 ? snareIdx : 1, sPatterns[v % sPatterns.length]);
    setSteps(hatIdx   >= 0 ? hatIdx   : 2, hPatterns[v % hPatterns.length]);
  } else if (g.includes('phonk')) {
    const kPatterns = [
      [0, 6, 10, 14], [0, 5, 10, 13], [0, 7, 10], [0, 8, 11, 14],
      [0, 6, 9, 14], [0, 4, 10, 15], [0, 7, 11, 13], [0, 5, 12]
    ];
    const sPatterns = [
      [4, 12], [4, 10, 12], [3, 12, 15], [4, 11],
      [4, 12, 14], [5, 12], [4, 10, 15], [3, 11, 14]
    ];
    const hPatterns = [
      [0, 2, 4, 6, 8, 10, 12, 14],
      [0, 1, 3, 4, 6, 7, 9, 10, 12, 13, 15],
      [0, 2, 4, 6, 8, 10, 11, 12, 14, 15],
      [0, 1, 2, 4, 6, 8, 9, 10, 12, 14],
      [0, 3, 6, 8, 11, 14],
      [0, 2, 5, 8, 10, 13],
      [1, 3, 5, 8, 9, 12, 14],
      [0, 2, 4, 7, 9, 12, 14]
    ];
    setSteps(kickIdx  >= 0 ? kickIdx  : 0, kPatterns[v % kPatterns.length]);
    setSteps(snareIdx >= 0 ? snareIdx : 1, sPatterns[v % sPatterns.length]);
    setSteps(hatIdx   >= 0 ? hatIdx   : 2, hPatterns[v % hPatterns.length]);
  } else {
    // Trap / default variations — 8 unique grooves
    const kPatterns = [
      [0, 7, 10],
      [0, 6, 11, 14],
      [0, 8, 10, 13],
      [0, 3, 7, 10],
      [0, 5, 9, 14],
      [0, 6, 8, 11, 15],
      [0, 4, 10, 13],
      [0, 7, 9, 12]
    ];
    const sPatterns = [
      [8],
      [8, 15],
      [4, 12],
      [8, 14],
      [4, 10, 15],
      [4, 12, 14],
      [8, 13],
      [4, 11, 15]
    ];
    const hPatterns = [
      [0, 2, 4, 6, 8, 10, 12, 14],
      [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14, 15],
      [0, 2, 4, 6, 8, 10, 11, 12, 14],
      [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15],
      [0, 2, 6, 8, 10, 14],
      [0, 3, 6, 9, 12, 15],
      [0, 2, 4, 8, 10, 12],
      [1, 3, 5, 7, 9, 11, 13, 15]
    ];
    setSteps(kickIdx  >= 0 ? kickIdx  : 0, kPatterns[v % kPatterns.length]);
    setSteps(snareIdx >= 0 ? snareIdx : 1, sPatterns[v % sPatterns.length]);
    setSteps(hatIdx   >= 0 ? hatIdx   : 2, hPatterns[v % hPatterns.length]);
  }

  if (bassIdx >= 0 && this.sequencer.channels[bassIdx]) {
    const bassCh = this.sequencer.channels[bassIdx];
    bassCh.steps.fill(false);
    const bPatterns = [
      [0, 6, 10], [0, 7, 11], [0, 6, 12, 14], [0, 4, 8, 10],
      [0, 5, 9, 13], [0, 8, 12], [0, 3, 7, 11, 14], [0, 6, 9, 15]
    ];
    const bHits = bPatterns[v % bPatterns.length];
    bHits.forEach(s => { if (s < totalSteps) bassCh.steps[s] = true; });
  }

  this._refreshChannelRack();
  if (this.pianoRoll) this.pianoRoll.render();
  if (this.playlist) this.playlist.syncWithChannels();
  if (!this.sequencer.isPlaying && typeof this.sequencer.play === 'function') this.sequencer.play();
  const grooveNames = ['Original','Swung','Syncopated','Shuffled','Offbeat','Polyrhythmic','Ghost-Note','Triplet'];
  showToast(`AI generated ${genre.toUpperCase()} beat — ${grooveNames[v % grooveNames.length]} groove`);
};

FLStudioApp.prototype.clearCurrentPattern = function() {
  if (!this.sequencer) return;
  this.sequencer.clearPattern();
  this._refreshChannelRack();
  if (this.pianoRoll) this.pianoRoll.render();
  if (this.playlist) this.playlist.syncWithChannels();
  showToast('Pattern cleared: all steps and notes erased');
};

FLStudioApp.prototype.generateCounterMelody = function() {
  if (!this.pianoRoll) return;

  // Determine active channel in Piano Roll
  let chIdx = this.pianoRoll.channelIdx;
  let ch = this.sequencer.channels[chIdx];

  // If the active channel is a drum (Kick, Snare, Hat, Perc, Clap) or has type 'drum',
  // automatically find or switch to a melodic channel (Lead, Keys, Piano, Synth, Bass)
  const isDrumChannel = (channel) => {
    if (!channel) return true;
    if (channel.type === 'drum') return true;
    const n = (channel.name || '').toLowerCase();
    return n.includes('kick') || n.includes('snare') || n.includes('clap') ||
           n.includes('hat') || n.includes('hh') || n.includes('tom') ||
           n.includes('perc') || n.includes('rim') || n.includes('cymbal') || n.includes('shaker');
  };

  if (isDrumChannel(ch)) {
    let melodicIdx = this.sequencer.channels.findIndex(c => {
      const n = (c.name || '').toLowerCase();
      return n.includes('lead') || n.includes('key') || n.includes('piano') ||
             n.includes('synth') || n.includes('rhodes') || n.includes('pluck') ||
             n.includes('bell') || n.includes('flute') || n.includes('strings');
    });

    if (melodicIdx === -1) {
      melodicIdx = this.sequencer.channels.findIndex(c => {
        const n = (c.name || '').toLowerCase();
        return n.includes('bass') || n.includes('808') || n.includes('sub');
      });
    }

    if (melodicIdx === -1) {
      const newCh = {
        name: 'Lead Synth',
        color: '#a3e635',
        type: 'synth',
        volume: 0.85,
        pan: 0,
        muted: false,
        solo: false,
        isPaused: false,
        steps: new Array(this.sequencer.steps || 16).fill(false),
        velocity: new Array(this.sequencer.steps || 16).fill(0.85),
        notes: []
      };
      this.sequencer.channels.push(newCh);
      melodicIdx = this.sequencer.channels.length - 1;
      this._buildChannelRack();
    }

    chIdx = melodicIdx;
    ch = this.sequencer.channels[chIdx];
    this.pianoRoll.setChannel(chIdx);
    const channelSelect = document.getElementById('pr-channel-select');
    if (channelSelect) channelSelect.value = String(chIdx);
  }

  // Determine Key and Scale
  const extras = window.flPianoExtras || {};
  const rootSelect = document.getElementById('pr-scale-root');
  const typeSelect = document.getElementById('pr-scale-type');
  const rootName = (rootSelect ? rootSelect.value : null) || extras.scaleRoot || 'C';
  const scaleType = (typeSelect ? typeSelect.value : null) || extras.scaleType || 'Minor';

  const noteNames = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  const rootPitchClass = Math.max(0, noteNames.indexOf(rootName));
  const isMajor = (scaleType || '').toLowerCase().includes('major');
  const scaleIntervals = isMajor
    ? [0, 2, 4, 5, 7, 9, 11]
    : [0, 2, 3, 5, 7, 8, 10];

  const totalSteps = this.sequencer.steps || 16;
  const isBass = (ch.name || '').toLowerCase().includes('bass');
  const baseOctave = isBass ? 2 : 4;
  const baseMidi = baseOctave * 12 + rootPitchClass;

  // Generate expressive, non-repetitive counter-melody motifs
  ch.notes = [];

  const bars = Math.max(1, Math.floor(totalSteps / 16));
  const stepsPerBar = 16;

  this._melodyVarIdx = (this._melodyVarIdx || 0) + 1;
  const mVar = this._melodyVarIdx;

  const motifProfiles = [
    // 0: Ascending Statement: root -> 3rd -> 5th -> 7th
    [ { step: 0, deg: 0, len: 1.5, vel: 0.9 },
      { step: 3, deg: 2, len: 1.0, vel: 0.8 },
      { step: 6, deg: 4, len: 1.5, vel: 0.85 },
      { step: 10, deg: 6, len: 1.0, vel: 0.75 },
      { step: 12, deg: 4, len: 2.0, vel: 0.8 } ],

    // 1: Tension & Leap: 4th -> 5th -> octave leap -> 5th
    [ { step: 0, deg: 3, len: 1.5, vel: 0.85 },
      { step: 3, deg: 4, len: 1.0, vel: 0.8 },
      { step: 6, deg: 7, len: 1.5, vel: 0.9 },
      { step: 10, deg: 5, len: 1.0, vel: 0.75 },
      { step: 12, deg: 2, len: 2.0, vel: 0.8 } ],

    // 2: Fast Syncopated Run: 5th -> 6th -> 7th -> 5th -> 3rd -> 2nd
    [ { step: 0, deg: 4, len: 1.0, vel: 0.85 },
      { step: 2, deg: 5, len: 1.0, vel: 0.8 },
      { step: 4, deg: 6, len: 1.5, vel: 0.9 },
      { step: 8, deg: 4, len: 1.0, vel: 0.8 },
      { step: 11, deg: 2, len: 1.0, vel: 0.75 },
      { step: 14, deg: 1, len: 1.5, vel: 0.8 } ],

    // 3: Warm Resolution: resolving to tonic root
    [ { step: 0, deg: 2, len: 1.5, vel: 0.85 },
      { step: 4, deg: 1, len: 1.0, vel: 0.8 },
      { step: 6, deg: 0, len: 2.5, vel: 0.95 },
      { step: 12, deg: 0, len: 3.0, vel: 0.9 } ],

    // 4: Call Hook: high 7th/8th octave descent to 3rd
    [ { step: 0, deg: 7, len: 2.0, vel: 0.95 },
      { step: 4, deg: 6, len: 1.0, vel: 0.8 },
      { step: 6, deg: 4, len: 1.5, vel: 0.85 },
      { step: 10, deg: 2, len: 1.0, vel: 0.75 },
      { step: 12, deg: 0, len: 2.5, vel: 0.9 } ],

    // 5: Rhythmic Bounce: syncopated stabs on offbeats
    [ { step: 2, deg: 2, len: 0.75, vel: 0.85 },
      { step: 5, deg: 4, len: 0.75, vel: 0.8 },
      { step: 8, deg: 5, len: 1.0, vel: 0.9 },
      { step: 11, deg: 4, len: 0.75, vel: 0.75 },
      { step: 14, deg: 2, len: 1.5, vel: 0.85 } ],

    // 6: Arpeggiated Waves: 1st -> 3rd -> 5th -> 8th rolling
    [ { step: 0, deg: 0, len: 1.0, vel: 0.85 },
      { step: 2, deg: 2, len: 1.0, vel: 0.8 },
      { step: 4, deg: 4, len: 1.0, vel: 0.85 },
      { step: 6, deg: 7, len: 1.5, vel: 0.9 },
      { step: 10, deg: 4, len: 1.0, vel: 0.75 },
      { step: 12, deg: 2, len: 2.0, vel: 0.85 } ],

    // 7: Harmonic Climax: 9th / 7th suspense resolving into 5th
    [ { step: 0, deg: 8, len: 2.0, vel: 0.95 },
      { step: 4, deg: 7, len: 1.5, vel: 0.85 },
      { step: 8, deg: 5, len: 1.5, vel: 0.9 },
      { step: 12, deg: 4, len: 2.5, vel: 0.85 } ]
  ];

  for (let b = 0; b < bars; b++) {
    const profileIdx = (mVar * 2 + b) % motifProfiles.length;
    const profile = motifProfiles[profileIdx];
    const barOffset = b * stepsPerBar;

    profile.forEach(noteEvt => {
      const noteStep = barOffset + noteEvt.step;
      if (noteStep < totalSteps) {
        const deg = noteEvt.deg;
        const octOffset = Math.floor(deg / 7);
        const pitchInScale = scaleIntervals[deg % 7];
        const midi = baseMidi + pitchInScale + octOffset * 12;

        ch.notes.push({
          step: noteStep,
          midi: Math.max(12, Math.min(84, midi)),
          length: Math.min(totalSteps - noteStep, noteEvt.len),
          velocity: noteEvt.vel
        });
      }
    });
  }

  this.sequencer.syncChannelStepsFromNotes(chIdx);
  this.pianoRoll.render();

  if (ch.notes.length > 0) {
    this.pianoRoll._previewNote(ch.notes[0].midi, 0.4, 0.9);
  }

  showToast(`AI Counter-Melody generated on ${ch.name} in ${rootName} ${scaleType}`);
};

// ── Native Desktop Application Integration ─────────────────────
FLStudioApp.prototype._initElectronIntegration = function() {
  if (typeof window === 'undefined' || !window.electronAPI) return;

  console.log('[Desktop App] Initializing Electron Native DAW Bridge...');

  // Auto-initialize audio engine immediately (no autoplay restriction in desktop app!)
  if (this.audioEngine && typeof this.audioEngine.init === 'function') {
    try {
      this.audioEngine.init();
      const banner = document.getElementById('ios-audio-banner');
      if (banner) banner.style.display = 'none';
    } catch (e) {
      console.warn('[Desktop App] AudioEngine auto-init:', e);
    }
  }

  // Visual status badge in titlebar
  const titlebar = document.getElementById('titlebar');
  if (titlebar) {
    const badge = document.createElement('div');
    badge.className = 'desktop-engine-badge';
    badge.style.cssText = 'background:rgba(34,197,94,0.15);border:1px solid rgba(34,197,94,0.4);color:#4ade80;font-size:9.5px;font-family:JetBrains Mono,monospace;font-weight:700;padding:2px 7px;border-radius:4px;display:inline-flex;align-items:center;gap:4px;margin-left:8px;letter-spacing:0.5px;';
    badge.innerHTML = '<span style="width:5px;height:5px;border-radius:50%;background:#22c55e;display:inline-block;"></span>DESKTOP APP • LOW LATENCY';
    const appTitle = titlebar.querySelector('.app-title');
    if (appTitle) appTitle.appendChild(badge);
  }

  // Hook Project Load event from native dialog
  window.electronAPI.onLoadProject((payload) => {
    if (payload && payload.data) {
      this.loadState(payload.data);
      if (payload.fileName) {
        showToast(`Loaded project "${payload.fileName}"`);
      }
    }
  });

  // Hook Audio Import event from native dialog
  window.electronAPI.onAudioImported((payload) => {
    if (payload && payload.buffer && window.soundImporter) {
      window.soundImporter._decodeAndAddAudioBuffer(payload.buffer, payload.fileName || 'Sample');
      showToast(`Imported audio "${payload.fileName}" to rack`);
    }
  });

  // Hook Native Menu Actions
  window.electronAPI.onMenuAction((action) => {
    switch (action) {
      case 'new-project':
        this.openQuickStartModal();
        break;
      case 'save-project':
      case 'save-project-as': {
        const state = this.serializeState();
        const fname = `${(this.currentProjectTitle || 'Project').replace(/[^a-zA-Z0-9_-]/g, '_')}.beyou`;
        window.electronAPI.saveProject(state, fname).then((res) => {
          if (!res.canceled && res.filePath) {
            showToast(`Saved project: ${res.filePath.split('/').pop()}`);
          }
        });
        break;
      }
      case 'export-wav':
      case 'export-stems':
        if (typeof this.exportAllStems === 'function') {
          this.exportAllStems();
        }
        break;
      case 'open-library':
        if (window.presetLibrary) window.presetLibrary.open();
        break;
      case 'undo':
        if (this.pianoRoll && typeof this.pianoRoll.undo === 'function') this.pianoRoll.undo();
        break;
      case 'redo':
        if (this.pianoRoll && typeof this.pianoRoll.redo === 'function') this.pianoRoll.redo();
        break;
      case 'clear-pattern':
        this.clearCurrentPattern();
        break;
      case 'toggle-play':
        this.togglePlay();
        break;
      case 'stop-play':
        this.sequencer.stop();
        break;
      case 'toggle-record':
        document.getElementById('transport-record')?.click();
        break;
      case 'toggle-metronome':
        this.sequencer.metronomeEnabled = !this.sequencer.metronomeEnabled;
        const metBtn = document.getElementById('transport-metronome');
        if (metBtn) metBtn.classList.toggle('active', this.sequencer.metronomeEnabled);
        showToast(this.sequencer.metronomeEnabled ? 'Metronome Enabled' : 'Metronome Disabled');
        break;
      case 'mode-pattern':
        this.sequencer.setPlaybackMode('pattern');
        document.getElementById('mode-pattern')?.classList.add('active');
        document.getElementById('mode-song')?.classList.remove('active');
        break;
      case 'mode-song':
        this.sequencer.setPlaybackMode('song');
        document.getElementById('mode-song')?.classList.add('active');
        document.getElementById('mode-pattern')?.classList.remove('active');
        break;
      case 'open-copilot':
        this.openAICopilot();
        break;
      case 'ai-beat':
        this.generateAIDrums();
        break;
      case 'ai-melody':
        this.generateAIMelody();
        break;
      case 'auto-arrange':
        this.autoArrangeSong();
        break;
      case 'toggle-eq':
        if (window.flParametricEQ) window.flParametricEQ.openModal();
        break;
      case 'toggle-soundgoodizer':
        if (window.flSoundgoodizer) window.flSoundgoodizer.openModal();
        break;
      default:
        break;
    }
  });

  // Hook Native Menu Tab switching
  window.electronAPI.onMenuTab((tab) => {
    this._switchTab(tab);
  });
};

// ── Global App Bootstrap (safe readyState execution) ───────────
function bootstrapFLStudioApp() {
  if (!window.app || window.app instanceof HTMLElement) {
    try {
      window.app = new FLStudioApp();
      const hasVisited = (typeof sessionStorage !== 'undefined') ? sessionStorage.getItem('beyou_visited') : '1';
      if (!hasVisited && !window.__HEADLESS_TEST__) {
        try { sessionStorage.setItem('beyou_visited', '1'); } catch (_) {}
        setTimeout(() => {
          if (window.app && typeof window.app.openQuickStartModal === 'function') {
            window.app.openQuickStartModal();
          }
        }, 350);
      }
    } catch (err) {
      console.error('Failed to initialize FLStudioApp:', err);
    }
  }
  return window.app;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrapFLStudioApp);
} else {
  // DOM is already parsed / interactive / complete
  bootstrapFLStudioApp();
}

window.bootstrapFLStudioApp = bootstrapFLStudioApp;


// ── Mobile Sidebar Drawer ────────────────────────────────────────────────────
(function initMobileSidebar() {
  const toggle  = document.getElementById('mobile-sidebar-toggle');
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  if (!toggle || !sidebar || !overlay) return;

  function openSidebar() {
    sidebar.classList.add('mobile-open');
    overlay.classList.add('visible');
    toggle.setAttribute('aria-expanded', 'true');
  }
  function closeSidebar() {
    sidebar.classList.remove('mobile-open');
    overlay.classList.remove('visible');
    toggle.setAttribute('aria-expanded', 'false');
  }

  toggle.addEventListener('click', () => {
    sidebar.classList.contains('mobile-open') ? closeSidebar() : openSidebar();
  });
  overlay.addEventListener('click', closeSidebar);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebar.classList.contains('mobile-open')) closeSidebar();
  });
})();

// ── iOS / Safari AudioContext Banner ────────────────────────────────────────
(function initIOSAudioBanner() {
  if (!('ontouchstart' in window) && !navigator.maxTouchPoints) return;
  const banner = document.getElementById('ios-audio-banner');
  if (!banner) return;

  function checkBanner() {
    const ctx = window.audioEngine && window.audioEngine._ctx;
    if (!ctx || ctx.state === 'suspended') {
      banner.classList.add('visible');
    } else {
      banner.classList.remove('visible');
    }
  }

  setTimeout(checkBanner, 1200);

  function onBannerTap() {
    const engine = window.audioEngine;
    if (engine) {
      if (!engine.initialized) engine.init();
      const ctx = engine._ctx;
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().then(() => banner.classList.remove('visible'));
      } else {
        banner.classList.remove('visible');
      }
    } else {
      banner.classList.remove('visible');
    }
  }

  banner.addEventListener('click', onBannerTap);
  banner.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') onBannerTap(); });

  ['click', 'touchstart', 'keydown'].forEach(evt => {
    window.addEventListener(evt, () => setTimeout(checkBanner, 400), { passive: true });
  });
})();
