/**
 * BeYou Studio — Max Knowledge Engine
 * Combines:
 *  1. Live BeYou Studio DAW handbook & session telemetry (shortcuts, routing, mix, export, troubleshooting)
 *  2. Music Tag Model (/data/music_tag_model.json — genre instruments, moods, and BPM ranges)
 *  3. CoT Music Production DAW Q&A (/data/max_knowledge.json — 3,700+ indexed engineering entries)
 */

const STOPWORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was',
  'one', 'our', 'out', 'has', 'its', 'how', 'did', 'get', 'him', 'his', 'she', 'let',
  'may', 'say', 'who', 'why', 'too', 'use', 'way', 'each', 'make', 'like', 'does',
  'just', 'over', 'such', 'take', 'than', 'them', 'very', 'when', 'what', 'with',
  'from', 'this', 'that', 'they', 'been', 'have', 'many', 'some', 'will', 'more',
  'into', 'also', 'your', 'would', 'could', 'should', 'about', 'which', 'their', 'there',
]);

const STUDIO_HANDBOOK = [
  {
    keywords: ['shortcut', 'shortcuts', 'hotkey', 'hotkeys', 'keybind', 'keyboard'],
    topic: 'BeYou Studio Keyboard Shortcuts',
    answer: 'Space: Play/Stop | Alt+S: Strum chords in Piano Roll | Alt+A: Chop/subdivide notes | Cmd/Ctrl+Z: Undo | Cmd/Ctrl+Shift+Z: Redo | Cmd/Ctrl+S: Save .beyou project | Cmd/Ctrl+E: Export master WAV | F5: Playlist | F7: Piano Roll | F8: AI Melody | F9: Mixer.',
  },
  {
    keywords: ['export', 'wav', 'stem', 'stems', 'bounce', 'render', 'download'],
    topic: 'Exporting Audio & Stems',
    answer: 'Open File -> Export Mix (.wav) (or Cmd/Ctrl+E) to render the offline WAV mixdown. Use File -> Export Track Stems (.wav) to render each active instrument onto its own WAV file. In SONG mode, exporting renders your placed Playlist blocks.',
  },
  {
    keywords: ['sound', 'audio', 'mute', 'muted', 'silent', 'hear', 'speaker', 'headphone', 'reset'],
    topic: 'Audio Output & Troubleshooting',
    answer: 'Click Reset Audio in the top toolbar to reinitialize the CoreAudio/Web Audio engine cleanly (safe during playback). Also verify the Master Out slider, green Mute LEDs on Channel Rack rows, and S (Solo) toggles so no single channel mutes the rest.',
  },
  {
    keywords: ['piano', 'roll', 'fold', 'ghost', 'scale', 'chord', 'strum', 'chop', 'velocity'],
    topic: 'Piano Roll & Note Tools',
    answer: 'Click any channel nameplate (e.g. Keys, Lead, Bass) to open it in the Piano Roll. Use Scale + Root + Fold to lock visible keys to your scale, Stamp to drop triads/7ths, Alt+S (Strum) to humanize chord timing, Alt+A (Chop) for hi-hat/trap rolls, and drag the bottom VEL bars for dynamics.',
  },
  {
    keywords: ['playlist', 'song', 'mode', 'pat', 'pattern', 'arrange', 'block', 'timeline'],
    topic: 'Song Playlist & Pattern Mode',
    answer: 'Toggle PAT vs SONG in the top transport bar. In Playlist (F5), pick Pattern A..D from Pattern Picker and click bars to place blocks, drag the right edge to resize length, Shift+Click a block to cycle patterns, right-click to delete, or click Auto-Arrange for an instant 48-bar Intro/Hook/Verse/Chorus/Outro.',
  },
  {
    keywords: ['mixer', 'eq', 'warmth', 'reverb', 'delay', 'send', 'pan', 'master'],
    topic: 'Mixer, EQ & Master Rack',
    answer: 'Open Mixer (F9) for live VU meters, per-track Level faders, Pan, 3-band track EQ (LOW/MID/HI), REV/DLY sends, plus the 7-band Parametric Master EQ and Master Warmth drive.',
  },
  {
    keywords: ['ai', 'melody', 'stem', 'synth', 'train', 'trainer', 'ollama'],
    topic: 'AI Melody & Stem Synthesizer',
    answer: 'Open AI Melody (F8) to generate Key/Scale/Contour-locked melodies, chords, or 808 basslines, produce full beats or 48-bar songs, train patterns continuously, select a local Ollama LLM if installed, or synthesize standalone WAV audio stems.',
  },
  {
    keywords: ['record', 'mic', 'microphone', 'vocal', 'import', 'sample'],
    topic: 'Recording Vocals & Importing Samples',
    answer: 'Click Rec in the top transport to record a microphone take directly into a new audio track. To load WAV/MP3/OGG/FLAC loops or one-shots, use File -> Import Audio Sample... or Browser -> Import.',
  },
];

export class MaxKnowledgeEngine {
  constructor() {
    this.entries = [];
    this.index = {};
    this.tagModel = null;
    this.loaded = false;
    this.tagLoaded = false;
    this._loadingPromise = null;
  }

  async load() {
    if (this.loaded && this.tagLoaded) return true;
    if (this._loadingPromise) return this._loadingPromise;

    this._loadingPromise = (async () => {
      try {
        const [kbRes, tagRes] = await Promise.all([
          this.loaded ? Promise.resolve(null) : fetch('/data/max_knowledge.json').catch(() => null),
          this.tagLoaded ? Promise.resolve(null) : fetch('/data/music_tag_model.json').catch(() => null),
        ]);

        if (kbRes?.ok) {
          const data = await kbRes.json();
          this.entries = Array.isArray(data.entries) ? data.entries : [];
          this.index = data.index && typeof data.index === 'object' ? data.index : {};
          this.loaded = this.entries.length > 0;
        }
        if (tagRes?.ok) {
          this.tagModel = await tagRes.json();
          this.tagLoaded = !!(this.tagModel && this.tagModel.genres);
        }
        return this.loaded || this.tagLoaded;
      } catch (_) {
        this._loadingPromise = null;
        return false;
      }
    })();

    return this._loadingPromise;
  }

  _tokenize(text, keepShort = false) {
    return String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9#+\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => (keepShort ? w.length >= 2 : w.length > 2) && !STOPWORDS.has(w));
  }

  isKnowledgeQuery(text) {
    const low = String(text || '').toLowerCase().trim();
    if (!low) return false;
    if (low.endsWith('?')) return true;
    if (/^(how|what|why|when|where|which|explain|tell me|help me|teach|show me|list|compare|what's)\b/.test(low)) return true;
    if (/\b(shortcut|shortcuts|hotkey|hotkeys|tutorial|guide|tip|tips|recommend|suggest|sidechain|compress|gain staging|mastering|instruments?|moods?|tempo for|bpm for|session info|current status)\b/.test(low)) return true;
    if (/^(?:eq|reverb|delay|mixer|piano roll|playlist|export|audio help|help)\b/.test(low)) return true;
    return false;
  }

  _answerLiveSession(query, store) {
    if (!store) return null;
    const low = query.toLowerCase();
    if (!/(session|current|my beat|my project|tracks|what key|what bpm|status|overview)/.test(low)) return null;
    const active = store.channels.filter((c) => c.steps?.some(Boolean) || c.notes?.length);
    const totalNotes = store.channels.reduce((acc, c) => acc + (c.notes?.length || 0), 0);
    const blocks = store.playlist.tracks.reduce((acc, t) => acc + (t.blocks?.length || 0), 0);
    return {
      topic: 'Live Studio Status',
      answer: `Session "${store.projectTitle}" | ${store.bpm} BPM | Swing ${Math.round((store.swing || 0) * 100)}% | ${store.activePattern} (${store.steps} steps, ${store.playbackMode.toUpperCase()} mode) | Active channels (${active.length}/${store.channels.length}): ${active.map((c) => c.name).join(', ') || 'none'} | Piano Roll notes: ${totalNotes} | Playlist blocks: ${blocks}.`,
    };
  }

  _answerStudioHandbook(query) {
    const tokens = new Set(this._tokenize(query, true));
    let best = null;
    let bestHits = 0;

    for (const item of STUDIO_HANDBOOK) {
      let hits = 0;
      for (const kw of item.keywords) {
        if (tokens.has(kw) || query.toLowerCase().includes(kw)) hits += 1;
      }
      if (hits > bestHits) {
        bestHits = hits;
        best = item;
      }
    }

    // Strongly prefer BeYou Studio manual when query explicitly mentions app concepts
    const studioSpecific = /(beyou|shortcut|hotkey|reset audio|export|stem|channel rack|piano roll|playlist|song mode|pat mode|mixer|warmth|strum|chop|ai melody|no sound)/.test(query.toLowerCase());
    if (best && (bestHits >= 2 || (bestHits === 1 && studioSpecific))) {
      return { topic: best.topic, answer: best.answer };
    }
    return null;
  }

  _answerMusicTags(query) {
    if (!this.tagLoaded || !this.tagModel?.genres) return null;
    const low = query.toLowerCase();
    if (!/(instrument|mood|tempo|bpm|vibe|tag|genre|recommend|suggest|what fits|good for)/.test(low)) return null;

    const aliases = {
      lofi: 'lo-fi',
      'lo fi': 'lo-fi',
      hiphop: 'hip-hop',
      'hip hop': 'hip-hop',
      rnb: 'soul_rnb',
      'r&b': 'soul_rnb',
      afrobeats: 'afrobeat',
      dnb: 'electronic',
      trap: 'hip-hop',
      drill: 'hip-hop',
      house: 'electronic',
    };

    const genreKeys = Object.keys(this.tagModel.genres).sort((a, b) => b.length - a.length);
    let matched = genreKeys.find((g) => low.includes(g.replace(/[_-]/g, ' ')) || low.includes(g));
    if (!matched) {
      const aliasHit = Object.entries(aliases).find(([k]) => low.includes(k));
      if (aliasHit && this.tagModel.genres[aliasHit[1]]) matched = aliasHit[1];
    }
    if (!matched) return null;

    const g = this.tagModel.genres[matched];
    const insts = (g.instruments || []).slice(0, 6).map((i) => `${i.name} (${Math.round((i.weight || 0) * 100)}%)`).join(', ');
    const moods = (g.moods || []).slice(0, 5).map((m) => m.name).join(', ');
    const bpmText = g.recommendedBpm
      ? `${g.recommendedBpm.medium} BPM (range ${g.recommendedBpm.slow}–${g.recommendedBpm.fast} BPM)`
      : '120 BPM';

    return {
      topic: `Music Guide: ${matched.toUpperCase()}`,
      answer: `Recommended tempo: ${bpmText}. Top instruments: ${insts || 'synth, drums, bass'}. Moods: ${moods || 'balanced'}.${g.exemplars?.[0] ? ` Prompt example: "${g.exemplars[0]}"` : ''}`,
    };
  }

  search(query, topK = 3) {
    if (!this.loaded || !this.entries.length) return [];
    const words = this._tokenize(query, false);
    if (!words.length) return [];

    const scores = new Map();
    const total = this.entries.length;

    words.forEach((word) => {
      const list = this.index[word];
      if (!Array.isArray(list) || !list.length) return;
      const idf = Math.log(total / (list.length + 1)) + 0.5;
      list.forEach((idx) => {
        scores.set(idx, (scores.get(idx) || 0) + idf);
      });
    });

    return Array.from(scores.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, topK)
      .map(([idx, score]) => {
        const item = this.entries[idx];
        return {
          question: item?.q || '',
          answer: item?.a || '',
          topic: item?.t || 'Studio Knowledge',
          score: Number(score.toFixed(2)),
        };
      })
      .filter((r) => r.answer);
  }

  getBestAnswer(query, store = null) {
    const live = this._answerLiveSession(query, store);
    if (live) return live;

    const studio = this._answerStudioHandbook(query);
    if (studio) return studio;

    const tagAnswer = this._answerMusicTags(query);
    if (tagAnswer) return tagAnswer;

    const results = this.search(query, 2);
    if (results.length && results[0].score >= 2.2) {
      const best = results[0];
      const cleanText = best.answer
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .trim();
      return {
        topic: best.topic,
        answer: cleanText,
      };
    }

    return null;
  }

  getStats() {
    return {
      loaded: this.loaded,
      entries: this.entries.length,
      genres: this.tagModel?.genres ? Object.keys(this.tagModel.genres).length : 0,
    };
  }
}
