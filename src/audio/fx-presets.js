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

export const BITCRUSH_PRESETS = {
  off:      { name: 'Off (Clean)',     bits: 16, mix: 0.0 },
  sp1200:   { name: 'SP-1200 12-Bit',  bits: 12, mix: 0.35 },
  mpc:      { name: 'MPC Dusty 10-Bit',bits: 10, mix: 0.48 },
  arcade8:  { name: '8-Bit Retro',     bits: 8,  mix: 0.62 },
  heavy:    { name: 'Heavy 5-Bit',     bits: 5,  mix: 0.72 },
};

export const FLANGER_PRESETS = {
  off:      { name: 'Off',             rate: 0.45, depth: 0.0,    feedback: 0.0,  mix: 0.0 },
  jet:      { name: 'Subtle Jet',      rate: 0.35, depth: 0.0018, feedback: 0.42, mix: 0.28 },
  sweep:    { name: 'Classic Sweep',   rate: 0.55, depth: 0.0028, feedback: 0.58, mix: 0.40 },
  metallic: { name: 'Metallic Comb',   rate: 1.4,  depth: 0.0020, feedback: 0.72, mix: 0.44 },
  psych:    { name: 'Deep Psych',      rate: 0.25, depth: 0.0038, feedback: 0.68, mix: 0.52 },
};

export const PHASER_PRESETS = {
  off:      { name: 'Off',             rate: 0.65, depth: 0,    mix: 0.0 },
  warm70s:  { name: 'Warm 70s',        rate: 0.45, depth: 820,  mix: 0.42 },
  funk:     { name: 'Slow Funk',       rate: 0.85, depth: 1100, mix: 0.52 },
  vibrato:  { name: 'Fast Leslie',     rate: 3.6,  depth: 650,  mix: 0.46 },
  space:    { name: 'Space Sweep',     rate: 0.22, depth: 1500, mix: 0.58 },
};

export const TREMOLO_PRESETS = {
  off:      { name: 'Off',             rate: 4.0, depth: 0.0 },
  amp:      { name: 'Vintage Amp',     rate: 3.8, depth: 0.32 },
  chop8:    { name: '1/8 Chopper',     rate: 6.2, depth: 0.72 },
  breath:   { name: 'Slow Breath',     rate: 0.8, depth: 0.38 },
  flutter:  { name: 'R&B Flutter',     rate: 5.0, depth: 0.46 },
  gate:     { name: 'Hard Gate Pulse', rate: 8.5, depth: 0.90 },
};

export const WIDTH_PRESETS = {
  mono:     { name: 'Mono Check (0%)',  width: 0.0 },
  natural:  { name: 'Natural (100%)',   width: 1.0 },
  wide:     { name: 'Wide Mix (135%)',  width: 1.35 },
  super:    { name: 'Super Wide (165%)',width: 1.65 },
  air:      { name: 'Ultra Air (190%)', width: 1.9 },
};

export const SUB_PRESETS = {
  off:      { name: 'Off',              freq: 68,  gain: 0.0 },
  tight:    { name: 'Tight Punch',      freq: 64,  gain: 2.5 },
  boom808:  { name: '808 Boom',         freq: 54,  gain: 4.5 },
  club:     { name: 'Club Sub Weight',  freq: 60,  gain: 6.0 },
  vinyl:    { name: 'Warm Vinyl Low',   freq: 85,  gain: 3.2 },
};

export const AIR_PRESETS = {
  off:      { name: 'Off',              freq: 9500,  gain: 0.0 },
  analog:   { name: 'Analog Air',       freq: 10500, gain: 2.2 },
  vocal:    { name: 'Vocal Shine',      freq: 8200,  gain: 3.2 },
  hats:     { name: 'Crisp Hats',       freq: 11500, gain: 4.0 },
  radio:    { name: 'Radio Bright',     freq: 7600,  gain: 4.8 },
};

export const LIMITER_PRESETS = {
  stream:   { name: 'Streaming -1.0 dB',  ceiling: -1.0, release: 0.06 },
  club:     { name: 'Loud Club -0.3 dB',  ceiling: -0.3, release: 0.04 },
  headroom: { name: 'Headroom -3.0 dB',   ceiling: -3.0, release: 0.10 },
  classic:  { name: 'Classical Safe',     ceiling: -2.0, release: 0.18 },
  max:      { name: 'Heavy Maximizer',    ceiling: -0.1, release: 0.03 },
};

export const AUTOPAN_PRESETS = {
  off:     { name: 'Off',          rate: 1.5, depth: 0.0 },
  drift:   { name: 'Slow Drift',   rate: 0.4, depth: 0.45 },
  sway:    { name: 'Wide Sway',    rate: 1.1, depth: 0.72 },
  ping8:   { name: '1/8 Bounce',   rate: 3.4, depth: 0.85 },
  chop:    { name: 'Hard Chopper', rate: 6.2, depth: 0.96 },
};

export const RINGMOD_PRESETS = {
  off:     { name: 'Off',              freq: 180, mix: 0.0 },
  bell:    { name: 'Subtle Bell',      freq: 260, mix: 0.22 },
  robot:   { name: 'Sci-Fi Robot',     freq: 95,  mix: 0.50 },
  clang:   { name: 'Metallic Clang',   freq: 440, mix: 0.45 },
  radio:   { name: 'AM Carrier Ring',  freq: 620, mix: 0.36 },
};

export const AUTOWAH_PRESETS = {
  off:     { name: 'Off',          rate: 1.8, freq: 950,  depth: 0.0,  mix: 0.0 },
  funk:    { name: '70s Funk Wah', rate: 2.8, freq: 880,  depth: 1200, mix: 0.62 },
  vowel:   { name: 'Slow Vowel',   rate: 0.7, freq: 640,  depth: 780,  mix: 0.55 },
  dub:     { name: 'Dub Sweep',    rate: 1.2, freq: 520,  depth: 1450, mix: 0.58 },
  talk:    { name: 'Talk Filter',  rate: 3.6, freq: 1150, depth: 980,  mix: 0.48 },
};

export const DOUBLER_PRESETS = {
  off:     { name: 'Off',               time: 0.022, mix: 0.0 },
  vocal:   { name: 'Tight Vocal Double',time: 0.017, mix: 0.32 },
  guitar:  { name: 'Wide Guitar Stack', time: 0.026, mix: 0.44 },
  tape:    { name: 'Vintage Tape Slap', time: 0.036, mix: 0.38 },
  thick:   { name: 'Thick Chorus Stack',time: 0.042, mix: 0.52 },
};

export const WOW_PRESETS = {
  off:      { name: 'Off',            rate: 1.1, depth: 0.0,    mix: 0.0 },
  reel:     { name: 'Subtle Reel',    rate: 0.6, depth: 0.0008, mix: 0.45 },
  cassette: { name: 'Dusty Cassette', rate: 1.4, depth: 0.0018, mix: 0.62 },
  warped:   { name: 'Warped Lo-Fi',   rate: 0.9, depth: 0.0032, mix: 0.78 },
  broken:   { name: 'Broken Deck',    rate: 2.4, depth: 0.0046, mix: 0.85 },
};

export const VINYL_PRESETS = {
  off:     { name: 'Off',          level: 0.0,  tone: 3800 },
  light:   { name: 'Light Vinyl',  level: 0.14, tone: 4200 },
  dusty:   { name: 'Warm Dusty',   level: 0.28, tone: 3100 },
  crackle: { name: 'Crackle Club', level: 0.42, tone: 5400 },
  old78:   { name: 'Old 78 RPM',   level: 0.55, tone: 2400 },
};

export const DEESS_PRESETS = {
  off:     { name: 'Off',             freq: 6800, cut: 0.0 },
  gentle:  { name: 'Gentle Vocal',    freq: 6500, cut: -3.0 },
  hats:    { name: 'Tame Bright Hats',freq: 8600, cut: -4.5 },
  warm:    { name: 'Warm Radio',      freq: 5600, cut: -6.0 },
  heavy:   { name: 'Heavy Smooth',    freq: 6000, cut: -8.5 },
};

export const MIDEQ_PRESETS = {
  off:     { name: 'Off (Flat)',      freq: 1400, gain: 0.0 },
  mudcut:  { name: 'Cut Mud (350Hz)', freq: 350,  gain: -4.0 },
  vocal:   { name: 'Vocal Forward',   freq: 2100, gain: 3.5 },
  bite:    { name: 'Guitar/Keys Bite',freq: 1600, gain: 4.0 },
  scoop:   { name: 'Warm Scoop',      freq: 950,  gain: -3.5 },
};

export const RUMBLE_PRESETS = {
  off:     { name: 'Off',              freq: 22 },
  clean28: { name: '28Hz Master Clean',freq: 28 },
  sub45:   { name: '45Hz Tight Sub',   freq: 45 },
  acou80:  { name: '80Hz Acoustic',    freq: 80 },
  thin140: { name: '140Hz Lo-Fi Thin', freq: 140 },
};

export const TILT_PRESETS = {
  flat:    { name: 'Flat (0)',       amount: 0.0 },
  dark:    { name: 'Dark & Warm',    amount: -4.5 },
  warm:    { name: 'Slightly Warm',  amount: -2.0 },
  bright:  { name: 'Bright Lift',    amount: 2.5 },
  shimmer: { name: 'Airy Shimmer',   amount: 4.5 },
};

export const BASSMONO_PRESETS = {
  off:     { name: 'Off',          freq: 80 },
  club90:  { name: 'Club 90Hz',    freq: 90 },
  vinyl120:{ name: 'Vinyl 120Hz',  freq: 120 },
  tight150:{ name: 'Tight 150Hz',  freq: 150 },
  full200: { name: 'Full 200Hz',   freq: 200 },
};

export const TRANSIENT_PRESETS = {
  off:     { name: 'Off',         snap: 0.0,  body: 0.0 },
  snap:    { name: 'Drum Snap',   snap: 3.5,  body: 1.5 },
  crack:   { name: 'Snare Crack', snap: 5.5,  body: 0.5 },
  soft:    { name: 'Soft Attack', snap: -3.5, body: 2.5 },
  aggr:    { name: 'Aggressive',  snap: 6.5,  body: 3.5 },
};

export const CLIPPER2_PRESETS = {
  off:     { name: 'Off',               drive: 0.0,  mix: 0.0 },
  trans:   { name: 'Transparent Peak',  drive: 0.25, mix: 0.35 },
  warm:    { name: 'Warm Tube Clip',    drive: 0.45, mix: 0.50 },
  punch:   { name: 'Punchy Bus',        drive: 0.62, mix: 0.65 },
  hard:    { name: 'Hard Trap Grit',    drive: 0.85, mix: 0.78 },
};

export const TRIM_PRESETS = {
  unity:   { name: 'Unity (0 dB)',     db: 0.0,  flip: false },
  safe3:   { name: 'Safe -3 dB',       db: -3.0, flip: false },
  head6:   { name: 'Master -6 dB',     db: -6.0, flip: false },
  hot2:    { name: 'Hot +2 dB',        db: 2.0,  flip: false },
  flip:    { name: 'Polarity Invert',  db: 0.0,  flip: true },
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
  balanced:  { name: 'Balanced Studio',        reverb: 'chamber',   delay: 'pingpong',  comp: 'glue',      warmth: 'tape',     chorus: 'subtle',    filter: 'open',  eq: 'flat',      bit: 'off',    flanger: 'off',   phaser: 'off',     trem: 'off',     width: 'natural', sub: 'off',     air: 'analog', limiter: 'stream' },
  trap:      { name: 'Trap / Drill Loud',      reverb: 'plate',     delay: 'dotted8',   comp: 'smash',     warmth: 'clip',     chorus: 'off',       filter: 'open',  eq: 'trap',      bit: 'off',    flanger: 'off',   phaser: 'off',     trem: 'off',     width: 'wide',    sub: 'boom808', air: 'hats',   limiter: 'club' },
  lofi:      { name: 'Lo-Fi Tape Chill',       reverb: 'lofi',      delay: 'lofi_wash', comp: 'opto',      warmth: 'cassette', chorus: 'dimension', filter: 'vinyl', eq: 'lofi',      bit: 'sp1200', flanger: 'off',   phaser: 'warm70s', trem: 'breath',  width: 'natural', sub: 'vinyl',   air: 'off',    limiter: 'headroom' },
  classical: { name: 'Classical Concert Hall', reverb: 'hall',      delay: 'off',       comp: 'classical', warmth: 'clean',    chorus: 'subtle',    filter: 'open',  eq: 'classical', bit: 'off',    flanger: 'off',   phaser: 'off',     trem: 'off',     width: 'wide',    sub: 'off',     air: 'analog', limiter: 'classic' },
  funk:      { name: '70s Funk Analog',        reverb: 'spring',    delay: 'slapback',  comp: 'punch',     warmth: 'tube',     chorus: 'subtle',    filter: 'open',  eq: 'warm_vint', bit: 'off',    flanger: 'off',   phaser: 'funk',    trem: 'amp',     width: 'wide',    sub: 'tight',   air: 'vocal',  limiter: 'stream' },
  club:      { name: 'Club / EDM Wide',        reverb: 'shimmer',   delay: 'pingpong',  comp: 'tight',     warmth: 'clip',     chorus: 'lush',      filter: 'open',  eq: 'club',      bit: 'off',    flanger: 'jet',   phaser: 'off',     trem: 'off',     width: 'super',   sub: 'club',    air: 'radio',  limiter: 'max' },
  jazz:      { name: 'Jazz Warm Club',         reverb: 'room',      delay: 'off',       comp: 'opto',      warmth: 'tape',     chorus: 'off',       filter: 'open',  eq: 'warm_vint', bit: 'off',    flanger: 'off',   phaser: 'off',     trem: 'off',     width: 'natural', sub: 'off',     air: 'analog', limiter: 'classic' },
  indian:    { name: 'Indian Acoustic Space',  reverb: 'cathedral', delay: 'tape',      comp: 'glue',      warmth: 'tape',     chorus: 'subtle',    filter: 'open',  eq: 'vocal',     bit: 'off',    flanger: 'off',   phaser: 'off',     trem: 'off',     width: 'wide',    sub: 'tight',   air: 'vocal',  limiter: 'stream' },
};
