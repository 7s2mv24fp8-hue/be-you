/**
 * FL Studio Clone — Playlist
 * Pattern arrangement on a timeline canvas
 */

class Playlist {
  constructor(canvasEl, labelsEl, sequencer) {
    this.canvas = canvasEl;
    this.labelsEl = labelsEl;
    this.sequencer = sequencer;
    this.ctx = canvasEl.getContext('2d');

    // Grid config
    this.trackH = 32;
    this.cellW  = 48;  // pixels per bar (1 bar = 1 pattern block)
    this.bars   = 48;  // total bars in playlist (48 bars for full songs)
    this.tracks = [];  // [{name, color, blocks: [{bar, length}]}]
    this.sectionMarkers = []; // [{bar, length, name, color, borderColor}]

    this.tool = 'draw';
    this.isDragging = false;
    this.playPosition = 0; // current bar (float)
    this.isLooping = false;
    this.loopStart = 0;
    this.loopEnd = 8;

    this._initTracks();
    this._initCanvas();
    this._renderLabels();
    this._attachEvents();
    this.render();
  }

  _initTracks() {
    this.tracks = this.sequencer.channels.map(ch => ({
      name: ch.name,
      color: ch.color,
      blocks: [],
    }));
    // Add some default blocks safely
    if (this.tracks[0]) this.tracks[0].blocks = [{bar: 0, length: 4}, {bar: 4, length: 4}];
    if (this.tracks[1]) this.tracks[1].blocks = [{bar: 0, length: 4}];
    if (this.tracks[2]) this.tracks[2].blocks = [{bar: 0, length: 4}, {bar: 4, length: 4}];
    if (this.tracks[4]) this.tracks[4].blocks = [{bar: 0, length: 4}];
    if (this.tracks[6]) this.tracks[6].blocks = [{bar: 2, length: 2}];
    if (this.tracks[7]) this.tracks[7].blocks = [{bar: 0, length: 4}];
  }

  syncWithChannels() {
    const existingMap = new Map();
    this.tracks.forEach(t => existingMap.set(t.name, t.blocks));

    this.tracks = this.sequencer.channels.map(ch => ({
      name: ch.name,
      color: ch.color,
      blocks: existingMap.get(ch.name) || (ch.type === 'audio' ? [{ bar: 0, length: 4 }] : []),
    }));

    this._initCanvas();
    this._renderLabels();
    this.render();
  }

  _initCanvas() {
    const h = this.tracks.length * this.trackH;
    const w = this.bars * this.cellW;
    this.canvas.width = w;
    this.canvas.height = h;
  }

  _renderLabels() {
    this.labelsEl.innerHTML = '';
    this.tracks.forEach((track, i) => {
      const label = document.createElement('div');
      label.className = 'pl-track-label';
      label.style.height = `${this.trackH}px`;

      const dot = document.createElement('div');
      dot.className = 'pl-track-dot';
      dot.style.background = track.color;

      const name = document.createElement('span');
      name.textContent = track.name;

      label.appendChild(dot);
      label.appendChild(name);
      this.labelsEl.appendChild(label);
    });
  }

  render() {
    const ctx = this.ctx;
    const { bars, cellW, trackH, tracks } = this;
    const w = bars * cellW;
    const h = tracks.length * trackH;

    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, w, h);

    // Track rows
    tracks.forEach((track, ti) => {
      const y = ti * trackH;

      // Alternating row backgrounds
      ctx.fillStyle = ti % 2 === 0 ? '#1a1a1a' : '#1e1e1e';
      ctx.fillRect(0, y, w, trackH);

      // Track separator
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y + trackH);
      ctx.lineTo(w, y + trackH);
      ctx.stroke();

      // Pattern blocks
      track.blocks.forEach(block => {
        const x = block.bar * cellW;
        const bw = block.length * cellW - 2;
        const bh = trackH - 4;
        const by = y + 2;

        // Block glow
        ctx.shadowColor = track.color;
        ctx.shadowBlur = 8;

        // Block fill
        const grad = ctx.createLinearGradient(x, by, x, by + bh);
        grad.addColorStop(0, this._lightenColor(track.color, 20));
        grad.addColorStop(1, track.color);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, by, bw, bh, 3);
        ctx.fill();

        ctx.shadowBlur = 0;

        // Highlight top edge
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(x, by, bw, 2);

        // Pattern mini waveform visualization
        this._drawMiniWave(ctx, track, x, by, bw, bh);

        // Block label (show track + Pattern tag when assigned)
        const labelText = block.patternName ? `${track.name} [${block.patternName.replace('Pattern ', '')}]` : track.name;
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.font = 'bold 9px Inter, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(labelText, x + 4, by + 12);

        // Resize grip handle on right edge of block
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(x + bw - 3, by + 3, 2, bh - 6);

        // Block border
        ctx.strokeStyle = 'rgba(255,255,255,0.15)';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.roundRect(x, by, bw, bh, 3);
        ctx.stroke();
      });
    });

    // Bar grid lines
    for (let b = 0; b <= bars; b++) {
      const x = b * cellW;
      ctx.strokeStyle = b % 4 === 0 ? '#333' : '#222';
      ctx.lineWidth = b % 4 === 0 ? 1 : 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();

      // Bar markers (clean visual tick marks, no numbers)
      if (b < bars && b % 4 === 0) {
        ctx.fillStyle = 'rgba(255, 119, 0, 0.6)';
        ctx.fillRect(x, 0, 1.5, 6);
      }
    }

    // Loop region
    if (this.isLooping) {
      const lx = this.loopStart * cellW;
      const lw = (this.loopEnd - this.loopStart) * cellW;
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(lx, 0, lw, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 1;
      ctx.strokeRect(lx, 0, lw, h);
    }

    // Section Markers
    if (this.sectionMarkers && this.sectionMarkers.length) {
      this.sectionMarkers.forEach(m => {
        const mx = m.bar * cellW;
        const mw = (m.length || 8) * cellW;
        ctx.fillStyle = m.color || 'rgba(255, 119, 0, 0.12)';
        ctx.fillRect(mx, 0, mw, 18);
        ctx.strokeStyle = m.borderColor || 'rgba(255, 119, 0, 0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(mx, 0, mw, 18);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 9px JetBrains Mono, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(m.name, mx + 6, 12);
      });
    }

    // Playhead
    const px = this.playPosition * cellW;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.shadowColor = 'rgba(255,255,255,0.4)';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Playhead triangle
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(px - 5, 0);
    ctx.lineTo(px + 5, 0);
    ctx.lineTo(px, 8);
    ctx.closePath();
    ctx.fill();
  }

  _drawMiniWave(ctx, track, x, y, w, h) {
    // Draw simple step pattern as mini bars
    const seqCh = this.sequencer.channels.find(c => c.name === track.name);
    if (!seqCh) return;
    const steps = seqCh.steps;
    const stepW = w / steps.length;
    const maxH = h * 0.5;

    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    steps.forEach((on, i) => {
      if (on) {
        const sx = x + i * stepW;
        const vel = seqCh.velocity[i] || 0.8;
        const sh = maxH * vel;
        ctx.fillRect(sx, y + h - sh - 2, stepW - 1, sh);
      }
    });
  }

  _lightenColor(hex, amount) {
    const num = parseInt(hex.replace('#', ''), 16);
    const r = Math.min(255, (num >> 16) + amount);
    const g = Math.min(255, ((num >> 8) & 0xff) + amount);
    const b = Math.min(255, (num & 0xff) + amount);
    return `rgb(${r},${g},${b})`;
  }

  // ── Events ────────────────────────────────────────────────────
  _attachEvents() {
    let dragState = null; // { mode: 'move' | 'resize' | 'draw', trackIdx, block, offsetBars }

    const findBlockHit = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const track = Math.floor(y / this.trackH);
      const exactBar = x / this.cellW;
      const bar = Math.floor(exactBar);
      if (track < 0 || track >= this.tracks.length) return { track, bar, exactBar, block: null, isResizeEdge: false };
      const t = this.tracks[track];
      const block = (t.blocks || []).find(b => exactBar >= b.bar && exactBar < b.bar + (b.length || 1)) || null;
      const isResizeEdge = block ? ((block.bar + (block.length || 1)) * this.cellW - x <= 10) : false;
      return { track, bar, exactBar, block, isResizeEdge };
    };

    const handleDown = (clientX, clientY, isAlt, isShift) => {
      const rect = this.canvas.getBoundingClientRect();
      const y = clientY - rect.top;
      if (y <= 14 || isAlt) {
        const x = Math.max(0, clientX - rect.left);
        const bar = Math.min(this.bars, x / this.cellW);
        this.seek(bar);
        return;
      }

      const hit = findBlockHit(clientX, clientY);
      if (hit.track < 0 || hit.track >= this.tracks.length || hit.bar < 0 || hit.bar >= this.bars) return;

      if (this.tool === 'erase') {
        this.sequencer?.pushUndo?.('Remove Playlist Block');
        this._removeBlockAt({ clientX, clientY });
        this.isDragging = true;
        dragState = { mode: 'erase' };
        return;
      }

      if (hit.block) {
        this.sequencer?.pushUndo?.('Edit Playlist Block');
        if (isShift) {
          // Shift-click cycles Pattern A -> B -> C -> D on an existing block
          const pats = ['Pattern A', 'Pattern B', 'Pattern C', 'Pattern D'];
          const curIdx = pats.indexOf(hit.block.patternName || 'Pattern A');
          hit.block.patternName = pats[(curIdx + 1) % pats.length];
          this.render();
          return;
        }
        this.isDragging = true;
        if (hit.isResizeEdge) {
          dragState = { mode: 'resize', block: hit.block };
        } else {
          dragState = { mode: 'move', block: hit.block, offsetBars: hit.bar - hit.block.bar, origBar: hit.block.bar };
        }
        return;
      }

      // Draw new block carrying currently selected sequencer patternName
      this.sequencer?.pushUndo?.('Place Playlist Block');
      this.isDragging = true;
      const patName = this.sequencer?.patternName || 'Pattern A';
      this.tracks[hit.track].blocks.push({ bar: hit.bar, length: 2, patternName: patName });
      dragState = { mode: 'draw', patName };
      this.render();
    };

    const handleMove = (clientX, clientY) => {
      if (!this.isDragging || !dragState) {
        const hit = findBlockHit(clientX, clientY);
        this.canvas.style.cursor = hit.isResizeEdge ? 'ew-resize' : (hit.block ? 'grab' : 'crosshair');
        return;
      }
      const { bar, track } = this._getGridPos({ clientX, clientY });
      const clampedBar = Math.max(0, Math.min(this.bars - 1, bar));
      if (dragState.mode === 'erase') {
        this._removeBlockAt({ clientX, clientY });
      } else if (dragState.mode === 'resize' && dragState.block) {
        const nextLen = Math.max(1, Math.min(this.bars - dragState.block.bar, clampedBar - dragState.block.bar + 1));
        if (nextLen !== dragState.block.length) {
          dragState.block.length = nextLen;
          this.render();
        }
      } else if (dragState.mode === 'move' && dragState.block) {
        const nextBar = Math.max(0, Math.min(this.bars - dragState.block.length, clampedBar - (dragState.offsetBars || 0)));
        if (nextBar !== dragState.block.bar) {
          dragState.block.bar = nextBar;
          this.render();
        }
      } else if (dragState.mode === 'draw') {
        if (track >= 0 && track < this.tracks.length && clampedBar >= 0) {
          const t = this.tracks[track];
          const existing = t.blocks.find(b => clampedBar >= b.bar && clampedBar < b.bar + b.length);
          if (!existing) {
            t.blocks.push({ bar: clampedBar, length: 2, patternName: dragState.patName || 'Pattern A' });
            this.render();
          }
        }
      }
    };

    this.canvas.addEventListener('mousedown', e => {
      e.preventDefault();
      if (e.button === 2) return;
      handleDown(e.clientX, e.clientY, e.altKey, e.shiftKey);
    });
    this.canvas.addEventListener('mousemove', e => {
      handleMove(e.clientX, e.clientY);
    });
    window.addEventListener('mouseup', () => {
      this.isDragging = false;
      dragState = null;
    });

    // Touch events for tablet/mobile
    this.canvas.addEventListener('touchstart', e => {
      if (e.touches.length > 0) {
        handleDown(e.touches[0].clientX, e.touches[0].clientY, false, false);
      }
    }, { passive: true });
    this.canvas.addEventListener('touchmove', e => {
      if (e.touches.length > 0) {
        handleMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });
    window.addEventListener('touchend', () => {
      this.isDragging = false;
      dragState = null;
    });

    this.canvas.addEventListener('contextmenu', e => {
      e.preventDefault();
      this.sequencer?.pushUndo?.('Remove Playlist Block');
      this._removeBlockAt(e);
    });
  }

  _getGridPos(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const bar = Math.floor(x / this.cellW);
    const track = Math.floor(y / this.trackH);
    return { bar, track };
  }

  _handleCanvasClick(e) {
    const { bar, track } = this._getGridPos(e);
    if (track < 0 || track >= this.tracks.length) return;
    if (bar < 0 || bar >= this.bars) return;

    if (this.tool === 'draw') {
      const t = this.tracks[track];
      const existing = t.blocks.find(b => bar >= b.bar && bar < b.bar + b.length);
      if (!existing) {
        t.blocks.push({ bar, length: 2, patternName: this.sequencer?.patternName || 'Pattern A' });
        this.render();
      }
    } else if (this.tool === 'erase') {
      this._removeBlockAt(e);
    }
  }

  _removeBlockAt(e) {
    const { bar, track } = this._getGridPos(e);
    if (track < 0 || track >= this.tracks.length) return;
    const t = this.tracks[track];
    t.blocks = t.blocks.filter(b => !(bar >= b.bar && bar < b.bar + b.length));
    this.render();
  }

  setTool(tool) { this.tool = tool; }

  seek(bar) {
    this.playPosition = Math.max(0, Math.min(this.bars, bar));
    if (this.sequencer) {
      this.sequencer.songStep = Math.floor(this.playPosition * 16);
      this.sequencer.currentStep = this.sequencer.songStep % this.sequencer.steps;
      if (window.app && typeof window.app._updatePositionDisplay === 'function') {
        const step = this.sequencer.songStep;
        const beat = Math.floor((step % 16) / 4) + 1;
        const subdiv = (step % 4) + 1;
        window.app._updatePositionDisplay(step, beat, subdiv);
      }
    }
    this.render();
  }

  updatePlayhead(bar) {
    this.playPosition = bar;
    this.render();
  }

  setBars(newBars) {
    this.bars = Math.max(16, parseInt(newBars, 10) || 48);
    this._initCanvas();
    this.render();
  }

  toggleLoop() {
    this.isLooping = !this.isLooping;
    this.render();
  }
}

window.Playlist = Playlist;
