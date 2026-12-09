const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { createRequire } = require('node:module');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

test('guardar um design legado cria um .canja e preserva o original', async t => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'canja-save-'));
  t.after(() => fs.rm(temp, { recursive: true, force: true }));
  const mainFile = path.resolve(__dirname, '../main.js');
  const requireMain = createRequire(mainFile);
  const old = path.join(temp, 'Antigo.jrstudio');
  const converted = path.join(temp, 'Antigo.canja');
  const original = await fs.readFile(path.join(__dirname, 'fixtures/legacy-v3.jrstudio'), 'utf8');
  await fs.writeFile(old, original);

  const handlers = new Map();
  let selectedPath;
  const electron = {
    app: {
      getPath: () => temp,
      setPath() {},
      requestSingleInstanceLock: () => false,
      quit() {},
      on() {},
      whenReady: () => new Promise(() => {}),
    },
    ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
    dialog: {
      showOpenDialog: async () => ({ filePaths: [old] }),
      showSaveDialog: async () => ({ filePath: selectedPath }),
    },
  };
  vm.runInNewContext(await fs.readFile(mainFile, 'utf8'), {
    require: name => name === 'electron' ? electron
      : name === './mcp/electron' ? {} : requireMain(name),
    __dirname: path.dirname(mainFile),
    process: { env: {} },
  });

  const opened = await handlers.get('open-dialog')();
  assert.equal(opened.path, old);
  assert.equal(opened.data, original);
  const save = handlers.get('save-dialog');
  const convertedDesign = { ...JSON.parse(original), app: 'CANJA', version: 4 };
  const options = { defaultName: 'Antigo.canja', data: JSON.stringify(convertedDesign) };

  // Também bloqueia uma substituição explícita do original no diálogo do Windows.
  selectedPath = old;
  await assert.rejects(save(null, options), /extensão .canja/);
  selectedPath = converted;
  assert.equal(await save(null, options), converted);
  assert.deepEqual(JSON.parse(await fs.readFile(converted, 'utf8')), convertedDesign);
  assert.equal(await fs.readFile(old, 'utf8'), original);

  // Depois da conversão, Guardar atualiza o ficheiro .canja já autorizado.
  const edited = { ...convertedDesign, name: 'Alterado' };
  selectedPath = undefined;
  assert.equal(await save(null, { ...options, filePath: converted, data: JSON.stringify(edited) }), converted);
  assert.deepEqual(JSON.parse(await fs.readFile(converted, 'utf8')), edited);
});
