const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('native', {
  isElectron: true,
  getPendingOpen: () => ipcRenderer.invoke('get-pending-open'),
  readPath: p => ipcRenderer.invoke('read-path', p),
  save: opts => ipcRenderer.invoke('save-dialog', opts),
  open: () => ipcRenderer.invoke('open-dialog'),
  chooseFolder: () => ipcRenderer.invoke('choose-folder'),
  writeInFolder: opts => ipcRenderer.invoke('write-in-folder', opts),
  autosaveWrite: data => ipcRenderer.invoke('autosave-write', data),
  autosaveRead: () => ipcRenderer.invoke('autosave-read'),
  autosaveClear: () => ipcRenderer.invoke('autosave-clear'),
  trashDesign: (id, savedAt, fromAutosave) => ipcRenderer.invoke('trash-design', id, savedAt, fromAutosave),
  historySave: data => ipcRenderer.invoke('project-history-save', data),
  historyList: () => ipcRenderer.invoke('project-history-list'),
  historyOpen: id => ipcRenderer.invoke('project-history-open', id),
  readPdfFont: rel => ipcRenderer.invoke('read-pdf-font', rel),
  fetchJSON: url => ipcRenderer.invoke('fetch-json', url),
  fetchDataURL: url => ipcRenderer.invoke('fetch-data-url', url),
  aiStart: () => ipcRenderer.invoke('mcp-start'),
  aiStop: () => ipcRenderer.invoke('mcp-stop'),
  aiConnect: target => ipcRenderer.invoke('mcp-connect', target),
  aiPickImages: () => ipcRenderer.invoke('mcp-pick-images'),
  onAiRequest: handler => ipcRenderer.on('mcp-editor-request', async (_event, { id, name, args }) => {
    try { ipcRenderer.send('mcp-editor-result', id, null, await handler(name, args)); }
    catch (error) { ipcRenderer.send('mcp-editor-result', id, error.message); }
  }),
  onOpenPath: cb => ipcRenderer.on('open-path', (_e, p) => cb(p))
});
