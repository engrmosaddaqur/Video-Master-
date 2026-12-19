const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const fsSync = require('fs');
const http = require('http');
const { spawn } = require('child_process');

let mainWindow = null;
let serverProc = null;

function startLocalServer() {
  const rootDir = path.join(__dirname, '..');
  const compiledEntry = path.join(rootDir, 'dist-server', 'server.js');
  const tsEntry = path.join(rootDir, 'server.ts');
  const isPackaged = app.isPackaged;
  const useCompiled = isPackaged || fsSync.existsSync(compiledEntry);

  const cmd = useCompiled ? process.execPath : 'npx';
  const args = useCompiled ? [compiledEntry] : ['tsx', tsEntry];
  const env = {
    ...process.env,
    PORT: '3000',
    NODE_ENV: 'production',
    ...(useCompiled ? { ELECTRON_RUN_AS_NODE: '1' } : {}),
  };

  serverProc = spawn(cmd, args, {
    cwd: rootDir,
    env,
    stdio: 'ignore',
    shell: !useCompiled && process.platform === 'win32',
  });
}

function waitForServerReady(url, timeoutMs = 12000) {
  const started = Date.now();
  return new Promise((resolve) => {
    const ping = () => {
      const req = http.get(url, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 500) {
          resolve(true);
        } else if (Date.now() - started < timeoutMs) {
          setTimeout(ping, 250);
        } else {
          resolve(false);
        }
      });
      req.on('error', () => {
        if (Date.now() - started < timeoutMs) {
          setTimeout(ping, 250);
        } else {
          resolve(false);
        }
      });
      req.setTimeout(1000, () => {
        req.destroy();
      });
    };
    ping();
  });
}

function registerIpcHandlers() {
  ipcMain.handle('save-video-file', async (_event, payload) => {
    const { defaultName, bytes } = payload || {};
    if (!defaultName || !bytes) {
      return { saved: false, canceled: true };
    }
    const safeName = path.basename(String(defaultName));
    const ext = path.extname(safeName).replace('.', '') || 'mp4';
    const result = await dialog.showSaveDialog(mainWindow || undefined, {
      title: 'Save Exported Video — VIDEO MASTER',
      defaultPath: path.join(app.getPath('videos'), safeName),
      filters: [
        { name: 'Video / Media Files', extensions: [ext, 'mp4', 'mov', 'webm', 'gif', 'srt', 'vtt'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (result.canceled || !result.filePath) {
      return { saved: false, canceled: true };
    }
    await fs.writeFile(result.filePath, Buffer.from(bytes));
    return { saved: true, filePath: result.filePath };
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'VIDEO MASTER — Create Videos. Instantly. Professionally.',
    backgroundColor: '#0B0D11',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  const distIndex = path.join(__dirname, '..', 'dist', 'index.html');
  mainWindow.loadURL('http://127.0.0.1:3000').catch(() => {
    mainWindow.loadFile(distIndex);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  registerIpcHandlers();
  startLocalServer();
  const ready = await waitForServerReady('http://127.0.0.1:3000/api/health', 12000);
  createWindow();
  if (!ready && mainWindow) {
    const distIndex = path.join(__dirname, '..', 'dist', 'index.html');
    mainWindow.loadFile(distIndex).catch(() => {});
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (serverProc && !serverProc.killed) {
    serverProc.kill();
  }
  if (process.platform !== 'darwin') app.quit();
});
