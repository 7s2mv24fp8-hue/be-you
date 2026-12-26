/**
 * BeYou Studio — Shared UI Utilities, Dialog Light-Dismiss, Slider Vars & Starter Kits
 */

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToName(midi) {
  const m = Math.max(0, Math.min(127, Math.round(Number(midi) || 60)));
  const octave = Math.floor(m / 12) - 1;
  return `${NOTE_NAMES[m % 12]}${octave}`;
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function formatDb(gain) {
  if (!gain || gain <= 0.001) return '-inf dB';
  const db = 20 * Math.log10(gain);
  return `${db >= 0 ? '+' : ''}${db.toFixed(1)} dB`;
}

export function syncSlider(input) {
  if (!input) return;
  input.style.setProperty('--control-value', String(input.value));
  input.style.setProperty('--attr-min', String(input.min === '' ? 0 : input.min));
  input.style.setProperty('--attr-max', String(input.max === '' ? 100 : input.max));
}

export function bindSlider(input, onChange) {
  if (!input) return;
  syncSlider(input);
  input.addEventListener('input', () => {
    syncSlider(input);
    onChange(Number(input.value), input);
  });
}

let toastTimerCounter = 0;
export function showToast(message, tone = 'info', durationMs = 3200) {
  const region = document.getElementById('toast-region');
  if (!region || !message) return;
  const item = document.createElement('div');
  item.className = 'toast-item';
  item.dataset.tone = tone;
  item.dataset.id = String(++toastTimerCounter);
  item.textContent = message;
  region.appendChild(item);
  while (region.children.length > 4) {
    region.firstElementChild?.remove();
  }
  setTimeout(() => item.remove(), durationMs);
}

export function setStatusHint(message) {
  const el = document.getElementById('status-hint');
  if (el && message) el.textContent = message;
}

/**
 * Polyfills <dialog closedby="any"> light-dismiss behavior on browsers
 * without native closedBy support.
 */
export function initDialogLightDismiss() {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLDialogElement) || !target.open) return;
    if (target.getAttribute('closedby') !== 'any') return;
    const rect = target.getBoundingClientRect();
    const inside = (
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    );
    if (!inside) target.close();
  });
}

export const RACK_ERAS = ['All', 'Classic', 'Vintage', 'Modern', 'Global'];

export const STARTER_KITS = [
  // Classic & Old Music
  {
    id: 'baroque-classical',
    name: 'Baroque / Classical',
    era: 'Classic',
    desc: '108 BPM Harpsichord, Strings, Grand Piano & Flute',
    prompt: 'baroque classical 108 bpm harpsichord strings flute grand piano',
  },
  {
    id: 'classic-jazz',
    name: 'Classic Jazz Swing',
    era: 'Classic',
    desc: '124 BPM Upright Bass, Rimshot, Brass & Grand Piano',
    prompt: 'jazz swing 124 bpm upright bass rimshot brass piano ii-v-i',
  },
  {
    id: 'gospel-soul',
    name: 'Gospel / Soul',
    era: 'Classic',
    desc: '86 BPM Hammond Organ, Choir Pad, Grand Piano & Clap',
    prompt: 'gospel soul 86 bpm hammond organ choir pad warm piano',
  },
  {
    id: 'cinematic-score',
    name: 'Cinematic Score',
    era: 'Classic',
    desc: '92 BPM Strings, Choir Pad, Brass & Deep Tom Impacts',
    prompt: 'cinematic orchestral 92 bpm strings choir brass epic toms',
  },
  // Vintage Eras (70s -> 90s)
  {
    id: 'funk-disco',
    name: '70s Funk / Disco',
    era: 'Vintage',
    desc: '116 BPM Funk Slap Bass, Conga, Organ & Brass stabs',
    prompt: '70s funk disco 116 bpm slap bass conga organ brass groove',
  },
  {
    id: 'synthwave-80s',
    name: '80s Synthwave',
    era: 'Vintage',
    desc: '118 BPM Retro Lead, Lush Pad, Arp Bass & Snare',
    prompt: '80s synthwave 118 bpm retro lead lush pad nostalgic arp',
  },
  {
    id: 'boom-bap-90s',
    name: '90s Boom Bap',
    era: 'Vintage',
    desc: '90 BPM dusty kick, Crisp Snare, Rhodes & Upright Bass',
    prompt: '90s boom bap hip hop 90 bpm upright bass rhodes swing',
  },
  {
    id: 'classic-house',
    name: 'Classic House',
    era: 'Vintage',
    desc: '126 BPM 4-on-the-floor Kick, Piano/Organ & Acid 303',
    prompt: 'classic house 126 bpm piano organ acid 303 open hat',
  },
  // Modern Eras
  {
    id: 'trap-808',
    name: 'Trap 808',
    era: 'Modern',
    desc: '140 BPM rolling hats, 808 Sub glides & Bell Pluck',
    prompt: 'dark trap 140 bpm 808 glides rolling hihats bell pluck',
  },
  {
    id: 'uk-drill',
    name: 'UK Drill',
    era: 'Modern',
    desc: '142 BPM syncopated snares, dark Strings & sliding 808',
    prompt: 'uk drill 142 bpm syncopated snare dark strings sliding 808',
  },
  {
    id: 'memphis-phonk',
    name: 'Memphis Phonk',
    era: 'Modern',
    desc: '148 BPM TR-808 Cowbell hook, gritty hats & heavy 808',
    prompt: 'phonk 148 bpm 808 cowbell dark distorted bass',
  },
  {
    id: 'lofi-chill',
    name: 'Lo-Fi Chill',
    era: 'Modern',
    desc: '82 BPM Felt Piano, Shaker, Acoustic Guitar & swing',
    prompt: 'lo-fi chill 82 bpm felt piano guitar shaker pocket swing',
  },
  {
    id: 'modern-rnb',
    name: 'Modern R&B',
    era: 'Modern',
    desc: '78 BPM Rhodes 9ths, Rimshot, soft Kick & Sub 808',
    prompt: 'r&b soul 78 bpm rhodes lush chords rimshot sub 808',
  },
  {
    id: 'dnb-reese',
    name: 'Drum & Bass',
    era: 'Modern',
    desc: '172 BPM breakbeat drums, Reese Bass & Lush Pad',
    prompt: 'dnb drum and bass 172 bpm breakbeat reese bass atmospheric pad',
  },
  {
    id: 'uk-garage',
    name: 'UK Garage',
    era: 'Modern',
    desc: '132 BPM 2-step skippy hats, Reese/Sub & Rhodes chops',
    prompt: 'uk garage 132 bpm 2-step swing reese bass rhodes chords',
  },
  // Global & Fusion
  {
    id: 'afro-bounce',
    name: 'Afrobeats Bounce',
    era: 'Global',
    desc: '106 BPM Rimshot, Shaker, Conga, Marimba & Guitar',
    prompt: 'afrobeats 106 bpm marimba guitar conga shaker groove',
  },
  {
    id: 'reggaeton-latin',
    name: 'Reggaeton / Latin',
    era: 'Global',
    desc: '96 BPM Dembow rhythm, Conga, Guitar & Brass',
    prompt: 'reggaeton latin 96 bpm dembow conga acoustic guitar brass',
  },
  {
    id: 'indian-fusion',
    name: 'Indian Fusion',
    era: 'Global',
    desc: '102 BPM Sitar Pluck, Flute Lead, Conga/Tom & Pad',
    prompt: 'indian fusion 102 bpm sitar flute ambient pad percussion',
  },
  // Expanded Era Racks (Total: 24)
  {
    id: 'baroque-harp',
    name: 'Baroque Harp / Cello',
    era: 'Classic',
    desc: '98 BPM Concert Harp, Solo Cello, Violin Lead & Harpsichord',
    prompt: 'baroque classical 98 bpm harp cello violin harpsichord',
  },
  {
    id: 'clav-funk-70s',
    name: '70s Clav Funk',
    era: 'Vintage',
    desc: '112 BPM Clavinet, Wurlitzer EP, Funk Slap Bass & Rimshot',
    prompt: 'funk 112 bpm clavinet wurlitzer slap bass rimshot',
  },
  {
    id: 'caribbean-island',
    name: 'Caribbean Island',
    era: 'Global',
    desc: '104 BPM Steel Drum, Kalimba, Conga, Shaker & Guitar',
    prompt: 'caribbean afrobeats 104 bpm steel drum kalimba conga',
  },
  {
    id: 'melodic-trap',
    name: 'Melodic Trap Strings',
    era: 'Modern',
    desc: '144 BPM Grand Piano, Violin Lead, Sub Sine & 808',
    prompt: 'melodic trap 144 bpm piano violin sub sine 808',
  },
  {
    id: 'retro-dx-pop',
    name: 'Retro DX Pop',
    era: 'Vintage',
    desc: '116 BPM DX FM Pluck, Retro 80s Lead, Lush Pad & Clap',
    prompt: 'synthwave pop 116 bpm fm pluck retro lead pad',
  },
  {
    id: 'tabla-violin',
    name: 'Tabla & Violin Classical',
    era: 'Global',
    desc: '96 BPM Tabla, Sitar, Violin Lead, Bansuri Flute & Drone',
    prompt: 'indian classical 96 bpm tabla sitar violin flute drone',
  },
  // 12 More Era Racks Showcasing Expanded Instruments (Total: 36)
  { id: 'chamber-winds',    name: 'Chamber Winds',      era: 'Classic', desc: '92 BPM Clarinet, Oboe, Solo Viola & Contrabass',           prompt: 'classical 92 bpm clarinet oboe viola contrabass' },
  { id: 'cathedral-choral', name: 'Cathedral Organ',    era: 'Classic', desc: '80 BPM Pipe Organ, Choir Pad, Celesta & Trombone',         prompt: 'baroque cathedral 80 bpm pipe organ choir celesta' },
  { id: 'saloon-ragtime',   name: 'Ragtime Saloon',     era: 'Vintage', desc: '112 BPM Honky-Tonk Piano, Upright Bass, Brush & Tamb',     prompt: 'jazz 112 bpm honky tonk upright brush tambourine' },
  { id: 'paris-musette',    name: 'Parisian Musette',   era: 'Global',  desc: '104 BPM Musette Accordion, Mandolin, Upright & Brush',     prompt: 'folk 104 bpm accordion mandolin upright brush' },
  { id: 'desert-oud',       name: 'Middle-East Oud',    era: 'Global',  desc: '100 BPM Oud, Djembe, Bongo, Pan Flute & Drone',            prompt: 'middle eastern 100 bpm oud djembe bongo pan flute' },
  { id: 'afro-djembe',      name: 'West African Pulse', era: 'Global',  desc: '110 BPM Djembe, Bongo, Kalimba, Shaker & Marimba',         prompt: 'afrobeats 110 bpm djembe bongo kalimba marimba' },
  { id: 'jazz-vibes',       name: 'Midnight Sax Vibes', era: 'Vintage', desc: '94 BPM Tenor Sax, Vibraphone, Fretless Bass & Brush',      prompt: 'jazz 94 bpm saxophone vibraphone fretless bass brush' },
  { id: 'country-bluegrass',name: 'Bluegrass Banjo',    era: 'Global',  desc: '128 BPM Banjo, Mandolin, Hammer Dulcimer & Upright',       prompt: 'folk 128 bpm banjo mandolin dulcimer upright' },
  { id: 'analog-electro',   name: 'Analog Moog Electro',era: 'Vintage', desc: '122 BPM Moog Bass, Analog Brass, Sync Lead & Club Kick',   prompt: 'synthwave 122 bpm moog bass analog brass sync lead' },
  { id: 'future-bass-arp',  name: 'Future Arp & Glass', era: 'Modern',  desc: '150 BPM Arp Pluck, Glass Pad, Vocal Formant & Growl Sub',  prompt: 'modern 150 bpm pluck arp glass pad formant sub growl' },
  { id: 'retro-8bit',       name: '8-Bit Chiptune',     era: 'Vintage', desc: '134 BPM Chiptune Pulse, FM Bass Pluck, Piccolo & Hat',     prompt: 'retro 134 bpm chiptune arp fm bass piccolo snare' },
  { id: 'latin-timbale',    name: 'Salsa Timbale',      era: 'Global',  desc: '108 BPM Timbale, Bongo, Conga, Trombone & Pick Bass',      prompt: 'latin 108 bpm timbale bongo conga trombone bass' },
];
