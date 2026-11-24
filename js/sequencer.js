/**
 * BeYou Studio — Sequencer
 * BPM step sequencer with Web Audio lookahead scheduling, dynamic pattern length & swing
 */

class Sequencer {
  constructor(audioEngine) {
    this.engine = audioEngine;

    // Playback state
    this.isPlaying = false;
    this.isPaused = false;
    this.playbackMode = 'pattern'; // 'pattern' | 'song'
    this.bpm = 140;
    this.steps = 16;
    this.swing = 0; // 0.0 to 0.75 groove swing
    this.currentStep = 0;
    this.songStep = 0;
    this.lastAudibleStep = 0;
    this.lastAudibleSongStep = 0;
    this._stepTimeouts = [];

    // Scheduling config
    this.scheduleAheadTime = 0.12; // seconds to look ahead
    this.lookahead = 20;           // ms timer interval
    this._nextStepTime = 0;
    this._schedulerTimer = null;

    // Optional reference to Playlist for Song Mode arrangement playback
    this.playlist = null;

    // Channel data: array of channels
    // Each channel: { name, color, steps: bool[16], velocity: num[16], volume: 1, pan: 0, muted: false, solo: false, type: 'drum'|'synth', notes: [] }
    this.channels = this._buildDefaultChannels();

    // Pattern name
    this.patternName = 'Pattern A';
    this.patterns = {};
    this._undoStack = [];
    this._redoStack = [];
    this.metronomeEnabled = false;

    // Callbacks
    this.onStep = null;       // (stepIndex) => void
    this.onStop = null;       // () => void
    this.onPause = null;      // (currentStep, songStep) => void
    this.onResume = null;     // (currentStep, songStep) => void
    this.onPatternChange = null;

    // Piano roll channel index (which channel piano roll edits)
    this.pianoRollChannel = 6; // Bass by default
  }

  _buildDefaultChannels() {
    const numSteps = this.steps || 16;
    const make = (name, color, type = 'drum', defaults = [], instrument = 'kick') => {
      const steps = Array(numSteps).fill(false);
      const velocity = Array(numSteps).fill(0.82);
      defaults.forEach(i => { if (i < steps.length) steps[i] = true; });
      const reverbSend = instrument === 'rhodes' ? 0.24 : (instrument === 'supersaw' ? 0.18 : 0);
      const delaySend = instrument === 'supersaw' ? 0.14 : (instrument === 'rhodes' ? 0.08 : 0);
      return {
        name, color, instrument, steps, velocity, volume: 0.85, pan: 0,
        reverbSend, delaySend, muted: false, solo: false, isPaused: false,
        type, notes: [], filterFreq: 2000, filterRes: 1, audioBuffer: null
      };
    };

    const channels = [
      make('Kick',     '#ff4757', 'drum',  [0, 4, 8, 12],        'kick'),
      make('Clap',     '#ffa502', 'drum',  [4, 12],              'clap'),
      make('Hi-Hat C', '#2ed573', 'drum',  [0,2,4,6,8,10,12,14], 'hihat'),
      make('Hi-Hat O', '#1e90ff', 'drum',  [6, 14],              'hihat_open'),
      make('Snare',    '#ff6b81', 'drum',  [4, 12],              'snare'),
      make('Tom',      '#9b59b6', 'drum',  [10, 15],             'tom'),
      make('Bass',     '#00d2d3', 'synth', [0, 4, 8],            '808'),
      make('Keys',     '#a29bfe', 'synth', [0, 8],               'rhodes'),
      make('Lead',     '#ff9f43', 'synth', [0, 3, 6, 10, 12],    'supersaw'),
    ];

    const bassCh = channels.find(c => c.name === 'Bass');
    if (bassCh) {
      bassCh.notes = [
        { step: 0, midi: 36, length: 4, velocity: 0.9 },
        { step: 4, midi: 39, length: 3, velocity: 0.84 },
        { step: 8, midi: 43, length: 4, velocity: 0.88 },
      ];
    }
    const keysCh = channels.find(c => c.name === 'Keys');
    if (keysCh) {
      keysCh.notes = [
        { step: 0, midi: 60, length: 6, velocity: 0.72 },
        { step: 0, midi: 63, length: 6, velocity: 0.70 },
        { step: 0, midi: 67, length: 6, velocity: 0.70 },
        { step: 8, midi: 58, length: 6, velocity: 0.72 },
        { step: 8, midi: 62, length: 6, velocity: 0.70 },
        { step: 8, midi: 65, length: 6, velocity: 0.70 },
      ];
    }
    const leadCh = channels.find(c => c.name === 'Lead');
    if (leadCh) {
      leadCh.notes = [
        { step: 0,  midi: 72, length: 2, velocity: 0.82 },
        { step: 3,  midi: 75, length: 2, velocity: 0.76 },
        { step: 6,  midi: 79, length: 2, velocity: 0.84 },
        { step: 10, midi: 74, length: 2, velocity: 0.78 },
        { step: 12, midi: 72, length: 3, velocity: 0.85 },
      ];
    }
    return channels;
  }

  // ── Step time calculation ──────────────────────────────────────
  get stepDuration() {
    return (60 / this.bpm) / 4; // 16th note duration in seconds
  }

  setSwing(val) {
    this.swing = Math.max(0, Math.min(0.75, parseFloat(val) || 0));
  }

  // ── Pattern length & Extension ────────────────────────────────
  extendPattern(newSteps, options = {}) {
    const repeat = options.repeat !== undefined ? !!options.repeat : true;
    newSteps = Math.max(8, Math.min(128, parseInt(newSteps, 10) || 16));
    const oldSteps = this.steps;

    this.steps = newSteps;

    this.channels.forEach(ch => {
      const oldStepsArr = ch.steps || [];
      const oldVelArr = ch.velocity || [];
      const oldPitchArr = ch.stepPitch || [];
      const oldPanArr = ch.stepPan || [];
      const oldCutoffArr = ch.stepCutoff || [];

      const nextSteps = new Array(newSteps).fill(false);
      const nextVel = new Array(newSteps).fill(0.8);
      const nextPitch = new Array(newSteps).fill(0);
      const nextPan = new Array(newSteps).fill(0);
      const nextCutoff = new Array(newSteps).fill(2000);

      // Copy existing steps
      const copyLimit = Math.min(oldStepsArr.length, newSteps);
      for (let i = 0; i < copyLimit; i++) {
        nextSteps[i] = !!oldStepsArr[i];
        nextVel[i] = oldVelArr[i] !== undefined ? oldVelArr[i] : 0.8;
        nextPitch[i] = oldPitchArr[i] !== undefined ? oldPitchArr[i] : 0;
        nextPan[i] = oldPanArr[i] !== undefined ? oldPanArr[i] : 0;
        nextCutoff[i] = oldCutoffArr[i] !== undefined ? oldCutoffArr[i] : 2000;
      }

      // If extending and repeat is true, duplicate pattern cyclically
      if (newSteps > oldSteps && repeat && oldSteps > 0) {
        for (let i = oldSteps; i < newSteps; i++) {
          const src = i % oldSteps;
          nextSteps[i] = !!oldStepsArr[src];
          nextVel[i] = oldVelArr[src] !== undefined ? oldVelArr[src] : 0.8;
          nextPitch[i] = oldPitchArr[src] !== undefined ? oldPitchArr[src] : 0;
          nextPan[i] = oldPanArr[src] !== undefined ? oldPanArr[src] : 0;
          nextCutoff[i] = oldCutoffArr[src] !== undefined ? oldCutoffArr[src] : 2000;
        }

        // Duplicate synth piano roll notes
        if (ch.notes && ch.notes.length > 0) {
          const origNotes = ch.notes.filter(n => n.step < oldSteps);
          const numReps = Math.ceil(newSteps / oldSteps);
          const newNotesList = [...origNotes];

          for (let r = 1; r < numReps; r++) {
            const offset = r * oldSteps;
            origNotes.forEach(n => {
              const shiftedStep = n.step + offset;
              if (shiftedStep < newSteps) {
                if (!newNotesList.some(existing => existing.step === shiftedStep && existing.midi === n.midi)) {
                  newNotesList.push({
                    step: shiftedStep,
                    midi: n.midi,
                    length: n.length || 1,
                    velocity: n.velocity !== undefined ? n.velocity : 0.8
                  });
                }
              }
            });
          }
          ch.notes = newNotesList;
        }
      } else if (newSteps < oldSteps) {
        // Truncate notes if shrunk
        if (ch.notes) {
          ch.notes = ch.notes.filter(n => n.step < newSteps);
        }
      }

      ch.steps = nextSteps;
      ch.velocity = nextVel;
      ch.stepPitch = nextPitch;
      ch.stepPan = nextPan;
      ch.stepCutoff = nextCutoff;
    });

    if (this.currentStep >= newSteps) {
      this.currentStep = 0;
    }

    if (window.app && !options.skipDOMRebuild) {
      if (typeof window.app._renderStepHeaders === 'function') {
        window.app._renderStepHeaders(newSteps);
      }
      if (typeof window.app._updateChannelRackStepsSmoothly === 'function') {
        window.app._updateChannelRackStepsSmoothly(newSteps, oldSteps, repeat);
      } else if (typeof window.app._buildChannelRack === 'function') {
        window.app._buildChannelRack();
      }
      if (window.app.pianoRoll && typeof window.app.pianoRoll.setSteps === 'function') {
        window.app.pianoRoll.setSteps(newSteps);
      }
      if (window.flGraphEditor && window.flGraphEditor.visible) {
        window.flGraphEditor.render();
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
    }
  }

  setStepCount(newSteps) {
    this.extendPattern(newSteps, { repeat: false });
  }

  // ── Playback mode control ──────────────────────────────────────
  setPlaybackMode(mode) {
    if (mode !== 'pattern' && mode !== 'song') return;
    this.playbackMode = mode;
    if (!this.isPlaying && !this.isPaused) {
      this.currentStep = 0;
      this.songStep = 0;
    }
  }

  // ── Playback control ───────────────────────────────────────────
  start() {
    return this.play();
  }

  play() {
    if (!this.engine.initialized) this.engine.init();
    if (this.engine.ensureActive) this.engine.ensureActive();
    if (this.engine.resume) this.engine.resume();

    if (this.isPlaying) return;

    if (this.isPaused) {
      this.resume();
      return;
    }

    this.isPlaying = true;
    this.isPaused = false;
    if (this.playbackMode === 'song') {
      const totalBars = (this.playlist && this.playlist.bars) ? this.playlist.bars : 32;
      const maxSteps = totalBars * 16;
      if (this.songStep >= maxSteps) {
        this.songStep = 0;
      }
      this.currentStep = this.songStep % this.steps;
    } else {
      this.currentStep = 0;
    }
    this.lastAudibleStep = this.currentStep;
    this.lastAudibleSongStep = this.songStep;
    this._nextStepTime = this.engine.currentTime + 0.04;
    this._schedulerTimer = setInterval(() => this._scheduler(), this.lookahead);
  }

  pause() {
    if (this.isPlaying) {
      this.isPlaying = false;
      this.isPaused = true;
      if (this._schedulerTimer) {
        clearInterval(this._schedulerTimer);
        this._schedulerTimer = null;
      }

      // Cancel all queued future UI step updates
      if (this._stepTimeouts) {
        this._stepTimeouts.forEach(id => clearTimeout(id));
        this._stepTimeouts = [];
      }

      // Freeze playback position at the step that was actively heard
      if (this.lastAudibleStep !== undefined) {
        this.currentStep = this.lastAudibleStep;
      }
      if (this.lastAudibleSongStep !== undefined) {
        this.songStep = this.lastAudibleSongStep;
      }

      // Immediately silence any active audio nodes/voices
      if (this.engine && typeof this.engine.stopAll === 'function') {
        this.engine.stopAll();
      }

      if (this.onPause) this.onPause(this.currentStep, this.songStep);
    } else if (this.isPaused) {
      this.resume();
    }
  }

  resume() {
    if (this.isPlaying) return;
    if (!this.engine.initialized) this.engine.init();
    this.engine.resume();
    this.isPlaying = true;
    this.isPaused = false;

    // Clear any stale timeouts
    if (this._stepTimeouts) {
      this._stepTimeouts.forEach(id => clearTimeout(id));
      this._stepTimeouts = [];
    }

    this.lastAudibleStep = this.playbackMode === 'song' ? (this.songStep % this.steps) : this.currentStep;
    this.lastAudibleSongStep = this.songStep;

    this._nextStepTime = this.engine.currentTime + 0.03;
    this._schedulerTimer = setInterval(() => this._scheduler(), this.lookahead);
    if (this.onResume) this.onResume(this.currentStep, this.songStep);
  }

  stop() {
    this.isPlaying = false;
    this.isPaused = false;
    if (this._schedulerTimer) {
      clearInterval(this._schedulerTimer);
      this._schedulerTimer = null;
    }
    if (this._stepTimeouts) {
      this._stepTimeouts.forEach(id => clearTimeout(id));
      this._stepTimeouts = [];
    }
    this.currentStep = 0;
    this.songStep = 0;
    this.lastAudibleStep = 0;
    this.lastAudibleSongStep = 0;

    if (this.engine && typeof this.engine.stopAll === 'function') {
      this.engine.stopAll();
    }

    if (this.playlist && typeof this.playlist.updatePlayhead === 'function') {
      this.playlist.updatePlayhead(0);
    }
    if (this.onStop) this.onStop();
  }

  toggle() {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  // ── Lookahead scheduler ────────────────────────────────────────
  _scheduler() {
    const now = this.engine.currentTime;
    while (this._nextStepTime < now + this.scheduleAheadTime) {
      const stepIndex = this.playbackMode === 'song' ? this.songStep : this.currentStep;
      this._scheduleStep(stepIndex, this._nextStepTime);
      this._advanceStep();
    }
  }

  _scheduleStep(step, time) {
    const isSongMode = this.playbackMode === 'song';
    const patternStep = isSongMode ? (step % this.steps) : step;
    const currentBar = isSongMode ? Math.floor(step / 16) : 0;

    // Humanized groove swing offset for 16th offbeats (odd steps)
    const swingDelay = (patternStep % 2 === 1) ? (this.swing * this.stepDuration * 0.55) : 0;
    const playTime = time + swingDelay;

    // Metronome click on beats 1, 2, 3, 4 (steps 0, 4, 8, 12, 16...)
    if (this.metronomeEnabled && patternStep % 4 === 0 && this.engine.playMetronome) {
      this.engine.playMetronome(patternStep, time);
    }

    const hasSolo = this.channels.some(c => c.solo);

    this.channels.forEach((ch, idx) => {
      if (ch.muted) return;
      if (ch.isPaused) return; // Individual rack paused
      if (hasSolo && !ch.solo) return;

      // Resolve live pattern or block-specific pattern when playing Song Mode
      let patCh = ch;
      if (isSongMode && this.playlist && this.playlist.tracks) {
        const track = this.playlist.tracks[idx] || this.playlist.tracks.find(t => t.name === ch.name);
        const activeBlock = track && track.blocks && track.blocks.find(b => currentBar >= b.bar && currentBar < (b.bar + b.length));
        if (!activeBlock) return; // Muted for this bar in the song arrangement
        if (activeBlock.patternName && activeBlock.patternName !== this.patternName) {
          const patData = this.getPatternData?.(activeBlock.patternName);
          const matched = patData?.channels?.[idx] || patData?.channels?.find(c => c.name === ch.name);
          if (matched) patCh = matched;
        }
      }

      const patSteps = patCh.steps || ch.steps;
      const patVel = patCh.velocity || ch.velocity;
      const patNotes = patCh.notes || [];
      const patPitch = patCh.stepPitch || ch.stepPitch;
      const patPan = patCh.stepPan || ch.stepPan;
      const patCutoff = patCh.stepCutoff || ch.stepCutoff;
      const activeInst = patCh.instrument || ch.instrument;

      // Sync channel mixer bus sends
      if (this.engine && typeof this.engine.setTrackSend === 'function') {
        const track = this.engine.tracks?.[String(idx)];
        if (track) {
          if (typeof ch.reverbSend === 'number' && Math.abs((track.reverbLevel || 0) - ch.reverbSend) > 0.01) {
            this.engine.setTrackSend(String(idx), 'reverb', ch.reverbSend);
          }
          if (typeof ch.delaySend === 'number' && Math.abs((track.delayLevel || 0) - ch.delaySend) > 0.01) {
            this.engine.setTrackSend(String(idx), 'delay', ch.delaySend);
          }
        }
      }

      // Check if channel has piano roll notes starting on this step
      const stepNotes = (patNotes && patNotes.length > 0)
        ? patNotes.filter(n => Math.floor(n.step) === patternStep)
        : [];

      // If channel has no piano roll notes on this step AND channel step is not active, skip
      if (!patSteps[patternStep] && stepNotes.length === 0) return;

      const vel = (patVel[patternStep] !== undefined ? patVel[patternStep] : 0.8) * ch.volume;
      const stepPitch = (patPitch && patPitch[patternStep] !== undefined) ? patPitch[patternStep] : 0;
      const stepPan   = (patPan && patPan[patternStep] !== undefined) ? patPan[patternStep] : (ch.pan || 0);
      const stepCutoff = (patCutoff && patCutoff[patternStep] !== undefined) ? patCutoff[patternStep] : (ch.filterFreq || 2000);

      const nameLow = (ch.name || '').toLowerCase();
      let defaultBaseMidi = 60;
      if (nameLow.includes('kick') || nameLow.includes('808') || nameLow.includes('sub')) defaultBaseMidi = 36;
      else if (nameLow.includes('snare') || nameLow.includes('sd')) defaultBaseMidi = 38;
      else if (nameLow.includes('clap') || nameLow.includes('cp')) defaultBaseMidi = 39;
      else if (nameLow.includes('hat') || nameLow.includes('hh')) defaultBaseMidi = 42;
      else if (nameLow.includes('tom')) defaultBaseMidi = 45;
      else if (nameLow.includes('bass')) defaultBaseMidi = 36;

      if (ch.type === 'drum') {
        if (stepNotes.length > 0) {
          stepNotes.forEach(n => {
            const notePitchOffset = (n.midi - defaultBaseMidi) + stepPitch;
            const nVel = (n.velocity !== undefined ? n.velocity : 0.8) * ch.volume;
            this.engine.triggerChannel(ch.name, playTime, nVel, {
              pitchOffset: notePitchOffset,
              pitch: Math.pow(2, notePitchOffset / 12),
              pan: stepPan,
              cutoff: stepCutoff,
              instrument: activeInst,
              trackId: idx,
              channelKey: ch.name
            });
          });
        } else {
          this.engine.triggerChannel(ch.name, playTime, vel, {
            pitchOffset: stepPitch,
            pitch: Math.pow(2, stepPitch / 12),
            pan: stepPan,
            cutoff: stepCutoff,
            instrument: activeInst,
            trackId: idx,
            channelKey: ch.name
          });
        }
      } else if (ch.type === 'audio' && ch.audioBuffer) {
        // Play recorded vocal / audio clip with pitch & pan routed through track bus
        const notesToPlay = stepNotes.length > 0 ? stepNotes : [{ midi: defaultBaseMidi, velocity: (vel / (ch.volume || 1)) }];
        notesToPlay.forEach(n => {
          try {
            const src = this.engine.ctx.createBufferSource();
            if (this.engine._trackNode) this.engine._trackNode(src, ch.name);
            src.buffer = ch.audioBuffer;
            const semitoneShift = (stepNotes.length > 0 ? (n.midi - defaultBaseMidi) : 0) + stepPitch;
            if (semitoneShift !== 0) {
              src.playbackRate.value = Math.pow(2, semitoneShift / 12);
            }
            const gainNode = this.engine.ctx.createGain();
            const nVel = (n.velocity !== undefined ? n.velocity : (vel / (ch.volume || 1))) * (ch.volume || 1);
            gainNode.gain.setValueAtTime(nVel, playTime);

            src.connect(gainNode);
            if (typeof this.engine._connectToMaster === 'function') {
              this.engine._connectToMaster(gainNode, 0, {
                pan: stepPan,
                cutoff: stepCutoff,
                trackId: idx,
                duration: Math.min(2.5, ch.audioBuffer.duration || 1.2)
              });
            } else {
              gainNode.connect(this.engine.masterCompressor || this.engine.ctx.destination);
            }
            src.start(playTime);
          } catch (e) {
            console.warn('Audio clip playback failed:', e);
          }
        });
      } else {
        // Synth / Keys / 808 / Lead: route full polyphonic notes through instrument voice & mixer bus
        if (stepNotes.length > 0) {
          stepNotes.forEach(n => {
            let freq = this._midiToFreq(n.midi);
            if (stepPitch !== 0) freq *= Math.pow(2, stepPitch / 12);
            const dur = (n.length || 1) * this.stepDuration;
            const nVel = (n.velocity !== undefined ? n.velocity : 0.8) * ch.volume;
            this.engine.triggerChannel(ch.name, playTime, nVel, {
              midi: n.midi,
              freq,
              duration: dur,
              filterFreq: stepCutoff,
              pan: stepPan,
              slide: !!n.slide,
              instrument: activeInst,
              trackId: idx,
              channelKey: ch.name
            });
          });
        } else {
          const defaultFreqs = { 'Bass': 65.41, 'Keys': 261.63, 'Lead': 440 };
          let freq = (defaultFreqs[ch.name] || 220) * Math.pow(2, stepPitch / 12);
          const dur = this.stepDuration * (ch.name === 'Keys' ? 2 : 1);
          this.engine.triggerChannel(ch.name, playTime, vel, {
            freq,
            duration: dur,
            filterFreq: stepCutoff,
            pan: stepPan,
            instrument: activeInst,
            trackId: idx,
            channelKey: ch.name
          });
        }
      }
    });

    // Notify UI on the step being played
    const stepCopy = patternStep;
    const songStepCopy = step;
    const delay = Math.max(0, (time - this.engine.currentTime) * 1000);
    if (!this._stepTimeouts) this._stepTimeouts = [];
    let timeoutId = null;
    timeoutId = setTimeout(() => {
      if (this._stepTimeouts) {
        const idx = this._stepTimeouts.indexOf(timeoutId);
        if (idx !== -1) this._stepTimeouts.splice(idx, 1);
      }
      if (!this.isPlaying) return;
      this.lastAudibleStep = stepCopy;
      this.lastAudibleSongStep = songStepCopy;
      if (this.onStep) this.onStep(stepCopy, songStepCopy);
    }, delay);
    this._stepTimeouts.push(timeoutId);
  }

  _advanceStep() {
    this._nextStepTime += this.stepDuration;
    if (this.playbackMode === 'song') {
      const totalBars = (this.playlist && this.playlist.bars) ? this.playlist.bars : 32;
      const maxSteps = totalBars * 16;
      if (this.playlist && this.playlist.isLooping) {
        const loopStartStep = Math.max(0, Math.floor(this.playlist.loopStart * 16));
        const loopEndStep = Math.min(maxSteps, Math.floor(this.playlist.loopEnd * 16));
        this.songStep++;
        if (this.songStep >= loopEndStep || this.songStep < loopStartStep) {
          this.songStep = loopStartStep;
        }
      } else {
        this.songStep = (this.songStep + 1) % maxSteps;
      }
      this.currentStep = this.songStep % this.steps;
    } else {
      this.currentStep = (this.currentStep + 1) % this.steps;
    }
  }

  // ── Step manipulation ──────────────────────────────────────────
  toggleStep(channelIdx, stepIdx) {
    const ch = this.channels[channelIdx];
    ch.steps[stepIdx] = !ch.steps[stepIdx];
    if (this.onPatternChange) this.onPatternChange();
  }

  setStepVelocity(channelIdx, stepIdx, vel) {
    this.channels[channelIdx].velocity[stepIdx] = Math.max(0.01, Math.min(1, vel));
  }

  setChannelVolume(idx, vol) {
    if (this.channels[idx]) {
      const clamped = Math.max(0, Math.min(1.5, vol));
      this.channels[idx].volume = clamped;
      const track = this.engine?.tracks?.[String(idx)];
      if (track && typeof track.setVolume === 'function') track.setVolume(clamped);
    }
  }

  setChannelPan(idx, pan) {
    if (this.channels[idx]) {
      // Normalize pan from -100..100 or -1..1
      const p = typeof pan === 'number' && Math.abs(pan) > 1 ? pan / 100 : pan;
      const clamped = Math.max(-1, Math.min(1, p || 0));
      this.channels[idx].pan = clamped;
      const track = this.engine?.tracks?.[String(idx)];
      if (track && typeof track.setPan === 'function') track.setPan(clamped);
    }
  }

  setChannelMute(idx, val) {
    if (this.channels[idx]) {
      this.channels[idx].muted = !!val;
      const track = this.engine?.tracks?.[String(idx)];
      if (track && typeof track.setMute === 'function') track.setMute(!!val);
    }
  }

  setChannelSolo(idx, val) {
    // Toggle solo — only one channel soloed at a time
    this.channels.forEach((c, i) => {
      c.solo = i === idx ? !!val : false;
      const track = this.engine?.tracks?.[String(i)];
      if (track && typeof track.setSolo === 'function') track.setSolo(c.solo);
    });
  }

  setChannelPause(idx, val) {
    if (this.channels[idx]) {
      this.channels[idx].isPaused = (val !== undefined) ? !!val : !this.channels[idx].isPaused;
      return this.channels[idx].isPaused;
    }
    return false;
  }

  setBPM(bpm) {
    this.bpm = Math.max(20, Math.min(300, bpm));
    if (this.engine && typeof this.engine.setDelayTempo === 'function') {
      this.engine.setDelayTempo(this.bpm);
    }
  }

  setBpm(bpm) {
    return this.setBPM(bpm);
  }

  // ── Piano roll note integration ────────────────────────────────
  addNote(channelIdx, step, midi, length = 1, velocity = 0.8) {
    const ch = this.channels[channelIdx];
    // Remove existing note at same step/midi
    ch.notes = ch.notes.filter(n => !(n.step === step && n.midi === midi));
    ch.notes.push({ step, midi, length, velocity });
    ch.steps[step] = true;
  }

  removeNote(channelIdx, step, midi) {
    const ch = this.channels[channelIdx];
    ch.notes = ch.notes.filter(n => !(n.step === step && n.midi === midi));
    const hasNotes = ch.notes.some(n => n.step === step);
    if (!hasNotes) ch.steps[step] = false;
  }

  syncChannelStepsFromNotes(channelIdx) {
    const ch = this.channels[channelIdx];
    if (!ch) return;
    ch.steps.fill(false);
    if (ch.notes) {
      ch.notes.forEach(n => {
        const start = Math.max(0, Math.floor(n.step));
        const len = Math.max(1, Math.round(n.length || 1));
        for (let s = start; s < Math.min(this.steps, start + len); s++) {
          ch.steps[s] = true;
        }
      });
    }
    if (typeof window !== 'undefined' && window.app && typeof window.app._refreshChannelRack === 'function') {
      window.app._refreshChannelRack();
    }
  }

  // ── Util ───────────────────────────────────────────────────────
  _midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  // ── Randomize pattern ──────────────────────────────────────────
  randomizeChannel(idx) {
    const ch = this.channels[idx];
    ch.steps = ch.steps.map(() => Math.random() > 0.65);
    ch.velocity = ch.velocity.map(() => 0.4 + Math.random() * 0.6);
    if (this.onPatternChange) this.onPatternChange();
  }

  // ── Clear channel ──────────────────────────────────────────────
  clearChannel(idx) {
    const ch = this.channels[idx];
    if (ch) {
      ch.steps.fill(false);
      ch.notes = [];
      if (ch.stepPitch) ch.stepPitch.fill(0);
      if (ch.stepPan) ch.stepPan.fill(0);
      if (ch.stepCutoff) ch.stepCutoff.fill(2000);
    }
    if (this.onPatternChange) this.onPatternChange();
  }

  // ── Clear entire pattern ─────────────────────────────────────────
  clearPattern() {
    this.channels.forEach(ch => {
      ch.steps.fill(false);
      ch.notes = [];
      if (ch.stepPitch) ch.stepPitch.fill(0);
      if (ch.stepPan) ch.stepPan.fill(0);
      if (ch.stepCutoff) ch.stepCutoff.fill(2000);
    });
    if (this.onPatternChange) this.onPatternChange();
  }

  // ── Multi-Pattern Bank (Pattern A..D+) ─────────────────────────
  _snapshotActivePattern() {
    return {
      steps: this.steps,
      patternName: this.patternName,
      channels: this.channels.map(c => ({
        name: c.name,
        instrument: c.instrument || c.type,
        steps: [...c.steps],
        velocity: [...c.velocity],
        notes: JSON.parse(JSON.stringify(c.notes || [])),
        stepPitch: c.stepPitch ? [...c.stepPitch] : null,
        stepPan: c.stepPan ? [...c.stepPan] : null,
        stepCutoff: c.stepCutoff ? [...c.stepCutoff] : null,
      })),
    };
  }

  _applyPatternSnapshot(snap) {
    if (!snap || !Array.isArray(snap.channels)) return;
    if (snap.steps && snap.steps !== this.steps) {
      this.steps = snap.steps;
    }
    this.channels.forEach((ch, idx) => {
      const src = snap.channels[idx] || snap.channels.find(c => c.name === ch.name);
      if (src) {
        ch.steps = Array.from({ length: this.steps }, (_, i) => !!src.steps?.[i]);
        ch.velocity = Array.from({ length: this.steps }, (_, i) => src.velocity?.[i] !== undefined ? src.velocity[i] : 0.8);
        ch.notes = JSON.parse(JSON.stringify(src.notes || []));
        if (src.instrument) ch.instrument = src.instrument;
        ch.stepPitch = src.stepPitch ? [...src.stepPitch] : undefined;
        ch.stepPan = src.stepPan ? [...src.stepPan] : undefined;
        ch.stepCutoff = src.stepCutoff ? [...src.stepCutoff] : undefined;
      } else {
        ch.steps = Array(this.steps).fill(false);
        ch.velocity = Array(this.steps).fill(0.8);
        ch.notes = [];
      }
    });
  }

  getPatternData(name) {
    if (!name || name === this.patternName) {
      return this._snapshotActivePattern();
    }
    return this.patterns?.[name] || null;
  }

  switchPattern(targetName) {
    if (!targetName || targetName === this.patternName) return this.patternName;
    if (!this.patterns) this.patterns = {};
    // Save current pattern state before switching
    this.patterns[this.patternName] = this._snapshotActivePattern();

    if (this.patterns[targetName]) {
      this._applyPatternSnapshot(this.patterns[targetName]);
    } else {
      // Fresh blank pattern ready for programming
      this.channels.forEach(ch => {
        ch.steps = Array(this.steps).fill(false);
        ch.velocity = Array(this.steps).fill(0.8);
        ch.notes = [];
        if (ch.stepPitch) ch.stepPitch.fill(0);
        if (ch.stepPan) ch.stepPan.fill(0);
        if (ch.stepCutoff) ch.stepCutoff.fill(2000);
      });
      this.patterns[targetName] = this._snapshotActivePattern();
    }
    this.patternName = targetName;
    const sel = document.getElementById('rack-pattern-select');
    if (sel) {
      if (!Array.from(sel.options).some(o => o.value === targetName)) {
        const opt = document.createElement('option');
        opt.value = targetName;
        opt.textContent = targetName;
        sel.appendChild(opt);
      }
      sel.value = targetName;
    }
    if (this.onPatternChange) this.onPatternChange();
    return targetName;
  }

  clonePattern(sourceName = this.patternName, destName = null) {
    if (!this.patterns) this.patterns = {};
    this.patterns[this.patternName] = this._snapshotActivePattern();
    const srcSnap = this.getPatternData(sourceName);
    if (!srcSnap) return null;

    let nextName = destName;
    if (!nextName) {
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
      for (const l of letters) {
        const candidate = `Pattern ${l}`;
        if (candidate !== this.patternName && !this.patterns[candidate]) {
          nextName = candidate;
          break;
        }
      }
      if (!nextName) nextName = `${sourceName} Copy`;
    }
    this.patterns[nextName] = JSON.parse(JSON.stringify(srcSnap));
    this.patterns[nextName].patternName = nextName;
    this.switchPattern(nextName);
    return nextName;
  }

  // ── Full DAW Undo / Redo History ───────────────────────────────
  _captureFullHistorySnapshot(label) {
    if (!this.patterns) this.patterns = {};
    this.patterns[this.patternName] = this._snapshotActivePattern();
    return {
      label,
      bpm: this.bpm,
      steps: this.steps,
      patternName: this.patternName,
      patterns: JSON.parse(JSON.stringify(this.patterns)),
      channelsMeta: this.channels.map(c => ({
        name: c.name, color: c.color, type: c.type, instrument: c.instrument,
        volume: c.volume, pan: c.pan, reverbSend: c.reverbSend || 0, delaySend: c.delaySend || 0,
        muted: c.muted, solo: c.solo, isPaused: c.isPaused, filterFreq: c.filterFreq || 2000,
      })),
      playlistBlocks: this.playlist?.tracks
        ? this.playlist.tracks.map(t => JSON.parse(JSON.stringify(t.blocks || [])))
        : null,
    };
  }

  _restoreHistorySnapshot(snap) {
    if (!snap) return;
    this.bpm = snap.bpm || this.bpm;
    this.steps = snap.steps || this.steps;
    this.patternName = snap.patternName || 'Pattern A';
    this.patterns = JSON.parse(JSON.stringify(snap.patterns || {}));
    if (Array.isArray(snap.channelsMeta)) {
      snap.channelsMeta.forEach((m, i) => {
        if (this.channels[i]) Object.assign(this.channels[i], m);
      });
    }
    if (this.patterns[this.patternName]) {
      this._applyPatternSnapshot(this.patterns[this.patternName]);
    }
    if (snap.playlistBlocks && this.playlist?.tracks) {
      snap.playlistBlocks.forEach((blocks, i) => {
        if (this.playlist.tracks[i]) this.playlist.tracks[i].blocks = JSON.parse(JSON.stringify(blocks));
      });
      this.playlist.render?.();
    }
    const sel = document.getElementById('rack-pattern-select');
    if (sel) sel.value = this.patternName;
    if (window.app) {
      window.app._refreshChannelRack?.();
      window.app.pianoRoll?.render?.();
      window.app.mixer?.syncChannels?.();
    }
    if (this.onPatternChange) this.onPatternChange();
  }

  pushUndo(label = 'Edit') {
    if (!this._undoStack) this._undoStack = [];
    if (!this._redoStack) this._redoStack = [];
    this._undoStack.push(this._captureFullHistorySnapshot(label));
    if (this._undoStack.length > 35) this._undoStack.shift();
    this._redoStack = [];
  }

  undo() {
    if (!this._undoStack || this._undoStack.length === 0) {
      if (window.showToast) window.showToast('Nothing to undo');
      return false;
    }
    const prev = this._undoStack.pop();
    this._redoStack.push(this._captureFullHistorySnapshot(prev.label || 'Undo'));
    this._restoreHistorySnapshot(prev);
    if (window.showToast) window.showToast(`Undo: ${prev.label || 'Edit'}`);
    return true;
  }

  redo() {
    if (!this._redoStack || this._redoStack.length === 0) {
      if (window.showToast) window.showToast('Nothing to redo');
      return false;
    }
    const next = this._redoStack.pop();
    this._undoStack.push(this._captureFullHistorySnapshot(next.label || 'Redo'));
    this._restoreHistorySnapshot(next);
    if (window.showToast) window.showToast(`Redo: ${next.label || 'Edit'}`);
    return true;
  }

  // ── Serialize / restore ────────────────────────────────────────
  toJSON() {
    if (!this.patterns) this.patterns = {};
    this.patterns[this.patternName] = this._snapshotActivePattern();
    return {
      bpm: this.bpm,
      steps: this.steps,
      patternName: this.patternName,
      patterns: JSON.parse(JSON.stringify(this.patterns)),
      channels: this.channels.map(c => ({
        name: c.name,
        color: c.color,
        type: c.type,
        instrument: c.instrument,
        steps: [...c.steps],
        velocity: [...c.velocity],
        volume: c.volume,
        pan: c.pan,
        reverbSend: c.reverbSend || 0,
        delaySend: c.delaySend || 0,
        muted: c.muted,
        notes: [...c.notes],
      })),
    };
  }

  fromJSON(data) {
    this.bpm = data.bpm || 140;
    this.steps = data.steps || 16;
    this.patternName = data.patternName || 'Pattern A';
    this.patterns = data.patterns ? JSON.parse(JSON.stringify(data.patterns)) : {};
    this.channels = data.channels.map(c => ({
      ...c,
      instrument: c.instrument || c.type,
      reverbSend: c.reverbSend || 0,
      delaySend: c.delaySend || 0,
      steps: [...c.steps],
      velocity: [...c.velocity],
      notes: [...(c.notes || [])],
      solo: false,
    }));
    if (this.onPatternChange) this.onPatternChange();
  }

  // ── Add a new channel (instrument or imported audio) ───────────
  addChannel(channelData) {
    const defaults = {
      name: 'New Track',
      color: '#ffffff',
      type: 'audio',
      instrument: 'sample',
      steps: new Array(this.steps).fill(false),
      velocity: new Array(this.steps).fill(1.0),
      volume: 0.9,
      pan: 0,
      reverbSend: 0,
      delaySend: 0,
      muted: false,
      solo: false,
      notes: [],
      filterFreq: 2000,
      filterRes: 1,
      audioBuffer: null,
      sampleFileName: null,
    };
    const ch = { ...defaults, ...channelData };
    // Normalize steps array length
    while (ch.steps.length < this.steps)    ch.steps.push(false);
    while (ch.velocity.length < this.steps) ch.velocity.push(1.0);
    this.channels.push(ch);
    if (this.engine && this.engine.ctx) {
      this.engine.addTrack(String(this.channels.length - 1));
    }
    if (this.onPatternChange) this.onPatternChange();
    return this.channels.length - 1;
  }
}

window.Sequencer = Sequencer;
