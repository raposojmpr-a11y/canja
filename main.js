const { app, BrowserWindow, ipcMain, dialog, shell, net } = require('electron');
const path = require('path');
const fs = require('fs');
const { configureAiBridge } = require('./mcp/electron');
const { createProjectHistory } = require('./project-history');
const { isProjectId, projectId, projectSummary } = require('./app/project-history');

let win;
let pendingOpen = null;
const offeredDesigns = new Set();
const savePaths = new Map();
const exportFolders = new Set();

function offerDesign(file) {
  const resolved = path.resolve(file);
  offeredDesigns.add(resolved);
  return resolved;
}

function readDesign(file) {
  const data = fs.readFileSync(file, 'utf8');
  savePaths.set(file, fs.realpathSync(file));
  return { path: file, data };
}

function httpsURL(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('URL HTTPS inválido');
  return url;
}

function fileFromArgv(argv) {
  return argv.slice(1).find(a => /\.(canja|jrstudio)$/i.test(a) && fs.existsSync(a)) || null;
}

const portableDir = process.env.PORTABLE_EXECUTABLE_DIR;
// Mantém os dados do portátil junto ao executável e recupera os dados das versões instaladas.
const userData = path.isAbsolute(portableDir || '')
  ? path.join(portableDir, 'CANJA-dados')
  : path.join(app.getPath('appData'), 'JR Studio');
fs.mkdirSync(userData, { recursive: true });
app.setPath('userData', userData);

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  configureAiBridge(() => win);
  app.on('second-instance', (_e, argv) => {
    const f = fileFromArgv(argv);
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
      if (f) win.webContents.send('open-path', offerDesign(f));
    }
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 640,
    title: 'CANJA',
    icon: path.join(__dirname, 'app', 'assets', 'canja-icon.png'),
    backgroundColor: '#f4f5f9',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true
    }
  });
  win.setMenuBarVisibility(false);
  const contents = win.webContents;
  const allowsPermission = (source, permission) => source === contents && ['fullscreen', 'clipboard-sanitized-write'].includes(permission);
  contents.session.setPermissionRequestHandler((source, permission, callback) => callback(allowsPermission(source, permission)));
  contents.session.setPermissionCheckHandler(allowsPermission);
  contents.on('will-navigate', event => event.preventDefault());
  contents.setWindowOpenHandler(({ url }) => {
    try { shell.openExternal(httpsURL(url).href).catch(console.error); } catch { /* URL recusado */ }
    return { action: 'deny' };
  });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
}

app.whenReady().then(() => {
  const initialFile = fileFromArgv(process.argv);
  pendingOpen = initialFile ? offerDesign(initialFile) : null;
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

const autosavePath = () => path.join(app.getPath('userData'), 'autosave.jrstudio');
const projectHistory = createProjectHistory(path.join(userData, 'project-history'));
let deletingDesign = false;

function readAutosave() {
  try { return fs.readFileSync(autosavePath(), 'utf8'); }
  catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function clearAutosave() {
  fs.rmSync(autosavePath(), { force: true });
  return true;
}

function designPath(file) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || !/\.(canja|jrstudio|json)$/i.test(file)) {
    throw new Error('Caminho do design inválido');
  }
  return path.resolve(file);
}

function checkDesignFile(file) {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return false;
  const real = fs.realpathSync(file);
  const expected = savePaths.get(file) || file;
  const samePath = process.platform === 'win32' ? real.toLowerCase() === expected.toLowerCase() : real === expected;
  if (!stat.isFile() || !samePath || real === autosavePath()) throw new Error('Ficheiro de design inválido');
  if (!savePaths.has(file)) {
    // Gravações automáticas de sessões anteriores não têm um caminho registado em memória.
    const design = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Number.isInteger(design?.width) || !Number.isInteger(design?.height) || !Array.isArray(design?.pages)) {
      throw new Error('Ficheiro de design inválido');
    }
  }
  return true;
}

function archiveDesign(raw, design) {
  let association = null;
  if (design.filePath) {
    const file = designPath(design.filePath);
    if (savePaths.has(file) || JSON.parse(readAutosave())?.filePath === design.filePath) {
      try {
        if (checkDesignFile(file)) association = { filePath: file, realPath: fs.realpathSync(file) };
      } catch (error) { console.warn('Histórico: ficheiro original indisponível', error.message); }
    }
    // Um ficheiro antigo mantém o mesmo ID mesmo que deixe de existir.
    if (!isProjectId(design.projectId)) design = { ...design, projectId: projectId(design, file) };
  }
  projectHistory.save(raw, design, association);
}

function readAutosaveWithHistory() {
  try {
    const raw = readAutosave();
    if (raw) {
      try { archiveDesign(raw, JSON.parse(raw)); }
      catch (error) { console.warn('Não foi possível recuperar o último design para o histórico', error); }
    }
    return raw;
  } catch { return null; }
}

ipcMain.handle('project-history-save', (_e, raw) => archiveDesign(raw, JSON.parse(raw)));
ipcMain.handle('project-history-list', () => projectHistory.list());
function historyFilePath(entry) {
  if (entry.filePath) {
    try {
      const file = designPath(entry.filePath);
      if (fs.lstatSync(file).isFile() && fs.realpathSync(file) === entry.realPath) {
        const original = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (Number.isInteger(original?.width) && Number.isInteger(original?.height) && Array.isArray(original?.pages) &&
            (!isProjectId(original.projectId) || original.projectId === entry.id)) {
          return file;
        }
      }
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn('Histórico: ficheiro original indisponível', error.message);
    }
  }
  return null;
}

ipcMain.handle('project-history-open', (_e, id) => {
  const record = projectHistory.read(id);
  if (!record) return null;
  const { entry, raw } = record;
  const filePath = historyFilePath(entry);
  if (filePath) savePaths.set(filePath, entry.realPath);
  return { raw, filePath };
});

ipcMain.handle('get-pending-open', () => {
  const f = pendingOpen; pendingOpen = null;
  if (!f) return null;
  readAutosaveWithHistory();
  return readOfferedDesign(f);
});

function readOfferedDesign(file) {
  if (!offeredDesigns.delete(file) || !/\.(canja|jrstudio)$/i.test(file)) throw new Error('Ficheiro não autorizado');
  return readDesign(file);
}
ipcMain.handle('read-path', (_e, file) => readOfferedDesign(file));

ipcMain.handle('save-dialog', async (_e, { defaultName, filters, data, encoding, filePath, copyOf, copyId }) => {
  const savingDesign = path.extname(defaultName).toLowerCase() === '.canja';
  let target = null;
  if (savePaths.has(filePath) && fs.existsSync(filePath) && fs.realpathSync(filePath) === savePaths.get(filePath)) {
    target = filePath;
  }
  if (!target) {
    const r = await dialog.showSaveDialog(win, {
      defaultPath: path.join(app.getPath('documents'), path.basename(defaultName)),
      filters
    });
    if (r.canceled || !r.filePath) return null;
    target = path.resolve(r.filePath);
  }
  if (savingDesign && path.extname(target).toLowerCase() !== '.canja') {
    throw new Error('Os designs CANJA são guardados com a extensão .canja');
  }
  const copying = isProjectId(copyId) && typeof copyOf === 'string' && path.isAbsolute(copyOf) &&
    /\.canja$/i.test(target) && encoding !== 'binary' && target !== copyOf &&
    !(savePaths.has(copyOf) && fs.existsSync(target) && fs.realpathSync(target) === savePaths.get(copyOf));
  if (copying) {
    const design = JSON.parse(data);
    design.projectId = copyId;
    data = JSON.stringify(design);
  }
  if (encoding === 'binary') fs.writeFileSync(target, Buffer.from(data));
  else fs.writeFileSync(target, data, 'utf8');
  savePaths.set(target, fs.realpathSync(target));
  return copying ? { path: target, projectId: copyId } : target;
});

ipcMain.handle('choose-folder', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths.length) return null;
  const folder = fs.realpathSync(r.filePaths[0]);
  exportFolders.add(folder);
  return folder;
});

ipcMain.handle('write-in-folder', (_e, { folder, name, data, encoding }) => {
  if (!exportFolders.has(folder) || fs.realpathSync(folder) !== folder || typeof name !== 'string' ||
      path.basename(name) !== name || /[\\/:]/.test(name) || !/\.(png|jpg|svg|dxf)$/i.test(name)) {
    throw new Error('Destino de exportação não autorizado');
  }
  const p = path.join(folder, name);
  try {
    if (fs.lstatSync(p).isSymbolicLink()) throw new Error('Destino de exportação inválido');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  fs.writeFileSync(p, encoding === 'binary' ? Buffer.from(data) : data, 'utf8');
  return p;
});

ipcMain.handle('open-dialog', async () => {
  const r = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [
      { name: 'Design, PDF ou SVG', extensions: ['canja', 'jrstudio', 'json', 'pdf', 'svg'] },
      { name: 'Design CANJA', extensions: ['canja'] },
      { name: 'Design legado', extensions: ['jrstudio', 'json'] },
      { name: 'Documento PDF', extensions: ['pdf'] },
      { name: 'Gráfico SVG', extensions: ['svg'] }
    ]
  });
  if (r.canceled || !r.filePaths.length) return null;
  const file = path.resolve(r.filePaths[0]);
  if (/\.pdf$/i.test(file)) return { path: file, data: Uint8Array.from(fs.readFileSync(file)) };
  if (/\.svg$/i.test(file)) return { path: file, data: fs.readFileSync(file, 'utf8') };
  if (!/\.(canja|jrstudio|json)$/i.test(file)) throw new Error('Ficheiro não suportado');
  return readDesign(file);
});

ipcMain.handle('autosave-write', (_e, data) => {
  const target = autosavePath();
  const temporary = target + '.tmp';
  const design = JSON.parse(data);
  if (design.filePath) {
    const file = designPath(design.filePath);
    if (!savePaths.has(file) && JSON.parse(readAutosave())?.filePath !== design.filePath) {
      throw new Error('Ficheiro de design não autorizado');
    }
  }
  try {
    fs.writeFileSync(temporary, data, 'utf8');
    fs.renameSync(temporary, target);
    try { archiveDesign(data, design); }
    catch (error) { console.warn('Histórico do projeto', error); }
    return true;
  } finally {
    if (fs.existsSync(temporary)) fs.rmSync(temporary, { force: true });
  }
});
// Fontes .woff do PDF vetorial (só ficheiros da pasta app/assets/fonts/pdf)
ipcMain.handle('read-pdf-font', (_e, rel) => {
  const dir = path.join(__dirname, 'app', 'assets', 'fonts', 'pdf');
  const name = typeof rel === 'string' ? path.basename(rel) : '';
  if (!/^[a-z0-9-]+\.woff$/i.test(name)) throw new Error('Fonte inválida');
  return Uint8Array.from(fs.readFileSync(path.join(dir, name)));
});

ipcMain.handle('autosave-clear', clearAutosave);

ipcMain.handle('autosave-read', readAutosaveWithHistory);

ipcMain.handle('trash-design', async (_e, id, savedAt, fromAutosave) => {
  if (deletingDesign || !isProjectId(id)) return false;
  deletingDesign = true;
  try {
    const raw = readAutosave();
    const design = JSON.parse(raw);
    const autosave = design && projectSummary(design, design.filePath || null);
    const current = autosave?.id === id;
    if (fromAutosave ? !current || autosave.savedAt !== savedAt : current) return false;
    const record = projectHistory.read(id);
    if (fromAutosave ? record?.entry.savedAt > savedAt : record?.entry.savedAt !== savedAt) return false;
    const file = fromAutosave && design.filePath ? designPath(design.filePath) : record && historyFilePath(record.entry);
    if (file) {
      if (!fromAutosave || checkDesignFile(file)) await shell.trashItem(file);
      savePaths.delete(file);
    }
    if (!(projectHistory.read(id)?.entry.savedAt > savedAt)) projectHistory.remove(id);
    if (current && readAutosave() === raw) clearAutosave();
    return true;
  } catch (error) {
    console.error('Não foi possível apagar o projeto', error);
    return false;
  } finally {
    deletingDesign = false;
  }
});

// Pedidos à internet feitos no processo principal (evita CORS e mantém o canvas exportável)
const fetchOptions = () => ({
  headers: { 'User-Agent': 'CANJA/1.0' },
  credentials: 'omit',
  signal: AbortSignal.timeout(30000)
});
ipcMain.handle('fetch-json', async (_e, value) => {
  const url = httpsURL(value);
  if (url.origin !== 'https://api.openverse.org') throw new Error('Serviço não autorizado');
  const response = await net.fetch(url.href, { ...fetchOptions(), redirect: 'error' });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
});

ipcMain.handle('fetch-data-url', async (_e, value) => {
  let url = httpsURL(value);
  const options = { ...fetchOptions(), redirect: 'manual' };
  const maxBytes = 40 * 1024 * 1024;
  for (let redirects = 0; redirects <= 5; redirects++) {
    const response = await net.fetch(url.href, options);
    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel();
      url = httpsURL(new URL(location, url).href);
      continue;
    }
    const type = (response.headers.get('content-type') || '').split(';')[0].trim();
    if (!response.ok || !type.startsWith('image/') || Number(response.headers.get('content-length')) > maxBytes || !response.body) {
      await response.body?.cancel();
      throw new Error('Imagem indisponível ou demasiado grande');
    }
    const chunks = [];
    let length = 0;
    for await (const chunk of response.body) {
      length += chunk.byteLength;
      if (length > maxBytes) throw new Error('Imagem demasiado grande');
      chunks.push(chunk);
    }
    return `data:${type};base64,${Buffer.concat(chunks, length).toString('base64')}`;
  }
  throw new Error('Demasiados redirecionamentos');
});
