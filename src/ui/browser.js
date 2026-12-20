/**
 * BeYou Studio — Left Instrument, Era Rack & Sample Browser
 */
import { INSTRUMENT_CATEGORIES, INSTRUMENT_PRESETS } from '../state.js';
import { STARTER_KITS, showToast } from './utils.js';

export function initBrowserUI({ store, engine, aiClient }) {
  const studioGrid = document.getElementById('studio-grid');
  const browserPane = document.getElementById('browser-pane');
  const btnToggle = document.getElementById('btn-toggle-browser');
  const btnShow = document.getElementById('btn-show-browser');
  const searchInput = document.getElementById('browser-search');
  const categorySelect = document.getElementById('browser-category');
  const content = document.getElementById('browser-content');

  let filterText = '';
  let activeCategory = 'all';

  function setCollapsed(collapsed) {
    browserPane.hidden = collapsed;
    studioGrid.classList.toggle('browser-collapsed', collapsed);
    btnToggle.setAttribute('aria-expanded', String(!collapsed));
    btnShow.hidden = !collapsed;
  }

  btnToggle.addEventListener('click', () => setCollapsed(true));
  btnShow.addEventListener('click', () => setCollapsed(false));

  searchInput.addEventListener('input', () => {
    filterText = searchInput.value.trim().toLowerCase();
    render();
  });

  categorySelect?.addEventListener('change', () => {
    activeCategory = categorySelect.value || 'all';
    render();
  });

  function renderSection(titleText, items) {
    if (!items.length) return null;
    const section = document.createElement('div');
    section.className = 'browser-group';
    const head = document.createElement('div');
    head.className = 'browser-group-head';
    head.textContent = titleText;
    section.appendChild(head);
    items.forEach((node) => section.appendChild(node));
    return section;
  }

  function buildInstrumentRow(preset) {
    const row = document.createElement('div');
    row.className = 'browser-item';

    const previewBtn = document.createElement('button');
    previewBtn.type = 'button';
    previewBtn.className = 'browser-item-btn';
    previewBtn.title = `Preview ${preset.name} (${preset.era || 'Studio'})`;
    const dot = document.createElement('span');
    dot.className = 'color-dot';
    dot.style.setProperty('--dot-color', preset.color);
    const label = document.createElement('span');
    label.textContent = preset.name;
    previewBtn.append(dot, label);

    previewBtn.addEventListener('click', async () => {
      await engine.resume();
      engine.triggerChannel(
        { type: preset.type, instrument: preset.id, name: preset.name, color: preset.color },
        engine.ctx?.currentTime || 0,
        0.85,
        { midi: preset.baseMidi || 60, duration: 0.35 }
      );
    });

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'browser-add-btn';
    addBtn.textContent = '+';
    addBtn.title = `Add ${preset.name} to Channel Rack`;
    addBtn.addEventListener('click', () => {
      store.addChannel(preset);
      showToast(`Added ${preset.name} channel`, 'ok');
    });

    row.append(previewBtn, addBtn);
    return row;
  }

  function render() {
    content.innerHTML = '';

    // 1. Instruments (filtered by search + category)
    if (activeCategory !== 'racks') {
      const matching = INSTRUMENT_PRESETS.filter((p) => {
        if (activeCategory !== 'all' && p.category !== activeCategory) return false;
        if (!filterText) return true;
        return (
          p.name.toLowerCase().includes(filterText) ||
          p.type.includes(filterText) ||
          (p.era || '').toLowerCase().includes(filterText) ||
          (p.category || '').toLowerCase().includes(filterText)
        );
      });

      if (activeCategory === 'all') {
        INSTRUMENT_CATEGORIES.forEach((cat) => {
          const rows = matching.filter((p) => p.category === cat.id).map(buildInstrumentRow);
          const sec = renderSection(cat.label, rows);
          if (sec) content.appendChild(sec);
        });
      } else {
        const catMeta = INSTRUMENT_CATEGORIES.find((c) => c.id === activeCategory);
        const sec = renderSection(catMeta?.label || 'Instruments', matching.map(buildInstrumentRow));
        if (sec) content.appendChild(sec);
      }
    }

    // 2. Era Racks & Starter Kits
    if (activeCategory === 'all' || activeCategory === 'racks') {
      const kitRows = STARTER_KITS
        .filter((k) => !filterText || k.name.toLowerCase().includes(filterText) || k.desc.toLowerCase().includes(filterText) || (k.era || '').toLowerCase().includes(filterText))
        .map((kit) => {
          const row = document.createElement('div');
          row.className = 'browser-item';

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'browser-item-btn';
          btn.title = kit.desc;
          const dot = document.createElement('span');
          dot.className = 'color-dot';
          dot.style.setProperty('--dot-color', '#ff7a18');
          const label = document.createElement('span');
          label.textContent = kit.name;
          const eraTag = document.createElement('span');
          eraTag.className = 'kit-era-tag';
          eraTag.textContent = kit.era || 'Rack';
          btn.append(dot, label, eraTag);
          btn.addEventListener('click', async () => {
            await engine.resume();
            const res = aiClient.loadEraRack(kit);
            showToast(`Loaded ${kit.name} rack (${res?.bpm || store.bpm} BPM)`, 'ok');
          });

          const loadBtn = document.createElement('button');
          loadBtn.type = 'button';
          loadBtn.className = 'browser-add-btn';
          loadBtn.textContent = 'Load';
          loadBtn.addEventListener('click', () => btn.click());

          row.append(btn, loadBtn);
          return row;
        });

      const sec2 = renderSection('Era Racks (Old -> New)', kitRows);
      if (sec2) content.appendChild(sec2);
    }

    // 3. Audio Clips & Import
    if (activeCategory === 'all') {
      const audioGroup = document.createElement('div');
      audioGroup.className = 'browser-group';
      const audioHead = document.createElement('div');
      audioHead.className = 'browser-group-head';
      audioHead.textContent = 'Audio Samples';
      const importBtn = document.createElement('button');
      importBtn.type = 'button';
      importBtn.className = 'browser-add-btn';
      importBtn.textContent = 'Import...';
      importBtn.addEventListener('click', () => {
        document.getElementById('hidden-import-audio')?.click();
      });
      audioHead.appendChild(importBtn);
      audioGroup.appendChild(audioHead);

      const audioChannels = store.channels.filter((c) => c.type === 'audio' && c.audioBuffer);
      if (!audioChannels.length) {
        const note = document.createElement('div');
        note.className = 'browser-item';
        note.textContent = 'Import WAV/MP3 or use Rec to capture vocal clips.';
        note.style.color = 'var(--text-muted)';
        note.style.fontSize = '11px';
        audioGroup.appendChild(note);
      } else {
        audioChannels.forEach((ch) => {
          const row = document.createElement('div');
          row.className = 'browser-item';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'browser-item-btn';
          btn.textContent = ch.name;
          btn.addEventListener('click', async () => {
            await engine.resume();
            engine.triggerChannel(ch, engine.ctx?.currentTime || 0, 0.9, {});
          });
          row.appendChild(btn);
          audioGroup.appendChild(row);
        });
      }
      content.appendChild(audioGroup);
    }
  }

  store.on('channels-changed', render);
  store.on('reset', render);
  render();

  return { render };
}
