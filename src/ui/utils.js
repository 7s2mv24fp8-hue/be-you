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

export const STARTER_KITS = [
  {
    id: 'trap-808',
    name: 'Trap 808',
    desc: '140 BPM rolling hats and sliding sub bass',
    prompt: 'dark trap 140 bpm 808 glides rolling hihats',
  },
  {
    id: 'lofi-chill',
    name: 'Lo-Fi Chill',
    desc: '82 BPM dusty Rhodes chords and pocket swing',
    prompt: 'lo-fi chill 82 bpm rhodes chords boom bap swing',
  },
  {
    id: 'house-club',
    name: 'House Club',
    desc: '126 BPM four-on-the-floor kick and bright lead',
    prompt: 'house club 126 bpm uplifting supersaw chords',
  },
  {
    id: 'uk-drill',
    name: 'UK Drill',
    desc: '142 BPM syncopated snares and dark 808 bounce',
    prompt: 'uk drill 142 bpm syncopated snare dark bass',
  },
  {
    id: 'modern-rnb',
    name: 'Modern R&B',
    desc: '78 BPM lush seventh chords and subtle groove',
    prompt: 'r&b soul 78 bpm lush chords deep bass',
  },
  {
    id: 'afro-bounce',
    name: 'Afrobeats Bounce',
    desc: '106 BPM rhythmic log-drum percussion pocket',
    prompt: 'afrobeats 106 bpm groovy percussion pluck melody',
  },
];
