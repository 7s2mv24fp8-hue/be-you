/**
 * BeYou Studio — Max AI Client, Melody Composer & Continuous Training Client
 */
import { MaxKnowledgeEngine } from './max-knowledge.js';
import { INSTRUMENT_PRESETS } from '../state.js';

export const GENRE_LIST = [
  'Baroque', 'Classical', 'Jazz', 'Blues', 'Soul / Gospel', '70s Funk', 'Disco', '80s Synthwave', '90s Boom Bap',
  'Trap', 'UK Drill', 'Phonk', 'Lo-Fi', 'R&B', 'House', 'UK Garage', 'Drum & Bass', 'Afrobeats', 'Reggaeton', 'Indian Fusion', 'Cinematic',
];
export const MOOD_LIST = ['Dark', 'Dreamy', 'Energetic', 'Chill', 'Groovy', 'Atmospheric', 'Epic', 'Warm'];

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SCALES = {
  minor:             [0, 2, 3, 5, 7, 8, 10],
  major:             [0, 2, 4, 5, 7, 9, 11],
  dorian:            [0, 2, 3, 5, 7, 9, 10],
  phrygian:          [0, 1, 3, 5, 7, 8, 10],
  phrygian_dominant: [0, 1, 4, 5, 7, 8, 10],
  lydian:            [0, 2, 4, 6, 7, 9, 11],
  mixolydian:        [0, 2, 4, 5, 7, 9, 10],
  harmonic_minor:    [0, 2, 3, 5, 7, 8, 11],
  melodic_minor:     [0, 2, 3, 5, 7, 9, 11],
  pentatonic_min:    [0, 3, 5, 7, 10],
  pentatonic_maj:    [0, 2, 4, 7, 9],
  blues:             [0, 3, 5, 6, 7, 10],
  yaman:             [0, 2, 4, 6, 7, 9, 11],
  bhairav:           [0, 1, 4, 5, 7, 8, 11],
};

const ERA_RACK_BLUEPRINTS = {
  'baroque-classical': {
    bpm: 108, swing: 0.0, key: 'D', scale: 'harmonic_minor', style: 'baroque',
    tracks: [
      { preset: 'tom',         name: 'Timpani',      steps: [0, 8],                 vol: 0.62, pan: -0.18, rev: 0.32 },
      { preset: 'shaker',      name: 'Pulse Shaker', steps: [0,2,4,6,8,10,12,14],   vol: 0.38, pan: 0.22,  rev: 0.20 },
      { preset: 'upright',     name: 'Basso',        mode: 'bass',                  vol: 0.78, pan: 0.0,   rev: 0.14 },
      { preset: 'harpsichord', name: 'Harpsichord',  mode: 'chords',                vol: 0.74, pan: -0.16, rev: 0.30, dly: 0.08 },
      { preset: 'strings',     name: 'Strings',      mode: 'chords',                vol: 0.72, pan: 0.18,  rev: 0.42 },
      { preset: 'grand_piano', name: 'Grand Piano',  mode: 'melody', contour: 'arp',vol: 0.72, pan: -0.06, rev: 0.34 },
      { preset: 'flute',       name: 'Flute Lead',   mode: 'melody', contour: 'arch',vol: 0.76, pan: 0.14, rev: 0.36, dly: 0.12 },
    ],
  },
  'classic-jazz': {
    bpm: 124, swing: 0.20, key: 'F', scale: 'dorian', style: 'jazz',
    tracks: [
      { preset: 'kick_boom',   name: 'Soft Kick',    steps: [0, 10],                vol: 0.74, pan: 0.0 },
      { preset: 'rim',         name: 'Rimshot',      steps: [4, 10, 12],            vol: 0.66, pan: -0.06, rev: 0.16 },
      { preset: 'hihat',       name: 'Ride Hat',     steps: [0,3,6,8,11,14],        vol: 0.66, pan: 0.24,  rev: 0.12 },
      { preset: 'hihat_open',  name: 'Open Hat',     steps: [15],                   vol: 0.46, pan: -0.22, rev: 0.16 },
      { preset: 'upright',     name: 'Upright Bass', mode: 'bass',                  vol: 0.86, pan: -0.04 },
      { preset: 'grand_piano', name: 'Grand Piano',  mode: 'chords',                vol: 0.74, pan: -0.16, rev: 0.26 },
      { preset: 'brass',       name: 'Brass Lead',   mode: 'melody', contour: 'call_response', vol: 0.74, pan: 0.18, rev: 0.28 },
    ],
  },
  'gospel-soul': {
    bpm: 86, swing: 0.14, key: 'G', scale: 'pentatonic_maj', style: 'soul',
    tracks: [
      { preset: 'kick_boom',   name: 'Soul Kick',    steps: [0, 6, 8],              vol: 0.86, pan: 0.0 },
      { preset: 'clap',        name: 'Clap',         steps: [4, 7, 12],             vol: 0.74, pan: 0.0,   rev: 0.22 },
      { preset: 'snare',       name: 'Snare',        steps: [4, 12],                vol: 0.78, pan: 0.0,   rev: 0.16 },
      { preset: 'shaker',      name: 'Tambourine',   steps: [0,2,4,6,8,10,12,14],   vol: 0.56, pan: 0.20 },
      { preset: 'upright',     name: 'Bass',         mode: 'bass',                  vol: 0.84, pan: 0.0 },
      { preset: 'organ',       name: 'Hammond Organ',mode: 'chords',                vol: 0.76, pan: -0.16, rev: 0.30 },
      { preset: 'choir',       name: 'Choir Pad',    mode: 'chords',                vol: 0.70, pan: 0.18,  rev: 0.42 },
      { preset: 'grand_piano', name: 'Grand Piano',  mode: 'melody', contour: 'arch',vol: 0.74, pan: -0.06, rev: 0.26 },
    ],
  },
  'cinematic-score': {
    bpm: 92, swing: 0.0, key: 'C', scale: 'lydian', style: 'cinematic',
    tracks: [
      { preset: 'kick_808',    name: 'Sub Impact',   steps: [0, 8],                 vol: 0.88, pan: 0.0,   rev: 0.22 },
      { preset: 'tom',         name: 'War Tom',      steps: [0, 3, 6, 8, 12, 14],   vol: 0.84, pan: -0.18, rev: 0.34 },
      { preset: 'shaker',      name: 'Cymbal Pulse', steps: [2, 6, 10, 14],         vol: 0.48, pan: 0.24,  rev: 0.28 },
      { preset: 'reese',       name: 'Low Drone',    mode: 'bass',                  vol: 0.80, pan: 0.0,   rev: 0.20 },
      { preset: 'strings',     name: 'Strings',      mode: 'chords',                vol: 0.78, pan: -0.20, rev: 0.44 },
      { preset: 'choir',       name: 'Choir Pad',    mode: 'chords',                vol: 0.74, pan: 0.22,  rev: 0.48 },
      { preset: 'brass',       name: 'Brass Section',mode: 'melody', contour: 'arch',vol: 0.78, pan: 0.08, rev: 0.38 },
    ],
  },
  'funk-disco': {
    bpm: 116, swing: 0.10, key: 'E', scale: 'dorian', style: 'funk',
    tracks: [
      { preset: 'kick',        name: 'Kick',         steps: [0, 4, 8, 12],          vol: 0.90, pan: 0.0 },
      { preset: 'snare',       name: 'Snare',        steps: [4, 7, 12],             vol: 0.82, pan: 0.0,   rev: 0.12 },
      { preset: 'hihat',       name: 'Closed Hat',   steps: [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15], vol: 0.62, pan: 0.20 },
      { preset: 'hihat_open',  name: 'Open Hat',     steps: [2, 6, 10, 14],         vol: 0.64, pan: -0.20, rev: 0.12 },
      { preset: 'conga',       name: 'Conga',        steps: [2, 5, 11, 14],         vol: 0.72, pan: -0.22 },
      { preset: 'funk_bass',   name: 'Funk Slap Bass',mode: 'bass',                 vol: 0.90, pan: 0.0 },
      { preset: 'organ',       name: 'Hammond Organ',mode: 'chords',                vol: 0.72, pan: -0.14, rev: 0.20 },
      { preset: 'brass',       name: 'Brass Stabs',  mode: 'melody', contour: 'hook',vol: 0.74, pan: 0.18, rev: 0.22 },
    ],
  },
  'synthwave-80s': {
    bpm: 118, swing: 0.02, key: 'A', scale: 'minor', style: 'synthwave',
    tracks: [
      { preset: 'kick',        name: '80s Kick',     steps: [0, 4, 8, 12],          vol: 0.90, pan: 0.0 },
      { preset: 'snare',       name: 'Gated Snare',  steps: [4, 12],                vol: 0.84, pan: 0.0,   rev: 0.28 },
      { preset: 'hihat',       name: 'Closed Hat',   steps: [0,2,4,6,8,10,12,14],   vol: 0.62, pan: 0.20 },
      { preset: 'tom',         name: 'Simmons Tom',  steps: [13, 14, 15],           vol: 0.72, pan: -0.22, rev: 0.22 },
      { preset: 'acid',        name: 'Arp Bass',     mode: 'bass',                  vol: 0.86, pan: 0.0 },
      { preset: 'pad',         name: 'Lush Pad',     mode: 'chords',                vol: 0.74, pan: -0.18, rev: 0.36, dly: 0.12 },
      { preset: 'retro_lead',  name: 'Retro 80s Lead',mode: 'melody', contour: 'arp',vol: 0.76, pan: 0.16, rev: 0.28, dly: 0.22 },
    ],
  },
  'boom-bap-90s': {
    bpm: 90, swing: 0.14, key: 'F', scale: 'minor', style: 'boom_bap',
    tracks: [
      { preset: 'kick_boom',   name: 'Boom Bap Kick',steps: [0, 6, 9],              vol: 0.92, pan: 0.0 },
      { preset: 'snare',       name: 'Crisp Snare',  steps: [4, 12],                vol: 0.86, pan: 0.0,   rev: 0.12 },
      { preset: 'hihat',       name: 'Closed Hat',   steps: [0,2,4,6,8,10,12,14],   vol: 0.62, pan: 0.16 },
      { preset: 'hihat_open',  name: 'Open Hat',     steps: [7],                    vol: 0.54, pan: -0.18 },
      { preset: 'upright',     name: 'Upright Bass', mode: 'bass',                  vol: 0.88, pan: 0.0 },
      { preset: 'rhodes',      name: 'Rhodes Chops', mode: 'chords',                vol: 0.74, pan: -0.14, rev: 0.24, dly: 0.08 },
      { preset: 'piano',       name: 'Felt Piano',   mode: 'melody', contour: 'call_response', vol: 0.70, pan: 0.16, rev: 0.24 },
    ],
  },
  'classic-house': {
    bpm: 126, swing: 0.05, key: 'A', scale: 'minor', style: 'house',
    tracks: [
      { preset: 'kick',        name: 'House Kick',   steps: [0, 4, 8, 12],          vol: 0.94, pan: 0.0 },
      { preset: 'clap',        name: 'Clap',         steps: [4, 12],                vol: 0.78, pan: -0.05, rev: 0.16 },
      { preset: 'hihat',       name: 'Closed Hat',   steps: [0,2,4,6,8,10,12,14],   vol: 0.60, pan: 0.18 },
      { preset: 'hihat_open',  name: 'Open Hat',     steps: [2, 6, 10, 14],         vol: 0.68, pan: -0.20, rev: 0.12 },
      { preset: 'acid',        name: 'Acid 303 Bass',mode: 'bass',                  vol: 0.86, pan: 0.0 },
      { preset: 'organ',       name: 'Organ Chords', mode: 'chords',                vol: 0.72, pan: -0.14, rev: 0.24 },
      { preset: 'supersaw',    name: 'House Lead',   mode: 'melody', contour: 'hook',vol: 0.70, pan: 0.16, rev: 0.24, dly: 0.18 },
    ],
  },
  'trap-808': {
    bpm: 140, swing: 0.04, key: 'D', scale: 'phrygian', style: 'trap',
    tracks: [
      { preset: 'kick_808',    name: 'Trap Kick',    steps: [0, 6, 10],             vol: 0.94, pan: 0.0 },
      { preset: 'clap',        name: 'Clap',         steps: [4, 12],                vol: 0.78, pan: -0.04, rev: 0.14 },
      { preset: 'snare',       name: 'Snare',        steps: [12, 14],               vol: 0.76, pan: 0.0,   rev: 0.10 },
      { preset: 'hihat',       name: 'Trap Hats',    steps: [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15], vol: 0.66, pan: 0.20 },
      { preset: 'hihat_open',  name: 'Open Hat',     steps: [7],                    vol: 0.56, pan: -0.22, rev: 0.12 },
      { preset: '808',         name: '808 Sub',      mode: 'bass',                  vol: 0.94, pan: 0.0 },
      { preset: 'rhodes',      name: 'Keys',         mode: 'chords',                vol: 0.70, pan: -0.14, rev: 0.28 },
      { preset: 'pluck',       name: 'Bell Pluck',   mode: 'melody', contour: 'call_response', vol: 0.74, pan: 0.16, rev: 0.24, dly: 0.18 },
    ],
  },
  'uk-drill': {
    bpm: 142, swing: 0.03, key: 'C#', scale: 'harmonic_minor', style: 'drill',
    tracks: [
      { preset: 'kick_808',    name: 'Drill Kick',   steps: [0, 6, 10],             vol: 0.92, pan: 0.0 },
      { preset: 'snare',       name: 'Drill Snare',  steps: [10, 15],               vol: 0.86, pan: 0.0,   rev: 0.12 },
      { preset: 'hihat',       name: 'Skippy Hats',  steps: [0,2,3,4,6,7,8,10,11,12,14,15], vol: 0.68, pan: 0.18 },
      { preset: 'hihat_open',  name: 'Open Hat',     steps: [7, 15],                vol: 0.56, pan: -0.22 },
      { preset: '808',         name: 'Sliding 808',  mode: 'bass',                  vol: 0.94, pan: 0.0 },
      { preset: 'strings',     name: 'Dark Strings', mode: 'chords',                vol: 0.72, pan: -0.16, rev: 0.34 },
      { preset: 'piano',       name: 'Dark Piano',   mode: 'melody', contour: 'arp',vol: 0.74, pan: 0.16, rev: 0.26, dly: 0.14 },
    ],
  },
  'memphis-phonk': {
    bpm: 148, swing: 0.04, key: 'F#', scale: 'phrygian', style: 'phonk',
    tracks: [
      { preset: 'kick_808',    name: 'Phonk Kick',   steps: [0, 6, 8, 13],          vol: 0.94, pan: 0.0 },
      { preset: 'clap',        name: 'Clap',         steps: [4, 12],                vol: 0.78, pan: 0.0 },
      { preset: 'hihat',       name: 'Closed Hat',   steps: [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15], vol: 0.68, pan: 0.20 },
      { preset: 'cowbell',     name: '808 Cowbell',  steps: [0, 3, 6, 8, 10, 12, 14], vol: 0.80, pan: 0.10, rev: 0.18, dly: 0.14 },
      { preset: '808',         name: 'Dirty 808',    mode: 'bass',                  vol: 0.96, pan: 0.0 },
      { preset: 'pad',         name: 'Dark Pad',     mode: 'chords',                vol: 0.66, pan: -0.16, rev: 0.32 },
    ],
  },
  'lofi-chill': {
    bpm: 82, swing: 0.16, key: 'F', scale: 'dorian', style: 'lo-fi',
    tracks: [
      { preset: 'kick_boom',   name: 'Soft Kick',    steps: [0, 6, 9],              vol: 0.80, pan: 0.0 },
      { preset: 'snare',       name: 'Dusty Snare',  steps: [4, 12],                vol: 0.72, pan: 0.0,   rev: 0.18 },
      { preset: 'shaker',      name: 'Shaker',       steps: [0,2,4,6,8,10,12,14],   vol: 0.48, pan: 0.20 },
      { preset: 'upright',     name: 'Warm Bass',    mode: 'bass',                  vol: 0.82, pan: 0.0 },
      { preset: 'piano',       name: 'Felt Piano',   mode: 'chords',                vol: 0.76, pan: -0.14, rev: 0.34, dly: 0.12 },
      { preset: 'guitar',      name: 'Guitar Loop',  mode: 'melody', contour: 'arch',vol: 0.70, pan: 0.16, rev: 0.30 },
    ],
  },
  'modern-rnb': {
    bpm: 78, swing: 0.13, key: 'G#', scale: 'dorian', style: 'r&b',
    tracks: [
      { preset: 'kick_808',    name: 'Soft Kick',    steps: [0, 7, 10],             vol: 0.84, pan: 0.0 },
      { preset: 'rim',         name: 'Rimshot',      steps: [4, 12],                vol: 0.74, pan: 0.0,   rev: 0.20 },
      { preset: 'hihat',       name: 'Closed Hat',   steps: [0,2,5,7,8,10,13,15],   vol: 0.56, pan: 0.16 },
      { preset: '808',         name: 'Sub 808',      mode: 'bass',                  vol: 0.88, pan: 0.0 },
      { preset: 'rhodes',      name: 'Rhodes 9ths',  mode: 'chords',                vol: 0.78, pan: -0.14, rev: 0.34, dly: 0.10 },
      { preset: 'bell',        name: 'Music Box',    mode: 'melody', contour: 'call_response', vol: 0.68, pan: 0.18, rev: 0.32, dly: 0.18 },
    ],
  },
  'dnb-reese': {
    bpm: 172, swing: 0.02, key: 'F', scale: 'minor', style: 'dnb',
    tracks: [
      { preset: 'kick',        name: 'Break Kick',   steps: [0, 10],                vol: 0.92, pan: 0.0 },
      { preset: 'snare',       name: 'Break Snare',  steps: [4, 12],                vol: 0.86, pan: 0.0,   rev: 0.12 },
      { preset: 'hihat',       name: 'Break Hats',   steps: [0,2,4,6,8,10,12,14],   vol: 0.66, pan: 0.18 },
      { preset: 'hihat_open',  name: 'Open Hat',     steps: [6, 14],                vol: 0.58, pan: -0.20 },
      { preset: 'reese',       name: 'Reese Bass',   mode: 'bass',                  vol: 0.90, pan: 0.0 },
      { preset: 'pad',         name: 'Atmo Pad',     mode: 'chords',                vol: 0.72, pan: -0.16, rev: 0.40 },
      { preset: 'pluck',       name: 'Liquid Pluck', mode: 'melody', contour: 'arp',vol: 0.68, pan: 0.18, rev: 0.30, dly: 0.22 },
    ],
  },
  'uk-garage': {
    bpm: 132, swing: 0.14, key: 'F', scale: 'minor', style: 'uk_garage',
    tracks: [
      { preset: 'kick',        name: '2-Step Kick',  steps: [0, 6, 14],             vol: 0.90, pan: 0.0 },
      { preset: 'snare',       name: 'Snare',        steps: [4, 10, 12],            vol: 0.82, pan: 0.0,   rev: 0.14 },
      { preset: 'hihat',       name: 'Skippy Hats',  steps: [0,2,3,5,6,8,10,11,13,14], vol: 0.68, pan: 0.20 },
      { preset: 'hihat_open',  name: 'Open Hat',     steps: [7, 15],                vol: 0.58, pan: -0.20 },
      { preset: 'reese',       name: 'UKG Bass',     mode: 'bass',                  vol: 0.88, pan: 0.0 },
      { preset: 'rhodes',      name: 'Rhodes Chops', mode: 'chords',                vol: 0.74, pan: -0.14, rev: 0.26 },
      { preset: 'pluck',       name: 'Chop Pluck',   mode: 'melody', contour: 'hook',vol: 0.70, pan: 0.16, rev: 0.24, dly: 0.18 },
    ],
  },
  'afro-bounce': {
    bpm: 106, swing: 0.08, key: 'G', scale: 'major', style: 'afrobeats',
    tracks: [
      { preset: 'kick_boom',   name: 'Afro Kick',    steps: [0, 6, 10],             vol: 0.90, pan: 0.0 },
      { preset: 'rim',         name: 'Rimshot',      steps: [3, 6, 10, 14],         vol: 0.76, pan: -0.06, rev: 0.14 },
      { preset: 'shaker',      name: 'Shaker',       steps: [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15], vol: 0.58, pan: 0.22 },
      { preset: 'conga',       name: 'Conga',        steps: [2, 6, 11, 14],         vol: 0.76, pan: -0.18 },
      { preset: '808',         name: 'Log Bass',     mode: 'bass',                  vol: 0.86, pan: 0.0 },
      { preset: 'guitar',      name: 'Guitar Chords',mode: 'chords',                vol: 0.74, pan: -0.14, rev: 0.26 },
      { preset: 'marimba',     name: 'Marimba',      mode: 'melody', contour: 'hook',vol: 0.78, pan: 0.18, rev: 0.24, dly: 0.14 },
    ],
  },
  'reggaeton-latin': {
    bpm: 96, swing: 0.05, key: 'A', scale: 'phrygian_dominant', style: 'reggaeton',
    tracks: [
      { preset: 'kick',        name: 'Dembow Kick',  steps: [0, 4, 8, 12],          vol: 0.92, pan: 0.0 },
      { preset: 'snare',       name: 'Dembow Snare', steps: [3, 6, 11, 14],         vol: 0.84, pan: 0.0,   rev: 0.12 },
      { preset: 'shaker',      name: 'Shaker',       steps: [0,2,4,6,8,10,12,14],   vol: 0.52, pan: 0.20 },
      { preset: 'conga',       name: 'Latin Conga',  steps: [2, 5, 10, 13],         vol: 0.76, pan: -0.20 },
      { preset: '808',         name: 'Sub Bass',     mode: 'bass',                  vol: 0.88, pan: 0.0 },
      { preset: 'guitar',      name: 'Nylon Guitar', mode: 'chords',                vol: 0.76, pan: -0.14, rev: 0.26 },
      { preset: 'brass',       name: 'Brass Lead',   mode: 'melody', contour: 'hook',vol: 0.72, pan: 0.16, rev: 0.24 },
    ],
  },
  'indian-fusion': {
    bpm: 102, swing: 0.04, key: 'D', scale: 'yaman', style: 'indian',
    tracks: [
      { preset: 'kick_boom',   name: 'Low Kick',     steps: [0, 6, 8],              vol: 0.82, pan: 0.0 },
      { preset: 'conga',       name: 'Tabla / Conga',steps: [0, 3, 6, 8, 11, 13, 14], vol: 0.80, pan: -0.14, rev: 0.16 },
      { preset: 'tom',         name: 'Baya Tom',     steps: [0, 8, 14],             vol: 0.74, pan: -0.20, rev: 0.20 },
      { preset: 'shaker',      name: 'Ghungroo',     steps: [0,2,4,6,8,10,12,14],   vol: 0.46, pan: 0.24 },
      { preset: '808',         name: 'Tanpura Drone',mode: 'bass',                  vol: 0.78, pan: 0.0 },
      { preset: 'pad',         name: 'Drone Pad',    mode: 'chords',                vol: 0.66, pan: -0.16, rev: 0.38 },
      { preset: 'sitar',       name: 'Sitar Pluck',  mode: 'melody', contour: 'call_response', vol: 0.80, pan: 0.18, rev: 0.32, dly: 0.18 },
      { preset: 'flute',       name: 'Bansuri Flute',mode: 'melody', contour: 'arch',vol: 0.74, pan: -0.10, rev: 0.38, dly: 0.16 },
    ],
  },
  'baroque-harp': {
    bpm: 98, swing: 0.0, key: 'G', scale: 'harmonic_minor', style: 'baroque',
    tracks: [
      { preset: 'tom',         name: 'Timpani',      steps: [0, 8],                 vol: 0.54, pan: -0.14, rev: 0.34 },
      { preset: 'cello',       name: 'Solo Cello',   mode: 'bass',                  vol: 0.80, pan: -0.10, rev: 0.36 },
      { preset: 'harp',        name: 'Concert Harp', mode: 'chords',                vol: 0.76, pan: -0.16, rev: 0.42 },
      { preset: 'harpsichord', name: 'Harpsichord',  mode: 'melody', contour: 'arp',vol: 0.70, pan: 0.18,  rev: 0.28 },
      { preset: 'violin',      name: 'Violin Lead',  mode: 'melody', contour: 'arch',vol: 0.78, pan: 0.12, rev: 0.40 },
    ],
  },
  'clav-funk-70s': {
    bpm: 112, swing: 0.12, key: 'E', scale: 'dorian', style: 'funk',
    tracks: [
      { preset: 'kick_boom',   name: 'Kick',         steps: [0, 6, 8, 11],          vol: 0.90, pan: 0.0 },
      { preset: 'rim',         name: 'Rimshot',      steps: [4, 12],                vol: 0.78, pan: -0.04, rev: 0.14 },
      { preset: 'hihat',       name: 'Closed Hat',   steps: [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15], vol: 0.62, pan: 0.20 },
      { preset: 'funk_bass',   name: 'Funk Slap Bass',mode: 'bass',                 vol: 0.92, pan: 0.0 },
      { preset: 'wurlitzer',   name: 'Wurlitzer EP', mode: 'chords',                vol: 0.76, pan: -0.16, rev: 0.22 },
      { preset: 'clavinet',    name: 'Clavinet',     mode: 'melody', contour: 'hook',vol: 0.76, pan: 0.18, rev: 0.16 },
    ],
  },
  'caribbean-island': {
    bpm: 104, swing: 0.06, key: 'G', scale: 'major', style: 'afrobeats',
    tracks: [
      { preset: 'kick',        name: 'Kick',         steps: [0, 6, 10],             vol: 0.88, pan: 0.0 },
      { preset: 'conga',       name: 'Conga',        steps: [2, 6, 11, 14],         vol: 0.78, pan: -0.18 },
      { preset: 'shaker',      name: 'Shaker',       steps: [0,2,4,6,8,10,12,14],   vol: 0.54, pan: 0.22 },
      { preset: 'sub_sine',    name: 'Sub Sine Bass',mode: 'bass',                  vol: 0.88, pan: 0.0 },
      { preset: 'guitar',      name: 'Guitar Chords',mode: 'chords',                vol: 0.72, pan: -0.14, rev: 0.26 },
      { preset: 'steel_drum',  name: 'Steel Drum',   mode: 'melody', contour: 'hook',vol: 0.80, pan: 0.16, rev: 0.28, dly: 0.14 },
      { preset: 'kalimba',     name: 'Kalimba',      mode: 'melody', contour: 'arp',vol: 0.68, pan: -0.12, rev: 0.28 },
    ],
  },
  'melodic-trap': {
    bpm: 144, swing: 0.03, key: 'F', scale: 'minor', style: 'trap',
    tracks: [
      { preset: 'kick_808',    name: 'Trap Kick',    steps: [0, 6, 10],             vol: 0.94, pan: 0.0 },
      { preset: 'clap',        name: 'Clap',         steps: [4, 12],                vol: 0.78, pan: 0.0, rev: 0.16 },
      { preset: 'hihat',       name: 'Trap Hats',    steps: [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15], vol: 0.66, pan: 0.20 },
      { preset: 'sub_sine',    name: 'Sub Sine Bass',mode: 'bass',                  vol: 0.94, pan: 0.0 },
      { preset: 'grand_piano', name: 'Grand Piano',  mode: 'chords',                vol: 0.76, pan: -0.14, rev: 0.34 },
      { preset: 'violin',      name: 'Violin Lead',  mode: 'melody', contour: 'arch',vol: 0.74, pan: 0.18, rev: 0.36, dly: 0.18 },
    ],
  },
  'retro-dx-pop': {
    bpm: 116, swing: 0.03, key: 'A', scale: 'major', style: 'synthwave',
    tracks: [
      { preset: 'kick',        name: '80s Kick',     steps: [0, 4, 8, 12],          vol: 0.90, pan: 0.0 },
      { preset: 'clap',        name: 'Clap',         steps: [4, 12],                vol: 0.80, pan: 0.0, rev: 0.26 },
      { preset: 'hihat',       name: 'Closed Hat',   steps: [0,2,4,6,8,10,12,14],   vol: 0.60, pan: 0.18 },
      { preset: 'acid',        name: 'Synth Bass',   mode: 'bass',                  vol: 0.84, pan: 0.0 },
      { preset: 'pad',         name: 'Lush Pad',     mode: 'chords',                vol: 0.72, pan: -0.18, rev: 0.36 },
      { preset: 'fm_pluck',    name: 'DX FM Pluck',  mode: 'melody', contour: 'hook',vol: 0.78, pan: 0.16, rev: 0.26, dly: 0.20 },
    ],
  },
  'tabla-violin': {
    bpm: 96, swing: 0.04, key: 'D', scale: 'yaman', style: 'indian',
    tracks: [
      { preset: 'tabla',       name: 'Tabla Hit',    steps: [0, 3, 6, 8, 11, 13, 14], vol: 0.84, pan: -0.12, rev: 0.18 },
      { preset: 'shaker',      name: 'Ghungroo',     steps: [0,2,4,6,8,10,12,14],   vol: 0.44, pan: 0.22 },
      { preset: 'bagpipe',     name: 'Reed Drone',   mode: 'bass',                  vol: 0.62, pan: 0.0, rev: 0.36 },
      { preset: 'sitar',       name: 'Sitar Pluck',  mode: 'chords',                vol: 0.74, pan: -0.16, rev: 0.34 },
      { preset: 'violin',      name: 'Violin Lead',  mode: 'melody', contour: 'arch',vol: 0.78, pan: 0.16, rev: 0.38, dly: 0.16 },
    ],
  },
  'chamber-winds': {
    bpm: 92, swing: 0.02, key: 'G', scale: 'major', style: 'classical',
    tracks: [
      { preset: 'contrabass', name: 'Contrabass', mode: 'bass', vol: 0.80, pan: -0.1, rev: 0.32 },
      { preset: 'viola',      name: 'Solo Viola', mode: 'chords', vol: 0.72, pan: 0.15, rev: 0.38 },
      { preset: 'clarinet',   name: 'Clarinet',   mode: 'melody', contour: 'arch', vol: 0.74, pan: -0.2, rev: 0.34 },
      { preset: 'oboe',       name: 'Solo Oboe',  mode: 'melody', contour: 'counter', vol: 0.68, pan: 0.24, rev: 0.34 },
    ],
  },
  'cathedral-choral': {
    bpm: 80, swing: 0.0, key: 'D', scale: 'minor', style: 'baroque',
    tracks: [
      { preset: 'pipe_organ', name: 'Pipe Organ', mode: 'chords', vol: 0.78, pan: 0.0, rev: 0.48 },
      { preset: 'trombone',   name: 'Trombone',   mode: 'bass', vol: 0.76, pan: -0.12, rev: 0.42 },
      { preset: 'choir',      name: 'Choir Pad',  mode: 'chords', vol: 0.66, pan: 0.14, rev: 0.50 },
      { preset: 'celesta',    name: 'Celesta',    mode: 'melody', contour: 'arp', vol: 0.70, pan: -0.18, rev: 0.44 },
    ],
  },
  'saloon-ragtime': {
    bpm: 112, swing: 0.16, key: 'C', scale: 'major', style: 'jazz',
    tracks: [
      { preset: 'snare_brush', name: 'Brush Snare', steps: [2, 4, 10, 12], vol: 0.68, pan: -0.1 },
      { preset: 'tambourine',  name: 'Tambourine',  steps: [2, 6, 10, 14], vol: 0.52, pan: 0.22 },
      { preset: 'upright',     name: 'Upright Bass',mode: 'bass', vol: 0.84, pan: 0.0 },
      { preset: 'honky_tonk',  name: 'Honky-Tonk',  mode: 'melody', contour: 'hook', vol: 0.80, pan: 0.1, rev: 0.18 },
    ],
  },
  'paris-musette': {
    bpm: 104, swing: 0.1, key: 'A', scale: 'minor', style: 'classical',
    tracks: [
      { preset: 'snare_brush', name: 'Brush',    steps: [2, 6, 10, 14], vol: 0.60, pan: 0.12 },
      { preset: 'upright',     name: 'Bass',     mode: 'bass', vol: 0.82, pan: 0.0 },
      { preset: 'mandolin',    name: 'Mandolin', mode: 'chords', vol: 0.72, pan: -0.22, rev: 0.28 },
      { preset: 'accordion',   name: 'Accordion',mode: 'melody', contour: 'arch', vol: 0.76, pan: 0.16, rev: 0.26 },
    ],
  },
  'desert-oud': {
    bpm: 100, swing: 0.06, key: 'E', scale: 'phrygian_dominant', style: 'indian',
    tracks: [
      { preset: 'djembe',    name: 'Djembe',    steps: [0, 3, 6, 8, 12, 14], vol: 0.86, pan: -0.08, rev: 0.2 },
      { preset: 'bongo',     name: 'Bongo',     steps: [2, 5, 9, 11, 15],    vol: 0.68, pan: 0.22, rev: 0.22 },
      { preset: 'bagpipe',   name: 'Drone',     mode: 'bass', vol: 0.56, pan: 0.0, rev: 0.36 },
      { preset: 'oud',       name: 'Oud',       mode: 'chords', vol: 0.78, pan: -0.14, rev: 0.30 },
      { preset: 'pan_flute', name: 'Pan Flute', mode: 'melody', contour: 'arch', vol: 0.72, pan: 0.18, rev: 0.38 },
    ],
  },
  'afro-djembe': {
    bpm: 110, swing: 0.12, key: 'F', scale: 'pentatonic_maj', style: 'afrobeats',
    tracks: [
      { preset: 'djembe',  name: 'Djembe',  steps: [0, 3, 6, 8, 11, 14], vol: 0.88, pan: -0.1 },
      { preset: 'bongo',   name: 'Bongo',   steps: [1, 4, 7, 10, 13],    vol: 0.68, pan: 0.2 },
      { preset: 'shaker',  name: 'Shaker',  steps: [0,2,4,6,8,10,12,14], vol: 0.48, pan: -0.22 },
      { preset: 'kalimba', name: 'Kalimba', mode: 'melody', contour: 'arp', vol: 0.78, pan: 0.14, rev: 0.24 },
      { preset: 'marimba', name: 'Marimba', mode: 'chords', vol: 0.72, pan: -0.16, rev: 0.22 },
    ],
  },
  'jazz-vibes': {
    bpm: 94, swing: 0.18, key: 'Bb', scale: 'dorian', style: 'jazz',
    tracks: [
      { preset: 'snare_brush',   name: 'Brush',         steps: [2, 4, 10, 12], vol: 0.62, pan: -0.1 },
      { preset: 'triangle_perc', name: 'Triangle',      steps: [0, 6, 12],     vol: 0.46, pan: 0.24, rev: 0.28 },
      { preset: 'fretless_bass', name: 'Fretless Bass', mode: 'bass', vol: 0.84, pan: 0.0 },
      { preset: 'vibraphone',    name: 'Vibraphone',    mode: 'chords', vol: 0.72, pan: -0.18, rev: 0.34 },
      { preset: 'saxophone',     name: 'Tenor Sax',     mode: 'melody', contour: 'arch', vol: 0.78, pan: 0.14, rev: 0.30 },
    ],
  },
  'country-bluegrass': {
    bpm: 128, swing: 0.08, key: 'G', scale: 'major', style: 'soul',
    tracks: [
      { preset: 'kick_boom', name: 'Kick',     steps: [0, 4, 8, 12], vol: 0.78, pan: 0.0 },
      { preset: 'tambourine',name: 'Tamb',     steps: [2, 6, 10, 14], vol: 0.52, pan: 0.2 },
      { preset: 'upright',   name: 'Upright',  mode: 'bass', vol: 0.84, pan: 0.0 },
      { preset: 'banjo',     name: 'Banjo',    mode: 'melody', contour: 'arp', vol: 0.76, pan: -0.18, rev: 0.16 },
      { preset: 'dulcimer',  name: 'Dulcimer', mode: 'chords', vol: 0.70, pan: 0.18, rev: 0.22 },
    ],
  },
  'analog-electro': {
    bpm: 122, swing: 0.04, key: 'A', scale: 'minor', style: 'synthwave',
    tracks: [
      { preset: 'kick_club',    name: 'Club Kick',   steps: [0, 4, 8, 12], vol: 0.90, pan: 0.0 },
      { preset: 'snare_piccolo',name: 'Piccolo Sn',  steps: [4, 12],       vol: 0.78, pan: 0.0, rev: 0.22 },
      { preset: 'hihat',        name: 'Hat',         steps: [2, 6, 10, 14],vol: 0.62, pan: 0.18 },
      { preset: 'moog_bass',    name: 'Moog Bass',   mode: 'bass', vol: 0.88, pan: 0.0 },
      { preset: 'analog_brass', name: 'Poly Brass',  mode: 'chords', vol: 0.72, pan: -0.16, rev: 0.26 },
      { preset: 'sync_lead',    name: 'Sync Lead',   mode: 'melody', contour: 'hook', vol: 0.74, pan: 0.16, dly: 0.2 },
    ],
  },
  'future-bass-arp': {
    bpm: 150, swing: 0.02, key: 'F#', scale: 'minor', style: 'trap',
    tracks: [
      { preset: 'kick_808',     name: 'Trap Kick',  steps: [0, 6, 10], vol: 0.90, pan: 0.0 },
      { preset: 'clap',         name: 'Clap',       steps: [4, 12],    vol: 0.82, pan: 0.0, rev: 0.24 },
      { preset: 'sub_growl',    name: 'Growl Sub',  mode: 'bass', vol: 0.84, pan: 0.0 },
      { preset: 'vocal_formant',name: 'Formant Pad',mode: 'chords', vol: 0.70, pan: -0.16, rev: 0.4 },
      { preset: 'glass_pad',    name: 'Glass Pad',  mode: 'chords', vol: 0.62, pan: 0.18, rev: 0.44 },
      { preset: 'pluck_arp',    name: 'Arp Pluck',  mode: 'melody', contour: 'arp', vol: 0.76, pan: 0.0, dly: 0.24 },
    ],
  },
  'retro-8bit': {
    bpm: 134, swing: 0.0, key: 'C', scale: 'major', style: 'synthwave',
    tracks: [
      { preset: 'kick',            name: 'Kick',      steps: [0, 4, 8, 12], vol: 0.84, pan: 0.0 },
      { preset: 'snare_piccolo',   name: 'Snare',     steps: [4, 12],       vol: 0.76, pan: 0.0 },
      { preset: 'hihat',           name: 'Hat',       steps: [0,2,4,6,8,10,12,14], vol: 0.56, pan: 0.14 },
      { preset: 'synth_bass_pluck',name: 'FM Bass',   mode: 'bass', vol: 0.82, pan: 0.0 },
      { preset: 'chiptune_arp',    name: '8-Bit Lead',mode: 'melody', contour: 'arp', vol: 0.72, pan: 0.0, dly: 0.16 },
    ],
  },
  'latin-timbale': {
    bpm: 108, swing: 0.08, key: 'G', scale: 'dorian', style: 'reggaeton',
    tracks: [
      { preset: 'timbale',   name: 'Timbale', steps: [2, 5, 8, 11, 14], vol: 0.80, pan: 0.18 },
      { preset: 'bongo',     name: 'Bongo',   steps: [0, 3, 6, 9, 12],  vol: 0.76, pan: -0.18 },
      { preset: 'conga',     name: 'Conga',   steps: [1, 4, 7, 10, 13], vol: 0.74, pan: 0.08 },
      { preset: 'pick_bass', name: 'Bass',    mode: 'bass', vol: 0.84, pan: 0.0 },
      { preset: 'trombone',  name: 'Trombone',mode: 'chords', vol: 0.72, pan: -0.12, rev: 0.24 },
    ],
  },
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

  loadEraRack(kit) {
    if (!kit) return null;
    const bp = ERA_RACK_BLUEPRINTS[kit.id];
    if (!bp) {
      const produced = this.composeLocal(kit.prompt || kit.name || 'trap');
      this.applyProduction(produced);
      return produced;
    }

    const chordRes = this._composeLocalMelody({
      key: bp.key, scale: bp.scale, style: bp.style, mode: 'chords', stepsCount: 16,
    });
    const bassRes = this._composeLocalMelody({
      key: bp.key, scale: bp.scale, style: bp.style, mode: 'bass', stepsCount: 16, chordNotes: chordRes.notes,
    });

    const channelSpecs = bp.tracks.map((tr) => {
      const preset = INSTRUMENT_PRESETS.find((p) => p.id === tr.preset) || { id: tr.preset, name: tr.name, type: 'synth', color: '#ff881a' };
      const stepsArr = Array(16).fill(false);
      let notes = [];

      if (tr.mode === 'chords') {
        notes = chordRes.notes.map((n) => ({ ...n }));
        notes.forEach((n) => { if (n.step >= 0 && n.step < 16) stepsArr[Math.floor(n.step)] = true; });
      } else if (tr.mode === 'bass') {
        notes = bassRes.notes.map((n) => ({ ...n }));
        notes.forEach((n) => { if (n.step >= 0 && n.step < 16) stepsArr[Math.floor(n.step)] = true; });
      } else if (tr.mode === 'melody') {
        const mel = this._composeLocalMelody({
          key: bp.key, scale: bp.scale, style: bp.style, contour: tr.contour || 'call_response', mode: 'melody', stepsCount: 16, chordNotes: chordRes.notes,
        });
        notes = mel.notes.map((n) => ({ ...n }));
        notes.forEach((n) => { if (n.step >= 0 && n.step < 16) stepsArr[Math.floor(n.step)] = true; });
      } else {
        (tr.steps || []).forEach((s) => { if (s >= 0 && s < 16) stepsArr[s] = true; });
      }

      const velArr = stepsArr.map((active, i) => {
        if (!active) return 0.72;
        return Number((i % 4 === 0 ? 0.90 : (i % 2 === 0 ? 0.78 : 0.66)).toFixed(2));
      });

      return {
        id: `${tr.preset}_${Math.random().toString(36).slice(2, 6)}`,
        name: tr.name || preset.name,
        type: preset.type,
        instrument: preset.id,
        color: preset.color,
        steps: stepsArr,
        velocity: velArr,
        notes,
        volume: tr.vol ?? 0.80,
        pan: tr.pan ?? 0,
        reverbSend: tr.rev ?? 0,
        delaySend: tr.dly ?? 0,
      };
    });

    this.store.replaceRack(`Load ${kit.name}`, channelSpecs, {
      bpm: bp.bpm,
      swing: bp.swing,
      steps: 16,
      masterVolume: 0.88,
    });
    this.engine.syncTracksFromStore();
    this.engine.setMasterVolume(this.store.masterVolume);
    this.engine.setDelayTempo(bp.bpm);
    return { name: kit.name, bpm: bp.bpm, key: bp.key, scale: bp.scale, count: channelSpecs.length };
  }

  autoMix() {
    this.store.pushUndo('AI Auto Mix');
    this.store.channels.forEach((ch) => {
      const nm = `${ch.name || ''} ${ch.instrument || ''}`.toLowerCase();
      if (/kick|impact/.test(nm)) { ch.volume = 0.92; ch.pan = 0; ch.reverbSend = 0; ch.eq = { low: 2, mid: -1, high: 0.5 }; }
      else if (/808|bass|reese|acid|upright|drone/.test(nm)) { ch.volume = 0.88; ch.pan = 0; ch.reverbSend = 0; ch.eq = { low: 2.5, mid: -1.5, high: -2 }; }
      else if (/snare|clap|rim/.test(nm)) { ch.volume = 0.80; ch.pan = -0.04; ch.reverbSend = 0.14; ch.eq = { low: -2, mid: 1, high: 1.5 }; }
      else if (/hat|shaker|ghungroo|cowbell/.test(nm)) { ch.volume = 0.62; ch.pan = /open/.test(nm) ? -0.22 : 0.20; ch.reverbSend = 0.08; ch.eq = { low: -4, mid: 0, high: 2.5 }; }
      else if (/tom|conga|tabla/.test(nm)) { ch.volume = 0.74; ch.pan = -0.16; ch.reverbSend = 0.16; ch.eq = { low: 0.5, mid: 0.5, high: 0 }; }
      else if (/strings|choir|pad/.test(nm)) { ch.volume = 0.72; ch.pan = -0.18; ch.reverbSend = 0.36; ch.eq = { low: -2.5, mid: -0.5, high: 1.2 }; }
      else if (/key|piano|rhodes|organ|harpsichord|guitar/.test(nm)) { ch.volume = 0.73; ch.pan = -0.14; ch.reverbSend = 0.26; ch.eq = { low: -2, mid: 1, high: 1.5 }; }
      else if (/lead|pluck|sitar|flute|brass|marimba|bell|retro|supersaw/.test(nm)) { ch.volume = 0.72; ch.pan = 0.16; ch.reverbSend = 0.24; ch.delaySend = 0.16; ch.eq = { low: -3, mid: 1.2, high: 2 }; }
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

    // Extract inline key/scale hints like "F# minor melody" or "in D yaman" or "C# phrygian dominant"
    const keyMatch = q.match(/\b([A-G]#?)\s+(major|minor|dorian|phrygian\s+dominant|phrygian|lydian|mixolydian|harmonic\s+minor|harmonic|melodic\s+minor|melodic|pentatonic\s+maj|pentatonic\s+min|pentatonic|blues|yaman|bhairav)\b/i);
    if (keyMatch) {
      key = keyMatch[1].toUpperCase();
      const s = keyMatch[2].toLowerCase().replace(/\s+/g, '_');
      if (s === 'harmonic' || s === 'harmonic_minor') scale = 'harmonic_minor';
      else if (s === 'melodic' || s === 'melodic_minor') scale = 'melodic_minor';
      else if (s === 'pentatonic' || s === 'pentatonic_min') scale = 'pentatonic_min';
      else scale = s;
    }

    // Load Era Rack Command (e.g. "load baroque rack", "load jazz rack", "load indian rack", "load phonk rack")
    const rackMatch = low.match(/\b(?:load|switch to|open|use)\s+([a-z0-9 &/-]+?)\s+(?:rack|kit|pack)\b/);
    if (rackMatch) {
      const wanted = rackMatch[1].trim();
      const kitKeys = {
        baroque: 'baroque-classical', classical: 'baroque-classical',
        jazz: 'classic-jazz', gospel: 'gospel-soul', soul: 'gospel-soul',
        cinematic: 'cinematic-score', orchestral: 'cinematic-score',
        funk: 'funk-disco', disco: 'funk-disco', '70s': 'funk-disco',
        synthwave: 'synthwave-80s', '80s': 'synthwave-80s', retro: 'synthwave-80s',
        'boom bap': 'boom-bap-90s', '90s': 'boom-bap-90s',
        house: 'classic-house',
        trap: 'trap-808', drill: 'uk-drill', phonk: 'memphis-phonk',
        lofi: 'lofi-chill', 'lo-fi': 'lofi-chill', 'r&b': 'modern-rnb', rnb: 'modern-rnb',
        dnb: 'dnb-reese', 'drum & bass': 'dnb-reese', garage: 'uk-garage', ukg: 'uk-garage',
        afro: 'afro-bounce', afrobeats: 'afro-bounce',
        reggaeton: 'reggaeton-latin', latin: 'reggaeton-latin',
        indian: 'indian-fusion', raga: 'indian-fusion', sitar: 'indian-fusion',
      };
      const hitId = Object.entries(kitKeys).find(([k]) => wanted.includes(k))?.[1];
      if (hitId) {
        const res = this.loadEraRack({ id: hitId, name: hitId.replace(/-/g, ' ').toUpperCase() });
        return { kind: 'rack', title: 'MAX ERA RACK', body: `Loaded ${res.name} (${res.count} instruments, ${res.bpm} BPM, ${res.key} ${res.scale.replace('_', ' ')}).` };
      }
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
      const deep = await this.analyzeSessionDeep();
      return { kind: 'knowledge', title: 'MAX AUDIT', body: deep };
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
    if (/\b(bassline|sub bass|808 line)\b/.test(low) && !/\b(beat|drums|full song)\b/.test(low)) {
      const b = await this.generateMelody({ key, scale, style, mode: 'bass' });
      return { kind: 'melody', title: 'AI MELODY // BASS', body: `Generated ${b.noteCount} chord-locked bass notes on ${b.channelName} (${b.key} ${b.scale}).` };
    }
    if (/\b(melody|counter|counter-melody|hook|arp|arpeggio|riff)\b/.test(low) && !/\b(beat|drums|full song)\b/.test(low)) {
      const m = await this.generateMelody({
        key, scale, style,
        contour: /\b(arp|arpeggio)\b/.test(low) ? 'arp' : (/\bhook\b/.test(low) ? 'hook' : (/\bcounter\b/.test(low) ? 'counter' : 'call_response')),
      });
      return { kind: 'melody', title: 'AI MELODY', body: `Generated ${m.noteCount} chord-synced notes on ${m.channelName} (${m.key} ${m.scale}).` };
    }
    if (/\b(chords?|harmony|harmonize)\b/.test(low) && !/\bbeat\b/.test(low)) {
      const c = await this.generateMelody({ key, scale, style, mode: 'chords' });
      return { kind: 'melody', title: 'AI HARMONY', body: `Generated ${c.noteCount} voiced chord notes on ${c.channelName} (${c.key} ${c.scale}).` };
    }
    if (/\b(humanize|groove)\b/.test(low)) {
      this.humanizePattern();
      return { kind: 'action', title: 'MAX HUMANIZE', body: 'Applied natural metric accents and velocity dynamics across active tracks.' };
    }
    if (/\b(auto.?mix|balance mix)\b/.test(low)) {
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
    if (/baroque|harpsichord/.test(p)) genre = 'baroque';
    else if (/classical|orchestral|symphony/.test(p)) genre = 'classical';
    else if (/indian|sitar|raga|yaman|bhairav/.test(p)) genre = 'indian';
    else if (/cinematic|film score|trailer/.test(p)) genre = 'cinematic';
    else if (/jazz|swing|ii-v-i/.test(p)) genre = 'jazz';
    else if (/blues/.test(p)) genre = 'blues';
    else if (/gospel|soul/.test(p)) genre = 'soul';
    else if (/funk/.test(p)) genre = 'funk';
    else if (/disco/.test(p)) genre = 'disco';
    else if (/boom[\s-]?bap|90s/.test(p)) genre = 'boom_bap';
    else if (/uk garage|2-step|garage/.test(p)) genre = 'uk_garage';
    else if (/dnb|drum (?:and|&) bass|reese/.test(p)) genre = 'dnb';
    else if (/phonk|cowbell/.test(p)) genre = 'phonk';
    else if (/reggaeton|dembow|latin/.test(p)) genre = 'reggaeton';
    else if (/lofi|lo-fi|chill/.test(p)) genre = 'lo-fi';
    else if (/house|club/.test(p)) genre = 'house';
    else if (/drill/.test(p)) genre = 'drill';
    else if (/r&b|rnb/.test(p)) genre = 'r&b';
    else if (/synthwave|80s/.test(p)) genre = 'synthwave';
    else if (/afro/.test(p)) genre = 'afrobeats';

    const defaults = {
      baroque: 108, classical: 92, jazz: 124, blues: 88, soul: 86, funk: 114, disco: 120, boom_bap: 90,
      uk_garage: 132, dnb: 172, phonk: 148, reggaeton: 96, indian: 102, cinematic: 92,
      trap: 140, 'lo-fi': 82, house: 126, drill: 142, 'r&b': 78, synthwave: 118, afrobeats: 106,
    };
    const bpm = bpmMatch ? Math.max(50, Math.min(220, parseInt(bpmMatch[1], 10))) : (defaults[genre] || 130);
    const swing = ['jazz', 'blues'].includes(genre) ? 0.20 : (['lo-fi', 'r&b', 'boom_bap', 'soul', 'uk_garage'].includes(genre) ? 0.14 : (genre === 'afrobeats' ? 0.08 : 0.03));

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
      baroque: {
        Kick: [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0], Clap: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
        'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0], 'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
        Snare: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0], Bass: [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
      },
      jazz: {
        Kick: [1,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0], Clap: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
        'Hi-Hat C': [1,0,0,1, 0,0,1,0, 1,0,0,1, 0,0,1,0], 'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
        Snare: [0,0,0,0, 1,0,0,0, 0,0,1,0, 1,0,0,0], Bass: [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
      },
      indian: {
        Kick: [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,0,0], Clap: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
        'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0], 'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
        Snare: [0,0,0,1, 0,0,0,0, 0,0,1,0, 0,1,0,0], Bass: [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
      },
      reggaeton: {
        Kick: [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0], Clap: [0,0,0,1, 0,0,1,0, 0,0,0,1, 0,0,1,0],
        'Hi-Hat C': [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0], 'Hi-Hat O': [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
        Snare: [0,0,0,1, 0,0,1,0, 0,0,0,1, 0,0,1,0], Bass: [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,1,0],
      },
    };
    const g = grooves[genre] || (['house', 'disco'].includes(genre) ? grooves.house : grooves.trap);
    const scaleMap = {
      baroque: 'harmonic_minor', classical: 'major', jazz: 'dorian', blues: 'blues', soul: 'pentatonic_maj',
      funk: 'dorian', disco: 'major', indian: 'yaman', cinematic: 'lydian', reggaeton: 'phrygian_dominant',
      trap: 'phrygian', drill: 'harmonic_minor', phonk: 'phrygian',
    };
    const scale = scaleMap[genre] || 'minor';
    const key = ['lo-fi', 'r&b', 'boom_bap'].includes(genre) ? 'F' : (['house', 'synthwave'].includes(genre) ? 'A' : 'D');
    const chordRes = this._composeLocalMelody({ key, scale, style: genre, mode: 'chords', stepsCount: 16 });
    const bassRes = this._composeLocalMelody({ key, scale, style: genre, mode: 'bass', stepsCount: 16, chordNotes: chordRes.notes });
    const leadRes = this._composeLocalMelody({ key, scale, style: genre, mode: 'melody', stepsCount: 16, chordNotes: chordRes.notes });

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
    const keys = chs.find((c) => /key|piano|pad|organ|strings|harpsichord|choir/i.test(`${c.name} ${c.instrument}`));
    const kick = chs.find((c) => /kick/i.test(c.name));
    const bass = chs.find((c) => /808|bass|reese|acid|upright/i.test(`${c.name} ${c.instrument}`));
    if (activeCount < 3) issues.push(`Only ${activeCount} tracks active`);
    if (!keys || (!keys.notes?.length && !keys.steps?.some(Boolean))) issues.push('Missing harmonic Keys/Strings/Chords bed');
    if (kick && Math.abs(kick.pan || 0) > 0.05) issues.push('Kick panned off-center');
    if (bass && Math.abs(bass.pan || 0) > 0.05) issues.push('Bass/808 panned off-center');
    if (this.store.swing === 0 && this.store.bpm >= 75 && this.store.bpm <= 112) issues.push('Add 8-16% swing for groove pocket');
    const blocks = this.store.playlist.tracks.reduce((sum, t) => sum + (t.blocks?.length || 0), 0);
    if (!blocks) issues.push('No Playlist blocks arranged yet');
    return issues.length
      ? `Audit (${this.store.bpm} BPM): ${issues.join(' | ')}.`
      : `Audit (${this.store.bpm} BPM): Balanced ${activeCount}-track groove with centered low-end, harmony, and stereo width.`;
  }

  async analyzeSessionDeep() {
    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: this.store.toJSON() }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.summary) return data.summary;
      }
    } catch (_) {}
    return this.analyzeSession();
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
