/**
 * BeYou Studio — Single Source of Truth State Store
 * Manages channels, Pattern A-D+ banks, Playlist arrangement, Mixer/EQ, Undo/Redo, and persistence.
 */

export const INSTRUMENT_CATEGORIES = [
  { id: 'drums', label: 'Drums & Percussion' },
  { id: 'bass',  label: 'Bass & Sub' },
  { id: 'keys',  label: 'Keys & Organ' },
  { id: 'orch',  label: 'Orchestral & Choir' },
  { id: 'world', label: 'World & Acoustic' },
  { id: 'synth', label: 'Synths & Retro' },
  { id: 'sfx',   label: 'SFX & Impacts' },
];

export const INSTRUMENT_PRESETS = [
  // Drums & Percussion (Vintage + Modern)
  { id: 'kick',        name: 'Punch Kick',      type: 'drum',  category: 'drums', era: 'Modern',   color: '#ff5252', steps: [0, 4, 8, 12] },
  { id: 'kick_boom',   name: 'Boom Bap Kick',   type: 'drum',  category: 'drums', era: 'Vintage',  color: '#e17055', steps: [0, 6, 9] },
  { id: 'kick_808',    name: 'Trap 808 Kick',   type: 'drum',  category: 'drums', era: 'Modern',   color: '#d63031', steps: [0, 6, 10] },
  { id: 'snare',       name: 'Crisp Snare',     type: 'drum',  category: 'drums', era: 'Classic',  color: '#ff6b81', steps: [4, 12] },
  { id: 'rim',         name: 'Rimshot',         type: 'drum',  category: 'drums', era: 'Classic',  color: '#f7b731', steps: [4, 12] },
  { id: 'clap',        name: 'Studio Clap',     type: 'drum',  category: 'drums', era: 'Modern',   color: '#ffa502', steps: [4, 12] },
  { id: 'hihat',       name: 'Closed Hat',      type: 'drum',  category: 'drums', era: 'Classic',  color: '#2ed573', steps: [0, 2, 4, 6, 8, 10, 12, 14] },
  { id: 'hihat_open',  name: 'Open Hat',        type: 'drum',  category: 'drums', era: 'Classic',  color: '#1e90ff', steps: [6, 14] },
  { id: 'shaker',      name: 'Shaker',          type: 'drum',  category: 'drums', era: 'Global',   color: '#20bf6b', steps: [1, 3, 5, 7, 9, 11, 13, 15] },
  { id: 'cowbell',     name: '808 Cowbell',     type: 'drum',  category: 'drums', era: 'Vintage',  color: '#fa8231', steps: [0, 3, 6, 10, 12] },
  { id: 'tom',         name: 'Warm Tom',        type: 'drum',  category: 'drums', era: 'Classic',  color: '#a855f7', steps: [10, 15] },
  { id: 'conga',       name: 'Conga',           type: 'drum',  category: 'drums', era: 'Global',   color: '#eb3b5a', steps: [2, 6, 11, 14] },

  // Bass & Sub
  { id: '808',         name: '808 Sub',         type: 'synth', category: 'bass',  era: 'Modern',   color: '#00d2d3', steps: [0, 4, 8], baseMidi: 36 },
  { id: 'acid',        name: 'Acid 303 Bass',   type: 'synth', category: 'bass',  era: 'Vintage',  color: '#26de81', steps: [0, 2, 6, 8, 12, 14], baseMidi: 36 },
  { id: 'funk_bass',   name: 'Funk Slap Bass',  type: 'synth', category: 'bass',  era: 'Vintage',  color: '#fd9644', steps: [0, 3, 6, 8, 11, 14], baseMidi: 38 },
  { id: 'reese',       name: 'Reese Bass',      type: 'synth', category: 'bass',  era: 'Modern',   color: '#4b7bec', steps: [0, 8], baseMidi: 36 },
  { id: 'upright',     name: 'Upright Bass',    type: 'synth', category: 'bass',  era: 'Classic',  color: '#a55eea', steps: [0, 4, 8, 12], baseMidi: 40 },

  // Keys & Organ
  { id: 'piano',       name: 'Felt Piano',      type: 'synth', category: 'keys',  era: 'Classic',  color: '#70a1ff', steps: [0, 4, 8, 12], baseMidi: 60 },
  { id: 'grand_piano', name: 'Grand Piano',     type: 'synth', category: 'keys',  era: 'Classic',  color: '#a4b0be', steps: [0, 4, 8, 12], baseMidi: 60 },
  { id: 'harpsichord', name: 'Harpsichord',     type: 'synth', category: 'keys',  era: 'Classic',  color: '#f5cd79', steps: [0, 2, 4, 6, 8, 10, 12, 14], baseMidi: 64 },
  { id: 'rhodes',      name: 'Rhodes Keys',     type: 'synth', category: 'keys',  era: 'Vintage',  color: '#a29bfe', steps: [0, 8], baseMidi: 60 },
  { id: 'organ',       name: 'Hammond Organ',   type: 'synth', category: 'keys',  era: 'Vintage',  color: '#e58e26', steps: [0, 8], baseMidi: 60 },

  // Orchestral & Choir
  { id: 'strings',     name: 'Strings',         type: 'synth', category: 'orch',  era: 'Classic',  color: '#78e08f', steps: [0, 8], baseMidi: 60 },
  { id: 'brass',       name: 'Brass Section',   type: 'synth', category: 'orch',  era: 'Classic',  color: '#f6b93b', steps: [0, 6, 12], baseMidi: 55 },
  { id: 'choir',       name: 'Choir Pad',       type: 'synth', category: 'orch',  era: 'Classic',  color: '#cf6a87', steps: [0, 8], baseMidi: 60 },

  // World & Acoustic
  { id: 'marimba',     name: 'Marimba',         type: 'synth', category: 'world', era: 'Global',   color: '#f8a5c2', steps: [0, 3, 6, 10, 12], baseMidi: 67 },
  { id: 'sitar',       name: 'Sitar Pluck',     type: 'synth', category: 'world', era: 'Global',   color: '#e67e22', steps: [0, 3, 5, 8, 10, 14], baseMidi: 62 },
  { id: 'flute',       name: 'Flute Lead',      type: 'synth', category: 'world', era: 'Classic',  color: '#82ccdd', steps: [0, 4, 7, 10, 12], baseMidi: 72 },
  { id: 'guitar',      name: 'Acoustic Guitar', type: 'synth', category: 'world', era: 'Classic',  color: '#b8e994', steps: [0, 3, 6, 8, 11, 14], baseMidi: 55 },

  // Synths & Retro
  { id: 'pad',         name: 'Lush Pad',        type: 'synth', category: 'synth', era: 'Modern',   color: '#6366f1', steps: [0, 8], baseMidi: 60 },
  { id: 'pluck',       name: 'Bell Pluck',      type: 'synth', category: 'synth', era: 'Modern',   color: '#10b981', steps: [0, 3, 6, 10, 12], baseMidi: 72 },
  { id: 'bell',        name: 'Music Box',       type: 'synth', category: 'synth', era: 'Classic',  color: '#34ace0', steps: [0, 4, 8, 12], baseMidi: 76 },
  { id: 'supersaw',    name: 'SuperSaw',        type: 'synth', category: 'synth', era: 'Modern',   color: '#ff7700', steps: [0, 2, 5, 9, 12], baseMidi: 72 },
  { id: 'retro_lead',  name: 'Retro 80s Lead',  type: 'synth', category: 'synth', era: 'Vintage',  color: '#ff5e57', steps: [0, 2, 4, 7, 10, 12, 14], baseMidi: 72 },

  // SFX & Transitions
  { id: 'sub_drop',    name: 'Sub Drop',        type: 'drum',  category: 'sfx',   era: 'Modern',   color: '#00a8ff', steps: [0] },
  { id: 'riser',       name: 'Noise Riser',     type: 'drum',  category: 'sfx',   era: 'Modern',   color: '#fbc531', steps: [0] },
  { id: 'crash',       name: 'Crash Cymbal',    type: 'drum',  category: 'sfx',   era: 'Classic',  color: '#f5f6fa', steps: [0] },
  { id: 'rev_swell',   name: 'Reverse Swell',   type: 'drum',  category: 'sfx',   era: 'Modern',   color: '#9c88ff', steps: [0] },
  { id: 'vinyl',       name: 'Vinyl Crackle',   type: 'drum',  category: 'sfx',   era: 'Vintage',  color: '#c23616', steps: [0, 8] },
  { id: 'laser',       name: 'Laser Zap',       type: 'drum',  category: 'sfx',   era: 'Vintage',  color: '#4cd137', steps: [0, 12] },
  { id: 'impact',      name: 'Impact Boom',     type: 'drum',  category: 'sfx',   era: 'Classic',  color: '#e84118', steps: [0] },
  { id: 'whoosh',      name: 'Air Whoosh',      type: 'drum',  category: 'sfx',   era: 'Modern',   color: '#0097e6', steps: [0] },

  // Expanded Acoustic, Orchestral, World & Retro Instruments (Total: 54)
  { id: 'wurlitzer',   name: 'Wurlitzer EP',    type: 'synth', category: 'keys',  era: 'Vintage',  color: '#f8c291', steps: [0, 8], baseMidi: 60 },
  { id: 'clavinet',    name: 'Clavinet',        type: 'synth', category: 'keys',  era: 'Vintage',  color: '#e55039', steps: [0, 3, 6, 8, 11, 14], baseMidi: 57 },
  { id: 'cello',       name: 'Solo Cello',      type: 'synth', category: 'orch',  era: 'Classic',  color: '#6a89cc', steps: [0, 8], baseMidi: 48 },
  { id: 'violin',      name: 'Violin Lead',     type: 'synth', category: 'orch',  era: 'Classic',  color: '#82ccdd', steps: [0, 4, 7, 10, 12], baseMidi: 72 },
  { id: 'french_horn', name: 'French Horn',     type: 'synth', category: 'orch',  era: 'Classic',  color: '#fa983a', steps: [0, 8], baseMidi: 55 },
  { id: 'harp',        name: 'Concert Harp',    type: 'synth', category: 'orch',  era: 'Classic',  color: '#b8e994', steps: [0, 2, 4, 6, 8, 10, 12, 14], baseMidi: 67 },
  { id: 'kalimba',     name: 'Kalimba',         type: 'synth', category: 'world', era: 'Global',   color: '#78e08f', steps: [0, 3, 6, 10, 12], baseMidi: 69 },
  { id: 'bagpipe',     name: 'Reed Drone',      type: 'synth', category: 'world', era: 'Global',   color: '#e58e26', steps: [0, 8], baseMidi: 55 },
  { id: 'steel_drum',  name: 'Steel Drum',      type: 'synth', category: 'world', era: 'Global',   color: '#079992', steps: [0, 3, 6, 9, 12], baseMidi: 67 },
  { id: 'tabla',       name: 'Tabla Hit',       type: 'drum',  category: 'world', era: 'Global',   color: '#eb2f06', steps: [0, 3, 6, 8, 11, 14] },
  { id: 'sub_sine',    name: 'Sub Sine Bass',   type: 'synth', category: 'bass',  era: 'Modern',   color: '#38ada9', steps: [0, 8], baseMidi: 36 },
  { id: 'fm_pluck',    name: 'DX FM Pluck',     type: 'synth', category: 'synth', era: 'Vintage',  color: '#f6b93b', steps: [0, 2, 5, 8, 11, 14], baseMidi: 67 },

  // 36 Studio Sound Expansion Presets (Total: 90)
  // Drums & Acoustic Percussion (+8)
  { id: 'kick_club',     name: 'Club House Kick',  type: 'drum',  category: 'drums', era: 'Modern',   color: '#ff4757', steps: [0, 4, 8, 12] },
  { id: 'snare_piccolo', name: 'Piccolo Snare',    type: 'drum',  category: 'drums', era: 'Vintage',  color: '#ff7f50', steps: [4, 12] },
  { id: 'snare_brush',   name: 'Jazz Brush Snare', type: 'drum',  category: 'drums', era: 'Classic',  color: '#f1c40f', steps: [2, 4, 10, 12] },
  { id: 'bongo',         name: 'Hand Bongo',       type: 'drum',  category: 'drums', era: 'Global',   color: '#e67e22', steps: [1, 3, 6, 9, 11, 14] },
  { id: 'djembe',        name: 'African Djembe',   type: 'drum',  category: 'drums', era: 'Global',   color: '#d35400', steps: [0, 3, 6, 8, 12, 14] },
  { id: 'timbale',       name: 'Latin Timbale',    type: 'drum',  category: 'drums', era: 'Global',   color: '#f39c12', steps: [2, 5, 8, 11, 14] },
  { id: 'tambourine',    name: 'Tambourine',       type: 'drum',  category: 'drums', era: 'Classic',  color: '#2ecc71', steps: [2, 6, 10, 14] },
  { id: 'triangle_perc', name: 'Triangle Ring',    type: 'drum',  category: 'drums', era: 'Classic',  color: '#7bed9f', steps: [0, 6, 12] },

  // Bass & Sub (+5)
  { id: 'fretless_bass',    name: 'Fretless Bass',    type: 'synth', category: 'bass', era: 'Vintage', color: '#1abc9c', steps: [0, 5, 8, 13], baseMidi: 40 },
  { id: 'moog_bass',        name: 'Analog Mono Bass', type: 'synth', category: 'bass', era: 'Vintage', color: '#16a085', steps: [0, 3, 6, 8, 11, 14], baseMidi: 36 },
  { id: 'synth_bass_pluck', name: 'FM Bass Pluck',    type: 'synth', category: 'bass', era: 'Modern',  color: '#0984e3', steps: [0, 2, 6, 8, 10, 14], baseMidi: 36 },
  { id: 'sub_growl',        name: 'Growl Sub Bass',   type: 'synth', category: 'bass', era: 'Modern',  color: '#6c5ce7', steps: [0, 8], baseMidi: 34 },
  { id: 'pick_bass',        name: 'Picked Rock Bass', type: 'synth', category: 'bass', era: 'Vintage', color: '#00b894', steps: [0, 2, 4, 6, 8, 10, 12, 14], baseMidi: 40 },

  // Keys & Mallets (+6)
  { id: 'celesta',      name: 'Celesta',          type: 'synth', category: 'keys', era: 'Classic', color: '#74b9ff', steps: [0, 4, 8, 12], baseMidi: 72 },
  { id: 'vibraphone',   name: 'Vibraphone',       type: 'synth', category: 'keys', era: 'Classic', color: '#81ecec', steps: [0, 6, 10, 14], baseMidi: 64 },
  { id: 'glockenspiel', name: 'Glockenspiel',     type: 'synth', category: 'keys', era: 'Classic', color: '#a29bfe', steps: [0, 3, 8, 11], baseMidi: 79 },
  { id: 'pipe_organ',   name: 'Cathedral Organ',  type: 'synth', category: 'keys', era: 'Classic', color: '#fab1a0', steps: [0, 8], baseMidi: 55 },
  { id: 'accordion',    name: 'Musette Accordion',type: 'synth', category: 'keys', era: 'Global',  color: '#ff7675', steps: [0, 4, 8, 12], baseMidi: 62 },
  { id: 'honky_tonk',   name: 'Honky-Tonk Piano', type: 'synth', category: 'keys', era: 'Vintage', color: '#fdcb6e', steps: [0, 3, 6, 8, 11, 14], baseMidi: 60 },

  // Orchestral & Winds (+6)
  { id: 'viola',      name: 'Solo Viola',     type: 'synth', category: 'orch', era: 'Classic', color: '#55efc4', steps: [0, 8], baseMidi: 57 },
  { id: 'contrabass', name: 'Contrabass',     type: 'synth', category: 'orch', era: 'Classic', color: '#636e72', steps: [0, 8], baseMidi: 38 },
  { id: 'clarinet',   name: 'Wood Clarinet',  type: 'synth', category: 'orch', era: 'Classic', color: '#dfe6e9', steps: [0, 4, 7, 10, 12], baseMidi: 67 },
  { id: 'oboe',       name: 'Solo Oboe',      type: 'synth', category: 'orch', era: 'Classic', color: '#ffeaa7', steps: [0, 6, 12], baseMidi: 69 },
  { id: 'saxophone',  name: 'Tenor Sax',      type: 'synth', category: 'orch', era: 'Vintage', color: '#e17055', steps: [0, 3, 6, 10, 14], baseMidi: 58 },
  { id: 'trombone',   name: 'Low Trombone',   type: 'synth', category: 'orch', era: 'Classic', color: '#d63031', steps: [0, 8], baseMidi: 48 },

  // World & Folk (+5)
  { id: 'oud',       name: 'Middle-East Oud', type: 'synth', category: 'world', era: 'Global', color: '#e84393', steps: [0, 3, 5, 8, 10, 14], baseMidi: 57 },
  { id: 'banjo',     name: 'Country Banjo',   type: 'synth', category: 'world', era: 'Global', color: '#fdcb6e', steps: [0, 2, 4, 6, 8, 10, 12, 14], baseMidi: 62 },
  { id: 'mandolin',  name: 'Trem Mandolin',   type: 'synth', category: 'world', era: 'Global', color: '#00cec9', steps: [0, 3, 6, 9, 12], baseMidi: 67 },
  { id: 'pan_flute', name: 'Andean Pan Flute',type: 'synth', category: 'world', era: 'Global', color: '#81ecec', steps: [0, 5, 9, 13], baseMidi: 72 },
  { id: 'dulcimer',  name: 'Hammer Dulcimer', type: 'synth', category: 'world', era: 'Global', color: '#ffeaa7', steps: [0, 2, 5, 8, 11, 14], baseMidi: 69 },

  // Synths & Leads (+6)
  { id: 'pluck_arp',     name: 'Modern Arp Pluck', type: 'synth', category: 'synth', era: 'Modern',  color: '#00d2d3', steps: [0, 2, 4, 6, 8, 10, 12, 14], baseMidi: 67 },
  { id: 'glass_pad',     name: 'Crystal Glass Pad',type: 'synth', category: 'synth', era: 'Modern',  color: '#74b9ff', steps: [0, 8], baseMidi: 67 },
  { id: 'vocal_formant', name: 'Formant Vocal Pad',type: 'synth', category: 'synth', era: 'Modern',  color: '#fd79a8', steps: [0, 8], baseMidi: 60 },
  { id: 'analog_brass',  name: 'Poly Analog Brass',type: 'synth', category: 'synth', era: 'Vintage', color: '#e17055', steps: [0, 6, 12], baseMidi: 55 },
  { id: 'chiptune_arp',  name: '8-Bit Pulse Lead', type: 'synth', category: 'synth', era: 'Vintage', color: '#55efc4', steps: [0, 2, 3, 6, 8, 10, 12, 14], baseMidi: 72 },
  { id: 'sync_lead',     name: 'Hard Sync Lead',   type: 'synth', category: 'synth', era: 'Vintage', color: '#ff9f43', steps: [0, 3, 6, 10, 12], baseMidi: 67 },

  // 20 Signature Pro Studio Voices (Total: 110)
  { id: 'kick_909',           name: '909 House Kick',   type: 'drum',  category: 'drums', era: 'Vintage', color: '#ff3838', steps: [0, 4, 8, 12] },
  { id: 'snare_808',          name: '808 Snare',        type: 'drum',  category: 'drums', era: 'Vintage', color: '#ff6b6b', steps: [4, 12] },
  { id: 'clap_909',           name: '909 Crisp Clap',   type: 'drum',  category: 'drums', era: 'Vintage', color: '#ffb142', steps: [4, 12] },
  { id: 'ride_cymbal',        name: 'Ride Cymbal',      type: 'drum',  category: 'drums', era: 'Classic', color: '#d1ccc0', steps: [0, 2, 4, 6, 8, 10, 12, 14] },
  { id: 'guiro',              name: 'Latin Guiro',      type: 'drum',  category: 'drums', era: 'Global',  color: '#33d9b2', steps: [1, 5, 9, 13] },
  { id: 'woodblock',          name: 'Woodblock',        type: 'drum',  category: 'drums', era: 'Classic', color: '#ccae62', steps: [2, 6, 10, 14] },
  { id: 'bass_808_glide',     name: 'Punchy 808 Glide', type: 'synth', category: 'bass',  era: 'Modern',  color: '#18dcff', steps: [0, 6, 8], baseMidi: 36 },
  { id: 'acid_squelch',       name: 'Reso Acid Lead',   type: 'synth', category: 'bass',  era: 'Vintage', color: '#32ff7e', steps: [0, 2, 6, 8, 12, 14], baseMidi: 36 },
  { id: 'organ_bass',         name: 'M1 Organ Bass',    type: 'synth', category: 'bass',  era: 'Vintage', color: '#ffaf40', steps: [0, 3, 6, 8, 11, 14], baseMidi: 36 },
  { id: 'tuba_bass',          name: 'Orchestral Tuba',  type: 'synth', category: 'orch',  era: 'Classic', color: '#cd84f1', steps: [0, 8], baseMidi: 36 },
  { id: 'rhodes_mk2',         name: 'Rhodes Mk II',     type: 'synth', category: 'keys',  era: 'Vintage', color: '#7efff5', steps: [0, 8], baseMidi: 60 },
  { id: 'harpsichord_bright', name: 'Concert Harpsi',   type: 'synth', category: 'keys',  era: 'Classic', color: '#ffda79', steps: [0, 2, 4, 6, 8, 10, 12, 14], baseMidi: 64 },
  { id: 'english_horn',       name: 'English Horn',     type: 'synth', category: 'orch',  era: 'Classic', color: '#ffb8b8', steps: [0, 6, 12], baseMidi: 60 },
  { id: 'pizzicato',          name: 'Pizzicato String', type: 'synth', category: 'orch',  era: 'Classic', color: '#78e08f', steps: [0, 3, 6, 9, 12], baseMidi: 64 },
  { id: 'bassoon',            name: 'Wood Bassoon',     type: 'synth', category: 'orch',  era: 'Classic', color: '#b33939', steps: [0, 8], baseMidi: 43 },
  { id: 'koto',               name: 'Japanese Koto',    type: 'synth', category: 'world', era: 'Global',  color: '#f8a5c2', steps: [0, 3, 5, 8, 10, 14], baseMidi: 64 },
  { id: 'shakuhachi',         name: 'Shakuhachi Flute', type: 'synth', category: 'world', era: 'Global',  color: '#82ccdd', steps: [0, 6, 12], baseMidi: 67 },
  { id: 'mbira_bass',         name: 'Bass Mbira',       type: 'synth', category: 'world', era: 'Global',  color: '#3ae374', steps: [0, 4, 8, 12], baseMidi: 48 },
  { id: 'arp_bell',           name: 'Crystal Arp Bell', type: 'synth', category: 'synth', era: 'Modern',  color: '#7158e2', steps: [0, 2, 4, 6, 8, 10, 12, 14], baseMidi: 72 },
  { id: 'warm_chord_pad',     name: 'Warm Juno Pad',    type: 'synth', category: 'synth', era: 'Vintage', color: '#17c0eb', steps: [0, 8], baseMidi: 60 },
];

export const DEFAULT_EQ_BANDS = [
  { label: 'HP',  type: 'highpass',  freq: 32,    gain: 0, q: 0.7 },
  { label: 'LS',  type: 'lowshelf',  freq: 95,    gain: 0, q: 0.7 },
  { label: 'PK',  type: 'peaking',   freq: 320,   gain: 0, q: 1.1 },
  { label: 'PK',  type: 'peaking',   freq: 1000,  gain: 0, q: 1.0 },
  { label: 'PK',  type: 'peaking',   freq: 3200,  gain: 0, q: 1.0 },
  { label: 'HS',  type: 'highshelf', freq: 8500,  gain: 0, q: 0.7 },
  { label: 'LP',  type: 'lowpass',   freq: 18500, gain: 0, q: 0.7 },
];

function createChannel(cfg, stepsCount = 16) {
  const steps = Array(stepsCount).fill(false);
  (cfg.steps || []).forEach((s) => { if (s >= 0 && s < stepsCount) steps[s] = true; });
  return {
    id: cfg.id || `ch_${Math.random().toString(36).slice(2, 8)}`,
    name: cfg.name,
    color: cfg.color || '#ff7700',
    type: cfg.type || 'drum',
    instrument: cfg.instrument || cfg.id || 'kick',
    steps,
    velocity: Array(stepsCount).fill(cfg.type === 'drum' ? 0.85 : 0.80),
    volume: cfg.volume ?? 0.85,
    pan: cfg.pan ?? 0,
    reverbSend: cfg.reverbSend ?? (cfg.instrument === 'rhodes' ? 0.25 : (cfg.instrument === 'supersaw' ? 0.18 : 0)),
    delaySend: cfg.delaySend ?? (cfg.instrument === 'supersaw' ? 0.14 : (cfg.instrument === 'rhodes' ? 0.08 : 0)),
    eq: { low: 0, mid: 0, high: 0 },
    filterFreq: 18000,
    filterQ: 0.7,
    hpFreq: 20,
    pitchShift: 0,
    drive: 0,
    decayScale: 1.0,
    attackScale: 1.0,
    muted: false,
    solo: false,
    notes: Array.isArray(cfg.notes) ? JSON.parse(JSON.stringify(cfg.notes)) : [],
    audioBuffer: cfg.audioBuffer || null,
  };
}

export function buildDefaultChannels(stepsCount = 16) {
  return [
    createChannel({ id: 'kick',       name: 'Kick',     type: 'drum',  instrument: 'kick',       color: '#ff5252', steps: [0, 4, 8, 12],        volume: 0.92 }, stepsCount),
    createChannel({ id: 'clap',       name: 'Clap',     type: 'drum',  instrument: 'clap',       color: '#ffa502', steps: [4, 12],              volume: 0.78, reverbSend: 0.12 }, stepsCount),
    createChannel({ id: 'hihat',      name: 'Hi-Hat C', type: 'drum',  instrument: 'hihat',      color: '#2ed573', steps: [0,2,4,6,8,10,12,14], volume: 0.70, pan: 0.16 }, stepsCount),
    createChannel({ id: 'hihat_open', name: 'Hi-Hat O', type: 'drum',  instrument: 'hihat_open', color: '#1e90ff', steps: [6, 14],              volume: 0.62, pan: -0.18, reverbSend: 0.1 }, stepsCount),
    createChannel({ id: 'snare',      name: 'Snare',    type: 'drum',  instrument: 'snare',      color: '#ff6b81', steps: [4, 12],              volume: 0.82, reverbSend: 0.10 }, stepsCount),
    createChannel({ id: 'tom',        name: 'Tom',      type: 'drum',  instrument: 'tom',        color: '#a855f7', steps: [10, 15],             volume: 0.70, pan: -0.14 }, stepsCount),
    createChannel({
      id: 'bass', name: 'Bass', type: 'synth', instrument: '808', color: '#00d2d3',
      steps: [0, 6, 8], volume: 0.90,
      notes: [
        { step: 0, midi: 36, length: 4, velocity: 0.90, slide: false },
        { step: 6, midi: 39, length: 2, velocity: 0.82, slide: true },
        { step: 8, midi: 43, length: 4, velocity: 0.88, slide: false },
      ],
    }, stepsCount),
    createChannel({
      id: 'keys', name: 'Keys', type: 'synth', instrument: 'rhodes', color: '#a29bfe',
      steps: [0, 8], volume: 0.74, pan: -0.12, reverbSend: 0.24, delaySend: 0.08,
      notes: [
        { step: 0, midi: 60, length: 6, velocity: 0.72 },
        { step: 0, midi: 63, length: 6, velocity: 0.70 },
        { step: 0, midi: 67, length: 6, velocity: 0.70 },
        { step: 8, midi: 58, length: 6, velocity: 0.72 },
        { step: 8, midi: 62, length: 6, velocity: 0.70 },
        { step: 8, midi: 65, length: 6, velocity: 0.70 },
      ],
    }, stepsCount),
    createChannel({
      id: 'lead', name: 'Lead', type: 'synth', instrument: 'supersaw', color: '#ff7700',
      steps: [0, 3, 6, 10, 12], volume: 0.72, pan: 0.14, reverbSend: 0.20, delaySend: 0.15,
      notes: [
        { step: 0,  midi: 72, length: 2, velocity: 0.82 },
        { step: 3,  midi: 75, length: 2, velocity: 0.76 },
        { step: 6,  midi: 79, length: 2, velocity: 0.84 },
        { step: 10, midi: 74, length: 2, velocity: 0.78 },
        { step: 12, midi: 72, length: 3, velocity: 0.85 },
      ],
    }, stepsCount),
  ];
}

export class StudioStore {
  constructor() {
    this._listeners = new Map();
    this._undoStack = [];
    this._redoStack = [];
    this.reset(false);
  }

  reset(notify = true) {
    this.projectTitle = 'Untitled Project';
    this.bpm = 140;
    this.swing = 0.04;
    this.steps = 16;
    this.masterVolume = 0.88;
    this.playbackMode = 'pattern'; // 'pattern' | 'song'
    this.metronome = false;
    this.activePattern = 'Pattern A';
    this.activeTab = 'piano-roll';
    this.selectedChannelIdx = 7; // Keys by default
    this.channels = buildDefaultChannels(this.steps);
    this.patterns = {};
    this.patterns[this.activePattern] = this.snapshotPattern();
    this.playlist = {
      bars: 48,
      tracks: this.channels.map((ch) => ({ name: ch.name, color: ch.color, blocks: [] })),
      sectionMarkers: [],
    };
    this.eqBands = JSON.parse(JSON.stringify(DEFAULT_EQ_BANDS));
    this.warmth = { amount: 0.22, mode: 'warm' };
    this.fx = {
      masterPreset: 'balanced',
      reverbOn: true,
      reverbPreset: 'chamber',
      reverbDecay: 1.9,
      reverbDamp: 5200,
      reverbMix: 0.62,
      delayOn: true,
      delayPreset: 'pingpong',
      delayMultL: 0.75,
      delayMultR: 1.0,
      delayFeedback: 0.34,
      delayTone: 2800,
      delayMix: 0.55,
      compOn: true,
      compPreset: 'glue',
      compThreshold: -10,
      compRatio: 3.5,
      compAttack: 0.006,
      compRelease: 0.14,
      warmthOn: true,
      warmthPreset: 'tape',
      chorusOn: true,
      chorusPreset: 'subtle',
      chorusRate: 0.9,
      chorusDepth: 0.0022,
      chorusMix: 0.24,
      filterOn: true,
      filterPreset: 'open',
      filterType: 'lowpass',
      filterFreq: 20000,
      filterQ: 0.7,
      bitOn: false,
      bitPreset: 'off',
      bitDepth: 16,
      bitMix: 0.0,
      flangerOn: false,
      flangerPreset: 'off',
      flangerRate: 0.45,
      flangerDepth: 0.0022,
      flangerFeedback: 0.45,
      flangerMix: 0.0,
      phaserOn: false,
      phaserPreset: 'off',
      phaserRate: 0.65,
      phaserDepth: 950,
      phaserMix: 0.0,
      tremOn: false,
      tremPreset: 'off',
      tremRate: 4.0,
      tremDepth: 0.0,
      widthOn: true,
      widthPreset: 'natural',
      widthAmount: 1.0,
      subOn: false,
      subPreset: 'off',
      subFreq: 68,
      subGain: 0.0,
      airOn: false,
      airPreset: 'off',
      airFreq: 9500,
      airGain: 0.0,
      limiterOn: true,
      limiterPreset: 'stream',
      limiterCeiling: -1.0,
      limiterRelease: 0.06,
      // 14 Additional Pro Studio Plugins (Total: 28)
      autopanOn: false, autopanPreset: 'off', autopanRate: 1.5, autopanDepth: 0.0,
      ringOn: false, ringPreset: 'off', ringFreq: 180, ringMix: 0.0,
      wahOn: false, wahPreset: 'off', wahRate: 1.8, wahFreq: 950, wahDepth: 0.0, wahMix: 0.0,
      doublerOn: false, doublerPreset: 'off', doublerTime: 0.022, doublerMix: 0.0,
      wowOn: false, wowPreset: 'off', wowRate: 1.1, wowDepth: 0.0, wowMix: 0.0,
      vinylOn: false, vinylPreset: 'off', vinylLevel: 0.0, vinylTone: 3800,
      deessOn: false, deessPreset: 'off', deessFreq: 6800, deessCut: 0.0,
      mideqOn: false, mideqPreset: 'off', mideqFreq: 1400, mideqGain: 0.0,
      rumbleOn: false, rumblePreset: 'off', rumbleFreq: 28,
      tiltOn: false, tiltPreset: 'flat', tiltAmount: 0.0,
      bassmonoOn: false, bassmonoPreset: 'off', bassmonoFreq: 110,
      transOn: false, transPreset: 'off', transSnap: 0.0, transBody: 0.0,
      clip2On: false, clip2Preset: 'off', clip2Drive: 0.0, clip2Mix: 0.0,
      trimOn: true, trimPreset: 'unity', trimDb: 0.0, phaseFlip: false,
      // 8 Additional Pro Plugins (Total: 36)
      haasOn: false, haasPreset: 'off', haasMs: 0.009,
      exciterOn: false, exciterPreset: 'off', exciterDrive: 0.0, exciterMix: 0.0,
      hpsweepOn: false, hpsweepPreset: 'off', hpsweepFreq: 20, hpsweepQ: 0.7,
      notchOn: false, notchPreset: 'off', notchFreq: 60, notchQ: 10.0,
      tubeOn: false, tubePreset: 'off', tubeDrive: 0.0, tubeMix: 0.0,
      combOn: false, combPreset: 'off', combMs: 0.008, combFeedback: 0.0, combMix: 0.0,
      glue2On: false, glue2Preset: 'off', glue2Punch: 0.0, glue2Scoop: 0.0,
      contourOn: false, contourPreset: 'off', contourAmt: 0.0,
      // 16 Additional Pro Plugins (Total: 52)
      erOn: false, erPreset: 'off', erMs: 0.014, erMix: 0.0,
      pptapOn: false, pptapPreset: 'off', pptapMs: 0.18, pptapFeedback: 0.0, pptapMix: 0.0,
      shimOn: false, shimPreset: 'off', shimFreq: 5200, shimGain: 0.0, shimMs: 0.019, shimMix: 0.0,
      pverbOn: false, pverbPreset: 'off', pverbMs: 0.029, pverbFeedback: 0.0, pverbTone: 4800, pverbMix: 0.0,
      optoOn: false, optoPreset: 'off', optoThreshold: 0, optoRatio: 1.0,
      bglueOn: false, bgluePreset: 'off', bglueThreshold: 0, bglueRatio: 1.0, bglueAttack: 0.01,
      maxOn: false, maxPreset: 'off', maxDb: 0.0,
      gateOn: false, gatePreset: 'off', gateRate: 4.0, gateDepth: 0.0,
      rotOn: false, rotPreset: 'off', rotRate: 1.0, rotDepth: 0.0,
      ensOn: false, ensPreset: 'off', ensRate: 0.7, ensDepth: 0.001, ensMix: 0.0,
      vibOn: false, vibPreset: 'off', vibRate: 4.5, vibDepth: 0.0, vibMix: 0.0,
      sfiltOn: false, sfiltPreset: 'off', sfiltRate: 1.5, sfiltDepth: 0.0, sfiltFreq: 20000,
      cassOn: false, cassPreset: 'off', cassCutoff: 20000, cassBump: 0.0,
      teleOn: false, telePreset: 'off', teleFreq: 1400, teleQ: 0.7, teleMix: 0.0,
      lsubOn: false, lsubPreset: 'off', lsubFreq: 82, lsubGain: 0.0,
      presOn: false, presPreset: 'off', presFreq: 3600, presGain: 0.0,
      eqPreset: 'flat',
    };
    this.recordedClips = [];
    this._undoStack = [];
    this._redoStack = [];
    if (notify) this.emit('reset', this);
  }

  on(event, fn) {
    if (!this._listeners.has(event)) this._listeners.set(event, new Set());
    this._listeners.get(event).add(fn);
    return () => this._listeners.get(event)?.delete(fn);
  }

  emit(event, payload = null) {
    this._listeners.get(event)?.forEach((fn) => {
      try { fn(payload); } catch (err) { console.error(`[Store:${event}]`, err); }
    });
  }

  snapshotPattern() {
    return {
      steps: this.steps,
      patternName: this.activePattern,
      channels: this.channels.map((c) => ({
        name: c.name,
        instrument: c.instrument,
        steps: [...c.steps],
        velocity: [...c.velocity],
        notes: JSON.parse(JSON.stringify(c.notes || [])),
      })),
    };
  }

  applyPatternSnapshot(snap) {
    if (!snap || !Array.isArray(snap.channels)) return;
    if (snap.steps && snap.steps !== this.steps) {
      this.steps = snap.steps;
    }
    this.channels.forEach((ch, idx) => {
      const src = snap.channels[idx] || snap.channels.find((c) => c.name === ch.name);
      if (src) {
        ch.steps = Array.from({ length: this.steps }, (_, i) => !!src.steps?.[i]);
        ch.velocity = Array.from({ length: this.steps }, (_, i) => src.velocity?.[i] ?? 0.8);
        ch.notes = JSON.parse(JSON.stringify(src.notes || []));
        if (src.instrument) ch.instrument = src.instrument;
      } else {
        ch.steps = Array(this.steps).fill(false);
        ch.velocity = Array(this.steps).fill(0.8);
        ch.notes = [];
      }
    });
  }

  getPatternData(patternName) {
    if (!patternName || patternName === this.activePattern) {
      return this.snapshotPattern();
    }
    return this.patterns[patternName] || null;
  }

  getPatternNames() {
    const base = ['Pattern A', 'Pattern B', 'Pattern C', 'Pattern D'];
    const all = new Set([...base, ...Object.keys(this.patterns || {}), this.activePattern]);
    return Array.from(all);
  }

  switchPattern(targetName) {
    if (!targetName || targetName === this.activePattern) return;
    this.patterns[this.activePattern] = this.snapshotPattern();
    if (this.patterns[targetName]) {
      this.applyPatternSnapshot(this.patterns[targetName]);
    } else {
      this.channels.forEach((ch) => {
        ch.steps = Array(this.steps).fill(false);
        ch.velocity = Array(this.steps).fill(0.82);
        ch.notes = [];
      });
      this.patterns[targetName] = this.snapshotPattern();
    }
    this.activePattern = targetName;
    this.emit('pattern-changed', targetName);
    this.emit('rack-changed');
  }

  clonePattern(sourceName = this.activePattern) {
    this.patterns[this.activePattern] = this.snapshotPattern();
    const src = this.getPatternData(sourceName);
    if (!src) return null;
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    let nextName = 'Pattern B';
    for (const l of letters) {
      const candidate = `Pattern ${l}`;
      if (candidate !== this.activePattern && !this.patterns[candidate]) {
        nextName = candidate;
        break;
      }
    }
    this.patterns[nextName] = JSON.parse(JSON.stringify(src));
    this.patterns[nextName].patternName = nextName;
    this.switchPattern(nextName);
    return nextName;
  }

  extendPattern(newSteps, repeat = true) {
    newSteps = Math.max(16, Math.min(64, parseInt(newSteps, 10) || 16));
    const oldSteps = this.steps;
    if (newSteps === oldSteps) return;
    this.pushUndo(`Pattern Length ${newSteps}`);
    this.channels.forEach((ch) => {
      const nextSteps = Array(newSteps).fill(false);
      const nextVel = Array(newSteps).fill(0.8);
      for (let i = 0; i < newSteps; i++) {
        if (i < oldSteps) {
          nextSteps[i] = !!ch.steps[i];
          nextVel[i] = ch.velocity[i] ?? 0.8;
        } else if (repeat) {
          const srcIdx = i % oldSteps;
          nextSteps[i] = !!ch.steps[srcIdx];
          nextVel[i] = ch.velocity[srcIdx] ?? 0.8;
        }
      }
      ch.steps = nextSteps;
      ch.velocity = nextVel;
      if (repeat && newSteps > oldSteps && ch.notes?.length) {
        const added = [];
        for (let offset = oldSteps; offset < newSteps; offset += oldSteps) {
          ch.notes.forEach((n) => {
            if (n.step + offset < newSteps) added.push({ ...n, step: n.step + offset });
          });
        }
        ch.notes = ch.notes.filter((n) => n.step < newSteps).concat(added);
      } else {
        ch.notes = (ch.notes || []).filter((n) => n.step < newSteps);
      }
    });
    this.steps = newSteps;
    this.emit('rack-changed');
  }

  addChannel(preset) {
    this.pushUndo(`Add ${preset.name}`);
    const ch = createChannel({
      ...preset,
      steps: preset.steps || [],
      notes: preset.notes || (preset.type === 'synth' && preset.steps?.length
        ? preset.steps.map((s) => ({ step: s, midi: preset.baseMidi || 60, length: preset.instrument === 'pad' ? 4 : 2, velocity: 0.82 }))
        : []),
    }, this.steps);
    this.channels.push(ch);
    this.playlist.tracks.push({ name: ch.name, color: ch.color, blocks: [] });
    this.selectedChannelIdx = this.channels.length - 1;
    this.emit('channels-changed');
    return this.selectedChannelIdx;
  }

  removeChannel(idx) {
    if (this.channels.length <= 1 || idx < 0 || idx >= this.channels.length) return;
    this.pushUndo(`Delete ${this.channels[idx].name}`);
    this.channels.splice(idx, 1);
    this.playlist.tracks.splice(idx, 1);
    if (this.selectedChannelIdx >= this.channels.length) {
      this.selectedChannelIdx = this.channels.length - 1;
    }
    this.emit('channels-changed');
  }

  replaceRack(label, channelSpecs, { bpm, swing, steps = 16, masterVolume = 0.88 } = {}) {
    if (!Array.isArray(channelSpecs) || !channelSpecs.length) return;
    this.pushUndo(label || 'Load Era Rack');
    const keptAudio = this.channels.filter((c) => c.type === 'audio' && c.audioBuffer);
    const targetSteps = Math.max(16, Math.min(64, Number(steps) || this.steps || 16));
    this.steps = targetSteps;
    if (bpm != null) this.bpm = Math.max(40, Math.min(260, Number(bpm)));
    if (typeof swing === 'number') this.swing = Math.max(0, Math.min(0.6, swing));
    if (masterVolume != null) this.masterVolume = Math.max(0.2, Math.min(1.1, masterVolume));

    const nextChannels = channelSpecs.map((spec) => createChannel({
      ...spec,
      steps: Array.isArray(spec.steps) ? spec.steps.map((v, i) => (v ? i : -1)).filter((i) => i >= 0) : [],
      notes: Array.isArray(spec.notes) ? spec.notes : [],
    }, targetSteps));

    nextChannels.forEach((ch, idx) => {
      const spec = channelSpecs[idx];
      if (Array.isArray(spec.steps) && spec.steps.length === targetSteps) {
        ch.steps = spec.steps.map(Boolean);
      }
      if (Array.isArray(spec.velocity) && spec.velocity.length === targetSteps) {
        ch.velocity = spec.velocity.map((v) => Number(v) || 0.8);
      }
    });

    keptAudio.forEach((ac) => {
      nextChannels.push(ac);
    });

    this.channels = nextChannels;
    this.playlist.tracks = this.channels.map((ch) => ({ name: ch.name, color: ch.color, blocks: [] }));
    this.selectedChannelIdx = Math.max(
      0,
      Math.min(this.channels.length - 1, this.channels.findIndex((c) => c.type !== 'drum'))
    );
    if (this.selectedChannelIdx < 0) this.selectedChannelIdx = 0;
    this.patterns[this.activePattern] = this.snapshotPattern();
    this.emit('channels-changed');
    this.emit('rack-changed');
    this.emit('playlist-changed');
    this.emit('mixer-changed');
  }

  syncChannelStepsFromNotes(channelIdx) {
    const ch = this.channels[channelIdx];
    if (!ch || ch.type === 'drum') return;
    ch.steps.fill(false);
    (ch.notes || []).forEach((n) => {
      if (n.step >= 0 && n.step < this.steps) ch.steps[n.step] = true;
    });
  }

  _captureFullHistory(label) {
    this.patterns[this.activePattern] = this.snapshotPattern();
    return {
      label,
      projectTitle: this.projectTitle,
      bpm: this.bpm,
      swing: this.swing,
      steps: this.steps,
      activePattern: this.activePattern,
      selectedChannelIdx: this.selectedChannelIdx,
      patterns: JSON.parse(JSON.stringify(this.patterns)),
      channelsMeta: this.channels.map((c) => ({
        id: c.id, name: c.name, color: c.color, type: c.type, instrument: c.instrument,
        volume: c.volume, pan: c.pan, reverbSend: c.reverbSend, delaySend: c.delaySend,
        eq: { ...c.eq }, filterFreq: c.filterFreq, pitchShift: c.pitchShift || 0, drive: c.drive || 0, decayScale: c.decayScale ?? 1.0, muted: c.muted, solo: c.solo,
      })),
      playlist: JSON.parse(JSON.stringify(this.playlist)),
    };
  }

  _restoreFullHistory(snap) {
    if (!snap) return;
    this.projectTitle = snap.projectTitle || this.projectTitle;
    this.bpm = snap.bpm || 140;
    this.swing = snap.swing ?? 0.04;
    this.steps = snap.steps || 16;
    this.activePattern = snap.activePattern || 'Pattern A';
    this.patterns = JSON.parse(JSON.stringify(snap.patterns || {}));
    if (Array.isArray(snap.channelsMeta)) {
      while (this.channels.length < snap.channelsMeta.length) {
        this.channels.push(createChannel(snap.channelsMeta[this.channels.length], this.steps));
      }
      if (this.channels.length > snap.channelsMeta.length) {
        this.channels.length = snap.channelsMeta.length;
      }
      snap.channelsMeta.forEach((m, i) => Object.assign(this.channels[i], m));
    }
    this.selectedChannelIdx = Math.max(
      0,
      Math.min(this.channels.length - 1, Number(snap.selectedChannelIdx ?? this.selectedChannelIdx) || 0)
    );
    if (this.patterns[this.activePattern]) {
      this.applyPatternSnapshot(this.patterns[this.activePattern]);
    }
    if (snap.playlist) {
      this.playlist = JSON.parse(JSON.stringify(snap.playlist));
    }
    this.emit('channels-changed');
    this.emit('pattern-changed', this.activePattern);
    this.emit('playlist-changed');
    this.emit('mixer-changed');
  }

  pushUndo(label = 'Edit') {
    this._undoStack.push(this._captureFullHistory(label));
    if (this._undoStack.length > 40) this._undoStack.shift();
    this._redoStack = [];
    this.emit('history-changed');
  }

  undo() {
    if (!this._undoStack.length) return null;
    const prev = this._undoStack.pop();
    this._redoStack.push(this._captureFullHistory(prev.label));
    this._restoreFullHistory(prev);
    this.emit('history-changed');
    return prev.label;
  }

  redo() {
    if (!this._redoStack.length) return null;
    const next = this._redoStack.pop();
    this._undoStack.push(this._captureFullHistory(next.label));
    this._restoreFullHistory(next);
    this.emit('history-changed');
    return next.label;
  }

  toJSON() {
    this.patterns[this.activePattern] = this.snapshotPattern();
    return {
      version: '3.0.0',
      title: this.projectTitle,
      bpm: this.bpm,
      swing: this.swing,
      steps: this.steps,
      masterVolume: this.masterVolume,
      playbackMode: this.playbackMode,
      activePattern: this.activePattern,
      patterns: JSON.parse(JSON.stringify(this.patterns)),
      channels: this.channels.map((c) => ({
        id: c.id, name: c.name, color: c.color, type: c.type, instrument: c.instrument,
        steps: [...c.steps], velocity: [...c.velocity], volume: c.volume, pan: c.pan,
        reverbSend: c.reverbSend, delaySend: c.delaySend, eq: { ...c.eq },
        filterFreq: c.filterFreq, muted: c.muted, solo: c.solo, notes: c.notes,
      })),
      playlist: JSON.parse(JSON.stringify(this.playlist)),
      eqBands: JSON.parse(JSON.stringify(this.eqBands)),
      warmth: { ...this.warmth },
      savedAt: new Date().toISOString(),
    };
  }

  fromJSON(data) {
    if (!data || typeof data !== 'object') return;
    this.projectTitle = data.title || 'Untitled Project';
    this.bpm = Math.max(40, Math.min(260, Number(data.bpm) || 140));
    this.swing = Math.max(0, Math.min(0.6, Number(data.swing) || 0));
    this.steps = Math.max(16, Math.min(64, Number(data.steps) || 16));
    this.masterVolume = Number(data.masterVolume ?? 0.88);
    this.playbackMode = data.playbackMode === 'song' ? 'song' : 'pattern';
    this.activePattern = data.activePattern || 'Pattern A';
    if (Array.isArray(data.channels) && data.channels.length) {
      this.channels = data.channels.map((c) => createChannel(c, this.steps));
    }
    this.selectedChannelIdx = Math.max(0, Math.min(this.channels.length - 1, this.selectedChannelIdx));
    this.patterns = data.patterns ? JSON.parse(JSON.stringify(data.patterns)) : {};
    this.patterns[this.activePattern] = this.snapshotPattern();
    if (data.playlist) {
      this.playlist = JSON.parse(JSON.stringify(data.playlist));
    } else {
      this.playlist.tracks = this.channels.map((c) => ({ name: c.name, color: c.color, blocks: [] }));
    }
    if (Array.isArray(data.eqBands) && data.eqBands.length === 7) {
      this.eqBands = JSON.parse(JSON.stringify(data.eqBands));
    }
    if (data.warmth) this.warmth = { ...this.warmth, ...data.warmth };
    this.emit('channels-changed');
    this.emit('pattern-changed', this.activePattern);
    this.emit('playlist-changed');
    this.emit('mixer-changed');
  }
}
