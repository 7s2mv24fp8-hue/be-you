/**
 * BeYou Studio — FL Studio Pattern Picker Panel
 * ===============================================
 * FL Studio-style sidebar list on the left side of the Playlist view.
 * Enables creating, renaming, cloning, clearing, and selecting patterns
 * (`Pattern 1`, `Pattern 2`, `Pattern 3`, `Pattern 4`...).
 */

class FLPatternPicker {
  constructor() {
    this.patterns = [
      { id: 1, name: 'Pattern A' },
      { id: 2, name: 'Pattern B' },
      { id: 3, name: 'Pattern C' },
      { id: 4, name: 'Pattern D' },
    ];
    this.activePatternId = 1;

    this._initUI();
  }

  _initUI() {
    const playlistWrap = document.getElementById('playlist-wrap');
    if (!playlistWrap) return;

    const pickerSidebar = document.createElement('div');
    pickerSidebar.id = 'fl-pattern-picker-sidebar';
    pickerSidebar.className = 'fl-picker-sidebar';
    pickerSidebar.innerHTML = `
      <div class="fl-picker-header">
        <span class="fl-picker-title">Patterns</span>
        <button id="fl-btn-add-pattern" class="fl-picker-add-btn" title="Add New Pattern">+</button>
      </div>
      <div id="fl-picker-list" class="fl-picker-list"></div>
    `;

    // Insert as first child of playlistWrap
    playlistWrap.insertBefore(pickerSidebar, playlistWrap.firstChild);

    this._renderList();
    this._attachEvents();
  }

  _nextLetterName() {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    for (const l of letters) {
      const candidate = `Pattern ${l}`;
      if (!this.patterns.some(p => p.name === candidate)) return candidate;
    }
    return `Pattern X`;
  }

  _selectPattern(p) {
    this.activePatternId = p.id;
    const seq = window.app?.sequencer;
    if (seq) {
      if (typeof seq.switchPattern === 'function') {
        seq.switchPattern(p.name);
      } else {
        seq.patternName = p.name;
      }
    }
    window.app?._refreshChannelRack?.();
    window.app?.pianoRoll?.render?.();
    const rackSelect = document.getElementById('rack-pattern-select');
    if (rackSelect) rackSelect.value = p.name;
    this._renderList();
  }

  _attachEvents() {
    const addBtn = document.getElementById('fl-btn-add-pattern');
    if (addBtn) {
      addBtn.addEventListener('click', () => {
        const nextId = this.patterns.length + 1;
        const name = this._nextLetterName();
        const item = { id: nextId, name };
        this.patterns.push(item);
        this._selectPattern(item);
        if (window.showToast) showToast(`${name} created`);
      });
    }
  }

  _renderList() {
    const listEl = document.getElementById('fl-picker-list');
    if (!listEl) return;

    const activeSeqPat = window.app?.sequencer?.patternName;
    if (activeSeqPat) {
      const match = this.patterns.find(p => p.name === activeSeqPat);
      if (match) this.activePatternId = match.id;
    }

    listEl.innerHTML = '';

    this.patterns.forEach(p => {
      const item = document.createElement('div');
      item.className = `fl-picker-item ${p.id === this.activePatternId ? 'active' : ''}`;
      item.innerHTML = `
        <span class="fl-picker-name">${p.name}</span>
        <div class="fl-picker-actions">
          <button class="fl-picker-btn btn-extend" title="Extend Pattern Length">Extend</button>
          <button class="fl-picker-btn btn-clone" title="Clone Pattern">Clone</button>
        </div>
      `;

      const extendBtn = item.querySelector('.btn-extend');
      if (extendBtn) {
        extendBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this._selectPattern(p);
          if (window.app && typeof window.app.openExtendPatternModal === 'function') {
            window.app.openExtendPatternModal();
          }
        });
      }

      const cloneBtn = item.querySelector('.btn-clone');
      if (cloneBtn) {
        cloneBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const newName = this._nextLetterName();
          const seq = window.app?.sequencer;
          if (seq && typeof seq.clonePattern === 'function') {
            seq.clonePattern(p.name, newName);
          }
          const nextId = this.patterns.length + 1;
          const cloned = { id: nextId, name: newName };
          this.patterns.push(cloned);
          this._selectPattern(cloned);
          if (window.showToast) showToast(`Cloned ${p.name} into ${newName}`);
        });
      }

      item.addEventListener('click', () => {
        this._selectPattern(p);
      });

      // Double click to rename
      item.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        const newName = prompt('Rename pattern:', p.name);
        if (newName && newName.trim()) {
          p.name = newName.trim();
          this._renderList();
        }
      });

      listEl.appendChild(item);
    });
  }
}

function initFLPatternPicker() {
  if (!window.flPatternPicker) {
    window.flPatternPicker = new FLPatternPicker();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initFLPatternPicker);
} else {
  initFLPatternPicker();
}
