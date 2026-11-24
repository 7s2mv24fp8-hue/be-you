/**
 * BeYou Studio — AI Producer v3
 * Human-friendly chat with a real music producer feel.
 * Four clients: BeYou (built-in) | Gemini | Ollama | LM Studio
 */

'use strict';

// ─── Constants ────────────────────────────────────────────────────────────────

const AI_PRODUCER_CHANNELS = ['Kick', 'Clap', 'Hi-Hat C', 'Hi-Hat O', 'Snare', 'Tom', 'Bass', 'Keys', 'Lead'];

const AI_PRODUCER_GENRES = [
  'Hip-Hop', 'Trap', 'Drill', 'Lo-Fi', 'House', 'Techno', 'Drum & Bass', 'Reggaeton',
  'Afrobeats', 'Electronic', 'Jazz', 'R&B', 'Pop', 'Rock',
  'Synthwave', 'Ambient', 'Phonk', 'UK Garage',
];

const AI_PRODUCER_MOODS = [
  'Dark', 'Energetic', 'Chill', 'Aggressive', 'Dreamy', 'Groovy',
  'Melancholic', 'Uplifting', 'Minimal', 'Epic', 'Funky', 'Atmospheric',
];

const AI_PRODUCER_ACTIONS = [
  { id: 'full',      icon: '', label: 'Full Production',  desc: 'Beat, Chords, Arrangement & Mix' },
  { id: 'beat',      icon: '', label: 'Generate Beat',    desc: 'Create drum, chord & melodic patterns' },
  { id: 'mix',       icon: '', label: 'Mix & Master',     desc: 'Auto-level, pan, reverb & EQ balance' },
  { id: 'variation', icon: '', label: 'Add Variation',    desc: 'Evolve groove fills & melody phrases' },
  { id: 'analyze',   icon: '', label: 'Analyze Mix',      desc: 'Audit track balance, chords & gaps' },
  { id: 'random',    icon: '', label: 'Surprise Me',      desc: 'Fresh genre, chord & style session' },
];

// Prompt starters shown in the chat welcome screen
const PROMPT_STARTERS = [
  { emoji: '', text: 'Dark trap beat with sliding 808s at 140 BPM' },
  { emoji: '', text: 'Dreamy lo-fi hip hop with warm Rhodes chords' },
  { emoji: '', text: 'Full R&B arrangement at 78 BPM with lush keys' },
  { emoji: '', text: 'Synthwave 80s retrowave groove at 120 BPM' },
  { emoji: '', text: 'Driving four-on-the-floor deep house' },
  { emoji: '', text: 'Analyze my session and master the mix' },
];

const GEMINI_SYSTEM_PROMPT = `You are an expert music producer AI inside BeYou Studio DAW.
The DAW has 9 core channels (16+ steps): Kick, Clap, Hi-Hat C, Hi-Hat O, Snare, Tom, Bass, Keys, Lead.
Steps: 0=off, 1=on. Velocity: 0.0-1.0.
Supported instruments: 808, bass, rhodes, keys, piano, pad, strings, pluck, bell, supersaw.

Respond ONLY with valid JSON:
{
  "message": "Casual, direct 1-2 sentence studio engineer response",
  "beat": { "bpm": <60-200>, "genre": "<genre>", "swing": <0-0.3>, "channels": [{"name":"<name>","instrument":"<voice>","steps":[16 values],"velocity":[16 values],"notes":[{"step":0,"midi":60,"length":2,"velocity":0.8}]}] },
  "mix": { "master_volume": <0-1>, "channels": [{"name":"<name>","volume":<0-1>,"pan":<-1 to 1>,"reverbSend":<0-0.6>,"delaySend":<0-0.5>,"muted":false}] },
  "suggestions": ["short actionable tip 1", "tip 2", "tip 3"]
}
Keep Keys chords, Bass roots, and Lead melody harmonically locked in key. No emojis or markdown bold.`;

// ─── JSON parsing helper ─────────────────────────────────────────────────────

function parseLLMJSON(text) {
  if (!text) throw new Error('Empty AI response');
  try { return JSON.parse(text); } catch (_) {}
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (m) { try { return JSON.parse(m[1].trim()); } catch (__) {} }
  const s = text.indexOf('{'), e = text.lastIndexOf('}');
  if (s !== -1 && e > s) { try { return JSON.parse(text.slice(s, e + 1)); } catch (___) {} }
  throw new Error('Could not parse AI response');
}

// ─── 1. GEMINI CLIENT ────────────────────────────────────────────────────────

class GeminiClient {
  constructor() {
    this.apiKey = localStorage.getItem('beyou-gemini-key') || '';
    this.model  = 'gemini-2.0-flash';
    this.base   = 'https://generativelanguage.googleapis.com/v1beta/models';
    this._ctrl  = null;
  }
  setApiKey(k) { this.apiKey = k; localStorage.setItem('beyou-gemini-key', k); }
  hasKey() { return this.apiKey.length > 10; }

  async testConnection() {
    try {
      const r = await fetch(`${this.base}/${this.model}?key=${this.apiKey}`);
      if (!r.ok) { const e = await r.json().catch(() => ({})); return { ok: false, message: e.error?.message || `HTTP ${r.status}` }; }
      return { ok: true, message: ' Gemini is connected and ready!' };
    } catch (e) { return { ok: false, message: `Connection failed: ${e.message}` }; }
  }

  async chat(messages, systemPrompt, { onStatus = () => {} } = {}) {
    if (this._ctrl) this._ctrl.abort();
    this._ctrl = new AbortController();
    onStatus('thinking');
    const contents = messages.map(m => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: m.text }],
    }));
    try {
      const r = await fetch(`${this.base}/${this.model}:generateContent?key=${this.apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: this._ctrl.signal,
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { temperature: 0.8, maxOutputTokens: 2048 },
        }),
      });
      if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error?.message || `HTTP ${r.status}`); }
      const d = await r.json();
      onStatus('done');
      this._ctrl = null;
      return parseLLMJSON(d.candidates?.[0]?.content?.parts?.[0]?.text || '');
    } catch (e) {
      if (e.name === 'AbortError') { onStatus('cancelled'); throw new Error('Cancelled'); }
      onStatus('error'); this._ctrl = null; throw e;
    }
  }
  cancel() { if (this._ctrl) { this._ctrl.abort(); this._ctrl = null; } }
}

// ─── 2. OLLAMA CLIENT ────────────────────────────────────────────────────────

class OllamaClient {
  constructor() {
    this.base  = localStorage.getItem('beyou-ollama-url') || 'http://127.0.0.1:11434';
    this.model = localStorage.getItem('beyou-ollama-model') || 'llama3.2';
    this._ctrl = null;
  }
  setConfig(url, model) {
    if (url  !== undefined) { this.base  = (url  || 'http://127.0.0.1:11434').replace(/\/+$/, ''); localStorage.setItem('beyou-ollama-url', this.base); }
    if (model !== undefined) { this.model = model || 'llama3.2'; localStorage.setItem('beyou-ollama-model', this.model); }
  }
  async fetchModels() {
    try {
      const pr = await fetch(`/api/ai/llm-models?provider=ollama&endpoint=${encodeURIComponent(this.base)}`);
      if (pr.ok) {
        const pd = await pr.json();
        if (pd.available && Array.isArray(pd.models)) return pd.models;
      }
    } catch (_) {}
    const r = await fetch(`${this.base}/api/tags`);
    const d = await r.json();
    return (d.models || []).map(m => m.name);
  }
  async testConnection() {
    try {
      const models = await this.fetchModels();
      return { ok: true, message: `Ollama connected (${models.length} model(s) ready)` };
    } catch (e) { return { ok: false, message: `Cannot reach Ollama at ${this.base}. Ensure ollama serve is running.` }; }
  }
  async chat(messages, systemPrompt, { onStatus = () => {} } = {}) {
    if (this._ctrl) this._ctrl.abort();
    this._ctrl = new AbortController();
    onStatus('thinking');
    const ollamaMessages = [
      { role: 'system', content: systemPrompt },
      ...messages.map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text })),
    ];
    try {
      // Use same-origin server proxy first to eliminate CORS failures
      try {
        const pr = await fetch('/api/ai/llm-chat', {
          method: 'POST',
          signal: this._ctrl.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ provider: 'ollama', endpoint: this.base, model: this.model, messages: ollamaMessages, temperature: 0.65 }),
        });
        if (pr.ok) {
          const pd = await pr.json();
          onStatus('done'); this._ctrl = null;
          return parseLLMJSON(pd.content || '');
        }
      } catch (proxyErr) {
        if (proxyErr.name === 'AbortError') throw proxyErr;
      }

      const r = await fetch(`${this.base}/api/chat`, {
        method: 'POST', signal: this._ctrl.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: this.model, messages: ollamaMessages, stream: false, format: 'json' }),
      });
      if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || `HTTP ${r.status}`); }
      const d = await r.json();
      onStatus('done'); this._ctrl = null;
      return parseLLMJSON(d.message?.content || '');
    } catch (e) {
      if (e.name === 'AbortError') { onStatus('cancelled'); throw new Error('Cancelled'); }
      onStatus('error'); this._ctrl = null;
      throw e;
    }
  }
  cancel() { if (this._ctrl) { this._ctrl.abort(); this._ctrl = null; } }
}

// ─── 3. LOCAL OPENAI-COMPATIBLE CLIENT (LM Studio, LocalAI) ─────────────────

class OpenAICompatClient {
  constructor() {
    this.base  = localStorage.getItem('beyou-local-openai-url') || 'http://127.0.0.1:1234/v1';
    this.model = localStorage.getItem('beyou-local-openai-model') || 'local-model';
    this._ctrl = null;
  }
  setConfig(url, model) {
    if (url   !== undefined) { this.base  = (url  || 'http://127.0.0.1:1234/v1').replace(/\/+$/, ''); localStorage.setItem('beyou-local-openai-url', this.base); }
    if (model !== undefined) { this.model = model || 'local-model'; localStorage.setItem('beyou-local-openai-model', this.model); }
  }
  async fetchModels() {
    try {
      const rootBase = this.base.replace(/\/v1$/, '');
      const pr = await fetch(`/api/ai/llm-models?provider=lmstudio&endpoint=${encodeURIComponent(rootBase)}`);
      if (pr.ok) {
        const pd = await pr.json();
        if (pd.available && Array.isArray(pd.models)) return pd.models;
      }
    } catch (_) {}
    const r = await fetch(`${this.base}/models`);
    const d = await r.json();
    return (d.data || []).map(m => m.id);
  }
  async testConnection() {
    try {
      await this.fetchModels();
      return { ok: true, message: `Local server connected at ${this.base}` };
    } catch (e) { return { ok: false, message: `Cannot reach server at ${this.base}.` }; }
  }
  async chat(messages, systemPrompt, { onStatus = () => {} } = {}) {
    if (this._ctrl) this._ctrl.abort();
    this._ctrl = new AbortController();
    onStatus('thinking');
    const chatMsgs = [
      { role: 'system', content: systemPrompt },
      ...messages.map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text })),
    ];
    try {
      try {
        const rootBase = this.base.replace(/\/v1$/, '');
        const pr = await fetch('/api/ai/llm-chat', {
          method: 'POST',
          signal: this._ctrl.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ provider: 'lmstudio', endpoint: rootBase, model: this.model, messages: chatMsgs, temperature: 0.75 }),
        });
        if (pr.ok) {
          const pd = await pr.json();
          onStatus('done'); this._ctrl = null;
          return parseLLMJSON(pd.content || '');
        }
      } catch (proxyErr) {
        if (proxyErr.name === 'AbortError') throw proxyErr;
      }

      const body = { model: this.model, stream: false, temperature: 0.8, messages: chatMsgs, response_format: { type: 'json_object' } };
      const r = await fetch(`${this.base}/chat/completions`, {
        method: 'POST', signal: this._ctrl.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error?.message || `HTTP ${r.status}`); }
      const d = await r.json();
      onStatus('done'); this._ctrl = null;
      return parseLLMJSON(d.choices?.[0]?.message?.content || '');
    } catch (e) {
      if (e.name === 'AbortError') { onStatus('cancelled'); throw new Error('Cancelled'); }
      onStatus('error'); this._ctrl = null; throw e;
    }
  }
  cancel() { if (this._ctrl) { this._ctrl.abort(); this._ctrl = null; } }
}

// ─── 4. BEYOU BUILT-IN CLIENT ────────────────────────────────────────────────

class BeYouClient {
  constructor() { this._ctrl = null; }

  async testConnection() {
    try {
      const r = await fetch('/health');
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return { ok: true, message: ' BeYou Music AI is ready — 20 genres, trained on real drummer data.' };
    } catch (e) { return { ok: false, message: `Server offline: ${e.message}` }; }
  }

  async chat(messages, systemPrompt, { onStatus = () => {} } = {}) {
    if (this._ctrl) this._ctrl.abort();
    this._ctrl = new AbortController();

    // Extract last user message and enrich with genre/mood context
    const lastUser = [...messages].reverse().find(m => m.role === 'user');
    let prompt = lastUser?.text || 'make a beat';
    let density = 0.50;
    if (systemPrompt) {
      const genreM = systemPrompt.match(/selected genre\(s\):\s*([^\n]+)/i);
      const moodM  = systemPrompt.match(/selected mood\(s\):\s*([^\n]+)/i);
      const bpmM   = systemPrompt.match(/BPM:\s*(\d+)/i);
      const parts = [];
      if (genreM) parts.push(genreM[1].trim().toLowerCase());
      if (moodM) {
        const mStr = moodM[1].trim().toLowerCase();
        parts.push(mStr);
        if (mStr.includes('chill') || mStr.includes('minimal') || mStr.includes('dreamy')) density = 0.25;
        else if (mStr.includes('aggressive') || mStr.includes('energetic') || mStr.includes('epic')) density = 0.85;
      }
      if (bpmM) parts.push(`${bpmM[1]} bpm`);
      if (parts.length > 0 && !prompt.includes('bpm') && prompt.length < 80) {
        prompt = `${parts.join(' ')} ${prompt}`.trim();
      }
    }

    onStatus('composing');
    try {
      const r = await fetch('/api/ai/produce', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          temperature: 1.15,
          top_p: 0.90,
          repetition_penalty: 1.35,
          rhythmic_density: density
        }),
        signal: this._ctrl.signal,
      });
      if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.detail || `Server error HTTP ${r.status}`); }
      const result = await r.json();
      onStatus('done'); this._ctrl = null;
      return result;
    } catch (e) {
      if (e.name === 'AbortError') { onStatus('cancelled'); throw new Error('Cancelled'); }
      onStatus('error'); this._ctrl = null; throw e;
    }
  }
  cancel() { if (this._ctrl) { this._ctrl.abort(); this._ctrl = null; } }
}

// ─── 5. BEAT GENERATOR ───────────────────────────────────────────────────────

class BeatGenerator {
  static apply(beatData, sequencer) {
    if (!beatData || !sequencer) return;
    if (typeof sequencer.pushUndo === 'function') sequencer.pushUndo('AI Beat');
    if (beatData.bpm >= 20 && beatData.bpm <= 300) sequencer.setBPM(beatData.bpm);
    if (typeof beatData.swing === 'number' && typeof sequencer.setSwing === 'function') {
      sequencer.setSwing(beatData.swing);
    }
    if (!Array.isArray(beatData.channels)) return;

    const genre = (beatData.genre || 'trap').toLowerCase();
    const genreKeys = {
      'trap': 38, 'drill': 38, 'hip-hop': 36, 'lo-fi': 41, 'house': 45,
      'techno': 40, 'synthwave': 45, 'phonk': 42, 'afrobeats': 43, 'r&b': 41
    };
    const baseRoot = genreKeys[genre] || 38;
    const chordOffsets = genre === 'lo-fi' || genre === 'r&b'
      ? [[2, 5, 9, 12], [7, 11, 14, 17], [0, 4, 7, 11], [-3, 0, 4, 7]]
      : [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]];
    const minorScale = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17, 19];

    beatData.channels.forEach(chData => {
      const targetName = (chData.name || '').toLowerCase();
      let ch = sequencer.channels.find(c => (c.name || '').toLowerCase() === targetName);
      if (!ch && targetName.includes('key')) {
        // Ensure a Keys harmonic channel exists even in restored legacy projects
        const addedIdx = sequencer.addChannel?.({
          name: 'Keys', color: '#a29bfe', type: 'synth', instrument: chData.instrument || 'rhodes',
          reverbSend: 0.24, delaySend: 0.08
        });
        if (typeof addedIdx === 'number') ch = sequencer.channels[addedIdx];
      }
      if (!ch) {
        ch = sequencer.channels.find(c => (c.name || '').toLowerCase().includes(targetName));
      }
      if (!ch) return;

      if (chData.instrument) ch.instrument = chData.instrument;
      if (Array.isArray(chData.steps)) {
        for (let i = 0; i < Math.min(sequencer.steps || 16, chData.steps.length); i++) {
          ch.steps[i] = !!chData.steps[i];
        }
      }
      if (Array.isArray(chData.velocity)) {
        for (let i = 0; i < Math.min(sequencer.steps || 16, chData.velocity.length); i++) {
          ch.velocity[i] = Math.max(0, Math.min(1, chData.velocity[i] || 0.8));
        }
      }

      const chNameLower = (ch.name || '').toLowerCase();
      if (Array.isArray(chData.notes) && chData.notes.length > 0) {
        ch.notes = chData.notes.map(n => ({ ...n }));
      } else if (chNameLower.includes('key') || chNameLower.includes('piano') || chNameLower.includes('pad')) {
        ch.notes = [];
        ch.steps.forEach((active, s) => {
          if (!active) return;
          const barIdx = Math.min(3, Math.floor(s / 4));
          const voicing = chordOffsets[barIdx % chordOffsets.length];
          voicing.forEach((iv, vi) => {
            ch.notes.push({
              step: s,
              midi: Math.max(45, Math.min(82, baseRoot + 24 + iv)),
              length: 4,
              velocity: Math.max(0.45, (ch.velocity[s] || 0.75) - vi * 0.04)
            });
          });
        });
      } else if (chNameLower.includes('bass') || chNameLower.includes('808')) {
        ch.notes = [];
        ch.steps.forEach((active, s) => {
          if (!active) return;
          const barIdx = Math.min(3, Math.floor(s / 4));
          const root = baseRoot + chordOffsets[barIdx % chordOffsets.length][0];
          const slideUp = (s === 6 || s === 10 || s === 14);
          const pitch = slideUp ? (root + 12) : ((s === 7 || s === 15) ? root + 7 : root);
          ch.notes.push({
            step: s,
            midi: Math.max(28, Math.min(58, pitch)),
            length: (s % 4 === 0) ? 3 : 1,
            slide: slideUp,
            velocity: ch.velocity[s] || 0.88
          });
        });
      } else if (chNameLower.includes('lead') || chNameLower.includes('synth') || chNameLower.includes('pluck')) {
        ch.notes = [];
        const leadRoot = baseRoot + 36;
        const contour = [0, 2, 4, 2, 3, 5, 4, 1, 4, 5, 6, 4, 3, 2, 1, 0];
        ch.steps.forEach((active, s) => {
          if (!active) return;
          const interval = minorScale[contour[s % contour.length] % minorScale.length];
          ch.notes.push({
            step: s,
            midi: Math.max(60, Math.min(88, leadRoot + interval)),
            length: (s % 4 === 0) ? 2 : 1,
            velocity: ch.velocity[s] || 0.8
          });
        });
      }
    });

    if (typeof sequencer.onPatternChange === 'function') sequencer.onPatternChange();
    if (typeof window !== 'undefined') {
      const targetApp = window.app || window.flStudioApp || window.flApp;
      if (targetApp) {
        targetApp._refreshChannelRack?.();
        targetApp.pianoRoll?.render?.();
        targetApp.playlist?.syncWithChannels?.();
        targetApp.mixer?.syncChannels?.();
      }
    }
  }
  static snapshot(sequencer) {
    return {
      bpm: sequencer.bpm,
      channels: sequencer.channels.map(ch => ({
        name: ch.name, instrument: ch.instrument, steps: [...ch.steps],
        velocity: [...ch.velocity], notes: JSON.parse(JSON.stringify(ch.notes || [])),
        muted: ch.muted, solo: ch.solo
      })),
    };
  }
  static restore(snap, sequencer) {
    if (!snap) return;
    sequencer.setBPM(snap.bpm);
    snap.channels.forEach((s, i) => {
      const ch = sequencer.channels[i];
      if (!ch) return;
      if (s.instrument) ch.instrument = s.instrument;
      ch.steps = [...s.steps]; ch.velocity = [...s.velocity]; ch.muted = s.muted; ch.solo = s.solo;
      if (s.notes) ch.notes = JSON.parse(JSON.stringify(s.notes));
    });
  }
}

// ─── 6. MIX MASTER ───────────────────────────────────────────────────────────

class MixMaster {
  static apply(mixData, sequencer, audioEngine) {
    if (!mixData || !sequencer) return;
    if (mixData.master_volume != null && audioEngine?.setMasterVolume) audioEngine.setMasterVolume(mixData.master_volume);
    if (!Array.isArray(mixData.channels)) return;
    mixData.channels.forEach(chData => {
      const targetName = (chData.name || '').toLowerCase();
      const idx = sequencer.channels.findIndex(c => (c.name || '').toLowerCase() === targetName || (c.name || '').toLowerCase().includes(targetName));
      if (idx === -1) return;
      const ch = sequencer.channels[idx];
      if (chData.volume != null) {
        ch.volume = Math.max(0, Math.min(1.2, chData.volume));
        sequencer.setChannelVolume?.(idx, ch.volume);
      }
      if (chData.pan != null) {
        ch.pan = Math.max(-1, Math.min(1, chData.pan));
        sequencer.setChannelPan?.(idx, ch.pan);
      }
      if (chData.reverbSend != null) {
        ch.reverbSend = Math.max(0, Math.min(1, chData.reverbSend));
        audioEngine?.setTrackSend?.(String(idx), 'reverb', ch.reverbSend);
      }
      if (chData.delaySend != null) {
        ch.delaySend = Math.max(0, Math.min(1, chData.delaySend));
        audioEngine?.setTrackSend?.(String(idx), 'delay', ch.delaySend);
      }
      if (chData.muted != null) {
        ch.muted = chData.muted;
        sequencer.setChannelMute?.(idx, ch.muted);
      }
    });
  }
  static snapshot(sequencer, audioEngine) {
    return {
      masterVolume: audioEngine?.masterVolume ?? 0.9,
      channels: sequencer.channels.map(ch => ({
        name: ch.name, volume: ch.volume ?? 0.85, pan: ch.pan ?? 0,
        reverbSend: ch.reverbSend || 0, delaySend: ch.delaySend || 0, muted: ch.muted ?? false
      })),
    };
  }
  static restore(snap, sequencer, audioEngine) {
    if (!snap) return;
    if (audioEngine?.setMasterVolume) audioEngine.setMasterVolume(snap.masterVolume);
    snap.channels.forEach((s, i) => {
      const ch = sequencer.channels[i];
      if (!ch) return;
      ch.volume = s.volume; ch.pan = s.pan; ch.muted = s.muted;
      ch.reverbSend = s.reverbSend || 0; ch.delaySend = s.delaySend || 0;
      sequencer.setChannelVolume?.(i, s.volume);
      sequencer.setChannelPan?.(i, s.pan);
      sequencer.setChannelMute?.(i, s.muted);
      audioEngine?.setTrackSend?.(String(i), 'reverb', ch.reverbSend);
      audioEngine?.setTrackSend?.(String(i), 'delay', ch.delaySend);
    });
  }
}

// ─── 7. AI PRODUCER ORCHESTRATOR ─────────────────────────────────────────────

class AIProducer {
  constructor() {
    this.beyou       = new BeYouClient();
    this.gemini      = new GeminiClient();
    this.ollama      = new OllamaClient();
    this.localOpenAI = new OpenAICompatClient();

    const stored = localStorage.getItem('beyou-llm-provider');
    this.provider = (['beyou','gemini','ollama','local-openai'].includes(stored)) ? stored : 'beyou';

    // Generational settings
    this.temperature       = 1.15;
    this.topP              = 0.90;
    this.repetitionPenalty = 1.35;
    this.rhythmicDensity   = 0.50;

    this.conversation   = [];
    this.isProcessing   = false;
    this.undoStack      = [];
    this.maxUndo        = 10;
    this.selectedGenres = [];
    this.selectedMoods  = [];
  }

  setProvider(p) {
    if (['beyou','gemini','ollama','local-openai'].includes(p)) {
      this.provider = p;
      localStorage.setItem('beyou-llm-provider', p);
    }
  }
  getProvider() { return this.provider; }

  getActiveClient() {
    if (this.provider === 'gemini')      return this.gemini;
    if (this.provider === 'ollama')      return this.ollama;
    if (this.provider === 'local-openai') return this.localOpenAI;
    return this.beyou;
  }

  getActiveDisplayName() {
    if (this.provider === 'gemini')      return 'Gemini Flash';
    if (this.provider === 'ollama')      return `Ollama (${this.ollama.model})`;
    if (this.provider === 'local-openai') return `Local LLM (${this.localOpenAI.model})`;
    return 'BeYou AI';
  }

  hasActiveConnection() {
    if (this.provider === 'gemini') return this.gemini.hasKey();
    return true;
  }

  async testActiveConnection() { return this.getActiveClient().testConnection(); }

  setApiKey(k) { this.gemini.setApiKey(k); }
  getApiKey()  { return this.gemini.apiKey; }

  _buildSystemPrompt(sequencer) {
    let ctx = GEMINI_SYSTEM_PROMPT;
    ctx += `\n\nCURRENT DAW STATE:\nBPM: ${sequencer.bpm}`;
    sequencer.channels.forEach((ch, i) => {
      ctx += `\nCh${i} (${ch.name}): steps=[${ch.steps.join(',')}]`;
    });
    if (this.selectedGenres.length) ctx += `\n\nUser's selected genre(s): ${this.selectedGenres.join(', ')}`;
    if (this.selectedMoods.length)  ctx += `\nUser's selected mood(s): ${this.selectedMoods.join(', ')}`;
    return ctx;
  }

  _saveUndo(sequencer, audioEngine) {
    this.undoStack.push({ beat: BeatGenerator.snapshot(sequencer), mix: MixMaster.snapshot(sequencer, audioEngine) });
    if (this.undoStack.length > this.maxUndo) this.undoStack.shift();
  }

  undo(sequencer, audioEngine) {
    const snap = this.undoStack.pop();
    if (!snap) return false;
    BeatGenerator.restore(snap.beat, sequencer);
    MixMaster.restore(snap.mix, sequencer, audioEngine);
    return true;
  }
  canUndo() { return this.undoStack.length > 0; }

  async produce(userPrompt, sequencer, audioEngine, { onStatus = () => {} } = {}) {
    const client = this.getActiveClient();
    if (this.isProcessing) { client.cancel(); await new Promise(r => setTimeout(r, 150)); }
    this.isProcessing = true;
    try {
      this.conversation.push({ role: 'user', text: userPrompt });
      if (this.conversation.length > 20) this.conversation = this.conversation.slice(-16);

      let result = null;
      if (this.hasActiveConnection()) {
        try {
          result = await client.chat(this.conversation, this._buildSystemPrompt(sequencer), { onStatus });
        } catch (err) {
          console.warn('[BeYou AI] Client failed, using procedural fallback:', err.message);
          onStatus('composing');
          result = this._proceduralFallback(userPrompt);
        }
      } else {
        onStatus('composing');
        result = this._proceduralFallback(userPrompt);
      }

      if (!result || typeof result !== 'object') result = this._proceduralFallback(userPrompt);

      try { this.conversation.push({ role: 'model', text: JSON.stringify(result) }); } catch (_) {}

      const hasBeat = !!(result.beat?.channels);
      const hasMix  = !!(result.mix?.channels);

      if (hasBeat || hasMix) {
        try { this._saveUndo(sequencer, audioEngine); } catch (_) {}
      }
      if (hasBeat) { try { BeatGenerator.apply(result.beat, sequencer); } catch (e) { console.warn('BeatGenerator.apply:', e); } }
      if (hasMix)  { try { MixMaster.apply(result.mix, sequencer, audioEngine); } catch (e) { console.warn('MixMaster.apply:', e); } }

      return { message: result.message || ' Done!', suggestions: result.suggestions || [], hasBeat, hasMix, bpm: result.beat?.bpm };
    } finally {
      this.isProcessing = false;
    }
  }

  // Procedural fallback when no internet / no key
  _proceduralFallback(prompt) {
    const p = (prompt || '').toLowerCase();
    let genre = 'Hip-Hop';
    if (p.includes('trap') || p.includes('808')) genre = 'Trap';
    else if (p.includes('drill')) genre = 'Drill';
    else if (p.includes('house') || p.includes('club')) genre = 'House';
    else if (p.includes('lofi') || p.includes('lo-fi') || p.includes('chill')) genre = 'Lo-Fi';
    else if (p.includes('techno')) genre = 'Techno';
    else if (p.includes('dnb') || p.includes('drum')) genre = 'Drum & Bass';
    else if (p.includes('afro')) genre = 'Afrobeats';
    else if (p.includes('reggaeton') || p.includes('latin')) genre = 'Reggaeton';
    else if (p.includes('synthwave') || p.includes('80s')) genre = 'Synthwave';
    else if (p.includes('phonk')) genre = 'Phonk';
    else if (p.includes('r&b') || p.includes('rnb') || p.includes('soul')) genre = 'R&B';
    else if (p.includes('jazz')) genre = 'Jazz';
    else if (p.includes('rock')) genre = 'Rock';
    else if (p.includes('pop')) genre = 'Pop';
    else if (p.includes('ambient') || p.includes('relax')) genre = 'Ambient';

    const bpmMap = { 'Trap': 140, 'Drill': 142, 'Hip-Hop': 88, 'Lo-Fi': 80, 'House': 126,
                     'Techno': 135, 'Drum & Bass': 174, 'Reggaeton': 95, 'Afrobeats': 102,
                     'Synthwave': 100, 'Phonk': 130, 'R&B': 80, 'Jazz': 110, 'Rock': 120,
                     'Pop': 115, 'Ambient': 75 };
    const bpmM = p.match(/(\d{2,3})\s*(?:bpm|tempo)/);
    const bpm  = bpmM ? parseInt(bpmM[1]) : (bpmMap[genre] || 100);

    // Multi-variation genre seeds for non-repetitive production
    this._varCounter = (this._varCounter || 0) + 1;
    const vIdx = this._varCounter % 4;

    const genreVariations = {
      'Trap': [
        {
          Kick:     [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0],
          Clap:     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
          'Hi-Hat C': [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
          'Hi-Hat O': [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,0,0],
          Snare:    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
          Tom:      [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
          Bass:     [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0],
          Lead:     [0,0,1,0, 0,0,0,1, 0,0,1,0, 0,1,0,0],
        },
        {
          Kick:     [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,1,0,0],
          Clap:     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
          'Hi-Hat C': [1,1,1,0, 1,1,1,1, 1,0,1,1, 1,1,1,1],
          'Hi-Hat O': [0,0,1,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
          Snare:    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,1],
          Tom:      [0,0,0,0, 0,0,0,0, 0,1,0,0, 0,0,0,0],
          Bass:     [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
          Lead:     [1,0,0,1, 0,0,1,0, 0,1,0,0, 1,0,1,0],
        },
        {
          Kick:     [1,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
          Clap:     [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
          'Hi-Hat C': [1,0,1,0, 1,1,1,0, 1,0,1,0, 1,1,1,1],
          'Hi-Hat O': [0,0,1,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
          Snare:    [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,1],
          Tom:      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,1,0,0],
          Bass:     [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,1,0],
          Lead:     [0,0,1,0, 1,0,0,0, 0,0,1,0, 0,1,1,0],
        },
        {
          Kick:     [1,0,0,1, 0,0,1,0, 0,0,1,0, 1,0,0,0],
          Clap:     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
          'Hi-Hat C': [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
          'Hi-Hat O': [0,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,1,0],
          Snare:    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,1,0,1],
          Tom:      [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
          Bass:     [1,0,0,0, 0,0,1,0, 0,0,0,1, 0,0,1,0],
          Lead:     [0,1,0,0, 1,0,0,1, 0,0,1,0, 1,0,0,1],
        }
      ],
      'Drill': [
        {
          Kick:     [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0],
          Clap:     [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
          'Hi-Hat C': [1,0,1,1, 1,0,1,1, 1,0,1,1, 1,1,1,1],
          'Hi-Hat O': [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,0,1],
          Snare:    [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
          Tom:      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,1,0,0],
          Bass:     [1,0,0,0, 0,0,1,0, 0,0,0,0, 1,0,0,0],
          Lead:     [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1],
        },
        {
          Kick:     [1,0,0,0, 0,0,0,0, 0,0,1,0, 0,1,0,0],
          Clap:     [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
          'Hi-Hat C': [1,1,0,1, 1,0,1,1, 1,0,1,1, 0,1,1,1],
          'Hi-Hat O': [0,0,1,0, 0,0,0,0, 0,0,0,0, 1,0,0,0],
          Snare:    [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,1],
          Tom:      [0,0,0,0, 0,0,0,0, 0,0,0,0, 1,0,0,0],
          Bass:     [1,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,1,0],
          Lead:     [0,0,1,0, 1,0,0,0, 0,1,0,0, 1,0,0,1],
        },
        {
          Kick:     [1,0,0,1, 0,0,0,0, 1,0,0,0, 0,0,1,0],
          Clap:     [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
          'Hi-Hat C': [1,0,1,1, 1,0,1,1, 1,0,1,1, 1,0,1,1],
          'Hi-Hat O': [0,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,1,0],
          Snare:    [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,1,0,0],
          Tom:      [0,0,0,0, 0,0,0,0, 0,1,0,0, 0,0,0,0],
          Bass:     [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0],
          Lead:     [1,0,0,1, 0,0,1,0, 0,0,1,1, 0,1,0,0],
        },
        {
          Kick:     [1,0,0,0, 0,0,1,0, 0,1,0,0, 0,0,1,0],
          Clap:     [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
          'Hi-Hat C': [1,1,1,1, 1,0,1,1, 1,1,1,1, 1,0,1,1],
          'Hi-Hat O': [0,0,0,1, 0,0,0,0, 0,0,0,1, 0,0,0,0],
          Snare:    [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,1,0],
          Tom:      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
          Bass:     [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1],
          Lead:     [0,1,0,0, 0,0,1,0, 1,0,0,0, 0,1,0,0],
        }
      ],
      'Hip-Hop': [
        {
          Kick:     [1,0,0,1, 0,0,0,0, 1,0,0,1, 0,0,0,0],
          Clap:     [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
          'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
          'Hi-Hat O': [0,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,1,0],
          Snare:    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
          Tom:      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,1,0,1],
          Bass:     [1,0,0,1, 0,0,0,0, 1,0,0,0, 0,0,1,0],
          Lead:     [0,0,1,0, 0,1,0,0, 0,0,1,0, 1,0,0,0],
        },
        {
          Kick:     [1,0,0,0, 0,0,1,0, 0,1,0,0, 0,0,0,0],
          Clap:     [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
          'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
          'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
          Snare:    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
          Tom:      [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
          Bass:     [1,0,0,0, 0,0,1,0, 0,0,0,0, 0,1,0,0],
          Lead:     [0,0,1,0, 0,0,0,1, 0,0,1,0, 0,0,1,0],
        },
        {
          Kick:     [1,0,0,0, 0,0,0,0, 1,0,1,0, 0,0,0,0],
          Clap:     [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
          'Hi-Hat C': [1,1,1,0, 1,0,1,1, 1,0,1,0, 1,1,1,0],
          'Hi-Hat O': [0,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,0,1],
          Snare:    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
          Tom:      [0,0,0,0, 0,0,0,0, 0,1,0,0, 0,0,1,0],
          Bass:     [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,1,0,0],
          Lead:     [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,1,0,0],
        },
        {
          Kick:     [1,0,0,1, 0,0,0,1, 0,0,1,0, 0,0,1,0],
          Clap:     [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
          'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
          'Hi-Hat O': [0,0,1,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
          Snare:    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1],
          Tom:      [0,0,0,0, 0,0,0,0, 0,0,0,0, 1,1,0,0],
          Bass:     [1,0,0,1, 0,0,0,0, 1,0,0,1, 0,0,0,0],
          Lead:     [0,0,1,0, 1,0,0,1, 0,0,1,0, 0,0,1,0],
        }
      ],
      'Lo-Fi': [
        {
          Kick:     [1,0,0,0, 0,0,1,0, 0,1,0,0, 0,0,0,0],
          Clap:     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
          'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
          'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
          Snare:    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
          Tom:      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
          Bass:     [1,0,0,0, 0,0,1,0, 0,0,0,0, 0,1,0,0],
          Lead:     [0,0,1,0, 0,0,0,1, 0,0,1,0, 0,0,1,0],
        },
        {
          Kick:     [1,0,0,0, 0,0,0,0, 1,0,0,1, 0,0,0,0],
          Clap:     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
          'Hi-Hat C': [1,0,0,1, 1,0,1,0, 1,0,0,1, 1,0,1,0],
          'Hi-Hat O': [0,0,1,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
          Snare:    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
          Tom:      [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
          Bass:     [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,1,0],
          Lead:     [0,0,1,0, 1,0,0,0, 0,1,0,0, 0,0,1,0],
        },
        {
          Kick:     [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0],
          Clap:     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
          'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
          'Hi-Hat O': [0,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,1,0],
          Snare:    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
          Tom:      [0,0,0,0, 0,0,0,0, 0,1,0,0, 0,0,0,0],
          Bass:     [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0],
          Lead:     [0,0,0,1, 0,0,1,0, 0,0,1,0, 1,0,0,0],
        },
        {
          Kick:     [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,1,0],
          Clap:     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
          'Hi-Hat C': [0,0,1,0, 1,0,1,0, 0,0,1,0, 1,0,1,0],
          'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
          Snare:    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
          Tom:      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,1,0,0],
          Bass:     [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,1,0,0],
          Lead:     [0,0,1,0, 0,1,0,0, 0,0,1,0, 0,1,0,0],
        }
      ]
    };

    const vars = genreVariations[genre] || genreVariations['Trap'];
    const seed = vars[vIdx % vars.length];

    const channels = AI_PRODUCER_CHANNELS.map(name => {
      const base = (seed[name] || new Array(16).fill(0));
      const steps = base.map(s => s);

      // Light stochastic humanization for non-repetitive organic beats
      if (Math.random() > 0.45) {
        if (name === 'Snare' && !steps[14] && Math.random() > 0.5) steps[14] = 1;
        if (name === 'Hi-Hat O' && !steps[6] && Math.random() > 0.6) steps[6] = 1;
        if (name === 'Kick' && !steps[10] && Math.random() > 0.7) steps[10] = 1;
      }

      const velocity = steps.map((s, i) => s ? (i % 4 === 0 ? 0.95 : 0.65 + Math.random() * 0.25) : 0);
      const chObj = { name, steps, velocity };

      // Generate melodic notes for Bass & Lead with varying scales and contour
      if (name === 'Bass') {
        const root = (bpmMap[genre] > 130) ? 38 : 36;
        const offsetSets = [[0, -4, -2, -5], [0, 3, -2, -4], [0, -5, -4, -2], [0, -2, -4, 3]];
        const offsets = offsetSets[vIdx % offsetSets.length];
        chObj.instrument = (genre === 'Lo-Fi' || genre === 'House' || genre === 'Afrobeats') ? 'bass' : '808';
        chObj.notes = [];
        steps.forEach((s, i) => {
          if (!s) return;
          const barIdx = Math.min(3, Math.floor(i / 4));
          const chordRoot = root + offsets[barIdx];
          const glide = (i === 6 || i === 10 || i === 14);
          const pitch = glide ? (chordRoot + 12) : chordRoot;
          chObj.notes.push({ step: i, midi: pitch, length: i % 4 === 0 ? 3 : 1, slide: glide, velocity: velocity[i] });
        });
      } else if (name === 'Keys') {
        const root = ((bpmMap[genre] > 130) ? 38 : 36) + 24;
        const progSets = [
          [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]],
          [[2, 5, 9, 12], [7, 11, 14, 17], [0, 4, 7, 11], [-3, 0, 4, 7]],
        ];
        const prog = progSets[(genre === 'Lo-Fi' || genre === 'R&B') ? 1 : 0];
        const keyHits = [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0];
        keyHits.forEach((k, idx) => { chObj.steps[idx] = k; chObj.velocity[idx] = k ? 0.72 : 0; });
        chObj.instrument = (genre === 'House' || genre === 'Drill') ? 'piano' : (genre === 'Synthwave' || genre === 'Ambient' ? 'pad' : 'rhodes');
        chObj.notes = [];
        keyHits.forEach((k, idx) => {
          if (!k) return;
          const barIdx = Math.min(3, Math.floor(idx / 4));
          const chord = prog[barIdx % prog.length];
          chord.forEach((iv, ci) => {
            chObj.notes.push({ step: idx, midi: root + iv, length: 4, velocity: 0.72 - ci * 0.04 });
          });
        });
      } else if (name === 'Lead') {
        const root = ((bpmMap[genre] > 130) ? 38 : 36) + 36;
        const scales = [
          [0, 2, 3, 5, 7, 8, 10, 12, 14, 15],  // Minor
          [0, 3, 5, 7, 10, 12, 15],            // Minor Pentatonic
          [0, 2, 3, 5, 7, 9, 10, 12, 14],      // Dorian
          [0, 1, 3, 5, 7, 8, 10, 12]           // Phrygian
        ];
        const scale = scales[vIdx % scales.length];
        const contours = [
          [0, 2, 4, 2, 3, 5, 4, 1, 2, 4, 6, 5, 3, 2, 1, 0],
          [4, 3, 2, 0, 2, 4, 5, 4, 3, 2, 1, 0, 2, 4, 3, 0],
          [0, 3, 5, 7, 5, 3, 2, 0, 3, 5, 7, 8, 7, 5, 3, 0],
          [2, 0, 3, 2, 5, 4, 2, 1, 3, 2, 0, 4, 3, 1, 2, 0]
        ];
        const contour = contours[vIdx % contours.length];
        chObj.instrument = (genre === 'Trap' || genre === 'Drill') ? 'pluck' : (genre === 'Lo-Fi' ? 'bell' : 'supersaw');
        chObj.notes = [];
        steps.forEach((s, i) => {
          if (!s) return;
          const pitch = root + scale[contour[i % contour.length] % scale.length];
          chObj.notes.push({ step: i, midi: pitch, length: (i % 4 === 0) ? 2 : 1, velocity: velocity[i] });
        });
      }

      return chObj;
    });

    const mix = {
      master_volume: 0.9,
      channels: [
        { name: 'Kick',     volume: 0.92, pan: 0.0,   reverbSend: 0.0,  delaySend: 0.0,  muted: false },
        { name: 'Clap',     volume: 0.78, pan: -0.05, reverbSend: 0.14, delaySend: 0.0,  muted: false },
        { name: 'Hi-Hat C', volume: 0.70, pan: 0.22,  reverbSend: 0.05, delaySend: 0.0,  muted: false },
        { name: 'Hi-Hat O', volume: 0.60, pan: 0.30,  reverbSend: 0.10, delaySend: 0.0,  muted: false },
        { name: 'Snare',    volume: 0.82, pan: 0.0,   reverbSend: 0.12, delaySend: 0.0,  muted: false },
        { name: 'Tom',      volume: 0.68, pan: -0.20, reverbSend: 0.12, delaySend: 0.0,  muted: false },
        { name: 'Bass',     volume: 0.94, pan: 0.0,   reverbSend: 0.0,  delaySend: 0.0,  muted: false },
        { name: 'Keys',     volume: 0.74, pan: -0.14, reverbSend: 0.26, delaySend: 0.10, muted: false },
        { name: 'Lead',     volume: 0.72, pan: 0.15,  reverbSend: 0.22, delaySend: 0.18, muted: false },
      ]
    };

    return {
      message: `${genre} production ready at ${bpm} BPM with synced Chords, 808 Bass, Melody & Mix FX.`,
      beat: { bpm, genre, channels },
      mix,
      suggestions: [
        'Click Analyze Mix to audit harmonic balance and spacing',
        'Switch to Song Mode and click Auto-Arrange for multi-pattern sections',
        'Open Piano Roll on Keys or Lead to tweak chords and counter-melody',
      ],
    };
  }

  analyzeSession(sequencer) {
    if (!sequencer?.channels) {
      return { message: 'Open a pattern to analyze.', suggestions: [] };
    }
    const chs = sequencer.channels;
    const issues = [];
    const fixes = [];
    const kick = chs.find(c => /kick/i.test(c.name));
    const bass = chs.find(c => /bass|808/i.test(c.name));
    const keys = chs.find(c => /key|chord|piano|pad/i.test(c.name));
    const lead = chs.find(c => /lead|synth/i.test(c.name));
    const activeCount = chs.filter(c => c.steps?.some(Boolean) || c.notes?.length).length;

    if (activeCount < 3) issues.push('Pattern only uses ' + activeCount + ' active tracks.');
    if (!keys || !(keys.notes?.length || keys.steps?.some(Boolean))) {
      issues.push('No harmonic Keys/Chords progression detected yet.');
      fixes.push('Generate a chord progression on Keys');
    }
    if (kick && bass && (kick.pan || 0) !== 0) {
      issues.push('Kick is panned off-center; sub energy should sit center.');
      fixes.push('Center Kick and Bass panning');
    }
    if (!lead || !(lead.notes?.length)) {
      fixes.push('Add a call-and-response counter melody');
    }
    if ((sequencer.swing || 0) === 0 && sequencer.bpm >= 75 && sequencer.bpm <= 110) {
      fixes.push('Add 8-12% swing for human groove feel');
    }
    const msg = issues.length
      ? `Session Audit (${sequencer.bpm} BPM): ${issues.join(' ')}`
      : `Session Audit (${sequencer.bpm} BPM): Balanced ${activeCount}-track groove with low-end center and stereo highs.`;
    return {
      message: msg,
      suggestions: fixes.length ? fixes : ['Auto-arrange into Pattern A-D song sections', 'Master and export mix'],
      hasBeat: false,
      hasMix: false,
    };
  }

  async fullProduction(sequencer, audioEngine, opts = {}) {
    const genres = this.selectedGenres.length ? this.selectedGenres.join(' + ') : 'any genre you think is hot right now';
    const moods  = this.selectedMoods.length  ? this.selectedMoods.join(', ')   : 'your choice';
    const res = await this.produce(`Full production: ${genres} beat with ${moods} mood. Include all 9 channels, Keys chords, 808s, melody, and mix FX.`, sequencer, audioEngine, opts);
    if (window.app && typeof window.app.autoArrangeSong === 'function') {
      try { window.app.autoArrangeSong(); } catch (_) {}
    }
    return res;
  }
  async generateBeat(sequencer, audioEngine, opts = {}) {
    const genres = this.selectedGenres.length ? this.selectedGenres.join(' + ') : 'any genre';
    const moods  = this.selectedMoods.length  ? this.selectedMoods.join(', ')   : 'your choice';
    return this.produce(`Generate a ${genres} beat with ${moods} vibe. Include Keys chords and synced 808s.`, sequencer, audioEngine, opts);
  }
  async mixAndMaster(sequencer, audioEngine, opts = {}) {
    return this.produce('Mix and master my current beat. Set proper levels, panning, reverb, delay, and mastering balance. Just the mix, keep my patterns.', sequencer, audioEngine, opts);
  }
  async addVariation(sequencer, audioEngine, opts = {}) {
    return this.produce('Add variation to my current pattern. Keep the feel but evolve fills, ghost notes, and melody phrasing.', sequencer, audioEngine, opts);
  }
  async surpriseMe(sequencer, audioEngine, opts = {}) {
    const g = AI_PRODUCER_GENRES[Math.floor(Math.random() * AI_PRODUCER_GENRES.length)];
    const m = AI_PRODUCER_MOODS[Math.floor(Math.random() * AI_PRODUCER_MOODS.length)];
    return this.produce(`Surprise me - ${g} beat with ${m} mood. Be creative.`, sequencer, audioEngine, opts);
  }

  clearConversation() { this.conversation = []; this.undoStack = []; }
  cancel() { this.getActiveClient().cancel(); this.isProcessing = false; }
}

// ─── Expose ──────────────────────────────────────────────────────────────────

window.AIProducer          = AIProducer;
window.BeYouClient         = BeYouClient;
window.GeminiClient        = GeminiClient;
window.OllamaClient        = OllamaClient;
window.OpenAICompatClient  = OpenAICompatClient;
window.BeatGenerator       = BeatGenerator;
window.MixMaster           = MixMaster;
window.AI_PRODUCER_GENRES  = AI_PRODUCER_GENRES;
window.AI_PRODUCER_MOODS   = AI_PRODUCER_MOODS;
window.AI_PRODUCER_ACTIONS = AI_PRODUCER_ACTIONS;
window.PROMPT_STARTERS     = PROMPT_STARTERS;
