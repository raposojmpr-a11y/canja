/* Identidade e armazenamento local do histórico de projetos. */
(function () {
  'use strict';
  const isProjectId = id => typeof id === 'string' && /^(?:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|legacy-[a-f0-9]{16})$/.test(id);
  function newProjectId() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
  }

  function projectId(design, filePath = null) {
    if (isProjectId(design.projectId)) return design.projectId;
    // Os ficheiros anteriores ao histórico precisam de uma identidade estável ao voltar a abrir.
    const { thumb, savedAt, filePath: _oldPath, ...content } = design;
    const source = filePath || JSON.stringify(content);
    let first = 2166136261, second = 2654435761;
    for (let i = 0; i < source.length; i++) {
      first = Math.imul(first ^ source.charCodeAt(i), 16777619);
      second = Math.imul(second ^ source.charCodeAt(i), 2246822519);
    }
    const hex = n => (n >>> 0).toString(16).padStart(8, '0');
    return 'legacy-' + hex(first) + hex(second);
  }

  function projectSummary(design, filePath) {
    if (!design || !Number.isInteger(design.width) || !Number.isInteger(design.height) || !Array.isArray(design.pages)) {
      throw new Error('Design inválido');
    }
    return {
      id: projectId(design, filePath),
      name: typeof design.name === 'string' && design.name || 'Design sem título',
      thumb: typeof design.thumb === 'string' && /^data:image\/(?:jpeg|png|webp);base64,/i.test(design.thumb) ? design.thumb : '',
      savedAt: Number.isFinite(design.savedAt) && design.savedAt >= 0 && design.savedAt <= 8640000000000000 ? design.savedAt : 0
    };
  }

  function createWebHistory() {
    let opening;
    function open() {
      if (!opening) {
        opening = new Promise((resolve, reject) => {
          const request = indexedDB.open('canja-project-history', 1);
          request.onupgradeneeded = () => {
            request.result.createObjectStore('projects', { keyPath: 'id' });
            request.result.createObjectStore('designs');
          };
          request.onsuccess = () => {
            const db = request.result;
            db.onversionchange = () => { db.close(); opening = null; };
            resolve(db);
          };
          request.onerror = () => reject(request.error);
        }).catch(error => { opening = null; throw error; });
      }
      return opening;
    }
    async function transaction(stores, mode, action) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(stores, mode);
        const result = action(tx);
        tx.oncomplete = () => resolve(result?.result);
        tx.onabort = () => reject(tx.error || new Error('Não foi possível guardar o histórico'));
      });
    }
    return {
      save(raw, design = JSON.parse(raw)) {
        const entry = projectSummary(design, null);
        return transaction(['projects', 'designs'], 'readwrite', tx => {
          const projects = tx.objectStore('projects');
          const existing = projects.get(entry.id);
          existing.onsuccess = () => {
            if (existing.result && existing.result.savedAt >= entry.savedAt) return;
            projects.put(entry);
            tx.objectStore('designs').put(raw, entry.id);
          };
        });
      },
      list: () => transaction('projects', 'readonly', tx => tx.objectStore('projects').getAll()),
      read: id => transaction('designs', 'readonly', tx => tx.objectStore('designs').get(id)),
      remove: (id, savedAt) => transaction(['projects', 'designs'], 'readwrite', tx => {
        const projects = tx.objectStore('projects');
        const existing = projects.get(id);
        existing.onsuccess = () => {
          if (existing.result && existing.result.savedAt !== savedAt) return;
          projects.delete(id);
          tx.objectStore('designs').delete(id);
        };
        return existing;
      }).then(entry => !entry || entry.savedAt === savedAt)
    };
  }

  const api = { isProjectId, newProjectId, projectId, projectSummary, createWebHistory };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else window.CanjaProjectHistory = api;
})();
