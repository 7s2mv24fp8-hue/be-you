/**
 * BeYou Studio — Studio FX Presets Library
 * Reverb, Delay, Compressor/Glue, Soft Clipper/Warmth, Chorus, Master Filter,
 * 7-Band Parametric EQ & All-in-One Master Chain Presets.
 */

export const REVERB_PRESETS = {
  chamber:   { name: 'Studio Chamber',   decay: 1.9,  damp: 5200, mix: 0.62, preDelay: 0.014 },
  room:      { name: 'Small Room',       decay: 0.75, damp: 4400, mix: 0.45, preDelay: 0.008 },
  booth:     { name: 'Tight Booth',      decay: 0.38, damp: 3600, mix: 0.32, preDelay: 0.004 },
  plate:     { name: 'Warm Plate',       decay: 2.3,  damp: 6800, mix: 0.72, preDelay: 0.018 },
  hall:      { name: 'Concert Hall',     decay: 3.4,  damp: 4200, mix: 0.78, preDelay: 0.028 },
  cathedral: { name: 'Cathedral Space',  decay: 4.8,  damp: 3200, mix: 0.85, preDelay: 0.042 },
  cavern:    { name: 'Dark Cavern',      decay: 3.8,  damp: 1650, mix: 0.74, preDelay: 0.036 },
  shimmer:   { name: 'Bright Air Space', decay: 3.2,  damp: 11000,mix: 0.76, preDelay: 0.022 },
  spring:    { name: 'Vintage Spring',   decay: 1.4,  damp: 3100, mix: 0.56, preDelay: 0.010 },
  slap:      { name: 'Slapback Tile',    decay: 0.52, damp: 7200, mix: 0.48, preDelay: 0.055 },
  lofi:      { name: 'Lo-Fi Dusty Room', decay: 1.35, damp: 2100, mix: 0.58, preDelay: 0.016 },
  off:       { name: 'Bypass (Dry)',     decay: 0.5,  damp: 5000, mix: 0.0,  preDelay: 0.0 },
};

export const DELAY_PRESETS = {
  pingpong:  { name: '1/8 Ping-Pong',      multL: 0.75, multR: 1.0,  feedback: 0.34, tone: 2800, mix: 0.55 },
  dotted8:   { name: 'Dotted 1/8 Trap',    multL: 0.75, multR: 0.75, feedback: 0.42, tone: 2400, mix: 0.58 },
  slapback:  { name: '1/4 Slapback',       multL: 0.25, multR: 0.28, feedback: 0.14, tone: 3200, mix: 0.42 },
  dub:       { name: 'Wide Dub Echo',      multL: 1.0,  multR: 1.5,  feedback: 0.56, tone: 1600, mix: 0.64 },
  ghost:     { name: '1/16 Tight Ghost',   multL: 0.25, multR: 0.5,  feedback: 0.28, tone: 3800, mix: 0.38 },
  tape:      { name: 'Ambient Tape Echo',  multL: 1.0,  multR: 1.25, feedback: 0.48, tone: 1900, mix: 0.60 },
  lofi_wash: { name: 'Lo-Fi Warm Wash',    multL: 0.5,  multR: 0.75, feedback: 0.50, tone: 1350, mix: 0.52 },
  off:       { name: 'Bypass (Dry)',       multL: 0.5,  multR: 0.5,  feedback: 0.0,  tone: 2800, mix: 0.0 },
};

export const COMP_PRESETS = {
  glue:      { name: 'Transparent Glue',   threshold: -10, ratio: 3.5, attack: 0.006, release: 0.14, knee: 12 },
  punch:     { name: 'Punchy Bus',         threshold: -14, ratio: 4.5, attack: 0.022, release: 0.11, knee: 8 },
  smash:     { name: 'Hard Trap Smash',    threshold: -18, ratio: 8.0, attack: 0.003, release: 0.09, knee: 4 },
  opto:      { name: 'Vintage Opto',       threshold: -16, ratio: 2.8, attack: 0.018, release: 0.28, knee: 18 },
  classical: { name: 'Gentle Classical',   threshold: -6,  ratio: 1.8, attack: 0.035, release: 0.26, knee: 20 },
  tight:     { name: 'Tight Radio',        threshold: -15, ratio: 5.5, attack: 0.004, release: 0.12, knee: 6 },
};

export const WARMTH_PRESETS = {
  clean:     { name: 'Clean Bypass',   mode: 'soft',   amount: 0.0 },
  tape:      { name: 'Analog Tape',    mode: 'warm',   amount: 0.22 },
  tube:      { name: 'Warm Tube',      mode: 'warm',   amount: 0.42 },
  clip:      { name: 'Soft Clipper',   mode: 'crunch', amount: 0.36 },
  grit808:   { name: '808 Grit Drive', mode: 'crunch', amount: 0.62 },
  cassette:  { name: 'Lo-Fi Cassette', mode: 'soft',   amount: 0.52 },
};

export const CHORUS_PRESETS = {
  off:       { name: 'Off',              rate: 1.1, depth: 0.0,    mix: 0.0 },
  subtle:    { name: 'Subtle Wide',      rate: 0.9, depth: 0.0022, mix: 0.24 },
  dimension: { name: 'Vintage Dim',      rate: 0.6, depth: 0.0035, mix: 0.36 },
  lush:      { name: 'Lush Ensemble',    rate: 1.4, depth: 0.0048, mix: 0.45 },
  rotary:    { name: 'Slow Rotary',      rate: 4.8, depth: 0.0030, mix: 0.38 },
};

export const FILTER_PRESETS = {
  open:       { name: 'Open (Bypass)',    type: 'lowpass',  freq: 20000, q: 0.7 },
  underwater: { name: 'Underwater Lo-Fi', type: 'lowpass',  freq: 780,   q: 1.6 },
  vinyl:      { name: 'Warm Vinyl Roll',  type: 'lowpass',  freq: 6200,  q: 0.7 },
  club_lp:    { name: 'Club Low-Pass',    type: 'lowpass',  freq: 2400,  q: 2.2 },
  radio:      { name: 'AM Radio Band',    type: 'bandpass', freq: 1450,  q: 1.8 },
  sub_cut:    { name: 'Tight Sub Cut',    type: 'highpass', freq: 72,    q: 0.7 },
};

export const EQ_PRESETS = {
  flat:      { name: 'Flat',              gains: [0, 0, 0, 0, 0, 0, 0] },
  bass808:   { name: 'Bass Boost (808)',  gains: [0, 4.5, -1.5, 0, 1.0, 2.0, 0] },
  warm_vint: { name: 'Warm Vintage',      gains: [0, 2.5, 1.0, -0.5, -1.0, -2.0, -1.5] },
  vocal:     { name: 'Vocal Presence',    gains: [0, -1.0, -1.5, 1.5, 3.0, 2.0, 0] },
  bright:    { name: 'Bright Pop Air',    gains: [0, 1.5, -1.0, 0, 2.0, 4.0, 0] },
  club:      { name: 'Club Scoop',        gains: [0, 4.0, -2.5, -1.5, 1.5, 3.5, 0] },
  lofi:      { name: 'Lo-Fi Dusty',       gains: [0, 2.0, 1.5, 0.5, -2.5, -6.5, -8.0] },
  classical: { name: 'Classical Natural', gains: [0, 1.0, -0.5, 0.5, 1.0, 1.5, 0] },
  trap:      { name: 'Trap Punch',        gains: [0, 3.5, -2.0, 0, 2.0, 2.5, 0] },
};

export const MASTER_CHAIN_PRESETS = {
  balanced:  { name: 'Balanced Studio',       reverb: 'chamber',   delay: 'pingpong',  comp: 'glue',      warmth: 'tape',     chorus: 'subtle',    filter: 'open',  eq: 'flat' },
  trap:      { name: 'Trap / Drill Loud',     reverb: 'plate',     delay: 'dotted8',   comp: 'smash',     warmth: 'clip',     chorus: 'off',       filter: 'open',  eq: 'trap' },
  lofi:      { name: 'Lo-Fi Tape Chill',      reverb: 'lofi',      delay: 'lofi_wash', comp: 'opto',      warmth: 'cassette', chorus: 'dimension', filter: 'vinyl', eq: 'lofi' },
  classical: { name: 'Classical Concert Hall',reverb: 'hall',      delay: 'off',       comp: 'classical', warmth: 'clean',    chorus: 'subtle',    filter: 'open',  eq: 'classical' },
  funk:      { name: '70s Funk Analog',       reverb: 'spring',    delay: 'slapback',  comp: 'punch',     warmth: 'tube',     chorus: 'subtle',    filter: 'open',  eq: 'warm_vint' },
  club:      { name: 'Club / EDM Wide',       reverb: 'shimmer',   delay: 'pingpong',  comp: 'tight',     warmth: 'clip',     chorus: 'lush',      filter: 'open',  eq: 'club' },
  jazz:      { name: 'Jazz Warm Club',        reverb: 'room',      delay: 'off',       comp: 'opto',      warmth: 'tape',     chorus: 'off',       filter: 'open',  eq: 'warm_vint' },
  indian:    { name: 'Indian Acoustic Space', reverb: 'cathedral', delay: 'tape',      comp: 'glue',      warmth: 'tape',     chorus: 'subtle',    filter: 'open',  eq: 'vocal' },
};
