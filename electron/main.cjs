const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const { spawn } = require('child_process');

let mainWindow = null;
let serverProc = null;

function startLocalServer() {
  const serverEntry = path.join(__dirname, '..', 'server.ts');
  const isPackaged = app.isPackaged;

  serverProc = spawn(isPackaged ? 'node' : 'npx', isPackaged ? [serverEntry] : ['tsx', serverEntry], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      PORT: '3000',
      NODE_ENV: 'production',
    },
    stdio: 'ignore',
    shell: process.platform === 'win32',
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

app.whenReady().then(() => {
  registerIpcHandlers();
  startLocalServer();
  setTimeout(createWindow, 900);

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
