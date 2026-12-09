const fs = require('node:fs');
const path = require('node:path');
const { isProjectId, projectSummary } = require('./app/project-history');

function createProjectHistory(directory) {
  function projectFile(id, extension) {
    if (!isProjectId(id)) throw new Error('Identificador de projeto inválido');
    return path.join(directory, id + extension);
  }

  function readEntry(id) {
    try { return JSON.parse(fs.readFileSync(projectFile(id, '.json'), 'utf8')); }
    catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }

  function writeAtomically(file, contents) {
    const temporary = file + '.tmp';
    try {
      fs.writeFileSync(temporary, contents, { mode: 0o600 });
      fs.renameSync(temporary, file);
    } finally { fs.rmSync(temporary, { force: true }); }
  }

  return {
    save(raw, design, association = null) {
      const entry = projectSummary(design, association?.filePath);
      const previous = readEntry(entry.id);
      if (previous && previous.savedAt >= entry.savedAt) return;
      fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
      writeAtomically(projectFile(entry.id, '.canja'), raw);
      writeAtomically(projectFile(entry.id, '.json'), JSON.stringify({ ...entry, ...association }));
    },
    list() {
      let files;
      try { files = fs.readdirSync(directory); }
      catch (error) {
        if (error.code === 'ENOENT') return [];
        throw error;
      }
      const entries = [];
      for (const file of files) {
        if (!file.endsWith('.json')) continue;
        const id = file.slice(0, -5);
        if (!isProjectId(id)) continue;
        try {
          const entry = readEntry(id);
          if (entry?.id === id && fs.existsSync(projectFile(id, '.canja'))) {
            entries.push({ id, name: entry.name, thumb: entry.thumb, savedAt: entry.savedAt });
          }
        } catch (error) { console.warn('Histórico: índice do projeto indisponível', error.message); }
      }
      return entries;
    },
    read(id) {
      const entry = readEntry(id);
      if (!entry || entry.id !== id) return null;
      try { return { entry, raw: fs.readFileSync(projectFile(id, '.canja'), 'utf8') }; }
      catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    },
    remove(id) {
      fs.rmSync(projectFile(id, '.canja'), { force: true });
      fs.rmSync(projectFile(id, '.json'), { force: true });
    }
  };
}

module.exports = { createProjectHistory };
