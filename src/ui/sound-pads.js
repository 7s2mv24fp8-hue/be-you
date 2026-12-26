/**
 * BeYou Studio — 12-Pad MPC Drum/SFX Sampler Deck & Continuous Foley / Atmosphere Bed
 */
import { showToast } from './utils.js';

const KEY_MAP = ['Q', 'W', 'E', 'R', 'A', 'S', 'D', 'F', 'Z', 'X', 'C', 'V'];

const PAD_KITS = {
  trap: {
    name: 'Trap & 808',
    pads: [
      { id: 'kick_808', label: '808 Kick', type: 'drum', color: '#ff5252' },
      { id: 'clap', label: 'Clap', type: 'drum', color: '#ffa502' },
      { id: 'snare', label: 'Snare', type: 'drum', color: '#ff6b81' },
      { id: 'hihat', label: 'Closed Hat', type: 'drum', color: '#2ed573' },
      { id: 'hihat_open', label: 'Open Hat', type: 'drum', color: '#1e90ff' },
      { id: 'rim', label: 'Rimshot', type: 'drum', color: '#f7b731' },
      { id: 'cowbell', label: 'Cowbell', type: 'drum', color: '#fa8231' },
      { id: '808', label: 'Sub 808', type: 'synth', midi: 36, color: '#00d2d3' },
      { id: 'sub_drop', label: 'Sub Drop', type: 'drum', color: '#00a8ff' },
      { id: 'impact', label: 'Impact', type: 'drum', color: '#e84118' },
      { id: 'riser', label: 'Riser', type: 'drum', color: '#fbc531' },
      { id: 'crash', label: 'Crash', type: 'drum', color: '#ced6e0' },
    ],
  },
  acoustic: {
    name: 'Acoustic Kit',
    pads: [
      { id: 'kick', label: 'Kick', type: 'drum', color: '#ff5252' },
      { id: 'snare', label: 'Snare', type: 'drum', color: '#ff6b81' },
      { id: 'snare_piccolo', label: 'Piccolo', type: 'drum', color: '#ff7f50' },
      { id: 'snare_brush', label: 'Brush', type: 'drum', color: '#f1c40f' },
      { id: 'hihat', label: 'Hi-Hat', type: 'drum', color: '#2ed573' },
      { id: 'hihat_open', label: 'Open Hat', type: 'drum', color: '#1e90ff' },
      { id: 'tom', label: 'Low Tom', type: 'drum', midi: 45, color: '#a855f7' },
      { id: 'tom', label: 'High Tom', type: 'drum', midi: 55, color: '#be2edd' },
      { id: 'rim', label: 'Rim', type: 'drum', color: '#f7b731' },
      { id: 'tambourine', label: 'Tamb', type: 'drum', color: '#2ecc71' },
      { id: 'triangle_perc', label: 'Triangle', type: 'drum', color: '#7bed9f' },
      { id: 'crash', label: 'Crash', type: 'drum', color: '#ced6e0' },
    ],
  },
  world: {
    name: 'World Perc',
    pads: [
      { id: 'tabla', label: 'Tabla Lo', type: 'drum', midi: 48, color: '#eb2f06' },
      { id: 'tabla', label: 'Tabla Hi', type: 'drum', midi: 60, color: '#e55039' },
      { id: 'djembe', label: 'Djembe', type: 'drum', color: '#d35400' },
      { id: 'conga', label: 'Conga Lo', type: 'drum', midi: 55, color: '#eb3b5a' },
      { id: 'conga', label: 'Conga Hi', type: 'drum', midi: 64, color: '#f368e0' },
      { id: 'bongo', label: 'Bongo', type: 'drum', color: '#e67e22' },
      { id: 'timbale', label: 'Timbale', type: 'drum', color: '#f39c12' },
      { id: 'shaker', label: 'Shaker', type: 'drum', color: '#20bf6b' },
      { id: 'kalimba', label: 'Kalimba', type: 'synth', midi: 69, color: '#78e08f' },
      { id: 'steel_drum', label: 'Steel Dr', type: 'synth', midi: 67, color: '#079992' },
      { id: 'marimba', label: 'Marimba', type: 'synth', midi: 64, color: '#f8a5c2' },
      { id: 'sitar', label: 'Sitar', type: 'synth', midi: 62, color: '#e67e22' },
    ],
  },
  boombap: {
    name: '90s Boom Bap',
    pads: [
      { id: 'kick_boom', label: 'Dusty Kick', type: 'drum', color: '#e17055' },
      { id: 'snare', label: 'Snare', type: 'drum', color: '#ff6b81' },
      { id: 'snare_piccolo', label: 'Crack Sn', type: 'drum', color: '#ff7f50' },
      { id: 'rim', label: 'Rimshot', type: 'drum', color: '#f7b731' },
      { id: 'hihat', label: 'Hat', type: 'drum', color: '#2ed573' },
      { id: 'hihat_open', label: 'Open Hat', type: 'drum', color: '#1e90ff' },
      { id: 'shaker', label: 'Shaker', type: 'drum', color: '#20bf6b' },
      { id: 'vinyl', label: 'Crackle', type: 'drum', color: '#c23616' },
      { id: 'upright', label: 'Bass Stab', type: 'synth', midi: 40, color: '#a55eea' },
      { id: 'rhodes', label: 'Rhodes', type: 'synth', midi: 60, color: '#a29bfe' },
      { id: 'brass', label: 'Horn Hit', type: 'synth', midi: 55, color: '#f6b93b' },
      { id: 'crash', label: 'Crash', type: 'drum', color: '#ced6e0' },
    ],
  },
  house: {
    name: 'Club & House',
    pads: [
      { id: 'kick_club', label: 'Club Kick', type: 'drum', color: '#ff4757' },
      { id: 'clap', label: 'Clap', type: 'drum', color: '#ffa502' },
      { id: 'hihat', label: 'Hat', type: 'drum', color: '#2ed573' },
      { id: 'hihat_open', label: 'Off Hat', type: 'drum', color: '#1e90ff' },
      { id: 'shaker', label: 'Shaker', type: 'drum', color: '#20bf6b' },
      { id: 'cowbell', label: 'Cowbell', type: 'drum', color: '#fa8231' },
      { id: 'acid', label: '303 Stab', type: 'synth', midi: 36, color: '#26de81' },
      { id: 'organ', label: 'M1 Organ', type: 'synth', midi: 60, color: '#e58e26' },
      { id: 'moog_bass', label: 'Mono Bass', type: 'synth', midi: 36, color: '#16a085' },
      { id: 'whoosh', label: 'Whoosh', type: 'drum', color: '#0097e6' },
      { id: 'riser', label: 'Riser', type: 'drum', color: '#fbc531' },
      { id: 'laser', label: 'Laser', type: 'drum', color: '#4cd137' },
    ],
  },
  sfx: {
    name: 'SFX & Cinema',
    pads: [
      { id: 'sub_drop', label: 'Sub Drop', type: 'drum', color: '#00a8ff' },
      { id: 'impact', label: 'Impact Boom', type: 'drum', color: '#e84118' },
      { id: 'riser', label: 'Noise Riser', type: 'drum', color: '#fbc531' },
      { id: 'whoosh', label: 'Air Whoosh', type: 'drum', color: '#0097e6' },
      { id: 'rev_swell', label: 'Rev Swell', type: 'drum', color: '#9c88ff' },
      { id: 'laser', label: 'Laser Zap', type: 'drum', color: '#4cd137' },
      { id: 'vinyl', label: 'Vinyl Pop', type: 'drum', color: '#c23616' },
      { id: 'crash', label: 'Crash', type: 'drum', color: '#ced6e0' },
      { id: 'triangle_perc', label: 'Tri Chime', type: 'drum', color: '#7bed9f' },
      { id: 'glockenspiel', label: 'Glock', type: 'synth', midi: 79, color: '#a29bfe' },
      { id: 'celesta', label: 'Celesta', type: 'synth', midi: 72, color: '#74b9ff' },
      { id: 'french_horn', label: 'Braam Horn', type: 'synth', midi: 48, color: '#fa983a' },
    ],
  },
};

export function initSoundPadsUI({ store, engine }) {
  const kitSel = document.getElementById('pads-kit-select');
  const recBtn = document.getElementById('pads-rec-btn');
  const grid = document.getElementById('pads-grid');
  const foleyType = document.getElementById('foley-type-select');
  const foleyLevel = document.getElementById('foley-level');
  const foleyOut = document.getElementById('foley-readout');

  if (!kitSel || !grid) return {};

  let activeKitKey = 'trap';
  let recordArmed = false;

  Object.entries(PAD_KITS).forEach(([k, cfg]) => {
    const opt = document.createElement('option');
    opt.value = k; opt.textContent = cfg.name;
    kitSel.appendChild(opt);
  });
  kitSel.value = activeKitKey;

  async function firePad(idx, btnEl = null) {
    const kit = PAD_KITS[activeKitKey];
    const pad = kit?.pads?.[idx];
    if (!pad) return;
    await engine.resume();
    engine.triggerChannel(
      { type: pad.type, instrument: pad.id, name: pad.label, color: pad.color },
      engine.ctx?.currentTime || 0,
      0.9,
      { midi: pad.midi || 60, duration: pad.type === 'synth' ? 0.38 : 0.25 }
    );
    if (btnEl) {
      btnEl.classList.add('is-hit');
      setTimeout(() => btnEl.classList.remove('is-hit'), 110);
    }
    if (recordArmed && engine.isPlaying) {
      const step = Math.max(0, Math.min((store.steps || 16) - 1, engine.currentStep || 0));
      let chIdx = store.channels.findIndex((c) => c.instrument === pad.id);
      if (chIdx < 0) chIdx = store.selectedChannelIdx || 0;
      const ch = store.channels[chIdx];
      if (ch) {
        ch.steps[step] = true;
        ch.velocity[step] = 0.88;
        store.emit('rack-changed');
      }
    }
  }

  function renderPads() {
    grid.innerHTML = '';
    const kit = PAD_KITS[activeKitKey];
    kit.pads.forEach((pad, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mpc-pad';
      btn.dataset.padIdx = String(idx);
      btn.style.setProperty('--pad-color', pad.color);
      const keyBadge = document.createElement('span');
      keyBadge.className = 'mpc-pad-key';
      keyBadge.textContent = KEY_MAP[idx];
      const lbl = document.createElement('strong');
      lbl.className = 'mpc-pad-label';
      lbl.textContent = pad.label;
      btn.append(keyBadge, lbl);
      btn.addEventListener('pointerdown', () => firePad(idx, btn));
      grid.appendChild(btn);
    });
  }

  kitSel.addEventListener('change', () => {
    activeKitKey = kitSel.value;
    renderPads();
    showToast(`Sampler Deck: ${PAD_KITS[activeKitKey]?.name}`, 'ok');
  });

  recBtn?.addEventListener('click', () => {
    recordArmed = !recordArmed;
    recBtn.setAttribute('aria-pressed', String(recordArmed));
    recBtn.textContent = recordArmed ? 'Rec Armed' : 'Step Rec';
    showToast(recordArmed ? 'Pad step recording armed (hit pads while playing)' : 'Pad step recording off');
  });

  window.addEventListener('keydown', (e) => {
    const win = document.getElementById('panel-sound-pads');
    if (!win || win.hidden) return;
    const tag = e.target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.metaKey || e.ctrlKey || e.altKey) return;
    const idx = KEY_MAP.indexOf(e.key.toUpperCase());
    if (idx >= 0) {
      e.preventDefault();
      const btn = grid.querySelector(`[data-pad-idx="${idx}"]`);
      firePad(idx, btn);
    }
  });

  const applyFoley = async () => {
    const t = foleyType?.value || 'off';
    const lvl = Number(foleyLevel?.value ?? 0.25);
    if (foleyOut) foleyOut.textContent = `${Math.round(lvl * 100)}%`;
    await engine.setFoleyBed(t, lvl);
  };
  foleyType?.addEventListener('change', () => {
    applyFoley();
    if (foleyType.value !== 'off') showToast(`Atmosphere Bed: ${foleyType.options[foleyType.selectedIndex].text}`, 'ok');
  });
  foleyLevel?.addEventListener('input', applyFoley);

  renderPads();
  return { renderPads, firePad };
}
