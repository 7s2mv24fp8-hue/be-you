/**
 * BeYou Studio — Max AI Client, Melody Composer & Continuous Training Client
 */
import { MaxKnowledgeEngine } from './max-knowledge.js';
import { INSTRUMENT_PRESETS } from '../state.js';

export const GENRE_LIST = ['Trap', 'Lo-Fi', 'House', 'Drill', 'R&B', 'Hip-Hop', 'Afrobeats', 'Synthwave', 'Phonk', 'Drum & Bass'];
export const MOOD_LIST = ['Dark', 'Dreamy', 'Energetic', 'Chill', 'Groovy', 'Atmospheric'];

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SCALES = {
  minor:          [0, 2, 3, 5, 7, 8, 10],
  major:          [0, 2, 4, 5, 7, 9, 11],
  dorian:         [0, 2, 3, 5, 7, 9, 10],
  phrygian:       [0, 1, 3, 5, 7, 8, 10],
  harmonic_minor: [0, 2, 3, 5, 7, 8, 11],
  pentatonic_min: [0, 3, 5, 7, 10],
  blues:          [0, 3, 5, 6, 7, 10],
};

export class StudioAIClient {
  constructor(store, engine) {
    this.store = store;
    this.engine = engine;
    this.kb = new MaxKnowledgeEngine();
    this._var = 0;
  }

  async initKnowledge() {
    return this.kb.load();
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

  async generateMelody({
    key = 'C',
    scale = 'minor',
    style = 'trap',
    contour = 'call_response',
    mode = 'melody',
    targetChannelIdx = null,
    density = 0.68,
    temperature = 1.0,
  } = {}) {
    const chIdx = targetChannelIdx != null
      ? targetChannelIdx
      : (mode === 'chords'
          ? this.store.channels.findIndex((c) => /key|piano|pad/i.test(c.name))
          : (mode === 'bass'
              ? this.store.channels.findIndex((c) => /bass|808/i.test(c.name))
              : this.store.channels.findIndex((c) => /lead|pluck|synth/i.test(c.name))));

    const resolvedIdx = chIdx >= 0 ? chIdx : this.store.selectedChannelIdx;
    const targetCh = this.store.channels[resolvedIdx];
    if (!targetCh) return null;

    const keysCh = this.store.channels.find((c) => /key|piano|pad/i.test(c.name));
    const chordNotes = Array.isArray(keysCh?.notes) ? keysCh.notes : [];

    let data = null;
    try {
      const res = await fetch('/api/ai/melody', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key,
          scale,
          style,
          contour,
          mode,
          steps: this.store.steps || 16,
          density,
          temperature,
          chord_notes: chordNotes,
        }),
      });
      if (res.ok) data = await res.json();
    } catch (_) {}

    if (!data?.notes?.length) {
      data = this._composeLocalMelody({ key, scale, style, contour, mode, stepsCount: this.store.steps || 16, chordNotes });
    }

    this.store.pushUndo(`Max ${mode} (${targetCh.name})`);
    targetCh.notes = data.notes.map((n) => ({ ...n }));
    targetCh.steps.fill(false);
    targetCh.notes.forEach((n) => {
      const st = Math.floor(n.step);
      if (st >= 0 && st < this.store.steps) {
        targetCh.steps[st] = true;
        targetCh.velocity[st] = n.velocity ?? 0.8;
      }
    });
    this.store.selectedChannelIdx = resolvedIdx;
    this.store.emit('channels-changed');
    this.store.emit('rack-changed');

    return {
      channelName: targetCh.name,
      channelIdx: resolvedIdx,
      noteCount: targetCh.notes.length,
      key: data.key || key,
      scale: data.scale || scale,
      mode,
    };
  }

  _composeLocalMelody({ key = 'C', scale = 'minor', style = 'trap', contour = 'call_response', mode = 'melody', stepsCount = 16, chordNotes = [] }) {
    this._var++;
    const rootPc = Math.max(0, NOTE_NAMES.indexOf(key.toUpperCase()));
    const intervals = SCALES[scale] || SCALES.minor;
    const degToMidi = (base, deg) => {
      const n = intervals.length;
      return base + rootPc + intervals[((deg % n) + n) % n] + Math.floor(deg / n) * 12;
    };

    if (mode === 'chords') {
      const notes = [];
      const degs = [0, 5, 3, 4];
      for (let s = 0; s < stepsCount; s += 4) {
        const d = degs[(s / 4) % degs.length];
        [0, 2, 4, 6].forEach((off, idx) => {
          notes.push({ step: s, midi: Math.max(48, Math.min(76, degToMidi(48, d + off))), length: 4, velocity: Number((0.76 - idx * 0.04).toFixed(2)) });
        });
      }
      return { notes, key, scale, mode };
    }

    if (mode === 'bass') {
      const rhythm = [0, 3, 6, 8, 10, 14];
      const notes = [];
      for (let b = 0; b < stepsCount; b += 16) {
        rhythm.forEach((rel) => {
          const step = b + rel;
          if (step >= stepsCount) return;
          const slide = (rel === 6 || rel === 14) && (style === 'trap' || style === 'drill');
          notes.push({ step, midi: 36 + rootPc + (slide ? 12 : 0), length: rel % 4 === 0 ? 2 : 1, slide, velocity: rel % 4 === 0 ? 0.92 : 0.78 });
        });
      }
      return { notes, key, scale, mode };
    }

    const motif = contour === 'arp'
      ? [0, 2, 4, 7, 4, 2, 0, 4]
      : (this._var % 2 === 0 ? [0, 2, 4, 3, 2, 1, 2, 0] : [0, 4, 3, 5, 4, 2, 1, 0]);
    const rhythm = style === 'house' ? [0, 2, 4, 6, 8, 10, 12, 14] : [0, 2, 3, 6, 8, 10, 11, 14];
    const baseOct = contour === 'counter' ? 60 : 72;
    const notes = [];

    for (let b = 0; b < Math.max(1, stepsCount / 16); b++) {
      const barShift = b % 2 === 1 ? 1 : 0;
      rhythm.forEach((rel, i) => {
        const step = b * 16 + rel;
        if (step >= stepsCount) return;
        let midi = degToMidi(baseOct, motif[i % motif.length] + barShift);
        if (chordNotes.length && rel % 4 === 0) {
          const matching = chordNotes.find((cn) => Math.abs(cn.step - (step % 16)) <= 2);
          if (matching) midi = baseOct + (matching.midi % 12);
        }
        notes.push({
          step,
          midi: Math.max(55, Math.min(88, midi)),
          length: rel % 8 === 0 ? 2 : 1,
          velocity: rel % 4 === 0 ? 0.88 : 0.74,
        });
      });
    }
    return { notes, key, scale, mode };
  }

  async generateCounterMelody(opts = {}) {
    const res = await this.generateMelody({
      key: opts.key || 'C',
      scale: opts.scale || 'minor',
      style: opts.style || 'trap',
      contour: 'counter',
      mode: 'melody',
      temperature: opts.temperature ?? 1.05,
    });
    return res?.noteCount || 0;
  }

  humanizePattern() {
    this.store.pushUndo('Humanize Groove');
    this.store.channels.forEach((ch) => {
      ch.velocity = ch.velocity.map((v, i) => {
        const base = i % 4 === 0 ? 0.88 : (i % 2 === 0 ? 0.76 : 0.64);
        const jitter = (Math.random() - 0.5) * 0.14;
        return Number(Math.max(0.35, Math.min(1.0, (v ? base : 0.75) + jitter)).toFixed(2));
      });
      if (Array.isArray(ch.notes)) {
        ch.notes.forEach((n) => {
          const metric = Math.floor(n.step) % 4 === 0 ? 0.88 : 0.75;
          n.velocity = Number(Math.max(0.42, Math.min(0.98, metric + (Math.random() - 0.5) * 0.16)).toFixed(2));
        });
      }
    });
    this.store.emit('rack-changed');
  }

  autoMix() {
    this.store.pushUndo('Max Auto Mix');
    this.store.channels.forEach((ch) => {
      const nm = (ch.name || '').toLowerCase();
      if (nm.includes('kick')) { ch.volume = 0.94; ch.pan = 0; ch.eq = { low: 2, mid: -1, high: 0 }; }
      else if (nm.includes('bass') || nm.includes('808')) { ch.volume = 0.88; ch.pan = 0; ch.eq = { low: 2.5, mid: -1.5, high: -2 }; }
      else if (nm.includes('hat')) { ch.volume = 0.66; ch.pan = nm.includes('open') ? -0.24 : 0.22; ch.eq = { low: -4, mid: 0, high: 2.5 }; }
      else if (nm.includes('key') || nm.includes('piano')) { ch.volume = 0.72; ch.pan = -0.14; ch.reverbSend = 0.26; ch.eq = { low: -2, mid: 1, high: 1.5 }; }
      else if (nm.includes('lead') || nm.includes('pluck')) { ch.volume = 0.70; ch.pan = 0.16; ch.reverbSend = 0.22; ch.delaySend = 0.16; }
    });
    this.engine.setWarmth(0.24);
    this.engine.setEQBand(0, 0, 34);
    this.engine.setEQBand(1, 1.5, 95);
    this.engine.setEQBand(5, 1.8, 8500);
    this.engine.syncTracksFromStore();
    this.store.emit('mixer-changed');
  }

  async executeCommand(
    text,
    { ollamaModel = null, key = 'C', scale = 'minor', style = 'trap', onSelectTab = null, exporter = null } = {}
  ) {
    const q = String(text || '').trim();
    const low = q.toLowerCase();
    if (!q) return { kind: 'info', title: 'MAX', body: 'Type a studio command, melody request, or production question.' };

    // Extract inline key/scale hints like "F# minor melody" or "in A dorian"
    const keyMatch = q.match(/\b([A-G]#?)\s+(major|minor|dorian|phrygian|harmonic|pentatonic|blues)/i);
    if (keyMatch) {
      key = keyMatch[1].toUpperCase();
      const s = keyMatch[2].toLowerCase();
      scale = s === 'harmonic' ? 'harmonic_minor' : (s === 'pentatonic' ? 'pentatonic_min' : s);
    }

    // 1. Direct Transport, Mode & System Control Commands
    if (/^(play|start playback|resume)\b/.test(low)) {
      await this.engine.play();
      return { kind: 'transport', title: 'MAX TRANSPORT', body: `Playback started in ${this.store.playbackMode.toUpperCase()} mode (${this.store.bpm} BPM).` };
    }
    if (/^(stop|pause|halt)\b/.test(low)) {
      this.engine.stop();
      return { kind: 'transport', title: 'MAX TRANSPORT', body: 'Playback stopped.' };
    }
    if (/^(song mode|switch to song)\b/.test(low)) {
      this.store.playbackMode = 'song';
      this.store.emit('transport', { playing: this.engine.isPlaying });
      onSelectTab?.('playlist');
      return { kind: 'transport', title: 'MAX MODE', body: 'Switched to SONG playback mode.' };
    }
    if (/^(pattern mode|pat mode|switch to pattern)\b/.test(low)) {
      this.store.playbackMode = 'pattern';
      this.store.emit('transport', { playing: this.engine.isPlaying });
      return { kind: 'transport', title: 'MAX MODE', body: `Switched to PATTERN mode (${this.store.activePattern}).` };
    }
    if (/^reset\s+audio\b/.test(low)) {
      await this.engine.softReboot({ preservePlayback: this.engine.isPlaying });
      return { kind: 'action', title: 'MAX AUDIO', body: `Audio engine reinitialized cleanly (${this.engine.ctx?.sampleRate || 48000} Hz).` };
    }
    if (/^(clear pattern|clear rack)\b/.test(low)) {
      this.store.pushUndo('Clear Active Pattern');
      this.store.channels.forEach((ch) => { ch.steps.fill(false); ch.notes = []; });
      this.store.emit('rack-changed');
      return { kind: 'action', title: 'MAX RACK', body: `Cleared steps and notes in ${this.store.activePattern}.` };
    }
    if (/^(clone pattern|new pattern)\b/.test(low)) {
      const next = this.store.clonePattern(this.store.activePattern);
      return { kind: 'action', title: 'MAX PATTERN', body: `Cloned into ${next || 'new pattern'}.` };
    }

    // Direct BPM / Swing set command (without regenerating full beat unless requested)
    const pureBpm = low.match(/^(?:set\s+)?(?:bpm|tempo)\s*(?:to|=)?\s*(\d{2,3})$/);
    if (pureBpm) {
      const bpm = Math.max(40, Math.min(260, parseInt(pureBpm[1], 10)));
      this.store.bpm = bpm;
      this.engine.setDelayTempo(bpm);
      this.store.emit('mixer-changed');
      return { kind: 'transport', title: 'MAX TEMPO', body: `Tempo set to ${bpm} BPM (ping-pong delay synced).` };
    }

    // Tab Navigation Commands
    if (/^(open|show|go to)\s+(piano\s*roll|playlist|mixer|ai\s*melody|ai\s*studio)\b/.test(low)) {
      if (low.includes('piano')) onSelectTab?.('piano-roll');
      else if (low.includes('playlist')) onSelectTab?.('playlist');
      else if (low.includes('mixer')) onSelectTab?.('mixer');
      else onSelectTab?.('ai-studio');
      return { kind: 'nav', title: 'MAX NAV', body: 'Switched studio workspace view.' };
    }

    // Add Instrument Channel Command
    const addMatch = low.match(/^add\s+(.+?)(?:\s+channel|\s+track)?$/);
    if (addMatch && !/song|arrangement|beat|melody|chord|bassline|808/.test(low)) {
      const wanted = addMatch[1].trim();
      const preset = INSTRUMENT_PRESETS.find((p) => p.name.toLowerCase().includes(wanted) || p.id.toLowerCase().includes(wanted));
      if (preset) {
        this.store.addChannel(preset);
        return { kind: 'rack', title: 'MAX RACK', body: `Added ${preset.name} (${preset.type}) channel to the Channel Rack.` };
      }
    }

    // 2. Knowledge Query -> Studio Handbook / Live Status / Music Tag Model / 3,700+ Q&A / Ollama
    const looksLikeCreate = /\b(make|create|generate|write|compose|build|produce|flip)\s+(a\s+)?/.test(low);
    if (this.kb.isKnowledgeQuery(q) && !looksLikeCreate) {
      await this.kb.load();
      const best = this.kb.getBestAnswer(q, this.store);
      if (best) {
        return { kind: 'knowledge', title: `MAX // ${best.topic}`, body: best.answer };
      }
      if (ollamaModel) {
        try {
          const res = await fetch('/api/ai/llm-chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provider: 'ollama', model: ollamaModel, messages: [{ role: 'user', content: q }], temperature: 0.5 }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.content) return { kind: 'knowledge', title: `MAX (${ollamaModel})`, body: data.content };
          }
        } catch (_) {}
      }
      return {
        kind: 'knowledge',
        title: 'MAX // STUDIO GUIDE',
        body: 'Try asking about shortcuts, exporting WAV/stems, Piano Roll tools (Fold/Strum/Chop), Song Playlist blocks, Mixer/EQ, sound troubleshooting, or genre instrumentation (e.g. "instruments for lo-fi").',
      };
    }

    // 3. Music Composition & Production Actions
    if (/\b(audit|analyze|check mix|review)\b/.test(low)) {
      return { kind: 'knowledge', title: 'MAX AUDIT', body: this.analyzeSession() };
    }
    if (/\b(arrange|auto.?arrange|full song)\b/.test(low) && !/beat/.test(low)) {
      this.autoArrangeSong();
      onSelectTab?.('playlist');
      return { kind: 'action', title: 'MAX PLAYLIST', body: 'Auto-arranged 48-bar Intro, Hook, Verse, Chorus & Outro in Song Mode.' };
    }
    if (/\bexport\b/.test(low) && exporter) {
      await exporter.exportMix(4);
      return { kind: 'action', title: 'MAX EXPORT', body: 'Rendered offline WAV mixdown.' };
    }
    if (/(bassline|sub bass|808 line)/.test(low) && !/(beat|drums|full song)/.test(low)) {
      const b = await this.generateMelody({ key, scale, style, mode: 'bass' });
      return { kind: 'melody', title: 'AI MELODY // BASS', body: `Generated ${b.noteCount} chord-locked bass notes on ${b.channelName} (${b.key} ${b.scale}).` };
    }
    if (/(melody|counter|hook|arp|riff)/.test(low) && !/(beat|drums|full song)/.test(low)) {
      const m = await this.generateMelody({
        key, scale, style,
        contour: /arp/.test(low) ? 'arp' : (/hook/.test(low) ? 'hook' : (/counter/.test(low) ? 'counter' : 'call_response')),
      });
      return { kind: 'melody', title: 'AI MELODY', body: `Generated ${m.noteCount} chord-synced notes on ${m.channelName} (${m.key} ${m.scale}).` };
    }
    if (/chord|harmony/.test(low) && !/beat/.test(low)) {
      const c = await this.generateMelody({ key, scale, style, mode: 'chords' });
      return { kind: 'melody', title: 'AI HARMONY', body: `Generated ${c.noteCount} voiced chord notes on ${c.channelName} (${c.key} ${c.scale}).` };
    }
    if (/humanize|groove/.test(low)) {
      this.humanizePattern();
      return { kind: 'action', title: 'MAX HUMANIZE', body: 'Applied natural metric accents and velocity dynamics across active tracks.' };
    }
    if (/auto.?mix|balance mix/.test(low)) {
      this.autoMix();
      return { kind: 'action', title: 'MAX MIXER', body: 'Balanced low-end center, stereo highs, sends, and master warmth.' };
    }

    const res = await this.produce(q, { ollamaModel });
    return { kind: 'production', title: 'MAX PRODUCER', body: res?.message || `Produced pattern at ${this.store.bpm} BPM.` };
  }

  async learnCurrentPattern(genre = 'trap') {
    const snap = this.store.snapshotPattern();
    const patternObj = {};
    snap.channels.forEach((c) => { patternObj[c.name] = c.steps.map((x) => (x ? 1 : 0)); });
    try {
      const res = await fetch('/api/train/song', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          song_name: this.store.projectTitle || 'Studio Pattern',
          genre,
          bpm: Math.round(this.store.bpm || 140),
          pattern_json: JSON.stringify(patternObj),
          auto_approve: true,
        }),
      });
      if (res.ok) return await res.json();
    } catch (_) {}
    return { ok: false, message: 'Server unavailable — pattern kept locally.' };
  }

  async getTrainingStatus() {
    try {
      const [hRes, pRes] = await Promise.all([
        fetch('/api/train/hours/status'),
        fetch('/api/train/learned-patterns'),
      ]);
      const hours = hRes.ok ? await hRes.json() : {};
      const pat = pRes.ok ? await pRes.json() : {};
      return { ...hours, total_patterns: pat.total_patterns ?? hours.patterns_generated ?? 0 };
    } catch (_) {
      return null;
    }
  }

  async startTraining(durationHours = 1.0) {
    try {
      const res = await fetch('/api/train/hours/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ duration_hours: durationHours }),
      });
      if (res.ok) return await res.json();
    } catch (_) {}
    return null;
  }

  async stopTraining() {
    try {
      const res = await fetch('/api/train/hours/stop', { method: 'POST' });
      if (res.ok) return await res.json();
    } catch (_) {}
    return null;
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
    const key = genre === 'lo-fi' || genre === 'r&b' ? 'F' : (genre === 'house' ? 'A' : 'D');
    const chordRes = this._composeLocalMelody({ key, scale: 'minor', style: genre, mode: 'chords', stepsCount: 16 });
    const bassRes = this._composeLocalMelody({ key, scale: 'minor', style: genre, mode: 'bass', stepsCount: 16, chordNotes: chordRes.notes });
    const leadRes = this._composeLocalMelody({ key, scale: 'minor', style: genre, mode: 'melody', stepsCount: 16, chordNotes: chordRes.notes });

    const toSteps = (notes) => {
      const s = Array(16).fill(0);
      notes.forEach((n) => { if (n.step >= 0 && n.step < 16) s[Math.floor(n.step)] = 1; });
      return s;
    };

    return {
      message: `Max produced ${genre.toUpperCase()} (${key} minor @ ${bpm} BPM) with motif Lead, Chords, 808/Bass & FX.`,
      beat: {
        bpm, genre, swing,
        channels: [
          { name: 'Kick',     steps: g.Kick,        velocity: g.Kick.map((x) => x ? 0.92 : 0) },
          { name: 'Clap',     steps: g.Clap,        velocity: g.Clap.map((x) => x ? 0.78 : 0) },
          { name: 'Hi-Hat C', steps: g['Hi-Hat C'], velocity: g['Hi-Hat C'].map((x, i) => x ? (i % 2 === 0 ? 0.78 : 0.54) : 0) },
          { name: 'Hi-Hat O', steps: g['Hi-Hat O'], velocity: g['Hi-Hat O'].map((x) => x ? 0.68 : 0) },
          { name: 'Snare',    steps: g.Snare,       velocity: g.Snare.map((x) => x ? 0.84 : 0) },
          { name: 'Tom',      steps: [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,1], velocity: Array(16).fill(0.7) },
          { name: 'Bass',     instrument: genre === 'house' || genre === 'lo-fi' ? 'bass' : '808', steps: toSteps(bassRes.notes), notes: bassRes.notes },
          { name: 'Keys',     instrument: genre === 'house' ? 'piano' : 'rhodes', steps: toSteps(chordRes.notes), notes: chordRes.notes },
          { name: 'Lead',     instrument: genre === 'trap' ? 'pluck' : 'supersaw', steps: toSteps(leadRes.notes), notes: leadRes.notes },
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
