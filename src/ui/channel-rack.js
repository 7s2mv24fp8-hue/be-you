/**
 * BeYou Studio — Hardware FL-Style Channel Rack & Step Sequencer
 */
import { INSTRUMENT_CATEGORIES, INSTRUMENT_PRESETS } from '../state.js';
import { showToast, setStatusHint } from './utils.js';

export function initChannelRackUI({ store, engine, onSelectTab }) {
  const rowsContainer = document.getElementById('rack-rows');
  const patternBadge = document.getElementById('rack-pattern-badge');
  const btnClearPattern = document.getElementById('btn-clear-pattern');
  const menuAddChannel = document.getElementById('menu-add-channel');

  const chActionMenu = document.createElement('div');
  chActionMenu.id = 'menu-channel-actions';
  chActionMenu.setAttribute('popover', 'auto');
  chActionMenu.className = 'studio-menu';
  chActionMenu.setAttribute('role', 'menu');
  chActionMenu.innerHTML = `
    <button type="button" role="menuitem" data-ch-action="piano-roll">Open in Piano Roll</button>
    <button type="button" role="menuitem" data-ch-action="fill-2">Fill Each 2 Steps</button>
    <button type="button" role="menuitem" data-ch-action="fill-4">Fill Each 4 Steps</button>
    <button type="button" role="menuitem" data-ch-action="random">Randomize Steps</button>
    <button type="button" role="menuitem" data-ch-action="clear">Clear Steps</button>
    <hr class="menu-sep">
    <button type="button" role="menuitem" data-ch-action="delete">Delete Channel</button>
  `;
  document.body.appendChild(chActionMenu);
  let targetChannelIdx = 0;

  chActionMenu.addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-ch-action]');
    if (!btn) return;
    try { chActionMenu.hidePopover(); } catch (_) {}

    const ch = store.channels[targetChannelIdx];
    if (!ch) return;
    const action = btn.dataset.chAction;

    if (action === 'piano-roll') {
      store.selectedChannelIdx = targetChannelIdx;
      store.emit('channels-changed');
      onSelectTab('piano-roll');
    } else if (action === 'fill-2') {
      store.pushUndo(`Fill 2 Steps (${ch.name})`);
      ch.steps = ch.steps.map((_, i) => i % 2 === 0);
      store.emit('rack-changed');
    } else if (action === 'fill-4') {
      store.pushUndo(`Fill 4 Steps (${ch.name})`);
      ch.steps = ch.steps.map((_, i) => i % 4 === 0);
      store.emit('rack-changed');
    } else if (action === 'random') {
      store.pushUndo(`Randomize (${ch.name})`);
      const density = ch.type === 'drum' ? 0.35 : 0.25;
      ch.steps = ch.steps.map(() => Math.random() < density);
      store.emit('rack-changed');
    } else if (action === 'clear') {
      store.pushUndo(`Clear (${ch.name})`);
      ch.steps.fill(false);
      ch.notes = [];
      store.emit('rack-changed');
    } else if (action === 'delete') {
      if (store.channels.length <= 1) {
        showToast('At least one channel must remain', 'error');
        return;
      }
      store.removeChannel(targetChannelIdx);
      showToast(`Removed ${ch.name}`);
    }
  });

  function renderAddMenu() {
    menuAddChannel.innerHTML = '';
    INSTRUMENT_CATEGORIES.forEach((cat, idx) => {
      if (idx > 0) {
        const sep = document.createElement('hr');
        sep.className = 'menu-sep';
        menuAddChannel.appendChild(sep);
      }
      const head = document.createElement('div');
      head.className = 'menu-group-label';
      head.textContent = cat.label;
      menuAddChannel.appendChild(head);

      INSTRUMENT_PRESETS.filter((p) => p.category === cat.id).forEach((preset) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('role', 'menuitem');
        const label = document.createElement('span');
        label.textContent = preset.name;
        const tag = document.createElement('span');
        tag.className = 'kit-era-tag';
        tag.textContent = preset.era || preset.type;
        btn.append(label, tag);
        btn.addEventListener('click', () => {
          try { menuAddChannel.hidePopover(); } catch (_) {}
          store.addChannel(preset);
          showToast(`Added ${preset.name}`, 'ok');
        });
        menuAddChannel.appendChild(btn);
      });
    });
  }
  renderAddMenu();

  btnClearPattern.addEventListener('click', () => {
    store.pushUndo('Clear Active Pattern');
    store.channels.forEach((ch) => {
      ch.steps.fill(false);
      ch.notes = [];
    });
    store.emit('rack-changed');
    showToast(`Cleared ${store.activePattern}`);
  });

  function render() {
    patternBadge.textContent = store.activePattern;
    rowsContainer.innerHTML = '';

    store.channels.forEach((ch, chIdx) => {
      const row = document.createElement('div');
      row.className = 'rack-row';
      row.setAttribute('role', 'listitem');
      if (chIdx === store.selectedChannelIdx) row.classList.add('selected');
      row.style.setProperty('--ch-color', ch.color || '#ff881a');

      const meta = document.createElement('div');
      meta.className = 'rack-ch-meta';

      // Iconic FL Green Mute LED + Solo toggle + Micro Pan/Vol Sliders
      const ledBtn = document.createElement('button');
      ledBtn.type = 'button';
      ledBtn.className = `rack-led-btn${ch.muted ? ' muted' : ''}`;
      ledBtn.title = `Mute / Unmute ${ch.name}`;
      ledBtn.setAttribute('aria-label', `Toggle ${ch.name} mute`);
      ledBtn.setAttribute('aria-pressed', String(!ch.muted));
      ledBtn.addEventListener('click', () => {
        ch.muted = !ch.muted;
        engine.syncTracksFromStore();
        store.emit('mixer-changed');
        render();
      });

      const soloBtn = document.createElement('button');
      soloBtn.type = 'button';
      soloBtn.className = `rack-ms-btn${ch.solo ? ' soloed' : ''}`;
      soloBtn.textContent = 'S';
      soloBtn.title = `Solo ${ch.name}`;
      soloBtn.setAttribute('aria-pressed', String(!!ch.solo));
      soloBtn.addEventListener('click', () => {
        ch.solo = !ch.solo;
        engine.syncTracksFromStore();
        store.emit('mixer-changed');
        render();
      });

      const microMix = document.createElement('div');
      microMix.className = 'rack-micro-mix';

      const panSlider = document.createElement('input');
      panSlider.type = 'range';
      panSlider.className = 'rack-micro-slider';
      panSlider.min = '-1';
      panSlider.max = '1';
      panSlider.step = '0.05';
      panSlider.value = String(ch.pan || 0);
      panSlider.title = `${ch.name} Pan`;
      panSlider.setAttribute('aria-label', `${ch.name} pan`);
      panSlider.addEventListener('input', () => {
        ch.pan = Number(panSlider.value);
        engine.syncTracksFromStore();
      });

      const volSlider = document.createElement('input');
      volSlider.type = 'range';
      volSlider.className = 'rack-micro-slider';
      volSlider.min = '0';
      volSlider.max = '1.2';
      volSlider.step = '0.02';
      volSlider.value = String(ch.volume ?? 0.85);
      volSlider.title = `${ch.name} Volume`;
      volSlider.setAttribute('aria-label', `${ch.name} volume`);
      volSlider.addEventListener('input', () => {
        ch.volume = Number(volSlider.value);
        engine.syncTracksFromStore();
      });

      microMix.append(panSlider, volSlider);

      const chBtn = document.createElement('button');
      chBtn.type = 'button';
      chBtn.className = 'rack-ch-btn';
      chBtn.title = `Select ${ch.name} -> Piano Roll`;
      const nameSpan = document.createElement('span');
      nameSpan.className = 'rack-ch-name';
      nameSpan.textContent = ch.name;
      chBtn.appendChild(nameSpan);
      chBtn.addEventListener('click', async () => {
        store.selectedChannelIdx = chIdx;
        await engine.resume();
        engine.triggerChannel(ch, engine.ctx?.currentTime || 0, 0.85, {
          trackIdx: chIdx,
          midi: ch.notes?.[0]?.midi || 60,
          duration: 0.25,
        });
        store.emit('channels-changed');
        onSelectTab('piano-roll');
        setStatusHint(`Editing ${ch.name} in Piano Roll.`);
      });

      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'rack-more-btn';
      moreBtn.textContent = '...';
      moreBtn.title = `Options for ${ch.name}`;
      moreBtn.addEventListener('click', (event) => {
        targetChannelIdx = chIdx;
        if (typeof chActionMenu.showPopover === 'function') {
          const rect = moreBtn.getBoundingClientRect();
          chActionMenu.style.position = 'fixed';
          chActionMenu.style.top = `${Math.min(window.innerHeight - 220, rect.bottom + 4)}px`;
          chActionMenu.style.left = `${Math.min(window.innerWidth - 200, rect.left)}px`;
          chActionMenu.showPopover({ source: event.currentTarget });
        }
      });

      meta.append(ledBtn, soloBtn, microMix, chBtn, moreBtn);

      const stepGrid = document.createElement('div');
      stepGrid.className = 'step-grid';
      stepGrid.style.setProperty('--step-cols', String(store.steps));

      for (let s = 0; s < store.steps; s++) {
        const pad = document.createElement('button');
        pad.type = 'button';
        pad.className = `step-pad${ch.steps[s] ? ' active' : ''}`;
        pad.dataset.step = String(s);
        pad.setAttribute('aria-label', `${ch.name} step ${s + 1}`);
        pad.setAttribute('aria-pressed', String(!!ch.steps[s]));

        pad.addEventListener('click', async () => {
          store.pushUndo(`Toggle ${ch.name} Step`);
          const next = !ch.steps[s];
          ch.steps[s] = next;
          if (ch.type !== 'drum') {
            if (next && !ch.notes.some((n) => Math.floor(n.step) === s)) {
              const defaultMidi = ch.instrument === '808' ? 36 : (ch.instrument === 'rhodes' || ch.instrument === 'piano' ? 60 : 72);
              ch.notes.push({ step: s, midi: defaultMidi, length: 2, velocity: ch.velocity[s] ?? 0.82 });
            } else if (!next) {
              ch.notes = ch.notes.filter((n) => Math.floor(n.step) !== s);
            }
          }
          if (next) {
            await engine.resume();
            engine.triggerChannel(ch, engine.ctx?.currentTime || 0, ch.velocity[s] ?? 0.85, {
              trackIdx: chIdx,
              midi: ch.notes?.find((n) => Math.floor(n.step) === s)?.midi || 60,
              duration: 0.22,
            });
          }
          store.emit('rack-changed');
        });

        pad.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          if (!ch.steps[s]) return;
          store.pushUndo(`Erase ${ch.name} Step`);
          ch.steps[s] = false;
          ch.notes = ch.notes.filter((n) => Math.floor(n.step) !== s);
          store.emit('rack-changed');
        });

        stepGrid.appendChild(pad);
      }

      row.append(meta, stepGrid);
      rowsContainer.appendChild(row);
    });
  }

  function renderInspector() {
    const box = document.getElementById('rack-sound-inspector');
    if (!box) return;
    const idx = Math.max(0, Math.min(store.channels.length - 1, store.selectedChannelIdx || 0));
    const ch = store.channels[idx];
    if (!ch) { box.innerHTML = ''; return; }

    box.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'inspector-head';
    const title = document.createElement('strong');
    title.textContent = `SOUND: ${ch.name}`;

    const voiceSel = document.createElement('select');
    voiceSel.id = 'insp-voice-select';
    voiceSel.className = 'tb-select';
    voiceSel.setAttribute('aria-label', 'Channel Instrument Voice');
    INSTRUMENT_PRESETS.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.name} (${p.category})`;
      voiceSel.appendChild(opt);
    });
    voiceSel.value = ch.instrument || 'kick';
    voiceSel.addEventListener('change', () => {
      const preset = INSTRUMENT_PRESETS.find((p) => p.id === voiceSel.value);
      if (!preset) return;
      store.pushUndo(`Swap ${ch.name} Voice`);
      ch.instrument = preset.id;
      ch.type = preset.type;
      ch.color = preset.color;
      engine.syncTracksFromStore();
      store.emit('channels-changed');
      showToast(`${ch.name} -> ${preset.name}`, 'ok');
    });

    const testBtn = document.createElement('button');
    testBtn.type = 'button';
    testBtn.id = 'insp-test-btn';
    testBtn.className = 'pane-action-btn accent';
    testBtn.textContent = 'Test';
    testBtn.addEventListener('click', async () => {
      await engine.resume();
      engine.triggerChannel(ch, engine.ctx?.currentTime || 0, 0.9, {
        trackIdx: idx,
        midi: ch.notes?.[0]?.midi || (ch.type === 'drum' ? 60 : (ch.instrument === '808' ? 36 : 60)),
        duration: 0.45,
      });
    });

    head.append(title, voiceSel, testBtn);

    const grid = document.createElement('div');
    grid.className = 'inspector-grid';

    const mkCtrl = (label, id, min, max, step, val, fmt, onChange) => {
      const wrap = document.createElement('label');
      wrap.className = 'insp-ctrl';
      const top = document.createElement('div');
      top.className = 'insp-ctrl-top';
      const sp = document.createElement('span');
      sp.textContent = label;
      const out = document.createElement('output');
      out.textContent = fmt(val);
      top.append(sp, out);
      const inp = document.createElement('input');
      inp.type = 'range';
      inp.id = id;
      inp.className = 'studio-slider';
      inp.min = String(min);
      inp.max = String(max);
      inp.step = String(step);
      inp.value = String(val);
      inp.addEventListener('input', () => {
        const num = Number(inp.value);
        out.textContent = fmt(num);
        onChange(num);
      });
      wrap.append(top, inp);
      return wrap;
    };

    const fmtHz = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}Hz`);
    grid.append(
      mkCtrl('PITCH', 'insp-pitch', -12, 12, 1, ch.pitchShift || 0, (v) => `${v > 0 ? '+' : ''}${Math.round(v)}st`, (v) => { ch.pitchShift = v; }),
      mkCtrl('CUT', 'insp-cutoff', 200, 18000, 100, ch.filterFreq ?? 18000, fmtHz, (v) => { ch.filterFreq = v; engine.syncTracksFromStore(); }),
      mkCtrl('DECAY', 'insp-decay', 0.3, 2.5, 0.05, ch.decayScale ?? 1.0, (v) => `${v.toFixed(1)}x`, (v) => { ch.decayScale = v; }),
      mkCtrl('DRIVE', 'insp-drive', 0, 1, 0.02, ch.drive || 0, (v) => `${Math.round(v * 100)}%`, (v) => { ch.drive = v; engine.syncTracksFromStore(); }),
      mkCtrl('REV', 'insp-rev', 0, 1, 0.02, ch.reverbSend || 0, (v) => `${Math.round(v * 100)}%`, (v) => { ch.reverbSend = v; engine.syncTracksFromStore(); }),
      mkCtrl('DLY', 'insp-dly', 0, 1, 0.02, ch.delaySend || 0, (v) => `${Math.round(v * 100)}%`, (v) => { ch.delaySend = v; engine.syncTracksFromStore(); }),
    );
    box.append(head, grid);
  }

  function updatePlayhead(step) {
    const pads = rowsContainer.querySelectorAll('.step-pad');
    pads.forEach((pad) => {
      pad.classList.toggle('playhead', Number(pad.dataset.step) === step);
    });
  }

  engine.onStep((step) => updatePlayhead(step));
  store.on('rack-changed', () => { render(); renderInspector(); });
  store.on('channels-changed', () => { render(); renderInspector(); });
  store.on('pattern-changed', () => { render(); renderInspector(); });
  store.on('mixer-changed', () => { render(); renderInspector(); });
  store.on('reset', () => { render(); renderInspector(); });

  render();
  renderInspector();
  return { render, renderInspector };
}
