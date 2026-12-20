/**
 * BeYou Studio — Top Transport, Pattern Bank, File Actions & Soft Reboot Controller
 */
import { bindSlider, syncSlider, showToast, setStatusHint, STARTER_KITS, RACK_ERAS } from './utils.js';

const LOCAL_SESSIONS_KEY = 'beyou_studio_sessions_v1';

export function initTransportUI({ store, engine, exporter, aiClient, onSelectTab }) {
  const btnPlay = document.getElementById('btn-play');
  const btnStop = document.getElementById('btn-stop');
  const btnRec = document.getElementById('btn-rec');
  const btnMode = document.getElementById('btn-mode-toggle');
  const btnUndo = document.getElementById('btn-undo');
  const btnRedo = document.getElementById('btn-redo');
  const btnBpmDown = document.getElementById('btn-bpm-down');
  const btnBpmUp = document.getElementById('btn-bpm-up');
  const inputBpm = document.getElementById('input-bpm');
  const btnTap = document.getElementById('btn-tap-tempo');
  const inputSwing = document.getElementById('input-swing');
  const btnMetronome = document.getElementById('btn-metronome');
  const lcdClock = document.getElementById('lcd-clock');
  const selectPattern = document.getElementById('select-pattern');
  const btnClonePattern = document.getElementById('btn-clone-pattern');
  const selectBars = document.getElementById('select-bars');
  const inputMasterVol = document.getElementById('input-master-vol');
  const masterVuBar = document.getElementById('master-vu-bar');
  const titleInput = document.getElementById('project-title-input');
  const btnQuickStart = document.getElementById('btn-quick-start');
  const btnRackPresets = document.getElementById('btn-rack-presets');
  const btnSoftReboot = document.getElementById('btn-soft-reboot');
  const statusBadge = document.getElementById('backend-status-badge');

  const menuFile = document.getElementById('menu-file');
  const hiddenOpenInput = document.getElementById('hidden-open-project');
  const hiddenImportAudio = document.getElementById('hidden-import-audio');
  const dialogQuickStart = document.getElementById('dialog-quick-start');
  const rackEraFilters = document.getElementById('rack-era-filters');
  const quickStartGrid = document.getElementById('quick-start-grid');
  const dialogCloud = document.getElementById('dialog-cloud-projects');
  const cloudList = document.getElementById('cloud-projects-list');
  const btnCloudSave = document.getElementById('btn-cloud-save-now');

  const tapTimes = [];

  function syncHeaderFields() {
    titleInput.value = store.projectTitle;
    inputBpm.value = String(store.bpm);
    inputSwing.value = String(Math.round((store.swing || 0) * 100));
    syncSlider(inputSwing);
    inputMasterVol.value = String(store.masterVolume);
    syncSlider(inputMasterVol);
    selectBars.value = String(store.steps);
    btnMode.dataset.mode = store.playbackMode;
    btnMode.textContent = store.playbackMode === 'song' ? 'SONG' : 'PAT';
    btnMetronome.setAttribute('aria-pressed', String(!!store.metronome));
    btnUndo.disabled = store._undoStack.length === 0;
    btnRedo.disabled = store._redoStack.length === 0;
    syncPatternDropdown();
  }

  function syncPatternDropdown() {
    const names = store.getPatternNames();
    selectPattern.innerHTML = '';
    names.forEach((name) => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      selectPattern.appendChild(opt);
    });
    selectPattern.value = store.activePattern;
  }

  function formatLcd(step, songStep) {
    if (step < 0) {
      lcdClock.textContent = '001:01:1';
      return;
    }
    const isSong = store.playbackMode === 'song';
    const absoluteStep = isSong && songStep >= 0 ? songStep : step;
    const stepsPerBar = isSong ? 16 : (store.steps || 16);
    const bar = Math.floor(absoluteStep / stepsPerBar) + 1;
    const beat = Math.floor((absoluteStep % stepsPerBar) / 4) + 1;
    const tick = (absoluteStep % 4) + 1;
    lcdClock.textContent = `${String(bar).padStart(3, '0')}:${String(beat).padStart(2, '0')}:${tick}`;
  }

  // Play / Stop / Record / Mode
  btnPlay.addEventListener('click', async () => {
    await engine.toggle();
  });

  btnStop.addEventListener('click', () => {
    engine.stop();
    formatLcd(-1, -1);
  });

  btnRec.addEventListener('click', async () => {
    try {
      const recording = await exporter.toggleMicRecording((buffer, label) => {
        const idx = store.addChannel({
          name: label,
          type: 'audio',
          instrument: 'audio',
          color: '#38bdf8',
          audioBuffer: buffer,
          steps: [0],
        });
        store.selectedChannelIdx = idx;
        showToast(`Recorded ${label} added to Channel Rack`, 'ok');
      });
      btnRec.setAttribute('aria-pressed', String(recording));
      setStatusHint(recording ? 'Recording microphone... click Rec again to finish clip.' : 'Audio recording finished.');
    } catch (err) {
      btnRec.setAttribute('aria-pressed', 'false');
      showToast(`Microphone error: ${err?.message || 'Permission denied'}`, 'error');
    }
  });

  btnMode.addEventListener('click', () => {
    store.playbackMode = store.playbackMode === 'pattern' ? 'song' : 'pattern';
    syncHeaderFields();
    if (store.playbackMode === 'song' && !store.playlist.tracks.some((t) => t.blocks.length)) {
      showToast('Song Playlist is empty — switch to Playlist tab to place blocks or auto-arrange.', 'info');
    }
  });

  // BPM / Tap / Swing / Metronome
  function setBpm(nextBpm) {
    const bpm = Math.max(40, Math.min(260, Math.round(Number(nextBpm) || 140)));
    store.bpm = bpm;
    inputBpm.value = String(bpm);
    engine.setDelayTempo(bpm);
  }

  inputBpm.addEventListener('change', () => setBpm(inputBpm.value));
  btnBpmDown.addEventListener('click', () => setBpm(store.bpm - 1));
  btnBpmUp.addEventListener('click', () => setBpm(store.bpm + 1));

  btnTap.addEventListener('click', () => {
    const now = performance.now();
    if (tapTimes.length && now - tapTimes[tapTimes.length - 1] > 2200) {
      tapTimes.length = 0;
    }
    tapTimes.push(now);
    if (tapTimes.length > 6) tapTimes.shift();
    if (tapTimes.length >= 2) {
      let sum = 0;
      for (let i = 1; i < tapTimes.length; i++) sum += tapTimes[i] - tapTimes[i - 1];
      const avgMs = sum / (tapTimes.length - 1);
      setBpm(60000 / avgMs);
    }
  });

  bindSlider(inputSwing, (val) => {
    store.swing = Math.max(0, Math.min(0.75, val / 100));
  });

  btnMetronome.addEventListener('click', () => {
    store.metronome = !store.metronome;
    btnMetronome.setAttribute('aria-pressed', String(store.metronome));
  });

  // Undo / Redo / Title
  btnUndo.addEventListener('click', () => {
    const label = store.undo();
    if (label) showToast(`Undid: ${label}`);
  });

  btnRedo.addEventListener('click', () => {
    const label = store.redo();
    if (label) showToast(`Redid: ${label}`);
  });

  titleInput.addEventListener('change', () => {
    store.projectTitle = titleInput.value.trim() || 'Untitled Session';
    titleInput.value = store.projectTitle;
  });

  // Pattern Bank Controls
  selectPattern.addEventListener('change', () => {
    store.switchPattern(selectPattern.value);
  });

  btnClonePattern.addEventListener('click', () => {
    const created = store.clonePattern(store.activePattern);
    if (created) showToast(`Cloned into ${created}`, 'ok');
  });

  selectBars.addEventListener('change', () => {
    store.extendPattern(Number(selectBars.value), true);
  });

  // Master Volume & Live VU loop
  bindSlider(inputMasterVol, (val) => {
    engine.setMasterVolume(val);
  });

  function updateVuLoop() {
    if (masterVuBar) {
      const peak = engine.isPlaying || engine.initialized ? engine.getTrackPeak('master') : 0;
      masterVuBar.style.setProperty('--level', String((peak / 100).toFixed(3)));
    }
    requestAnimationFrame(updateVuLoop);
  }
  requestAnimationFrame(updateVuLoop);

  // Soft Reboot Audio Engine (without discarding user project)
  btnSoftReboot.addEventListener('click', async () => {
    await engine.softReboot({ preservePlayback: engine.isPlaying });
    formatLcd(-1, -1);
    const sr = engine.ctx?.sampleRate ? `${engine.ctx.sampleRate} Hz` : 'ready';
    showToast(`Audio engine reset (${engine.ctx?.state || 'running'} • ${sr})`, 'ok');
    setStatusHint(`Audio output active (${sr}) with current project intact.`);
  });

  // Era Racks & Starter Kits Dialog
  let selectedEra = 'All';

  function renderEraFilters() {
    if (!rackEraFilters) return;
    rackEraFilters.innerHTML = '';
    RACK_ERAS.forEach((era) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `era-filter-btn${era === selectedEra ? ' active' : ''}`;
      btn.setAttribute('aria-pressed', String(era === selectedEra));
      btn.textContent = era;
      btn.addEventListener('click', () => {
        selectedEra = era;
        renderEraFilters();
        renderRackCards();
      });
      rackEraFilters.appendChild(btn);
    });
  }

  function renderRackCards() {
    quickStartGrid.innerHTML = '';
    const filtered = selectedEra === 'All'
      ? STARTER_KITS
      : STARTER_KITS.filter((k) => k.era === selectedEra);
    filtered.forEach((kit) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'kit-card';
      const head = document.createElement('div');
      head.className = 'kit-card-head';
      const title = document.createElement('strong');
      title.textContent = kit.name;
      const eraTag = document.createElement('span');
      eraTag.className = 'kit-era-tag';
      eraTag.textContent = kit.era;
      head.append(title, eraTag);
      const desc = document.createElement('span');
      desc.textContent = kit.desc;
      card.append(head, desc);
      card.addEventListener('click', async () => {
        dialogQuickStart.close();
        await engine.resume();
        const res = aiClient.loadEraRack(kit);
        showToast(`Loaded ${kit.name} rack (${res?.bpm || store.bpm} BPM)`, 'ok');
      });
      quickStartGrid.appendChild(card);
    });
  }

  function populateQuickStart() {
    renderEraFilters();
    renderRackCards();
  }

  const openRacksModal = () => {
    populateQuickStart();
    dialogQuickStart.showModal();
  };

  btnQuickStart.addEventListener('click', openRacksModal);
  btnRackPresets?.addEventListener('click', openRacksModal);

  // Local Saved Sessions Dialog
  function getLocalSessions() {
    try {
      const raw = localStorage.getItem(LOCAL_SESSIONS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function saveLocalSessions(list) {
    try {
      localStorage.setItem(LOCAL_SESSIONS_KEY, JSON.stringify(list.slice(0, 20)));
    } catch (_) {}
  }

  function renderCloudSessions() {
    const list = getLocalSessions();
    cloudList.innerHTML = '';
    if (!list.length) {
      const empty = document.createElement('p');
      empty.className = 'dialog-desc';
      empty.textContent = 'No saved local sessions yet. Save this project to revisit it anytime.';
      cloudList.appendChild(empty);
      return;
    }
    list.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'cloud-row';
      const meta = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = item.title || 'Untitled';
      const info = document.createElement('div');
      info.className = 'ai-subtext';
      info.textContent = `${item.bpm || 140} BPM • ${new Date(item.savedAt).toLocaleString()}`;
      meta.append(strong, info);

      const actions = document.createElement('div');
      actions.className = 'pane-actions';
      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.className = 'tb-btn tb-accent';
      loadBtn.textContent = 'Load';
      loadBtn.addEventListener('click', () => {
        store.fromJSON(item.data);
        dialogCloud.close();
        showToast(`Loaded "${item.title}"`, 'ok');
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'tb-btn';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        const next = getLocalSessions();
        next.splice(idx, 1);
        saveLocalSessions(next);
        renderCloudSessions();
      });
      actions.append(loadBtn, delBtn);
      row.append(meta, actions);
      cloudList.appendChild(row);
    });
  }

  btnCloudSave.addEventListener('click', () => {
    const list = getLocalSessions();
    list.unshift({
      title: store.projectTitle,
      bpm: store.bpm,
      savedAt: Date.now(),
      data: store.toJSON(),
    });
    saveLocalSessions(list);
    renderCloudSessions();
    showToast(`Saved "${store.projectTitle}" to studio vault`, 'ok');
  });

  // File Actions (Shared between Popover, Shortcuts & Electron Menu)
  async function handleFileAction(action) {
    if (menuFile && typeof menuFile.hidePopover === 'function') {
      try { menuFile.hidePopover(); } catch (_) {}
    }

    switch (action) {
      case 'new':
        engine.stop();
        store.pushUndo('New Project');
        store.reset(true);
        showToast('Started fresh session');
        break;

      case 'open':
        if (window.electronAPI?.openProjectDialog) {
          const res = await window.electronAPI.openProjectDialog();
          if (res?.content) {
            store.fromJSON(JSON.parse(res.content));
            showToast(`Opened ${res.fileName || 'project'}`, 'ok');
          }
        } else {
          hiddenOpenInput.click();
        }
        break;

      case 'save': {
        const json = JSON.stringify(store.toJSON(), null, 2);
        const safeName = `${(store.projectTitle || 'Session').replace(/[^a-z0-9-_]/gi, '_')}.beyou`;
        if (window.electronAPI?.saveProject) {
          const saved = await window.electronAPI.saveProject(json, safeName);
          if (saved?.success) showToast(`Saved ${safeName}`, 'ok');
        } else {
          const blob = new Blob([json], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = safeName;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          showToast(`Downloaded ${safeName}`, 'ok');
        }
        break;
      }

      case 'cloud':
        renderCloudSessions();
        dialogCloud.showModal();
        break;

      case 'import-audio':
        if (window.electronAPI?.importAudioDialog) {
          const audioRes = await window.electronAPI.importAudioDialog();
          if (audioRes?.dataBase64) {
            const bytes = Uint8Array.from(atob(audioRes.dataBase64), (c) => c.charCodeAt(0));
            const buffer = await exporter.decodeAudio(bytes.buffer);
            store.addChannel({
              name: audioRes.fileName.replace(/\.[^.]+$/, ''),
              type: 'audio',
              instrument: 'audio',
              color: '#38bdf8',
              audioBuffer: buffer,
              steps: [0],
            });
            showToast(`Imported ${audioRes.fileName}`, 'ok');
          }
        } else {
          hiddenImportAudio.click();
        }
        break;

      case 'export-wav':
        showToast('Rendering WAV mixdown...');
        await exporter.exportMix(4);
        showToast('WAV mixdown ready', 'ok');
        break;

      case 'export-stems': {
        showToast('Rendering individual track stems...');
        const count = await exporter.exportStems(4);
        showToast(`Exported ${count} WAV stem files`, 'ok');
        break;
      }

      case 'quick-start':
        populateQuickStart();
        dialogQuickStart.showModal();
        break;

      case 'reset-audio':
        btnSoftReboot.click();
        break;
    }
  }

  menuFile.addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-file-action]');
    if (!btn) return;
    handleFileAction(btn.dataset.fileAction);
  });

  hiddenOpenInput.addEventListener('change', async () => {
    const file = hiddenOpenInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      store.fromJSON(JSON.parse(text));
      showToast(`Opened ${file.name}`, 'ok');
    } catch (err) {
      showToast(`Invalid project file: ${err.message}`, 'error');
    } finally {
      hiddenOpenInput.value = '';
    }
  });

  hiddenImportAudio.addEventListener('change', async () => {
    const file = hiddenImportAudio.files?.[0];
    if (!file) return;
    try {
      const buffer = await exporter.decodeAudio(file);
      store.addChannel({
        name: file.name.replace(/\.[^.]+$/, ''),
        type: 'audio',
        instrument: 'audio',
        color: '#38bdf8',
        audioBuffer: buffer,
        steps: [0],
      });
      showToast(`Imported audio sample: ${file.name}`, 'ok');
    } catch (err) {
      showToast(`Could not decode audio: ${err.message}`, 'error');
    } finally {
      hiddenImportAudio.value = '';
    }
  });

  // Backend Health Check (safe GET /health, never logs 401 errors)
  async function checkBackendHealth() {
    try {
      const res = await fetch('/health', { cache: 'no-store' });
      if (res.ok) {
        statusBadge.dataset.state = 'online';
        statusBadge.textContent = 'AI Online';
      } else {
        statusBadge.dataset.state = 'offline';
        statusBadge.textContent = 'Local';
      }
    } catch (_) {
      statusBadge.dataset.state = 'offline';
      statusBadge.textContent = 'Local';
    }
  }
  checkBackendHealth();

  // Engine & Store Reactive Listeners
  engine.onStep((step, songStep) => formatLcd(step, songStep));
  store.on('transport', ({ playing }) => {
    btnPlay.setAttribute('aria-pressed', String(!!playing));
    btnPlay.textContent = playing ? 'Pause' : 'Play';
    if (!playing) formatLcd(-1, -1);
  });
  store.on('reset', syncHeaderFields);
  store.on('pattern-changed', syncHeaderFields);
  store.on('channels-changed', syncHeaderFields);
  store.on('history-changed', syncHeaderFields);
  store.on('rack-changed', syncHeaderFields);
  store.on('mixer-changed', syncHeaderFields);

  syncHeaderFields();

  // Electron Menu Listeners if running in Desktop wrapper
  if (window.electronAPI) {
    window.electronAPI.onMenuAction?.((action) => {
      if (action === 'toggle-play') btnPlay.click();
      else if (action === 'undo') btnUndo.click();
      else if (action === 'redo') btnRedo.click();
      else if (action === 'audio-device-wake') {
        engine.softReboot({ preservePlayback: engine.isPlaying }).catch(() => {});
      }
      else handleFileAction(action);
    });
    window.electronAPI.onMenuTab?.((tabId) => onSelectTab?.(tabId));
    window.electronAPI.onLoadProject?.((payload) => {
      if (payload?.content) {
        store.fromJSON(JSON.parse(payload.content));
        showToast(`Loaded ${payload.fileName || 'project'}`, 'ok');
      }
    });
    window.electronAPI.onAudioImported?.(async (payload) => {
      if (payload?.dataBase64) {
        const bytes = Uint8Array.from(atob(payload.dataBase64), (c) => c.charCodeAt(0));
        const buffer = await exporter.decodeAudio(bytes.buffer);
        store.addChannel({
          name: (payload.fileName || 'Sample').replace(/\.[^.]+$/, ''),
          type: 'audio',
          instrument: 'audio',
          color: '#38bdf8',
          audioBuffer: buffer,
          steps: [0],
        });
        showToast(`Imported ${payload.fileName}`, 'ok');
      }
    });
  }

  return { handleFileAction };
}
