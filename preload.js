// @ts-check
/**
 * BeYou Studio — Electron Preload Context Bridge
 * Exposes native desktop file system and pro audio capabilities to the renderer window.
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isDesktop: true,
  platform: process.platform,

  // App Metadata & Soft Reboot
  getInfo: () => ipcRenderer.invoke('app:get-info'),
  softReboot: () => ipcRenderer.invoke('app:soft-reboot'),

  /**
   * Project File System (Native Dialogs)
   * @param {string | Record<string, unknown>} data
   * @param {string} [defaultName]
   */
  saveProject: (data, defaultName = 'MySong.beyou') => {
    const jsonStr = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
    return ipcRenderer.invoke('dialog:save-file', {
      defaultName,
      content: jsonStr,
      filterType: 'project',
    });
  },

  openProjectDialog: () => ipcRenderer.invoke('dialog:open-project-dialog'),

  /**
   * Audio File Export / Import
   * @param {ArrayBuffer | Uint8Array} arrayBuffer
   * @param {string} [defaultName]
   */
  exportAudioFile: (arrayBuffer, defaultName = 'ExportedTrack.wav') => {
    return ipcRenderer.invoke('dialog:save-file', {
      defaultName,
      content: arrayBuffer,
      filterType: 'audio',
    });
  },

  importAudioDialog: () => ipcRenderer.invoke('dialog:import-audio-dialog'),

  /** @param {(action: string) => void} callback */
  onMenuAction: (callback) => {
    /** @param {Electron.IpcRendererEvent} _event @param {string} action */
    const handler = (_event, action) => callback(action);
    ipcRenderer.on('menu:action', handler);
    return () => ipcRenderer.removeListener('menu:action', handler);
  },

  /** @param {(tab: string) => void} callback */
  onMenuTab: (callback) => {
    /** @param {Electron.IpcRendererEvent} _event @param {string} tab */
    const handler = (_event, tab) => callback(tab);
    ipcRenderer.on('menu:tab', handler);
    return () => ipcRenderer.removeListener('menu:tab', handler);
  },

  /** @param {(payload: { filePath?: string, fileName?: string, content?: string }) => void} callback */
  onLoadProject: (callback) => {
    /** @param {Electron.IpcRendererEvent} _event @param {{ filePath?: string, fileName?: string, content?: string }} payload */
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('project:load-data', handler);
    return () => ipcRenderer.removeListener('project:load-data', handler);
  },

  /** @param {(payload: { filePath?: string, fileName?: string, dataBase64?: string }) => void} callback */
  onAudioImported: (callback) => {
    /** @param {Electron.IpcRendererEvent} _event @param {{ filePath?: string, fileName?: string, dataBase64?: string }} payload */
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('audio:imported', handler);
    return () => ipcRenderer.removeListener('audio:imported', handler);
  },
});
