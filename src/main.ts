import { app, BrowserWindow, dialog, session } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import started from 'electron-squirrel-startup';
import { initDatabases, closeAllDatabases } from './main/database/connection';
import { registerIpcHandlers } from './main/ipc';
import { startServer } from './server/index';

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (started) {
  app.quit();
}

// Single instance only: a second copy would fight over the database and port 3000.
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let mainWindow: BrowserWindow | null = null;

const LOG_FILE = path.join(app.getPath('userData'), 'startup.log');
function log(...args: any[]) {
  const msg = args.map(a => typeof a === 'string' ? a : JSON.stringify(a)).join(' ');
  console.log(msg);
  try {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${msg}\n`);
  } catch {}
}

process.on('uncaughtException', (error) => {
  log('[Global] Uncaught Exception:', error);
  try {
    fs.writeFileSync(path.join(app.getPath('userData'), 'crash.log'), `${error.stack || error.message}\n`);
  } catch {}
});

process.on('unhandledRejection', (reason) => {
  log('[Global] Unhandled Rejection:', reason);
  try {
    fs.writeFileSync(path.join(app.getPath('userData'), 'crash_rejection.log'), `${String(reason)}\n`);
  } catch {}
});

const createWindow = () => {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 768,
    title: 'Madrasa Library Management System',
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
    );
  }

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.webContents.on('did-finish-load', () => {
    log('[Renderer] Page loaded');
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
    log('[Renderer] Failed to load:', errorCode, errorDescription);
  });

  // ('crashed' was removed from Electron — render-process-gone is its replacement)
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    log('[Renderer] CRASHED:', details.reason, details.exitCode);
  });

  mainWindow.webContents.on('unresponsive', () => {
    log('[Renderer] Unresponsive');
  });

  mainWindow.on('closed', () => {
    log('[App] Window closed');
  });
  mainWindow.on('minimize', () => log('[App] Window minimized'));
  mainWindow.on('restore', () => log('[App] Window restored'));
  mainWindow.on('hide', () => log('[App] Window hidden'));
  mainWindow.on('show', () => log('[App] Window shown'));
  mainWindow.on('leave-full-screen', () => log('[App] Window left fullscreen'));

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': ["default-src 'self' 'unsafe-inline' data: http://localhost:3000; script-src 'self' 'unsafe-eval' 'unsafe-inline'; connect-src 'self' http://localhost:3000; img-src 'self' data: http://localhost:3000;"]
      }
    })
  });
};

app.whenReady().then(async () => {
  log('[App] Starting...');

  // 1. Init Databases (master + default library)
  try {
    initDatabases();
    log('[App] Databases initialized');
  } catch (error) {
    log('[App] Failed to initialize database:', error);
    app.quit();
    return;
  }

  // 2. Start Express API Server (DB already initialized, tell startServer to skip init).
  // A failure here means the whole UI is dead (all data goes through the API),
  // so surface it and stop instead of opening a broken window.
  try {
    await startServer(true);
    log('[App] Server started on port 3000');
  } catch (error) {
    log('[App] Failed to start Express server:', error);
    dialog.showErrorBox(
      'Cannot start application',
      'The API server could not start on port 3000. Another copy of this app or another program is using the port. Close it and start the application again.'
    );
    app.quit();
    return;
  }

  // 3. Register IPC handlers
  registerIpcHandlers();
  log('[App] IPC handlers registered');

  // 4. Create window
  createWindow();
  log('[App] Window created');

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
}).catch((err) => {
  log('[App] Fatal error in app startup:', err);
  try {
    fs.writeFileSync(path.join(app.getPath('userData'), 'crash.log'), `${err.stack || err.message}\n`);
  } catch {}
});

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  closeAllDatabases();
});
