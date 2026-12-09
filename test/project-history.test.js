const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { projectId, newProjectId } = require('../app/project-history');
const { createProjectHistory } = require('../project-history');

const design = { name: 'Cartaz', width: 800, height: 600, pages: [{ objects: [] }] };

test('identidade estável para designs anteriores à introdução do histórico', () => {
  const withAutosave = { ...design, savedAt: 12345, filePath: '/exemplo/cartaz.canja', thumb: '' };
  assert.equal(projectId(design), projectId(withAutosave));
  assert.equal(projectId(design, withAutosave.filePath), projectId(withAutosave, withAutosave.filePath));
  assert.notEqual(projectId(design, '/exemplo/outro.canja'), projectId(design, withAutosave.filePath));
});

test('histórico local independente da gravação mais recente', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'canja-history-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const history = createProjectHistory(directory);
  const a = { ...design, projectId: newProjectId(), savedAt: 100 };
  const b = { ...design, projectId: newProjectId(), savedAt: 200, name: 'Convite' };
  const newer = { ...a, name: 'Cartaz atualizado', savedAt: 300 };
  history.save(JSON.stringify(a), a);
  history.save(JSON.stringify(b), b);
  history.save(JSON.stringify(newer), newer);
  history.save(JSON.stringify(a), a);

  const reopened = createProjectHistory(directory);
  assert.deepEqual(reopened.list().map(entry => entry.name).sort(), ['Cartaz atualizado', 'Convite']);
  assert.deepEqual(JSON.parse(reopened.read(a.projectId).raw), newer);
  assert.throws(() => reopened.read('../cartaz'), /Identificador/);
  reopened.remove(a.projectId);
  assert.equal(reopened.read(a.projectId), null);
  assert.deepEqual(reopened.list().map(entry => entry.id), [b.projectId]);
});
