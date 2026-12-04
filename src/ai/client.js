/**
 * BeYou Studio — AI Music Engine Client & Composition Helpers
 * Connects to /api/ai/produce, /api/music/generate, and local Ollama via /api/ai/llm-chat,
 * with full theory-driven client fallback when offline.
 */

export const GENRE_LIST = ['Trap', 'Lo-Fi', 'House', 'Drill', 'R&B', 'Hip-Hop', 'Afrobeats', 'Synthwave', 'Phonk', 'Drum & Bass'];
export const MOOD_LIST = ['Dark', 'Dreamy', 'Energetic', 'Chill', 'Groovy', 'Atmospheric'];

export class StudioAIClient {
  constructor(store, engine) {
    this.store = store;
    this.engine = engine;
    this._var = 0;
  }

  async produce(prompt, { ollamaModel = null } = {}) {
    const payload = { prompt, current_state: this.store.toJSON(), temperature: 1.15, top_p: 0.9, repetition_penalty: 1.35 };

    if (ollamaModel) {
      try {
        const res = await fetch('/api/ai/llm-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: 'ollama',
            model: ollamaModel,
            messages: [
              { role: 'system', content: 'Return JSON only with keys: message, beat{bpm,genre,swing,channels:[{name,steps[16],velocity[16],notes:[{step,midi,length,velocity}]}]}, mix{master_volume,channels:[{name,volume,pan,reverbSend,delaySend}]}' },
              { role: 'user', content: prompt },
            ],
            temperature: 0.65,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const parsed = this._safeJsonParse(data.content);
          if (parsed?.beat) {
            this.applyProduction(parsed);
            return parsed;
          }
        }
      } catch (_) {}
    }

    try {
      const res = await fetch('/api/ai/produce', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        this.applyProduction(data);
        return data;
      }
    } catch (_) {}

    const fb = this.composeLocal(prompt);
    this.applyProduction(fb);
    return fb;
  }

  _safeJsonParse(text) {
    if (!text) return null;
    try { return JSON.parse(text); } catch (_) {}
    const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (m) { try { return JSON.parse(m[1]); } catch (_) {} }
    const s = text.indexOf('{'); const e = text.lastIndexOf('}');
    if (s !== -1 && e > s) { try { return JSON.parse(text.slice(s, e + 1)); } catch (_) {} }
    return null;
  }

  async listOllamaModels() {
    try {
      const res = await fetch('/api/ai/llm-models?provider=ollama');
      if (!res.ok) return { available: false, models: [] };
      return await res.json();
    } catch (_) {
      return { available: false, models: [] };
    }
  }

  composeLocal(prompt = '') {
    this._var++;
    const p = prompt.toLowerCase();
    const bpmMatch = p.match(/(\d{2,3})\s*(?:bpm|tempo)/);
    let genre = 'trap';
    if (p.includes('lofi') || p.includes('lo-fi') || p.includes('chill')) genre = 'lo-fi';
    else if (p.includes('house') || p.includes('club')) genre = 'house';
    else if (p.includes('drill')) genre = 'drill';
    else if (p.includes('r&b') || p.includes('soul')) genre = 'r&b';
    else if (p.includes('synthwave') || p.includes('80s')) genre = 'synthwave';
    else if (p.includes('afro')) genre = 'afrobeats';

    const defaults = { trap: 140, 'lo-fi': 82, house: 126, drill: 142, 'r&b': 78, synthwave: 118, afrobeats: 106 };
    const bpm = bpmMatch ? Math.max(50, Math.min(220, parseInt(bpmMatch[1], 10))) : (defaults[genre] || 130);
    const swing = (genre === 'lo-fi' || genre === 'r&b') ? 0.14 : (genre === 'afrobeats' ? 0.08 : 0.03);

    const grooves = {
      trap: {
        Kick: [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0], Clap: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
        'Hi-Hat C': [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1], 'Hi-Hat O': [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,0,0],
        Snare: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0], Bass: [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,1,0],
      },
      'lo-fi': {
        Kick: [1,0,0,0, 0,0,1,0, 0,1,0,0, 0,0,0,0], Clap: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
        'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0], 'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
        Snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0], Bass: [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0],
      },
      house: {
        Kick: [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0], Clap: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
        'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0], 'Hi-Hat O': [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
        Snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0], Bass: [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
      },
    };
    const g = grooves[genre] || grooves.trap;
    const root = genre === 'lo-fi' || genre === 'r&b' ? 41 : (genre === 'house' ? 45 : 38);
    const prog = genre === 'lo-fi' || genre === 'r&b'
      ? [[2, 5, 9, 12], [7, 11, 14, 17], [0, 4, 7, 11], [-3, 0, 4, 7]]
      : [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]];

    const keysSteps = [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0];
    const keysNotes = [];
    keysSteps.forEach((on, s) => {
      if (!on) return;
      const chord = prog[Math.floor(s / 4) % prog.length];
      chord.forEach((iv, ci) => keysNotes.push({ step: s, midi: root + 24 + iv, length: 4, velocity: 0.72 - ci * 0.04 }));
    });

    const bassSteps = g.Bass;
    const bassNotes = [];
    bassSteps.forEach((on, s) => {
      if (!on) return;
      const chordRoot = root + prog[Math.floor(s / 4) % prog.length][0];
      const slide = (s === 6 || s === 14) && genre === 'trap';
      bassNotes.push({ step: s, midi: slide ? chordRoot + 12 : chordRoot, length: s % 4 === 0 ? 3 : 1, slide, velocity: 0.9 });
    });

    const leadSteps = [1,0,0,1, 0,0,1,0, 1,0,0,0, 1,0,1,0];
    const scale = [0, 2, 3, 5, 7, 8, 10, 12];
    const leadNotes = [];
    leadSteps.forEach((on, s) => {
      if (!on) return;
      const deg = (s * 2 + this._var) % scale.length;
      leadNotes.push({ step: s, midi: root + 36 + scale[deg], length: s % 4 === 0 ? 2 : 1, velocity: 0.82 });
    });

    return {
      message: `Composed ${genre.toUpperCase()} production at ${bpm} BPM with synced Chords, 808/Bass, Lead & FX.`,
      beat: {
        bpm, genre, swing,
        channels: [
          { name: 'Kick',     steps: g.Kick,       velocity: g.Kick.map((x) => x ? 0.92 : 0) },
          { name: 'Clap',     steps: g.Clap,       velocity: g.Clap.map((x) => x ? 0.78 : 0) },
          { name: 'Hi-Hat C', steps: g['Hi-Hat C'],velocity: g['Hi-Hat C'].map((x, i) => x ? (i % 2 === 0 ? 0.78 : 0.54) : 0) },
          { name: 'Hi-Hat O', steps: g['Hi-Hat O'],velocity: g['Hi-Hat O'].map((x) => x ? 0.68 : 0) },
          { name: 'Snare',    steps: g.Snare,      velocity: g.Snare.map((x) => x ? 0.84 : 0) },
          { name: 'Tom',      steps: [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,1], velocity: Array(16).fill(0.7) },
          { name: 'Bass',     instrument: genre === 'house' || genre === 'lo-fi' ? 'bass' : '808', steps: bassSteps, notes: bassNotes },
          { name: 'Keys',     instrument: genre === 'house' ? 'piano' : 'rhodes', steps: keysSteps, notes: keysNotes },
          { name: 'Lead',     instrument: genre === 'trap' ? 'pluck' : 'supersaw', steps: leadSteps, notes: leadNotes },
        ],
      },
      mix: {
        master_volume: 0.88,
        channels: [
          { name: 'Kick', volume: 0.92, pan: 0, reverbSend: 0, delaySend: 0 },
          { name: 'Clap', volume: 0.78, pan: -0.05, reverbSend: 0.14, delaySend: 0 },
          { name: 'Hi-Hat C', volume: 0.70, pan: 0.18, reverbSend: 0.05, delaySend: 0 },
          { name: 'Hi-Hat O', volume: 0.62, pan: -0.20, reverbSend: 0.12, delaySend: 0 },
          { name: 'Snare', volume: 0.82, pan: 0, reverbSend: 0.12, delaySend: 0 },
          { name: 'Tom', volume: 0.68, pan: -0.15, reverbSend: 0.12, delaySend: 0 },
          { name: 'Bass', volume: 0.92, pan: 0, reverbSend: 0, delaySend: 0 },
          { name: 'Keys', volume: 0.74, pan: -0.14, reverbSend: 0.28, delaySend: 0.10 },
          { name: 'Lead', volume: 0.72, pan: 0.16, reverbSend: 0.24, delaySend: 0.18 },
        ],
      },
    };
  }

  applyProduction(data) {
    if (!data) return;
    this.store.pushUndo('AI Production');
    if (data.beat) {
      if (data.beat.bpm) this.store.bpm = Math.max(40, Math.min(260, Number(data.beat.bpm)));
      if (typeof data.beat.swing === 'number') this.store.swing = Math.max(0, Math.min(0.6, data.beat.swing));
      (data.beat.channels || []).forEach((src) => {
        const ch = this.store.channels.find((c) => c.name.toLowerCase() === (src.name || '').toLowerCase());
        if (!ch) return;
        if (src.instrument) ch.instrument = src.instrument;
        if (Array.isArray(src.steps)) {
          ch.steps = Array.from({ length: this.store.steps }, (_, i) => !!src.steps[i]);
        }
        if (Array.isArray(src.velocity)) {
          ch.velocity = Array.from({ length: this.store.steps }, (_, i) => src.velocity[i] ?? 0.82);
        }
        if (Array.isArray(src.notes)) {
          ch.notes = src.notes.map((n) => ({ ...n }));
        }
      });
    }
    if (data.mix) {
      if (data.mix.master_volume != null) this.store.masterVolume = data.mix.master_volume;
      (data.mix.channels || []).forEach((mc) => {
        const ch = this.store.channels.find((c) => c.name.toLowerCase() === (mc.name || '').toLowerCase());
        if (!ch) return;
        if (mc.volume != null) ch.volume = Math.max(0, Math.min(1.2, mc.volume));
        if (mc.pan != null) ch.pan = Math.max(-1, Math.min(1, mc.pan));
        if (mc.reverbSend != null) ch.reverbSend = Math.max(0, Math.min(1, mc.reverbSend));
        if (mc.delaySend != null) ch.delaySend = Math.max(0, Math.min(1, mc.delaySend));
      });
    }
    this.engine.syncTracksFromStore();
    this.engine.setMasterVolume(this.store.masterVolume);
    this.engine.setDelayTempo(this.store.bpm);
    this.store.emit('channels-changed');
    this.store.emit('mixer-changed');
  }

  generateCounterMelody() {
    const keysCh = this.store.channels.find((c) => /key|piano|pad/i.test(c.name));
    const leadCh = this.store.channels.find((c) => /lead|pluck|synth/i.test(c.name)) || this.store.channels[this.store.selectedChannelIdx];
    if (!leadCh) return;
    this.store.pushUndo('Counter Melody');
    const baseMidi = keysCh?.notes?.length ? (keysCh.notes[0].midi + 12) : 72;
    const scale = [0, 2, 3, 5, 7, 8, 10, 12];
    const rhythm = [0, 3, 6, 8, 10, 12, 14];
    const shift = (this._var++ % 4);
    leadCh.notes = rhythm.map((step, i) => ({
      step,
      midi: Math.max(55, Math.min(88, baseMidi + scale[(i + shift) % scale.length])),
      length: step % 4 === 0 ? 2 : 1,
      velocity: i % 2 === 0 ? 0.85 : 0.72,
    }));
    leadCh.steps.fill(false);
    leadCh.notes.forEach((n) => { leadCh.steps[n.step] = true; });
    this.store.emit('rack-changed');
    return leadCh.notes.length;
  }

  autoArrangeSong() {
    this.store.pushUndo('Auto-Arrange Song');
    this.store.patterns['Pattern B'] = this.store.snapshotPattern();
    this.store.patterns['Pattern B'].patternName = 'Pattern B';

    const makeSection = (name, filterFn) => {
      const snap = JSON.parse(JSON.stringify(this.store.patterns['Pattern B']));
      snap.patternName = name;
      snap.channels.forEach(filterFn);
      this.store.patterns[name] = snap;
    };
    makeSection('Pattern A', (c) => { if (/kick|snare|clap|bass|tom|lead/i.test(c.name)) { c.steps.fill(false); c.notes = []; } });
    makeSection('Pattern C', (c) => { if (/lead/i.test(c.name)) { c.steps.fill(false); c.notes = []; } });
    makeSection('Pattern D', (c) => {
      if (/kick|hi-hat/i.test(c.name)) c.steps.fill(false);
      if (/snare|clap/i.test(c.name)) { c.steps.fill(false); c.steps[8] = true; }
    });

    this.store.playlist.bars = 48;
    this.store.playlist.tracks.forEach((tr, idx) => {
      const ch = this.store.channels[idx];
      const nm = (ch?.name || '').toLowerCase();
      tr.blocks = [];
      if (nm.includes('key') || nm.includes('hat')) {
        tr.blocks.push({ bar: 0, length: 8, patternName: 'Pattern A' });
      }
      tr.blocks.push({ bar: 8, length: 8, patternName: 'Pattern B' });
      if (!nm.includes('lead')) tr.blocks.push({ bar: 16, length: 16, patternName: 'Pattern C' });
      if (nm.includes('key') || nm.includes('snare') || nm.includes('clap')) tr.blocks.push({ bar: 32, length: 8, patternName: 'Pattern D' });
      tr.blocks.push({ bar: 40, length: 8, patternName: nm.includes('key') || nm.includes('bass') ? 'Pattern B' : 'Pattern A' });
    });
    this.store.playbackMode = 'song';
    this.store.emit('playlist-changed');
    this.store.emit('transport', { playing: this.engine.isPlaying });
  }

  analyzeSession() {
    const chs = this.store.channels;
    const issues = [];
    const activeCount = chs.filter((c) => c.steps?.some(Boolean) || c.notes?.length).length;
    const keys = chs.find((c) => /key|piano|pad/i.test(c.name));
    const kick = chs.find((c) => /kick/i.test(c.name));
    if (activeCount < 3) issues.push(`Only ${activeCount} tracks active`);
    if (!keys || (!keys.notes?.length && !keys.steps?.some(Boolean))) issues.push('Missing harmonic Keys/Chords progression');
    if (kick && Math.abs(kick.pan || 0) > 0.05) issues.push('Kick panned off-center');
    if (this.store.swing === 0 && this.store.bpm >= 75 && this.store.bpm <= 110) issues.push('Add 8-14% swing for pocket feel');
    return issues.length
      ? `Audit (${this.store.bpm} BPM): ${issues.join(' | ')}.`
      : `Audit (${this.store.bpm} BPM): Balanced ${activeCount}-track groove with centered low-end and wide stereo highs.`;
  }

  async generateAudioClip(prompt, duration = 6) {
    try {
      const res = await fetch('/api/music/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, duration }),
      });
      if (res.ok) {
        const blob = await res.blob();
        return { blob, url: URL.createObjectURL(blob), source: 'server' };
      }
    } catch (_) {}
    // Client PCM WAV fallback
    const sr = 22050;
    const frames = sr * duration;
    const off = new OfflineAudioContext(2, frames, sr);
    const osc = off.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 110;
    const lpf = off.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(1600, 0);
    lpf.frequency.exponentialRampToValueAtTime(320, duration);
    const g = off.createGain();
    g.gain.setValueAtTime(0.25, 0);
    g.gain.exponentialRampToValueAtTime(0.01, duration);
    osc.connect(lpf); lpf.connect(g); g.connect(off.destination);
    osc.start(0); osc.stop(duration);
    const buf = await off.startRendering();
    const wav = this._encodePcm(buf);
    const blob = new Blob([wav], { type: 'audio/wav' });
    return { blob, url: URL.createObjectURL(blob), source: 'local' };
  }

  _encodePcm(audioBuffer) {
    const ch = audioBuffer.numberOfChannels;
    const len = audioBuffer.length;
    const sr = audioBuffer.sampleRate;
    const ab = new ArrayBuffer(44 + len * ch * 2);
    const v = new DataView(ab);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + len * ch * 2, true); w(8, 'WAVE');
    w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
    v.setUint16(22, ch, true); v.setUint32(24, sr, true);
    v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, len * ch * 2, true);
    const c0 = audioBuffer.getChannelData(0);
    const c1 = ch > 1 ? audioBuffer.getChannelData(1) : c0;
    let p = 44;
    for (let i = 0; i < len; i++) {
      for (const s of [c0[i], c1[i]]) {
        const cl = Math.max(-1, Math.min(1, s));
        v.setInt16(p, cl < 0 ? cl * 0x8000 : cl * 0x7FFF, true);
        p += 2;
      }
    }
    return ab;
  }
}
