/**
 * BeYou Studio — Main Application Entrypoint
 */
import { StudioStore } from './state.js';
import { AudioEngine } from './audio/engine.js';
import { AudioExporter } from './audio/exporter.js';
import { StudioAIClient } from './ai/client.js';
import { initDialogLightDismiss, showToast } from './ui/utils.js';
import { initTransportUI } from './ui/transport.js';
import { initBrowserUI } from './ui/browser.js';
import { initChannelRackUI } from './ui/channel-rack.js';
import { initPianoRollUI } from './ui/piano-roll.js';
import { initPlaylistUI } from './ui/playlist.js';
import { initMixerUI } from './ui/mixer.js';
import { initAIStudioUI } from './ui/ai-studio.js';
import { initFloatingMaxUI } from './ui/max-floating.js';

function initWorkspaceTabs(store) {
  const tablist = document.getElementById('work-tablist');
  const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));

  function selectTab(tabKey) {
    const cleanKey = String(tabKey || 'piano-roll').replace(/^tab-/, '');
    tabs.forEach((tab) => {
      const panelId = tab.getAttribute('aria-controls');
      const panel = document.getElementById(panelId);
      const isMatch = tab.id === `tab-${cleanKey}`;
      tab.setAttribute('aria-selected', String(isMatch));
      tab.tabIndex = isMatch ? 0 : -1;
      if (panel) panel.hidden = !isMatch;
    });
    store.activeTab = cleanKey;
  }

  tablist.addEventListener('click', (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (!tab) return;
    selectTab(tab.id);
  });

  tablist.addEventListener('keydown', (event) => {
    const currentIdx = tabs.indexOf(document.activeElement);
    if (currentIdx === -1) return;
    let nextIdx = null;
    if (event.key === 'ArrowRight') nextIdx = (currentIdx + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIdx = (currentIdx - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = tabs.length - 1;

    if (nextIdx !== null) {
      event.preventDefault();
      tabs[nextIdx].focus();
      selectTab(tabs[nextIdx].id);
    }
  });

  return { selectTab };
}

function initKeyboardShortcuts({ engine, store, transport }) {
  window.addEventListener('keydown', async (event) => {
    const tag = event.target?.tagName?.toLowerCase();
    const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';

    if (event.code === 'Space' && !isTyping) {
      event.preventDefault();
      await engine.toggle();
      return;
    }

    const mod = event.metaKey || event.ctrlKey;
    if (!mod) return;

    if (event.key.toLowerCase() === 'z' && !isTyping) {
      event.preventDefault();
      if (event.shiftKey) {
        const label = store.redo();
        if (label) showToast(`Redid: ${label}`);
      } else {
        const label = store.undo();
        if (label) showToast(`Undid: ${label}`);
      }
    } else if (event.key.toLowerCase() === 's') {
      event.preventDefault();
      transport.handleFileAction('save');
    } else if (event.key.toLowerCase() === 'e') {
      event.preventDefault();
      transport.handleFileAction('export-wav');
    }
  });
}

function bootstrap() {
  initDialogLightDismiss();

  const store = new StudioStore();
  const engine = new AudioEngine(store);
  const exporter = new AudioExporter(store, engine);
  const aiClient = new StudioAIClient(store, engine);

  const { selectTab } = initWorkspaceTabs(store);
  const transport = initTransportUI({ store, engine, exporter, aiClient, onSelectTab: selectTab });
  initBrowserUI({ store, engine, aiClient });
  initChannelRackUI({ store, engine, onSelectTab: selectTab });
  initPianoRollUI({ store, engine, aiClient });
  initPlaylistUI({ store, engine, aiClient });
  initMixerUI({ store, engine });
  initAIStudioUI({ store, engine, exporter, aiClient, onSelectTab: selectTab });
  const floatingMax = initFloatingMaxUI({ store, engine, exporter, aiClient, onSelectTab: selectTab });
  initKeyboardShortcuts({ engine, store, transport });

  // In Electron Desktop mode, purge any legacy Service Worker caches so desktop code is never stale.
  // In standard browsers, register the clean network-first Service Worker.
  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    if (window.electronAPI?.isDesktop) {
      navigator.serviceWorker.getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
      if ('caches' in window) {
        caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).catch(() => {});
      }
    } else {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }

  // Unlock CoreAudio / Web Audio on first user interaction in desktop or browser
  const unlockAudio = () => {
    if (!engine.initialized || engine.ctx?.state !== 'running') {
      engine.resume().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', unlockAudio, { capture: true, passive: true });
  window.addEventListener('keydown', unlockAudio, { capture: true, passive: true });

  // Expose handle for automated tests & quick diagnostics
  window.__BEYOU_STUDIO__ = { store, engine, exporter, aiClient, selectTab, floatingMax };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
