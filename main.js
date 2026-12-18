// @ts-check
/**
 * BeYou Studio — Native Desktop Application Main Process
 * Low-latency Electron shell with Python AI backend orchestration and native file dialogs.
 */

const { app, BrowserWindow, Menu, dialog, ipcMain, shell, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn: spawnServerProcess } = require('child_process');
const httpClient = require('http');

/** @type {import('child_process').ChildProcess | null} */
let pyServerProcess = null;
const SERVER_PORT = Number(process.env.PORT || 8000);
const SERVER_URL = `http://127.0.0.1:${SERVER_PORT}`;

// Real-time audio Chromium flags (avoid enable-exclusive-audio on macOS CoreAudio so Speakers/Headphones switch cleanly)
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('high-dpi-support', '1');

/** @type {BrowserWindow | null} */
let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'BeYou Studio',
    backgroundColor: '#13161a',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 14, y: 14 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      backgroundThrottling: false,
    },
    show: false,
  });

  checkServerReady().then((ok) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (ok) {
      mainWindow.loadURL(SERVER_URL).catch(() => mainWindow?.loadFile('index.html'));
    } else {
      mainWindow.loadFile('index.html');
    }
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.setAudioMuted(false);
      mainWindow.show();
      mainWindow.focus();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  createApplicationMenu();
}

function createApplicationMenu() {
  const isMac = process.platform === 'darwin';

  /** @type {Array<Electron.MenuItemConstructorOptions>} */
  const template = [];

  if (isMac) {
    template.push({
      label: 'BeYou Studio',
      submenu: [
        { role: /** @type {const} */ ('about') },
        { type: /** @type {const} */ ('separator') },
        {
          label: 'Soft Reboot Studio Window',
          click: async () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.reloadIgnoringCache();
            }
          },
        },
        { type: /** @type {const} */ ('separator') },
        { role: /** @type {const} */ ('hide') },
        { role: /** @type {const} */ ('hideOthers') },
        { role: /** @type {const} */ ('unhide') },
        { type: /** @type {const} */ ('separator') },
        { role: /** @type {const} */ ('quit') },
      ],
    });
  }

  template.push(
    {
      label: 'File',
      submenu: [
        {
          label: 'New Empty Session',
          accelerator: 'CmdOrCtrl+N',
          click: () => mainWindow?.webContents.send('menu:action', 'new'),
        },
        {
          label: 'Open Project (.beyou)...',
          accelerator: 'CmdOrCtrl+O',
          click: async () => {
            const opened = await pickProjectFile();
            if (opened) mainWindow?.webContents.send('project:load-data', opened);
          },
        },
        {
          label: 'Save Project (.beyou)...',
          accelerator: 'CmdOrCtrl+S',
          click: () => mainWindow?.webContents.send('menu:action', 'save'),
        },
        { type: /** @type {const} */ ('separator') },
        {
          label: 'Import Audio Sample...',
          accelerator: 'CmdOrCtrl+I',
          click: async () => {
            const audio = await pickAudioFile();
            if (audio) mainWindow?.webContents.send('audio:imported', audio);
          },
        },
        {
          label: 'Export Mix (.wav)...',
          accelerator: 'CmdOrCtrl+E',
          click: () => mainWindow?.webContents.send('menu:action', 'export-wav'),
        },
        {
          label: 'Export Track Stems (.wav)...',
          accelerator: 'CmdOrCtrl+Shift+E',
          click: () => mainWindow?.webContents.send('menu:action', 'export-stems'),
        },
        { type: /** @type {const} */ ('separator') },
        isMac ? { role: /** @type {const} */ ('close') } : { role: /** @type {const} */ ('quit') },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        {
          label: 'Undo',
          accelerator: 'CmdOrCtrl+Z',
          click: () => mainWindow?.webContents.send('menu:action', 'undo'),
        },
        {
          label: 'Redo',
          accelerator: isMac ? 'Shift+CmdOrCtrl+Z' : 'CmdOrCtrl+Y',
          click: () => mainWindow?.webContents.send('menu:action', 'redo'),
        },
        { type: /** @type {const} */ ('separator') },
        { role: /** @type {const} */ ('cut') },
        { role: /** @type {const} */ ('copy') },
        { role: /** @type {const} */ ('paste') },
        { role: /** @type {const} */ ('selectAll') },
      ],
    },
    {
      label: 'View',
      submenu: [
        { label: 'Piano Roll', accelerator: 'F7', click: () => mainWindow?.webContents.send('menu:tab', 'piano-roll') },
        { label: 'Playlist',   accelerator: 'F5', click: () => mainWindow?.webContents.send('menu:tab', 'playlist') },
        { label: 'Mixer',      accelerator: 'F9', click: () => mainWindow?.webContents.send('menu:tab', 'mixer') },
        { label: 'AI Melody',  accelerator: 'F8', click: () => mainWindow?.webContents.send('menu:tab', 'ai-studio') },
        { type: /** @type {const} */ ('separator') },
        { label: 'Reset Audio Engine', click: () => mainWindow?.webContents.send('menu:action', 'reset-audio') },
        { type: /** @type {const} */ ('separator') },
        { role: /** @type {const} */ ('reload') },
        { role: /** @type {const} */ ('forceReload') },
        { role: /** @type {const} */ ('toggleDevTools') },
        { type: /** @type {const} */ ('separator') },
        { role: /** @type {const} */ ('togglefullscreen') },
      ],
    },
    {
      label: 'Window',
      submenu: isMac
        ? [
            { role: /** @type {const} */ ('minimize') },
            { role: /** @type {const} */ ('zoom') },
            { type: /** @type {const} */ ('separator') },
            { role: /** @type {const} */ ('front') },
          ]
        : [
            { role: /** @type {const} */ ('minimize') },
            { role: /** @type {const} */ ('zoom') },
            { role: /** @type {const} */ ('close') },
          ],
    },
  );

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function pickProjectFile() {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open BeYou Studio Project',
    filters: [
      { name: 'BeYou Studio Project (*.beyou, *.json)', extensions: ['beyou', 'json'] },
      { name: 'All Files (*.*)', extensions: ['*'] },
    ],
    properties: ['openFile'],
  });
  if (result.canceled || !result.filePaths.length) return null;
  const filePath = result.filePaths[0];
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    return { filePath, fileName: path.basename(filePath), content };
  } catch (err) {
    dialog.showErrorBox('Failed to Open Project', `Error loading ${filePath}:\n${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

async function pickAudioFile() {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Import Audio Sample',
    filters: [
      { name: 'Audio Files (*.wav, *.mp3, *.ogg, *.flac, *.m4a)', extensions: ['wav', 'mp3', 'ogg', 'flac', 'm4a'] },
      { name: 'All Files (*.*)', extensions: ['*'] },
    ],
    properties: ['openFile'],
  });
  if (result.canceled || !result.filePaths.length) return null;
  const filePath = result.filePaths[0];
  try {
    const buffer = fs.readFileSync(filePath);
    return { filePath, fileName: path.basename(filePath), dataBase64: buffer.toString('base64') };
  } catch (err) {
    dialog.showErrorBox('Audio Import Failed', `Could not read file:\n${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

ipcMain.handle('app:get-info', () => ({
  name: 'BeYou Studio',
  version: '3.0.0',
  platform: process.platform,
  isDesktop: true,
}));

ipcMain.handle('app:soft-reboot', async () => {
  await ensureBackendServer();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.reloadIgnoringCache();
  }
  return { ok: true };
});

ipcMain.handle(
  'dialog:save-file',
  /** @param {Electron.IpcMainInvokeEvent} _event @param {{ defaultName?: string, content: string | ArrayBuffer | Uint8Array | Buffer, filterType?: string }} args */
  async (_event, { defaultName, content, filterType = 'project' }) => {
  if (!mainWindow) return { canceled: true, success: false };

  const filters = filterType === 'audio'
    ? [{ name: 'Wave Audio File (*.wav)', extensions: ['wav'] }]
    : [{ name: 'BeYou Studio Project (*.beyou)', extensions: ['beyou'] }, { name: 'JSON (*.json)', extensions: ['json'] }];

  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save File',
    defaultPath: defaultName || 'Session.beyou',
    filters,
  });
  if (result.canceled || !result.filePath) return { canceled: true, success: false };

  try {
    if (typeof content === 'string') {
      fs.writeFileSync(result.filePath, content, 'utf-8');
    } else if (Buffer.isBuffer(content)) {
      fs.writeFileSync(result.filePath, content);
    } else {
      fs.writeFileSync(result.filePath, Buffer.from(/** @type {any} */ (content)));
    }
    return { canceled: false, success: true, filePath: result.filePath };
  } catch (err) {
    return { canceled: false, success: false, error: err instanceof Error ? err.message : String(err) };
  }
});

ipcMain.handle('dialog:open-project-dialog', () => pickProjectFile());
ipcMain.handle('dialog:import-audio-dialog', () => pickAudioFile());

/**
 * Checks whether the local BeYou Studio backend server is responding.
 * @param {string} [url]
 * @param {number} [timeoutMs]
 * @returns {Promise<boolean>}
 */
function checkServerReady(url = `${SERVER_URL}/health`, timeoutMs = 800) {
  return new Promise((resolve) => {
    const req = httpClient.get(url, (res) => {
      res.resume();
      resolve((res.statusCode || 0) >= 200 && (res.statusCode || 0) < 500);
    });
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
  });
}

/**
 * Ensures the Python FastAPI server is running before loading the window.
 * @returns {Promise<boolean>}
 */
async function ensureBackendServer() {
  if (await checkServerReady()) return true;
  try {
    const venvPy = path.join(__dirname, '.venv', 'bin', 'python');
    const pythonCmd = fs.existsSync(venvPy) ? venvPy : (process.platform === 'win32' ? 'python' : 'python3');
    const child = spawnServerProcess(pythonCmd, [path.join(__dirname, 'server.py')], {
      cwd: __dirname,
      env: { ...process.env, PORT: String(SERVER_PORT), PYTHONUNBUFFERED: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    pyServerProcess = child;
    child.stdout?.on('data', (d) => console.log('[BeYou Server]', d.toString().trim()));
    child.stderr?.on('data', (d) => console.error('[BeYou Server]', d.toString().trim()));
    child.on('exit', () => { pyServerProcess = null; });
    for (let i = 0; i < 32; i++) {
      await new Promise((r) => setTimeout(r, 250));
      if (await checkServerReady()) return true;
    }
  } catch (err) {
    console.warn('[Electron] Backend auto-start unavailable:', err instanceof Error ? err.message : String(err));
  }
  return false;
}

function cleanupBackendServer() {
  if (pyServerProcess && !pyServerProcess.killed) {
    try { pyServerProcess.kill('SIGTERM'); } catch (_) {}
    pyServerProcess = null;
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    await ensureBackendServer();
    createWindow();
    powerMonitor.on('resume', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.setAudioMuted(false);
        mainWindow.webContents.send('menu:action', 'audio-device-wake');
      }
    });
  });
}

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.on('will-quit', () => {
  cleanupBackendServer();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    cleanupBackendServer();
    app.quit();
  }
});
