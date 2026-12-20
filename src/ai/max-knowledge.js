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
    keywords: ['piano', 'roll', 'fold', 'ghost', 'strum', 'chop', 'velocity'],
    topic: 'Piano Roll & Note Tools',
    answer: 'Click any channel nameplate (e.g. Keys, Lead, Bass) to open it in the Piano Roll. Use Scale + Root + Fold to lock visible keys to your scale, Stamp to drop triads/7ths, Alt+S (Strum) to humanize chord timing, Alt+A (Chop) for hi-hat/trap rolls, and drag the bottom VEL bars for dynamics.',
  },
  {
    keywords: ['playlist', 'song', 'mode', 'pat', 'pattern', 'arrange', 'block', 'timeline'],
    topic: 'Song Playlist & Pattern Mode',
    answer: 'Toggle PAT vs SONG in the top transport bar. In Playlist (F5), pick Pattern A..D from Pattern Picker and click bars to place blocks, drag the right edge to resize length, Shift+Click a block to cycle patterns, right-click to delete, or click Auto-Arrange for an instant 48-bar Intro/Hook/Verse/Chorus/Outro.',
  },
  {
    keywords: ['mixer', 'warmth', 'send', 'pan', 'master'],
    topic: 'Mixer, EQ & Master Rack',
    answer: 'Open Mixer (F9) for live VU meters, per-track Level faders, Pan, 3-band track EQ (LOW/MID/HI), REV/DLY sends, plus the 7-band Parametric Master EQ and Master Warmth drive.',
  },
  {
    keywords: ['ai', 'melody', 'stem', 'synth', 'train', 'trainer', 'ollama'],
    topic: 'AI Melody & Stem Synthesizer',
    answer: 'Open the AI Melody tab beside Mixer (F8) to generate Key/Scale/Contour-locked melodies, chords, or 808 basslines across 14 scales and 21 eras/styles, produce full beats or 48-bar songs, run deep Mix/Theory Audits, train patterns continuously, or synthesize WAV stems.',
  },
  {
    keywords: ['rack', 'racks', 'kit', 'kits', 'era', 'classic', 'vintage', 'modern', 'global', 'old', 'new'],
    topic: 'Era Racks & Instruments (Old to New)',
    answer: 'Click Racks in the toolbar or Channel Rack header (or filter in the Browser) to load 18 curated Era Racks across Classic (Baroque/Classical, Classic Jazz, Gospel/Soul, Cinematic), Vintage (70s Funk/Disco, 80s Synthwave, 90s Boom Bap, Classic House), Modern (Trap 808, UK Drill, Phonk, Lo-Fi, R&B, DnB, UK Garage), and Global (Afrobeats, Reggaeton, Indian Fusion).',
  },
  {
    keywords: ['record', 'mic', 'microphone', 'vocal', 'import', 'sample'],
    topic: 'Recording Vocals & Importing Samples',
    answer: 'Click Rec in the top transport to record a microphone take directly into a new audio track. To load WAV/MP3/OGG/FLAC loops or one-shots, use File -> Import Audio Sample... or Browser -> Import.',
  },
  {
    keywords: ['chord', 'chords', 'formula', 'triad', '7th', '9th', 'dim', 'sus', 'ii-v-i', 'progression', 'harmony'],
    topic: 'Chord Formulas & Classic Progressions',
    answer: 'Intervals in semitones: Major [0,4,7], Minor [0,3,7], Dim [0,3,6], Aug [0,4,8], Sus2 [0,2,7], Sus4 [0,5,7], Maj7 [0,4,7,11], Min7 [0,3,7,10], Dom7 [0,4,7,10], Min9 [0,3,7,10,14]. Classic progressions: Pop I-V-vi-IV, Jazz ii7-V7-Imaj7, Trap i-VI-III-VII, Blues I7-IV7-V7, Baroque i-iv-V-i.',
  },
  {
    keywords: ['scale', 'scales', 'mode', 'modes', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'melodic', 'harmonic', 'yaman', 'bhairav', 'raga'],
    topic: 'Scales, Modes & Ragas Reference',
    answer: 'Major [0,2,4,5,7,9,11] bright | Minor [0,2,3,5,7,8,10] emotional | Harmonic Minor [0,2,3,5,7,8,11] Baroque/dramatic | Melodic Minor [0,2,3,5,7,9,11] jazz | Dorian [0,2,3,5,7,9,10] groovy/R&B | Phrygian [0,1,3,5,7,8,10] dark Trap/Drill | Phrygian Dominant [0,1,4,5,7,8,10] Spanish/Middle Eastern | Lydian [0,2,4,6,7,9,11] cinematic wonder | Mixolydian [0,2,4,5,7,9,10] funk/rock | Blues [0,3,5,6,7,10] | Raga Yaman [0,2,4,6,7,9,11] evening/bright | Raga Bhairav [0,1,4,5,7,8,11] dramatic.',
  },
  {
    keywords: ['eq', 'frequency', 'frequencies', 'muddy', 'thin', 'harsh', 'boomy', 'low', 'mid', 'high', 'masking', 'carve'],
    topic: 'EQ Frequency Cheat-Sheet',
    answer: 'Kick/808: HP 25-35 Hz, punch 60-90 Hz, cut mud 250-350 Hz, click 2.5-4 kHz. Snare/Rim: body 180-220 Hz, crack 2-4 kHz. Hats/Shaker: HP 300-500 Hz, air 9-12 kHz. Piano/Rhodes/Harpsichord: HP 120-180 Hz to stay clear of bass. Strings/Choir/Brass: dip 300-450 Hz if muddy, lift 3-5 kHz for presence. Sitar/Flute/Guitar: HP 140 Hz, articulate 2-4 kHz.',
  },
  {
    keywords: ['kick', '808', 'sub', 'bass', 'punch', 'clash', 'phase', 'sidechain'],
    topic: 'Kick & 808 / Bass Clarity',
    answer: 'Always keep Kick and sub Bass dead-center (Pan 0.0). Give each a distinct fundamental (e.g. Kick punches around 60-80 Hz, 808 carries 35-55 Hz) or dip Bass slightly around the kick punch. Shorten bass decay or duck Bass 3-6 dB on kick hits (sidechain) for crisp club translation.',
  },
  {
    keywords: ['compress', 'compression', 'compressor', 'attack', 'release', 'ratio', 'threshold', 'glue', 'dynamics'],
    topic: 'Compression & Dynamics Recipes',
    answer: 'Drums punch: 4:1 ratio, slow attack (15-30 ms) so transients snap, fast release (60-120 ms), 3-4 dB gain reduction. Vocals/Lead: 3:1 ratio, medium attack (5-12 ms), auto/medium release. Master Bus glue: 2:1 ratio, slow attack (30 ms), 1-2 dB GR. Use Humanize or VEL bars so hits breathe instead of sounding flat.',
  },
  {
    keywords: ['reverb', 'delay', 'predelay', 'decay', 'wash', 'space', 'depth', 'echo'],
    topic: 'Reverb & Delay Space Guide',
    answer: 'Keep Kick and sub Bass completely dry (0% reverb). Short room (0.3-0.7s) tightens snares/rims/percussion. Plate/hall (1.4-2.8s) adds depth to Keys, Strings, Choir, and Vocals — use 20-40 ms pre-delay so transients cut cleanly. Sync ping-pong Delay to 1/8 or dotted-1/8 notes for leads without cluttering the center.',
  },
  {
    keywords: ['wide', 'width', 'stereo', 'pan', 'panning', 'mastering', 'loud', 'lufs', 'limiter', 'ceiling', 'clipping', 'headroom'],
    topic: 'Stereo Width & Mastering LUFS Targets',
    answer: 'Center low-end (Kick, Bass, lead vocal, snare). Pan Hats/Shakers (+/-15-25%), Keys/Guitar (-12 to -18%), Lead/Flute/Sitar (+12 to +18%). Leave -6 dB peak headroom before mastering. Target integrated loudness: Streaming -14 LUFS (-1.0 dBTP), Club/EDM/Trap -9 to -8 LUFS, Classical/Jazz -18 to -16 LUFS.',
  },
  {
    keywords: ['fusion', 'blend', 'combine', 'hybrid', 'cross', 'old school', 'modernize'],
    topic: 'Old-to-New Era Fusion Recipes',
    answer: 'Baroque Trap: Harpsichord + Harmonic Minor arps over 140 BPM Trap 808 & rolling hats. Jazz Boom Bap: Upright Bass + 7th Rhodes chords at 90 BPM with 14% swing. Raga Trap/Drill: Sitar Pluck & Flute in Raga Bhairav or Yaman over sliding 808s. Disco House: Funk Slap Bass + Strings with 4-on-the-floor kick & open off-beat hats.',
  },
  {
    keywords: ['structure', 'form', 'arrangement', 'intro', 'verse', 'chorus', 'bridge', 'outro', 'sonata', 'aaba', '12-bar'],
    topic: 'Song Structure Blueprints',
    answer: 'Pop/R&B: Intro(4-8) -> Verse(8-16) -> Pre(4-8) -> Chorus(8) -> Verse -> Chorus -> Bridge(8) -> Chorus -> Outro. Trap/Drill: Intro(4) -> Hook(8) -> Verse(16) -> Hook(8) -> Verse(16) -> Outro(8). Jazz: 32-bar AABA head + solos. Blues: 12-bar (I-I-I-I | IV-IV-I-I | V-IV-I-V). Classical: Exposition -> Development -> Recapitulation.',
  },
];

function sanitizeBrandText(text) {
  return String(text || '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\bIn FL Studio,?\s*/gi, 'In BeYou Studio, ')
    .replace(/\bFL Studio(?:'s)?\b/gi, 'BeYou Studio')
    .replace(/\bAbleton Live\b/gi, 'a modern DAW')
    .trim();
}

export class MaxKnowledgeEngine {
  constructor() {
    this.entries = [];
    this.index = {};
    this.dawEntries = [];
    this.dawIndex = {};
    this.tagModel = null;
    this.loaded = false;
    this.dawLoaded = false;
    this.tagLoaded = false;
    this._loadingPromise = null;
  }

  _buildDawIndex(list) {
    const idx = {};
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const text = `${item.question || ''} ${item.topic || ''}`;
      const seen = new Set(this._tokenize(text, false));
      seen.forEach((word) => {
        if (!idx[word]) idx[word] = [];
        if (idx[word].length < 400) idx[word].push(i);
      });
    }
    return idx;
  }

  async load() {
    if (this.loaded && this.dawLoaded && this.tagLoaded) return true;
    if (this._loadingPromise) return this._loadingPromise;

    this._loadingPromise = (async () => {
      try {
        const [kbRes, dawRes, tagRes] = await Promise.all([
          this.loaded ? Promise.resolve(null) : fetch('/data/max_knowledge.json').catch(() => null),
          this.dawLoaded ? Promise.resolve(null) : fetch('/data/daw_knowledge_fl.json').catch(() => null),
          this.tagLoaded ? Promise.resolve(null) : fetch('/data/music_tag_model.json').catch(() => null),
        ]);

        if (kbRes?.ok) {
          const data = await kbRes.json();
          this.entries = Array.isArray(data.entries) ? data.entries : [];
          this.index = data.index && typeof data.index === 'object' ? data.index : {};
          this.loaded = this.entries.length > 0;
        }
        if (dawRes?.ok) {
          const dawData = await dawRes.json();
          const list = Array.isArray(dawData) ? dawData : (Array.isArray(dawData?.entries) ? dawData.entries : []);
          this.dawEntries = list;
          this.dawIndex = this._buildDawIndex(list);
          this.dawLoaded = list.length > 0;
        }
        if (tagRes?.ok) {
          this.tagModel = await tagRes.json();
          this.tagLoaded = !!(this.tagModel && this.tagModel.genres);
        }
        return this.loaded || this.dawLoaded || this.tagLoaded;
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
    if (/\b(shortcut|shortcuts|hotkey|hotkeys|tutorial|guide|tip|tips|recommend|suggest|sidechain|compress|compression|gain staging|mastering|instruments?|moods?|tempo for|bpm for|session info|current status|muddy|thin|harsh|lufs|predelay|reverb|delay|chord|chords|scale|scales|mode|modes|raga|fusion|ii-v-i|12-bar|structure|racks?)\b/.test(low)) return true;
    if (/^(?:eq|reverb|delay|mixer|piano roll|playlist|export|audio help|help|theory)\b/.test(low)) return true;
    return false;
  }

  _hasWord(text, phrase) {
    const escaped = String(phrase).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i').test(text);
  }

  _answerLiveSession(query, store) {
    if (!store) return null;
    const low = query.toLowerCase();
    if (!/\b(session|current|my beat|my project|tracks|what key|what bpm|status|overview)\b/.test(low)) return null;
    const active = store.channels.filter((c) => c.steps?.some(Boolean) || c.notes?.length);
    const totalNotes = store.channels.reduce((acc, c) => acc + (c.notes?.length || 0), 0);
    const blocks = store.playlist.tracks.reduce((acc, t) => acc + (t.blocks?.length || 0), 0);
    return {
      topic: 'Live Studio Status',
      answer: `Session "${store.projectTitle}" | ${store.bpm} BPM | Swing ${Math.round((store.swing || 0) * 100)}% | ${store.activePattern} (${store.steps} steps, ${store.playbackMode.toUpperCase()} mode) | Active channels (${active.length}/${store.channels.length}): ${active.map((c) => c.name).join(', ') || 'none'} | Piano Roll notes: ${totalNotes} | Playlist blocks: ${blocks}.`,
    };
  }

  _answerStudioHandbook(query) {
    const low = query.toLowerCase();
    let best = null;
    let bestHits = 0;

    for (const item of STUDIO_HANDBOOK) {
      let hits = 0;
      for (const kw of item.keywords) {
        if (this._hasWord(low, kw)) hits += 1;
      }
      if (hits > bestHits) {
        bestHits = hits;
        best = item;
      }
    }

    // Strongly prefer BeYou Studio handbook & curated theory/mix recipes when matched
    const studioSpecific = /\b(beyou|shortcuts?|hotkeys?|reset audio|exports?|stems?|channel rack|piano roll|playlist|song mode|pat mode|mixer|warmth|strum|chop|ai melody|no sound|ii-v-i|eq|muddy|sidechain|lufs|raga|yaman|bhairav|dorian|phrygian|lydian|mixolydian|chord|fusion|racks?|era)\b/i.test(low);
    if (best && (bestHits >= 2 || (bestHits === 1 && studioSpecific))) {
      return { topic: best.topic, answer: best.answer };
    }
    return null;
  }

  _answerMusicTags(query) {
    if (!this.tagLoaded || !this.tagModel?.genres) return null;
    const low = query.toLowerCase();
    if (!/\b(instruments?|moods?|tempo|bpm|vibe|tags?|genre|recommend|suggest|what fits|good for)\b/.test(low)) return null;

    const aliases = {
      lofi: 'lo-fi',
      'lo fi': 'lo-fi',
      hiphop: 'hip-hop',
      'hip hop': 'hip-hop',
      'boom bap': 'hip-hop',
      rnb: 'soul_rnb',
      'r&b': 'soul_rnb',
      soul: 'soul_rnb',
      gospel: 'soul_rnb',
      afrobeats: 'afrobeat',
      baroque: 'classical',
      cinematic: 'orchestral',
      dnb: 'electronic',
      trap: 'hip-hop',
      drill: 'hip-hop',
      phonk: 'hip-hop',
      disco: 'funk',
      house: 'electronic',
      synthwave: 'electronic',
      reggaeton: 'latin',
    };

    const genreKeys = Object.keys(this.tagModel.genres).sort((a, b) => b.length - a.length);
    let matched = genreKeys.find((g) => this._hasWord(low, g.replace(/[_-]/g, ' ')) || this._hasWord(low, g));
    if (!matched) {
      const aliasHit = Object.entries(aliases).find(([k]) => this._hasWord(low, k));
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
    const words = this._tokenize(query, false);
    if (!words.length) return [];

    const combined = [];

    // 1. Primary max_knowledge.json index
    if (this.loaded && this.entries.length) {
      const scores = new Map();
      const total = this.entries.length;
      words.forEach((word) => {
        const list = this.index[word];
        if (!Array.isArray(list) || !list.length) return;
        const idf = Math.log(total / (list.length + 1)) + 0.5;
        list.forEach((idx) => scores.set(idx, (scores.get(idx) || 0) + idf));
      });
      scores.forEach((score, idx) => {
        const item = this.entries[idx];
        if (item?.a) {
          combined.push({
            question: item.q || '',
            answer: item.a,
            topic: item.t || 'Studio Knowledge',
            score: Number(score.toFixed(2)),
          });
        }
      });
    }

    // 2. Secondary daw_knowledge_fl.json index (2,385 DAW Q&A entries)
    if (this.dawLoaded && this.dawEntries.length) {
      const scores = new Map();
      const total = this.dawEntries.length;
      words.forEach((word) => {
        const list = this.dawIndex[word];
        if (!Array.isArray(list) || !list.length) return;
        const idf = Math.log(total / (list.length + 1)) + 0.45;
        list.forEach((idx) => scores.set(idx, (scores.get(idx) || 0) + idf));
      });
      scores.forEach((score, idx) => {
        const item = this.dawEntries[idx];
        if (item?.answer) {
          combined.push({
            question: item.question || '',
            answer: item.answer,
            topic: item.topic || 'DAW Production',
            score: Number(score.toFixed(2)),
          });
        }
      });
    }

    return combined
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  getBestAnswer(query, store = null) {
    const live = this._answerLiveSession(query, store);
    if (live) return live;

    const studio = this._answerStudioHandbook(query);
    if (studio) return studio;

    const tagAnswer = this._answerMusicTags(query);
    if (tagAnswer) return tagAnswer;

    const results = this.search(query, 3);
    if (results.length && results[0].score >= 2.1) {
      const best = results[0];
      const cleanText = sanitizeBrandText(best.answer);
      const related = results.slice(1).map((r) => r.topic).filter((t, i, arr) => t && t !== best.topic && arr.indexOf(t) === i);
      return {
        topic: sanitizeBrandText(best.topic),
        answer: related.length ? `${cleanText}\n\nRelated: ${related.join(' | ')}` : cleanText,
      };
    }

    return null;
  }

  getStats() {
    const maxCount = this.entries.length;
    const dawCount = this.dawEntries.length;
    return {
      loaded: this.loaded || this.dawLoaded,
      entries: maxCount + dawCount,
      maxEntries: maxCount,
      dawEntries: dawCount,
      genres: this.tagModel?.genres ? Object.keys(this.tagModel.genres).length : 0,
    };
  }
}
