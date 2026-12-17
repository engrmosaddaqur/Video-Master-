const { app, BrowserWindow, shell } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

let mainWindow = null;
let serverProc = null;

function startLocalServer() {
  const serverEntry = path.join(__dirname, '..', 'server.ts');
  const isPackaged = app.isPackaged;
  const cmd = process.execPath;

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
