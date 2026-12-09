const { app, clipboard, dialog, ipcMain, shell } = require('electron');
const { randomUUID } = require('node:crypto');
const { readFile, stat } = require('node:fs/promises');
const path = require('node:path');
const { createLocalMcp } = require('./local');

function configureAiBridge(getWindow) {
  let pending = null;
  const local = createLocalMcp({
    file: path.join(app.getPath('userData'), 'canja-mcp.json'),
    version: app.getVersion(),
    run(name, args, signal) {
      const window = getWindow();
      if (!window || window.isDestroyed() || signal.aborted) throw new Error('A CANJA está indisponível.');
      if (pending) throw new Error('A CANJA está ocupada com outro pedido. Tenta novamente.');
      if (['usar_canja', 'gravar_design', 'exportar_design'].includes(name)) {
        if (window.isMinimized()) window.restore();
        window.focus();
      }
      const contents = window.webContents;
      return new Promise((resolve, reject) => {
        const id = randomUUID();
        const finish = (error, value) => {
          clearTimeout(timer);
          contents.off('destroyed', destroyed);
          signal.removeEventListener('abort', aborted);
          pending = null;
          if (error) reject(new Error(error));
          else resolve(value);
        };
        // Uma confirmação do diálogo do sistema pode demorar enquanto o utilizador escolhe o ficheiro.
        const timer = setTimeout(() => finish('A CANJA não respondeu a tempo.'), 120000);
        const destroyed = () => finish('A janela da CANJA foi fechada.');
        const aborted = () => reject(new Error('Pedido MCP cancelado.'));
        contents.once('destroyed', destroyed);
        signal.addEventListener('abort', aborted, { once: true });
        pending = { id, finish };
        try { contents.send('mcp-editor-request', { id, name, args }); }
        catch (error) { finish(error.message); }
      });
    }
  });

  function fromEditor(event) {
    const current = getWindow();
    return current && !current.isDestroyed() && event.sender === current.webContents &&
      event.senderFrame === current.webContents.mainFrame;
  }
  ipcMain.on('mcp-editor-result', (event, id, error, result) => {
    if (fromEditor(event) && pending?.id === id) pending.finish(error, result);
  });
  const commands = {
    'mcp-start': local.start,
    'mcp-stop': local.stop,
    'mcp-pick-images': async () => {
      const formats = { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', gif: 'gif', webp: 'webp', bmp: 'bmp', svg: 'svg+xml' };
      const { canceled, filePaths } = await dialog.showOpenDialog(getWindow(), {
        properties: ['openFile', 'multiSelections'], filters: [{ name: 'Imagens', extensions: Object.keys(formats) }]
      });
      if (canceled) return [];
      const files = [];
      let total = 0;
      for (const file of filePaths) {
        const format = formats[path.extname(file).slice(1).toLowerCase()];
        const info = await stat(file);
        total += info.size;
        if (!format || !info.isFile() || total > 40 * 1024 * 1024) throw new Error('Seleciona imagens até 40 MB no total.');
        files.push({ name: path.basename(file), mime: 'image/' + format, data: Uint8Array.from(await readFile(file)) });
      }
      return files;
    },
    'mcp-connect': async target => {
      const config = local.connection();
      if (!config) throw new Error('Ativa a ligação IA primeiro.');
      if (target === 'vscode') {
        const payload = JSON.stringify({ name: 'canja', type: 'http', ...config });
        await shell.openExternal('vscode:mcp/install?' + encodeURIComponent(payload));
      } else if (target === 'cursor') {
        const payload = Buffer.from(JSON.stringify(config)).toString('base64');
        await shell.openExternal('cursor://anysphere.cursor-deeplink/mcp/install?name=canja&config=' + encodeURIComponent(payload));
      } else if (target === 'config') {
        clipboard.writeText(JSON.stringify({ url: config.url, headers: config.headers }, null, 2));
      } else if (target === 'claude') {
        clipboard.writeText('claude mcp add --scope user --transport http canja ' + config.url +
          ' --header "Authorization: ' + config.headers.Authorization + '"');
      } else if (target === 'codex') {
        clipboard.writeText('[mcp_servers.canja]\nurl = "' + config.url +
          '"\nhttp_headers = { Authorization = "' + config.headers.Authorization + '" }\n');
      } else throw new Error('Cliente MCP desconhecido.');
    }
  };
  for (const [channel, handler] of Object.entries(commands)) {
    ipcMain.handle(channel, (event, ...args) => {
      if (!fromEditor(event)) throw new Error('Pedido CANJA não autorizado.');
      return handler(...args);
    });
  }
  app.on('before-quit', () => { void local.stop(); });
}

module.exports = { configureAiBridge };
