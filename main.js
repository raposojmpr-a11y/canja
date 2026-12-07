const { app, BrowserWindow, ipcMain, dialog, shell, net } = require('electron');
const path = require('path');
const fs = require('fs');

let win;
let pendingOpen = null;

function fileFromArgv(argv) {
  return argv.slice(1).find(a => /\.jrstudio$/i.test(a) && fs.existsSync(a)) || null;
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    const f = fileFromArgv(argv);
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
      if (f) win.webContents.send('open-path', f);
    }
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 640,
    title: 'JR Studio',
    backgroundColor: '#f4f5f9',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: true
    }
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

app.whenReady().then(() => {
  pendingOpen = fileFromArgv(process.argv);
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

const autosavePath = () => path.join(app.getPath('userData'), 'autosave.jrstudio');

ipcMain.handle('get-pending-open', () => {
  const f = pendingOpen; pendingOpen = null;
  if (!f) return null;
  return { path: f, data: fs.readFileSync(f, 'utf8') };
});

ipcMain.handle('read-path', (_e, p) => ({ path: p, data: fs.readFileSync(p, 'utf8') }));

ipcMain.handle('save-dialog', async (_e, { defaultName, filters, data, encoding, filePath }) => {
  let target = filePath;
  if (!target) {
    const r = await dialog.showSaveDialog(win, {
      defaultPath: path.join(app.getPath('documents'), defaultName),
      filters
    });
    if (r.canceled || !r.filePath) return null;
    target = r.filePath;
  }
  if (encoding === 'binary') fs.writeFileSync(target, Buffer.from(data));
  else fs.writeFileSync(target, data, 'utf8');
  return target;
});

ipcMain.handle('choose-folder', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths.length) return null;
  return r.filePaths[0];
});

ipcMain.handle('write-in-folder', (_e, { folder, name, data, encoding }) => {
  const p = path.join(folder, name);
  fs.writeFileSync(p, encoding === 'binary' ? Buffer.from(data) : data, 'utf8');
  return p;
});

ipcMain.handle('open-dialog', async () => {
  const r = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [{ name: 'Design JR Studio', extensions: ['jrstudio', 'json'] }]
  });
  if (r.canceled || !r.filePaths.length) return null;
  const p = r.filePaths[0];
  return { path: p, data: fs.readFileSync(p, 'utf8') };
});

ipcMain.handle('autosave-write', (_e, data) => {
  const target = autosavePath();
  const temporary = target + '.tmp';
  try {
    fs.writeFileSync(temporary, data, 'utf8');
    fs.renameSync(temporary, target);
    return true;
  } finally {
    if (fs.existsSync(temporary)) fs.rmSync(temporary, { force: true });
  }
});
ipcMain.handle('autosave-read', () => {
  try { return fs.readFileSync(autosavePath(), 'utf8'); } catch { return null; }
});
ipcMain.handle('show-in-folder', (_e, p) => shell.showItemInFolder(p));

// Pedidos à internet feitos no processo principal (evita CORS e mantém o canvas exportável)
const okUrl = u => /^https:\/\//i.test(u);
ipcMain.handle('fetch-json', async (_e, url) => {
  if (!okUrl(url)) throw new Error('URL inválido');
  const r = await net.fetch(url, { headers: { 'User-Agent': 'JR-Studio/1.0' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
});
ipcMain.handle('fetch-data-url', async (_e, url) => {
  if (!okUrl(url)) throw new Error('URL inválido');
  const r = await net.fetch(url, { headers: { 'User-Agent': 'JR-Studio/1.0' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const type = (r.headers.get('content-type') || 'image/jpeg').split(';')[0];
  if (!type.startsWith('image/')) throw new Error('Não é uma imagem');
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > 40 * 1024 * 1024) throw new Error('Imagem demasiado grande');
  return `data:${type};base64,${buf.toString('base64')}`;
});
