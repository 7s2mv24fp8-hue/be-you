/**
 * BeYou Studio — FL-Style Song Playlist Timeline & Pattern Picker
 */
import { showToast } from './utils.js';

export function initPlaylistUI({ store, engine, aiClient }) {
  const paintSelect = document.getElementById('pl-paint-select');
  const newPatBtn = document.getElementById('pl-new-pat-btn');
  const addTrackBtn = document.getElementById('pl-add-track-btn');
  const arrangeBtn = document.getElementById('pl-arrange-btn');
  const clearBtn = document.getElementById('pl-clear-btn');
  const pickerList = document.getElementById('pl-picker-list');
  const canvas = document.getElementById('pl-canvas');

  let paintPattern = store.activePattern || 'Pattern A';
  let songPlayStep = -1;
  let dragAction = null;

  const HEADER_H = 38;
  const TRACK_LABEL_W = 112;
  const ROW_H = 36;
  const BAR_W = 34;

  function syncPatternChoices() {
    const names = store.getPatternNames();
    if (!names.includes(paintPattern)) paintPattern = names[0];

    paintSelect.innerHTML = '';
    pickerList.innerHTML = '';

    names.forEach((name) => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      paintSelect.appendChild(opt);

      const item = document.createElement('button');
      item.type = 'button';
      item.className = `pl-pick-item${name === paintPattern ? ' active' : ''}`;
      item.textContent = name;
      item.addEventListener('click', () => {
        paintPattern = name;
        store.switchPattern(name);
        syncPatternChoices();
      });
      pickerList.appendChild(item);
    });
    paintSelect.value = paintPattern;
  }

  function render() {
    const tracks = store.playlist.tracks || [];
    const totalBars = store.playlist.bars || 48;
    const width = TRACK_LABEL_W + totalBars * BAR_W;
    const height = Math.max(540, HEADER_H + tracks.length * ROW_H);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);

    // 1. Clean Pro-DAW Numbered Bar Ruler (zero intro/verse clutter)
    ctx.fillStyle = '#181c23';
    ctx.fillRect(0, 0, width, HEADER_H);
    ctx.fillStyle = '#202630';
    ctx.fillRect(0, 0, TRACK_LABEL_W, HEADER_H);
    ctx.fillStyle = '#a2adbd';
    ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText('BARS / TRACKS', 10, 23);

    ctx.strokeStyle = '#333b4a';
    ctx.beginPath();
    ctx.moveTo(0, HEADER_H - 0.5);
    ctx.lineTo(width, HEADER_H - 0.5);
    ctx.stroke();

    for (let b = 0; b <= totalBars; b++) {
      const bx = TRACK_LABEL_W + b * BAR_W;
      const major = b % 4 === 0;
      ctx.strokeStyle = major ? '#4b5568' : '#252b36';
      ctx.beginPath();
      ctx.moveTo(bx, major ? 6 : HEADER_H - 10);
      ctx.lineTo(bx, height);
      ctx.stroke();
      if (b < totalBars && (major || BAR_W >= 32)) {
        ctx.fillStyle = major ? '#dce3ee' : '#6f7c91';
        ctx.font = major ? '700 11px ui-monospace, SFMono-Regular, monospace' : '500 9px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(String(b + 1), bx + 4, major ? 20 : 25);
      }
    }

    // 2. Track Rows + Placed Pattern Blocks (clean DAW Track 1..N labels + M/S indicators)
    const channels = store.channels || [];
    tracks.forEach((tr, rowIdx) => {
      const ch = channels[rowIdx];
      const y = HEADER_H + rowIdx * ROW_H;
      ctx.fillStyle = rowIdx % 2 === 0 ? '#14171d' : '#171b22';
      ctx.fillRect(TRACK_LABEL_W, y, totalBars * BAR_W, ROW_H);

      // Left track lane header ("Track 1", "Track 2", ... instead of rack instrument names)
      ctx.fillStyle = ch?.muted ? '#15181e' : '#1d222b';
      ctx.fillRect(0, y, TRACK_LABEL_W, ROW_H);
      ctx.fillStyle = tr.color || '#ff7a18';
      ctx.fillRect(0, y, 4, ROW_H);
      ctx.fillStyle = ch?.muted ? '#6c7686' : '#e2e8f0';
      ctx.font = '700 11px ui-sans-serif, sans-serif';
      ctx.fillText(`Track ${rowIdx + 1}`, 10, y + 22);

      // Compact inline M / S indicators inside lane header
      ctx.fillStyle = ch?.muted ? '#d9534f' : '#2b323e';
      ctx.fillRect(TRACK_LABEL_W - 38, y + 10, 15, 16);
      ctx.fillStyle = ch?.solo ? '#22d37a' : '#2b323e';
      ctx.fillRect(TRACK_LABEL_W - 20, y + 10, 15, 16);
      ctx.fillStyle = ch?.muted || ch?.solo ? '#0c0e12' : '#9aa5b5';
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.fillText('M', TRACK_LABEL_W - 34, y + 21);
      ctx.fillText('S', TRACK_LABEL_W - 16, y + 21);

      ctx.strokeStyle = '#252b36';
      ctx.beginPath();
      ctx.moveTo(0, y + ROW_H);
      ctx.lineTo(width, y + ROW_H);
      ctx.stroke();

      // Blocks
      (tr.blocks || []).forEach((blk) => {
        const bx = TRACK_LABEL_W + blk.bar * BAR_W + 1;
        const bw = Math.max(BAR_W - 2, (blk.length || 4) * BAR_W - 2);
        const by = y + 3;
        const bh = ROW_H - 6;

        ctx.fillStyle = tr.color || '#ff7a18';
        ctx.globalAlpha = 0.85;
        ctx.fillRect(bx, by, bw, bh);
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgb(255 255 255 / 0.28)';
        ctx.fillRect(bx, by, bw, 3);
        ctx.fillStyle = 'rgb(0 0 0 / 0.35)';
        ctx.fillRect(bx + bw - 5, by, 5, bh);

        ctx.fillStyle = '#0c0e12';
        ctx.font = '700 10px ui-sans-serif, sans-serif';
        ctx.fillText(blk.patternName || 'Pat', bx + 5, by + 19);
      });
    });

    // 3. Playhead Cursor & Ruler Cap in Song Mode
    if (store.playbackMode === 'song' && songPlayStep >= 0) {
      const barPos = songPlayStep / 16;
      const px = TRACK_LABEL_W + barPos * BAR_W;
      ctx.fillStyle = '#22d37a';
      ctx.beginPath();
      ctx.moveTo(px - 6, HEADER_H - 12);
      ctx.lineTo(px + 6, HEADER_H - 12);
      ctx.lineTo(px, HEADER_H);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#22d37a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, HEADER_H);
      ctx.lineTo(px, height);
      ctx.stroke();
      ctx.lineWidth = 1;
    }
  }

  function findBlock(track, bar) {
    return (track.blocks || []).find((b) => bar >= b.bar && bar < b.bar + (b.length || 1));
  }

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (x < TRACK_LABEL_W) {
      if (y >= HEADER_H) {
        const laneIdx = Math.floor((y - HEADER_H) / ROW_H);
        const ch = store.channels[laneIdx];
        if (ch) {
          if (x >= TRACK_LABEL_W - 38 && x <= TRACK_LABEL_W - 22) {
            ch.muted = !ch.muted;
            engine.syncTracksFromStore();
            store.emit('mixer-changed');
          } else if (x >= TRACK_LABEL_W - 20 && x <= TRACK_LABEL_W - 4) {
            ch.solo = !ch.solo;
            engine.syncTracksFromStore();
            store.emit('mixer-changed');
          } else {
            store.selectedChannelIdx = laneIdx;
            store.emit('channels-changed');
          }
          render();
        }
      }
      return;
    }

    const bar = Math.max(0, Math.floor((x - TRACK_LABEL_W) / BAR_W));

    // Clicking top ruler seeks playback position cleanly
    if (y < HEADER_H) {
      engine.seekSongBar(bar);
      render();
      return;
    }

    const trackIdx = Math.floor((y - HEADER_H) / ROW_H);
    const tr = store.playlist.tracks[trackIdx];
    if (!tr) return;

    const existing = findBlock(tr, bar);
    if (event.button === 2) {
      if (existing) {
        store.pushUndo('Delete Playlist Block');
        tr.blocks = tr.blocks.filter((b) => b !== existing);
        store.emit('playlist-changed');
      }
      return;
    }

    if (event.shiftKey && existing) {
      const names = store.getPatternNames();
      const nextIdx = (names.indexOf(existing.patternName) + 1) % names.length;
      existing.patternName = names[nextIdx];
      store.emit('playlist-changed');
      return;
    }

    if (existing) {
      const blockRightPx = TRACK_LABEL_W + (existing.bar + (existing.length || 1)) * BAR_W;
      store.pushUndo('Adjust Playlist Block');
      if (blockRightPx - x <= 8) {
        dragAction = { type: 'resize', block: existing };
      } else {
        dragAction = { type: 'move', block: existing, offsetBar: bar - existing.bar };
      }
      canvas.setPointerCapture(event.pointerId);
      return;
    }

    // Place new 4-bar block painted with selected pattern
    store.pushUndo('Place Pattern Block');
    tr.blocks.push({ bar, length: 4, patternName: paintPattern });
    store.emit('playlist-changed');
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!dragAction) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const barFloat = (x - TRACK_LABEL_W) / BAR_W;
    if (dragAction.type === 'resize') {
      dragAction.block.length = Math.max(1, Math.round(barFloat - dragAction.block.bar));
    } else if (dragAction.type === 'move') {
      dragAction.block.bar = Math.max(0, Math.min((store.playlist.bars || 48) - 1, Math.floor(barFloat - dragAction.offsetBar)));
    }
    render();
  });

  canvas.addEventListener('pointerup', () => {
    if (dragAction) {
      dragAction = null;
      store.emit('playlist-changed');
    }
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  paintSelect.addEventListener('change', () => {
    paintPattern = paintSelect.value;
    syncPatternChoices();
  });

  newPatBtn.addEventListener('click', () => {
    const created = store.clonePattern(paintPattern);
    if (created) {
      paintPattern = created;
      showToast(`Created ${created}`, 'ok');
    }
  });

  addTrackBtn?.addEventListener('click', () => {
    const n = store.channels.length + 1;
    store.addChannel({ id: 'rhodes', name: `Track ${n}`, type: 'synth', instrument: 'rhodes', color: '#38bdf8', steps: [] });
    showToast(`Added Track ${n}`, 'ok');
  });

  arrangeBtn.addEventListener('click', () => {
    store.pushUndo('Auto-Arrange Song');
    aiClient.autoArrangeSong();
    showToast('Arranged 48-bar song blocks into Song Mode', 'ok');
  });

  clearBtn.addEventListener('click', () => {
    store.pushUndo('Clear Playlist');
    store.playlist.tracks.forEach((tr) => { tr.blocks = []; });
    store.emit('playlist-changed');
    showToast('Cleared Playlist arrangement');
  });

  engine.onStep((_step, songStep) => {
    songPlayStep = songStep;
    render();
  });
  store.on('playlist-changed', render);
  store.on('pattern-changed', () => { paintPattern = store.activePattern; syncPatternChoices(); render(); });
  store.on('channels-changed', render);
  store.on('reset', () => { syncPatternChoices(); render(); });

  syncPatternChoices();
  render();
  return { render };
}
