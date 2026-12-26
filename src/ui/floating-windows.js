/**
 * BeYou Studio — Full-Page Playlist & Draggable Floating Windows Manager
 * Playlist always occupies the full studio stage underneath; Browser, Channel Rack,
 * Piano Roll, Mixer, AI Melody, and FX Rack float cleanly with drag, resize, z-focus,
 * viewport clamping, and persisted positions.
 */
import { showToast } from './utils.js';

const POS_KEY = 'beyou_float_windows_v1';

const WINDOW_DEFAULTS = {
  rack:         { elId: 'rack-pane',        handleId: 'rack-win-head',   left: 16,  top: 392, width: 920, height: 430, startOpen: true },
  browser:      { elId: 'browser-pane',     handleId: 'browser-win-head',left: 16,  top: 96,  width: 256, height: 540, startOpen: false },
  'piano-roll': { elId: 'panel-piano-roll', handleId: 'pr-win-head',     left: 140, top: 102, width: 980, height: 540, startOpen: false },
  mixer:        { elId: 'panel-mixer',      handleId: 'mx-win-head',     left: 110, top: 118, width: 1040,height: 520, startOpen: false },
  'ai-studio':  { elId: 'panel-ai-studio',  handleId: 'ai-win-head',     left: 220, top: 112, width: 840, height: 500, startOpen: false },
  'sound-pads': { elId: 'panel-sound-pads', handleId: 'pads-win-head',   left: 520, top: 110, width: 490, height: 390, startOpen: false },
  'fx-rack':    { elId: 'panel-fx-rack',    handleId: 'fx-win-head',     left: 220, top: 98,  width: 980, height: 590, startOpen: false },
};

export function initFloatingWindows({ store }) {
  let topZ = 1200;
  let saved = {};
  try {
    const raw = localStorage.getItem(POS_KEY);
    if (raw) saved = JSON.parse(raw) || {};
  } catch (_) {}

  const wins = {};

  function clampRect(rect) {
    const vw = window.innerWidth || 1440;
    const vh = window.innerHeight || 900;
    const w = Math.max(220, Math.min(vw - 24, Math.round(rect.width || 600)));
    const h = Math.max(180, Math.min(vh - 96, Math.round(rect.height || 380)));
    const l = Math.max(6, Math.min(vw - 120, Math.round(rect.left || 24)));
    const t = Math.max(48, Math.min(vh - 90, Math.round(rect.top || 96)));
    return { left: l, top: t, width: w, height: h };
  }

  function persist(key, el) {
    saved[key] = {
      left: parseInt(el.style.left, 10) || WINDOW_DEFAULTS[key].left,
      top: parseInt(el.style.top, 10) || WINDOW_DEFAULTS[key].top,
      width: parseInt(el.style.width, 10) || WINDOW_DEFAULTS[key].width,
      height: parseInt(el.style.height, 10) || WINDOW_DEFAULTS[key].height,
    };
    try { localStorage.setItem(POS_KEY, JSON.stringify(saved)); } catch (_) {}
  }

  function applyRect(key, el, rect) {
    const c = clampRect(rect);
    el.style.left = `${c.left}px`;
    el.style.top = `${c.top}px`;
    el.style.width = `${c.width}px`;
    el.style.height = `${c.height}px`;
  }

  function bringToFront(key) {
    const el = wins[key];
    if (!el) return;
    el.style.zIndex = String(++topZ);
    Object.entries(wins).forEach(([k, node]) => {
      node.classList.toggle('is-focused', k === key && !node.hidden);
    });
  }

  function syncDockButtons() {
    const tabMap = {
      'piano-roll': document.getElementById('tab-piano-roll'),
      playlist: document.getElementById('tab-playlist'),
      mixer: document.getElementById('tab-mixer'),
      'ai-studio': document.getElementById('tab-ai-studio'),
    };
    const anyTabOpen = ['piano-roll', 'mixer', 'ai-studio'].some((k) => wins[k] && !wins[k].hidden);
    Object.entries(tabMap).forEach(([k, btn]) => {
      if (!btn) return;
      const active = k === 'playlist' ? !anyTabOpen : (wins[k] && !wins[k].hidden);
      btn.setAttribute('aria-selected', String(!!active));
      btn.tabIndex = active ? 0 : -1;
    });

    const toggleMap = {
      rack: document.getElementById('btn-toggle-rack'),
      'sound-pads': document.getElementById('btn-toggle-pads'),
      browser: document.getElementById('btn-toggle-browser-dock'),
      'fx-rack': document.getElementById('btn-toggle-fx-rack'),
    };
    Object.entries(toggleMap).forEach(([k, btn]) => {
      if (!btn) return;
      btn.setAttribute('aria-pressed', String(!!(wins[k] && !wins[k].hidden)));
    });
  }

  function showWindow(key) {
    const el = wins[key];
    if (!el) return;
    el.hidden = false;
    bringToFront(key);
    store.activeTab = key;
    syncDockButtons();
  }

  function hideWindow(key) {
    const el = wins[key];
    if (!el) return;
    el.hidden = true;
    syncDockButtons();
  }

  function toggleWindow(key) {
    const el = wins[key];
    if (!el) return;
    if (el.hidden) showWindow(key);
    else hideWindow(key);
  }

  function showPlaylistFullPage() {
    Object.keys(wins).forEach((k) => {
      if (wins[k]) wins[k].hidden = true;
    });
    store.activeTab = 'playlist';
    syncDockButtons();
  }

  function resetAllWindows() {
    saved = {};
    try { localStorage.removeItem(POS_KEY); } catch (_) {}
    Object.entries(WINDOW_DEFAULTS).forEach(([key, def]) => {
      const el = wins[key];
      if (!el) return;
      applyRect(key, el, def);
      el.hidden = !def.startOpen;
    });
    bringToFront('rack');
    syncDockButtons();
    showToast('Workspace reset: Full-Page Playlist + floating Rack');
  }

  // Wire all floating window frames
  Object.entries(WINDOW_DEFAULTS).forEach(([key, def]) => {
    const el = document.getElementById(def.elId);
    if (!el) return;
    wins[key] = el;
    el.classList.add('float-win');
    el.hidden = !def.startOpen;
    applyRect(key, el, saved[key] || def);

    el.addEventListener('pointerdown', () => bringToFront(key));

    // Close button inside window header
    el.querySelectorAll('[data-win-close]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        hideWindow(key);
      });
    });

    // Save resize dimensions smoothly on pointerup
    el.addEventListener('pointerup', () => {
      const rect = el.getBoundingClientRect();
      if (rect.width >= 200 && rect.height >= 160) {
        saved[key] = {
          left: Math.round(rect.left),
          top: Math.round(rect.top),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        };
        try { localStorage.setItem(POS_KEY, JSON.stringify(saved)); } catch (_) {}
      }
    });

    // Header drag
    const handle = document.getElementById(def.handleId);
    if (handle) {
      let drag = null;
      handle.addEventListener('pointerdown', (e) => {
        if (e.button && e.button !== 0) return;
        if (e.target.closest('button, select, input')) return;
        const r = el.getBoundingClientRect();
        drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top };
        bringToFront(key);
        handle.setPointerCapture?.(e.pointerId);
      });
      handle.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const vw = window.innerWidth || 1440;
        const vh = window.innerHeight || 900;
        const nx = Math.max(6, Math.min(vw - 120, drag.ox + (e.clientX - drag.sx)));
        const ny = Math.max(48, Math.min(vh - 90, drag.oy + (e.clientY - drag.sy)));
        el.style.left = `${Math.round(nx)}px`;
        el.style.top = `${Math.round(ny)}px`;
      });
      const endDrag = (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        drag = null;
        persist(key, el);
      };
      handle.addEventListener('pointerup', endDrag);
      handle.addEventListener('pointercancel', endDrag);
    }
  });

  window.addEventListener('resize', () => {
    Object.entries(wins).forEach(([key, el]) => {
      const r = el.getBoundingClientRect();
      if (!el.hidden && r.width > 0) applyRect(key, el, r);
    });
  });

  // Wire dock toggles
  document.getElementById('btn-toggle-rack')?.addEventListener('click', () => toggleWindow('rack'));
  document.getElementById('btn-toggle-pads')?.addEventListener('click', () => toggleWindow('sound-pads'));
  document.getElementById('btn-toggle-browser-dock')?.addEventListener('click', () => toggleWindow('browser'));
  document.getElementById('btn-toggle-fx-rack')?.addEventListener('click', () => toggleWindow('fx-rack'));
  document.getElementById('btn-reset-windows')?.addEventListener('click', resetAllWindows);
  document.getElementById('btn-toggle-browser')?.addEventListener('click', () => hideWindow('browser'));

  // Make Playlist always unobstructed when clicking the Playlist tab
  const selectTab = (tabKey) => {
    const cleanKey = String(tabKey || 'playlist').replace(/^tab-/, '');
    if (cleanKey === 'playlist') {
      showPlaylistFullPage();
    } else if (wins[cleanKey]) {
      showWindow(cleanKey);
    }
  };

  if (wins.rack && !wins.rack.hidden) bringToFront('rack');
  syncDockButtons();

  return {
    selectTab,
    showWindow,
    hideWindow,
    toggleWindow,
    showPlaylistFullPage,
    resetAllWindows,
    isOpen: (k) => !!(wins[k] && !wins[k].hidden),
  };
}
