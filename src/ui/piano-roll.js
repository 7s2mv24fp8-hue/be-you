/**
 * BeYou Studio — Canvas Piano Roll with Scale Fold, Ghost Notes, Chords & Velocity Strip
 */
import { midiToFreq } from '../audio/engine.js';
import { midiToName, showToast } from './utils.js';

const SCALES = {
  chromatic:         [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  minor:             [0, 2, 3, 5, 7, 8, 10],
  major:             [0, 2, 4, 5, 7, 9, 11],
  dorian:            [0, 2, 3, 5, 7, 9, 10],
  phrygian:          [0, 1, 3, 5, 7, 8, 10],
  phrygian_dominant: [0, 1, 4, 5, 7, 8, 10],
  lydian:            [0, 2, 4, 6, 7, 9, 11],
  harmonic_minor:    [0, 2, 3, 5, 7, 8, 11],
  melodic_minor:     [0, 2, 3, 5, 7, 9, 11],
  pentatonic:        [0, 3, 5, 7, 10],
  blues:             [0, 3, 5, 6, 7, 10],
  yaman:             [0, 2, 4, 6, 7, 9, 11],
  bhairav:           [0, 1, 4, 5, 7, 8, 11],
};

const CHORD_INTERVALS = {
  single: [0],
  minor:  [0, 3, 7],
  major:  [0, 4, 7],
  min7:   [0, 3, 7, 10],
  maj7:   [0, 4, 7, 11],
};

const BLACK_PCS = new Set([1, 3, 6, 8, 10]);

export function initPianoRollUI({ store, engine, aiClient = null }) {
  const chSelect = document.getElementById('pr-channel-select');
  const toolDraw = document.getElementById('pr-tool-draw');
  const toolErase = document.getElementById('pr-tool-erase');
  const snapSelect = document.getElementById('pr-snap-select');
  const scaleSelect = document.getElementById('pr-scale-select');
  const rootSelect = document.getElementById('pr-root-select');
  const foldBtn = document.getElementById('pr-fold-btn');
  const ghostBtn = document.getElementById('pr-ghost-btn');
  const chordSelect = document.getElementById('pr-chord-select');
  const strumBtn = document.getElementById('pr-strum-btn');
  const chopBtn = document.getElementById('pr-chop-btn');
  const humanizeBtn = document.getElementById('pr-humanize-btn');
  const progBtn = document.getElementById('pr-progression-btn');
  const clearBtn = document.getElementById('pr-clear-btn');

  const scrollWrap = document.getElementById('pr-scroll-wrap');
  const keysCanvas = document.getElementById('pr-keys-canvas');
  const gridCanvas = document.getElementById('pr-grid-canvas');
  const velCanvas = document.getElementById('pr-vel-canvas');

  let tool = 'draw';
  let snap = 1;
  let scaleName = 'minor';
  let rootPc = 0;
  let foldScale = false;
  let showGhost = true;
  let chordType = 'single';
  let playheadStep = -1;
  let dragState = null; // { mode: 'resize'|'vel'|'key', note, startX }

  const MIN_MIDI = 36; // C2
  const MAX_MIDI = 84; // C6
  const ROW_H = 16;
  const STEP_W = 48;

  function getVisibleMidis() {
    const scaleSet = new Set(SCALES[scaleName] || SCALES.chromatic);
    const rows = [];
    for (let m = MAX_MIDI; m >= MIN_MIDI; m--) {
      if (foldScale && scaleName !== 'chromatic') {
        const pc = ((m - rootPc) % 12 + 12) % 12;
        if (!scaleSet.has(pc)) continue;
      }
      rows.push(m);
    }
    return rows;
  }

  function inScale(midi) {
    if (scaleName === 'chromatic') return true;
    const pc = ((midi - rootPc) % 12 + 12) % 12;
    return (SCALES[scaleName] || SCALES.chromatic).includes(pc);
  }

  function populateChannels() {
    chSelect.innerHTML = '';
    if (store.channels.length && (store.selectedChannelIdx < 0 || store.selectedChannelIdx >= store.channels.length)) {
      store.selectedChannelIdx = 0;
    }
    store.channels.forEach((ch, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = ch.name;
      chSelect.appendChild(opt);
    });
    chSelect.value = String(store.selectedChannelIdx);
  }

  function render() {
    const ch = store.channels[store.selectedChannelIdx] || store.channels[0];
    if (!ch) return;
    if (!Array.isArray(ch.notes)) ch.notes = [];

    const visibleMidis = getVisibleMidis();
    const steps = store.steps || 16;
    const totalH = Math.max(120, visibleMidis.length * ROW_H);
    const totalW = steps * STEP_W;

    if (keysCanvas.height !== totalH) keysCanvas.height = totalH;
    if (gridCanvas.width !== totalW || gridCanvas.height !== totalH) {
      gridCanvas.width = totalW;
      gridCanvas.height = totalH;
    }
    if (velCanvas.width !== totalW) velCanvas.width = totalW;

    // 1. Piano Keyboard Left Column
    const kCtx = keysCanvas.getContext('2d');
    kCtx.clearRect(0, 0, keysCanvas.width, totalH);
    visibleMidis.forEach((midi, rowIdx) => {
      const y = rowIdx * ROW_H;
      const pc = midi % 12;
      const isBlack = BLACK_PCS.has(pc);
      kCtx.fillStyle = isBlack ? '#171a20' : '#cfd6e2';
      kCtx.fillRect(0, y, isBlack ? 38 : 59, ROW_H - 1);
      if (isBlack) {
        kCtx.fillStyle = '#adb6c4';
        kCtx.fillRect(38, y, 21, ROW_H - 1);
      }
      kCtx.strokeStyle = '#252a33';
      kCtx.beginPath();
      kCtx.moveTo(0, y + ROW_H);
      kCtx.lineTo(60, y + ROW_H);
      kCtx.stroke();

      if (pc === 0 || foldScale) {
        kCtx.fillStyle = isBlack ? '#eef2f7' : '#1b1f26';
        kCtx.font = '600 10px ui-monospace, monospace';
        kCtx.fillText(midiToName(midi), 4, y + 11);
      }
    });

    // 2. Main Piano Grid
    const ctx = gridCanvas.getContext('2d');
    ctx.clearRect(0, 0, totalW, totalH);
    const scaleRowHighlight = 'rgb(255 122 24 / 0.04)';

    visibleMidis.forEach((midi, rowIdx) => {
      const y = rowIdx * ROW_H;
      const isBlack = BLACK_PCS.has(midi % 12);
      ctx.fillStyle = isBlack ? '#12151a' : '#181c23';
      ctx.fillRect(0, y, totalW, ROW_H);
      if (inScale(midi) && scaleName !== 'chromatic') {
        ctx.fillStyle = scaleRowHighlight;
        ctx.fillRect(0, y, totalW, ROW_H);
      }
      ctx.strokeStyle = (midi % 12 === 0) ? '#323946' : '#20252f';
      ctx.beginPath();
      ctx.moveTo(0, y + ROW_H);
      ctx.lineTo(totalW, y + ROW_H);
      ctx.stroke();
    });

    // Vertical Beat / Bar Grid Lines
    for (let s = 0; s <= steps; s++) {
      const x = s * STEP_W;
      const isBar = s % 16 === 0;
      const isBeat = s % 4 === 0;
      ctx.strokeStyle = isBar ? '#475163' : (isBeat ? '#2e3542' : '#1f242d');
      ctx.lineWidth = isBar ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, totalH);
      ctx.stroke();
    }

    // Ghost Notes from Other Channels
    if (showGhost) {
      store.channels.forEach((other, idx) => {
        if (idx === store.selectedChannelIdx || !other.notes?.length) return;
        ctx.fillStyle = 'rgb(160 174 192 / 0.14)';
        other.notes.forEach((n) => {
          const rowIdx = visibleMidis.indexOf(n.midi);
          if (rowIdx === -1) return;
          ctx.fillRect(n.step * STEP_W + 1, rowIdx * ROW_H + 2, Math.max(8, (n.length || 1) * STEP_W - 2), ROW_H - 4);
        });
      });
    }

    // Active Notes for Selected Channel
    const noteColor = ch.color || '#ff7a18';
    ch.notes.forEach((n) => {
      const rowIdx = visibleMidis.indexOf(n.midi);
      if (rowIdx === -1) return;
      const x = n.step * STEP_W + 1;
      const y = rowIdx * ROW_H + 1;
      const w = Math.max(12, (n.length || 1) * STEP_W - 2);
      const h = ROW_H - 2;
      ctx.fillStyle = noteColor;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgb(255 255 255 / 0.25)';
      ctx.fillRect(x, y, w, 3);
      ctx.fillStyle = 'rgb(0 0 0 / 0.35)';
      ctx.fillRect(x + w - 5, y, 5, h);
      ctx.fillStyle = '#0d1015';
      ctx.font = '700 10px ui-sans-serif, sans-serif';
      if (w >= 26) ctx.fillText(midiToName(n.midi), x + 4, y + 11);
    });

    // Playhead Vertical Line
    if (playheadStep >= 0 && playheadStep < steps) {
      const px = playheadStep * STEP_W;
      ctx.fillStyle = 'rgb(34 211 122 / 0.14)';
      ctx.fillRect(px, 0, STEP_W, totalH);
      ctx.strokeStyle = '#22d37a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, totalH);
      ctx.stroke();
    }

    // 3. Velocity Bar Canvas
    const vCtx = velCanvas.getContext('2d');
    const vh = velCanvas.height;
    vCtx.clearRect(0, 0, totalW, vh);
    for (let s = 0; s < steps; s++) {
      vCtx.strokeStyle = s % 4 === 0 ? '#2c3340' : '#1b2029';
      vCtx.beginPath();
      vCtx.moveTo(s * STEP_W, 0);
      vCtx.lineTo(s * STEP_W, vh);
      vCtx.stroke();
    }
    ch.notes.forEach((n) => {
      const vx = n.step * STEP_W + STEP_W * 0.35;
      const vel = Math.max(0.1, Math.min(1, n.velocity ?? 0.8));
      const barH = Math.round(vel * (vh - 10));
      vCtx.fillStyle = noteColor;
      vCtx.fillRect(vx, vh - barH, 8, barH);
      vCtx.fillStyle = '#fff';
      vCtx.fillRect(vx - 1, vh - barH - 2, 10, 3);
    });
  }

  function hitTestNote(ch, stepFloat, midi) {
    return ch.notes.find(
      (n) => n.midi === midi && stepFloat >= n.step && stepFloat <= n.step + (n.length || 1)
    );
  }

  function auditionMidi(midi) {
    const ch = store.channels[store.selectedChannelIdx];
    if (!ch) return;
    engine.resume().then(() => {
      engine.triggerChannel(ch, engine.ctx?.currentTime || 0, 0.85, {
        trackIdx: store.selectedChannelIdx,
        midi,
        freq: midiToFreq(midi),
        duration: 0.28,
      });
    });
  }

  gridCanvas.addEventListener('pointerdown', (event) => {
    const rect = gridCanvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const visibleMidis = getVisibleMidis();
    const rowIdx = Math.floor(y / ROW_H);
    const midi = visibleMidis[rowIdx];
    const ch = store.channels[store.selectedChannelIdx];
    if (!ch || midi === undefined) return;

    const rawStep = x / STEP_W;
    const existing = hitTestNote(ch, rawStep, midi);

    // Right click or Erase tool removes note
    if (event.button === 2 || tool === 'erase') {
      if (existing) {
        store.pushUndo('Erase Note');
        ch.notes = ch.notes.filter((n) => n !== existing);
        store.syncChannelStepsFromNotes(store.selectedChannelIdx);
        store.emit('rack-changed');
        render();
      }
      return;
    }

    // Check resize handle on right edge of existing note
    if (existing) {
      const noteRightPx = (existing.step + (existing.length || 1)) * STEP_W;
      if (noteRightPx - x <= 8) {
        store.pushUndo('Resize Note');
        dragState = { mode: 'resize', note: existing };
        gridCanvas.setPointerCapture(event.pointerId);
        return;
      }
      // Clicking note toggles it off cleanly
      store.pushUndo('Remove Note');
      ch.notes = ch.notes.filter((n) => n !== existing);
      store.syncChannelStepsFromNotes(store.selectedChannelIdx);
      store.emit('rack-changed');
      render();
      return;
    }

    // Stamp note or chord at snapped step
    const snapped = Math.max(0, Math.min(store.steps - snap, Math.floor(rawStep / snap) * snap));
    const intervals = CHORD_INTERVALS[chordType] || [0];
    store.pushUndo('Draw Note');
    intervals.forEach((semi) => {
      const targetMidi = midi + semi;
      if (targetMidi < MIN_MIDI || targetMidi > MAX_MIDI) return;
      if (!ch.notes.some((n) => n.midi === targetMidi && Math.abs(n.step - snapped) < 0.05)) {
        ch.notes.push({ step: snapped, midi: targetMidi, length: Math.max(1, snap), velocity: 0.82 });
      }
    });
    store.syncChannelStepsFromNotes(store.selectedChannelIdx);
    auditionMidi(midi);
    store.emit('rack-changed');
    render();
  });

  gridCanvas.addEventListener('pointermove', (event) => {
    if (!dragState || dragState.mode !== 'resize') return;
    const rect = gridCanvas.getBoundingClientRect();
    const stepX = (event.clientX - rect.left) / STEP_W;
    const rawLen = Math.max(snap, Math.round((stepX - dragState.note.step) / snap) * snap);
    dragState.note.length = Math.min(store.steps - dragState.note.step, Math.max(0.5, rawLen));
    render();
  });

  gridCanvas.addEventListener('pointerup', () => {
    if (dragState?.mode === 'resize') store.emit('rack-changed');
    dragState = null;
  });

  gridCanvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Piano Keys Column Glissando Audition
  let lastKeyMidi = null;
  function triggerKeyAtEvent(event) {
    const rect = keysCanvas.getBoundingClientRect();
    const rowIdx = Math.floor((event.clientY - rect.top) / ROW_H);
    const midi = getVisibleMidis()[rowIdx];
    if (midi !== undefined && midi !== lastKeyMidi) {
      lastKeyMidi = midi;
      auditionMidi(midi);
    }
  }
  keysCanvas.addEventListener('pointerdown', (e) => {
    dragState = { mode: 'key' };
    lastKeyMidi = null;
    triggerKeyAtEvent(e);
  });
  keysCanvas.addEventListener('pointermove', (e) => {
    if (dragState?.mode === 'key') triggerKeyAtEvent(e);
  });
  window.addEventListener('pointerup', () => {
    if (dragState?.mode === 'key') { dragState = null; lastKeyMidi = null; }
  });

  // Velocity Bar Drag Editor
  function editVelocityAtEvent(event) {
    const ch = store.channels[store.selectedChannelIdx];
    if (!ch || !ch.notes?.length) return;
    const rect = velCanvas.getBoundingClientRect();
    const stepClick = (event.clientX - rect.left) / STEP_W;
    const nextVel = Math.max(0.1, Math.min(1.0, 1 - (event.clientY - rect.top) / velCanvas.height));
    ch.notes.forEach((n) => {
      if (Math.abs(n.step + 0.35 - stepClick) <= 0.7) {
        n.velocity = Number(nextVel.toFixed(2));
      }
    });
    render();
  }
  velCanvas.addEventListener('pointerdown', (e) => {
    dragState = { mode: 'vel' };
    store.pushUndo('Edit Note Velocity');
    editVelocityAtEvent(e);
  });
  velCanvas.addEventListener('pointermove', (e) => {
    if (dragState?.mode === 'vel') editVelocityAtEvent(e);
  });

  // Keep velocity canvas aligned horizontally with scroll grid
  scrollWrap.addEventListener('scroll', () => {
    velCanvas.style.transform = `translateX(-${scrollWrap.scrollLeft}px)`;
  });

  // Controls
  chSelect.addEventListener('change', () => {
    store.selectedChannelIdx = Number(chSelect.value);
    store.emit('channels-changed');
  });

  toolDraw.addEventListener('click', () => {
    tool = 'draw';
    toolDraw.classList.add('active');
    toolErase.classList.remove('active');
  });
  toolErase.addEventListener('click', () => {
    tool = 'erase';
    toolErase.classList.add('active');
    toolDraw.classList.remove('active');
  });
  snapSelect.addEventListener('change', () => { snap = Number(snapSelect.value) || 1; });
  scaleSelect.addEventListener('change', () => { scaleName = scaleSelect.value; render(); });
  rootSelect.addEventListener('change', () => { rootPc = Number(rootSelect.value) || 0; render(); });
  chordSelect.addEventListener('change', () => { chordType = chordSelect.value; });

  foldBtn.addEventListener('click', () => {
    foldScale = !foldScale;
    foldBtn.setAttribute('aria-pressed', String(foldScale));
    render();
  });

  ghostBtn.addEventListener('click', () => {
    showGhost = !showGhost;
    ghostBtn.setAttribute('aria-pressed', String(showGhost));
    render();
  });

  function strumSelectedChannel() {
    const ch = store.channels[store.selectedChannelIdx];
    if (!ch || !ch.notes?.length) return;
    store.pushUndo(`Strum ${ch.name}`);
    const groups = new Map();
    ch.notes.forEach((n) => {
      const k = Math.round(n.step * 4) / 4;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(n);
    });
    groups.forEach((group) => {
      if (group.length <= 1) return;
      group.sort((a, b) => a.midi - b.midi);
      group.forEach((n, idx) => {
        n.step = Number((n.step + idx * 0.1).toFixed(2));
        n.velocity = Number(Math.max(0.45, Math.min(0.96, (n.velocity ?? 0.78) - idx * 0.04)).toFixed(2));
      });
    });
    render();
    showToast(`Strummed chords on ${ch.name}`, 'ok');
  }

  function chopSelectedChannel() {
    const ch = store.channels[store.selectedChannelIdx];
    if (!ch) return;
    store.pushUndo(`Chop ${ch.name}`);
    if (!ch.notes?.length && ch.type === 'drum') {
      const chopped = [];
      ch.steps.forEach((on, s) => {
        if (!on) return;
        const splits = (s % 4 === 3 || s === store.steps - 2) ? 3 : 2;
        for (let k = 0; k < splits; k++) {
          chopped.push({ step: Number((s + k / splits).toFixed(2)), midi: 60, length: Number((1 / splits).toFixed(2)), velocity: 0.78 - k * 0.1 });
        }
      });
      ch.notes = chopped;
    } else if (ch.notes?.length) {
      const out = [];
      ch.notes.forEach((n) => {
        if ((n.length || 1) >= 2) {
          const half = n.length / 2;
          out.push({ ...n, length: half });
          out.push({ ...n, step: n.step + half, length: half, velocity: Number(Math.max(0.45, (n.velocity ?? 0.8) * 0.85).toFixed(2)) });
        } else {
          out.push({ ...n, length: 0.5 });
          out.push({ ...n, step: n.step + 0.5, length: 0.5, velocity: Number(Math.max(0.42, (n.velocity ?? 0.8) * 0.78).toFixed(2)) });
        }
      });
      ch.notes = out;
    }
    store.emit('rack-changed');
    render();
    showToast(`Subdivided notes on ${ch.name}`, 'ok');
  }

  strumBtn?.addEventListener('click', strumSelectedChannel);
  chopBtn?.addEventListener('click', chopSelectedChannel);
  humanizeBtn?.addEventListener('click', () => {
    const ch = store.channels[store.selectedChannelIdx];
    if (!ch || !ch.notes?.length) return;
    store.pushUndo(`Humanize ${ch.name}`);
    ch.notes.forEach((n) => {
      const jitter = (Math.random() - 0.5) * 0.18;
      n.velocity = Number(Math.max(0.4, Math.min(0.98, (n.velocity ?? 0.8) + jitter)).toFixed(2));
    });
    render();
    showToast(`Humanized velocities on ${ch.name}`, 'ok');
  });

  window.addEventListener('keydown', (e) => {
    if (e.altKey && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      strumSelectedChannel();
    } else if (e.altKey && (e.key === 'a' || e.key === 'A')) {
      e.preventDefault();
      chopSelectedChannel();
    }
  });

  const KEY_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  progBtn.addEventListener('click', async () => {
    const ch = store.channels[store.selectedChannelIdx];
    if (!ch) return;
    const key = KEY_NAMES[rootPc] || 'C';
    const scaleKey = scaleName === 'pentatonic' ? 'pentatonic_min' : (scaleName === 'chromatic' ? 'minor' : scaleName);
    const mode = /key|piano|pad/i.test(ch.name) ? 'chords' : (ch.instrument === '808' || /bass/i.test(ch.name) ? 'bass' : 'melody');
    if (aiClient) {
      const res = await aiClient.generateMelody({ key, scale: scaleKey, style: 'trap', contour: 'hook', mode, targetChannelIdx: store.selectedChannelIdx });
      render();
      if (res) showToast(`Max composed ${res.noteCount} ${mode} notes (${key} ${scaleKey})`, 'ok');
      return;
    }
    store.pushUndo('Max Riff');
    ch.notes = [0, 2, 3, 6, 8, 10, 12, 14].map((step, i) => ({ step, midi: 60 + rootPc + (i % 4) * 2, length: 1, velocity: 0.8 }));
    store.syncChannelStepsFromNotes(store.selectedChannelIdx);
    store.emit('rack-changed');
    render();
  });

  clearBtn.addEventListener('click', () => {
    const ch = store.channels[store.selectedChannelIdx];
    if (!ch) return;
    store.pushUndo(`Clear ${ch.name} Notes`);
    ch.notes = [];
    store.syncChannelStepsFromNotes(store.selectedChannelIdx);
    store.emit('rack-changed');
    render();
  });

  // Scroll initially around middle C (MIDI 60)
  requestAnimationFrame(() => {
    scrollWrap.scrollTop = Math.max(0, (MAX_MIDI - 66) * ROW_H);
  });

  engine.onStep((step) => {
    playheadStep = step;
    render();
  });
  store.on('channels-changed', () => { populateChannels(); render(); });
  store.on('rack-changed', render);
  store.on('pattern-changed', render);
  store.on('reset', () => { populateChannels(); render(); });

  populateChannels();
  render();
  return { render };
}
