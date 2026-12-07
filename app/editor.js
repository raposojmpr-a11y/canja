/* JR Studio — editor de design (Fabric.js 5) */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const D = window.JRDATA;
  const native = window.native || null;
  const EXTRA = ['id', 'name', 'locked', 'isBg', 'isBgImg', 'selectable', 'evented', 'hasControls',
    'lockMovementX', 'lockMovementY', 'lockRotation', 'lockScalingX', 'lockScalingY', 'editable', 'hoverCursor'];
  const CLIP_MARK = '__JRSTUDIO_CLIP__';
  const MAX_IMG = 2560;

  fabric.enableGLFiltering = false;
  fabric.Object.prototype.set({
    transparentCorners: false, cornerColor: '#ffffff', cornerStrokeColor: '#6c3cf0', borderColor: '#6c3cf0',
    cornerSize: 11, cornerStyle: 'circle', borderScaleFactor: 1.5, padding: 2
  });

  // ---------- estado ----------
  let doc = null;            // { name, width, height, pages:[{json,thumb}], uploads:[], filePath }
  let cur = 0;
  let zoom = 1;
  let loading = false;
  let state = null;          // snapshot JSON (string) da página atual
  let undoStack = [], redoStack = [];
  let clipboard = null;
  let commitTimer = null, autosaveTimer = null, thumbTimer = null;
  let guides = { v: false, h: false };

  const canvas = new fabric.Canvas('c', {
    preserveObjectStacking: true, backgroundColor: '#ffffff', stopContextMenu: true,
    selectionColor: 'rgba(108,60,240,0.08)', selectionBorderColor: '#6c3cf0', selectionLineWidth: 1
  });

  // ---------- util ----------
  const uid = () => Math.random().toString(36).slice(2, 10);
  const W = () => doc.width, H = () => doc.height;
  const S = () => Math.min(W(), H()) / 1000;
  function toast(msg, ms = 2400) {
    const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), ms);
  }
  function hex(c) {
    if (!c || typeof c !== 'string' || c === 'transparent') return '#000000';
    try { return '#' + new fabric.Color(c).toHex(); } catch { return '#000000'; }
  }
  const isText = o => o && /^(textbox|i-text|text)$/.test(o.type);
  const isImage = o => o && o.type === 'image';
  const isShape = o => o && !isText(o) && !isImage(o) && !/^(group|activeSelection)$/.test(o.type);
  const userObjects = () => canvas.getObjects().filter(o => !o.isBg && !o.isBgImg);
  const safeName = n => (n || 'design').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim() || 'design';

  // ---------- ficheiros ----------
  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  const dataURLtoB64 = u => u.slice(u.indexOf(',') + 1);
  function b64toBlob(b64, type) {
    const bin = atob(b64); const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type });
  }
  async function saveOut({ name, filters, data, encoding, mime }) {
    if (native) return native.save({ defaultName: name, filters, data, encoding });
    if (encoding === 'base64') download(name, b64toBlob(data, mime));
    else if (encoding === 'binary') download(name, new Blob([data], { type: mime }));
    else download(name, new Blob([data], { type: mime }));
    return name;
  }

  // ---------- documento ----------
  function newDoc(w, h, name) {
    doc = { name: name || 'Design sem título', width: Math.round(w), height: Math.round(h), pages: [{ json: null, thumb: null }], uploads: [], filePath: null };
    cur = 0;
    openEditor();
  }

  function bgRect(fill) {
    return new fabric.Rect({ left: 0, top: 0, width: W(), height: H(), fill: fill || '#ffffff', strokeWidth: 0,
      selectable: false, evented: false, isBg: true, hoverCursor: 'default', originX: 'left', originY: 'top', id: 'bg' });
  }
  function ensureBg() {
    let bg = canvas.getObjects().find(o => o.isBg);
    if (!bg) { bg = bgRect(); canvas.insertAt(bg, 0); }
    bg.set({ left: 0, top: 0, width: W(), height: H(), scaleX: 1, scaleY: 1, angle: 0 });
    canvas.moveTo(bg, 0);
    const bi = canvas.getObjects().find(o => o.isBgImg);
    if (bi) canvas.moveTo(bi, 1);
    return bg;
  }
  const snapshot = () => JSON.stringify(canvas.toJSON(EXTRA));

  function loadJSON(json, cb) {
    loading = true;
    canvas.discardActiveObject();
    const done = () => {
      ensureBg();
      canvas.getObjects().forEach(o => { if (o.locked) applyLock(o, true); });
      canvas.requestRenderAll();
      loading = false;
      state = snapshot();
      cb && cb();
    };
    if (!json) { canvas.clear(); canvas.backgroundColor = '#ffffff'; done(); return; }
    canvas.loadFromJSON(json, done);
  }

  function savePage() {
    if (!doc) return;
    doc.pages[cur].json = state || snapshot();
  }

  // ---------- histórico ----------
  function commit() {
    if (loading) return;
    clearTimeout(commitTimer);
    commitTimer = setTimeout(flushCommit, 30);
  }
  function flushCommit() {
    if (loading || !doc) return;
    const snap = snapshot();
    if (snap === state) return;
    if (state) undoStack.push(state);
    if (undoStack.length > 100) undoStack.shift();
    redoStack = [];
    state = snap;
    savePage();
    afterChange();
  }
  function afterChange() {
    updateUndoButtons();
    refreshLayers();
    updateCtx();
    scheduleThumb();
    scheduleAutosave();
    $('#saveState').textContent = 'Alterações por guardar';
  }
  function undo() {
    flushCommitNow();
    if (!undoStack.length) return;
    redoStack.push(state);
    const s = undoStack.pop();
    loadJSON(s, () => { savePage(); afterChange(); });
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(state);
    const s = redoStack.pop();
    loadJSON(s, () => { savePage(); afterChange(); });
  }
  function flushCommitNow() { if (commitTimer) { clearTimeout(commitTimer); commitTimer = null; flushCommit(); } }
  function updateUndoButtons() {
    $('#btnUndo').disabled = !undoStack.length;
    $('#btnRedo').disabled = !redoStack.length;
  }

  canvas.on('object:added', commit);
  canvas.on('object:removed', commit);
  canvas.on('object:modified', commit);
  canvas.on('text:changed', commit);

  // ---------- zoom / layout ----------
  function setZoom(z) {
    zoom = Math.min(5, Math.max(0.03, z));
    canvas.setDimensions({ width: Math.round(W() * zoom), height: Math.round(H() * zoom) });
    canvas.setZoom(zoom);
    layoutHolder();
    $('#zoomLabel').textContent = Math.round(zoom * 100) + '%';
  }
  function layoutHolder() {
    const ws = $('#workspace'), holder = $('#canvasHolder');
    const cw = W() * zoom, ch = H() * zoom, pad = 40;
    const left = Math.max(pad, (ws.clientWidth - cw) / 2), top = Math.max(pad, (ws.clientHeight - ch) / 2);
    holder.style.left = left + 'px'; holder.style.top = top + 'px';
    let sp = $('#wsSpacer');
    if (!sp) { sp = document.createElement('div'); sp.id = 'wsSpacer'; sp.style.cssText = 'position:absolute;width:1px;height:1px'; ws.appendChild(sp); }
    sp.style.left = (left + cw + pad - 1) + 'px'; sp.style.top = (top + ch + pad - 1) + 'px';
    canvas.calcOffset();
  }
  function fit() {
    const ws = $('#workspace');
    setZoom(Math.min((ws.clientWidth - 80) / W(), (ws.clientHeight - 80) / H()));
  }
  window.addEventListener('resize', () => doc && layoutHolder());
  $('#workspace').addEventListener('scroll', () => canvas.calcOffset());
  $('#workspace').addEventListener('wheel', e => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    setZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
  }, { passive: false });
  $('#zoomIn').onclick = () => setZoom(zoom * 1.2);
  $('#zoomOut').onclick = () => setZoom(zoom / 1.2);
  $('#zoomFit').onclick = fit;

  // ---------- guias de alinhamento ----------
  canvas.on('object:moving', e => {
    const o = e.target; const t = 8 / zoom;
    guides = { v: false, h: false, l: false, r: false, t: false, b: false };
    const c = o.getCenterPoint();
    let nx = c.x, ny = c.y;
    if (Math.abs(c.x - W() / 2) < t) { nx = W() / 2; guides.v = true; }
    if (Math.abs(c.y - H() / 2) < t) { ny = H() / 2; guides.h = true; }
    if (guides.v || guides.h) { o.setPositionByOrigin(new fabric.Point(nx, ny), 'center', 'center'); o.setCoords(); }
    const br = o.getBoundingRect(true, true);
    if (!guides.v) {
      if (Math.abs(br.left) < t) { o.left -= br.left; guides.l = true; }
      else if (Math.abs(br.left + br.width - W()) < t) { o.left -= br.left + br.width - W(); guides.r = true; }
    }
    if (!guides.h) {
      if (Math.abs(br.top) < t) { o.top -= br.top; guides.t = true; }
      else if (Math.abs(br.top + br.height - H()) < t) { o.top -= br.top + br.height - H(); guides.b = true; }
    }
    o.setCoords();
  });
  const clearGuides = () => { guides = {}; canvas.requestRenderAll(); };
  canvas.on('mouse:up', clearGuides);
  canvas.on('after:render', opt => {
    if (opt && opt.ctx && opt.ctx !== canvas.contextContainer) return;
    if (!guides || !Object.values(guides).some(Boolean)) return;
    const ctx = canvas.contextContainer, w = W() * zoom, h = H() * zoom;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (canvas.getRetinaScaling) { const r = canvas.getRetinaScaling(); ctx.scale(r, r); }
    ctx.strokeStyle = '#ff2fa0'; ctx.lineWidth = 1; ctx.setLineDash([5, 4]);
    ctx.beginPath();
    if (guides.v) { ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); }
    if (guides.h) { ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); }
    if (guides.l) { ctx.moveTo(1, 0); ctx.lineTo(1, h); }
    if (guides.r) { ctx.moveTo(w - 1, 0); ctx.lineTo(w - 1, h); }
    if (guides.t) { ctx.moveTo(0, 1); ctx.lineTo(w, 1); }
    if (guides.b) { ctx.moveTo(0, h - 1); ctx.lineTo(w, h - 1); }
    ctx.stroke(); ctx.restore();
  });

  // ---------- adicionar objetos ----------
  function place(o, at) {
    o.set({ id: o.id || uid() });
    if (at) o.setPositionByOrigin(new fabric.Point(at.x, at.y), 'center', 'center');
    else o.setPositionByOrigin(new fabric.Point(W() / 2, H() / 2), 'center', 'center');
    canvas.add(o); o.setCoords();
    canvas.setActiveObject(o); canvas.requestRenderAll();
  }

  function addText(kind) {
    const s = S();
    const cfg = {
      title: { text: 'Adicionar um título', fontSize: 90 * s, fontWeight: 800 },
      subtitle: { text: 'Adicionar um subtítulo', fontSize: 56 * s, fontWeight: 600 },
      body: { text: 'Adicionar um pouco de texto ao corpo do design.', fontSize: 34 * s, fontWeight: 'normal' }
    }[kind];
    const t = new fabric.Textbox(cfg.text, {
      width: W() * 0.7, fontFamily: 'Segoe UI', fill: '#1c1d24', textAlign: 'center', lineHeight: 1.16,
      fontSize: cfg.fontSize, fontWeight: cfg.fontWeight
    });
    place(t);
  }

  function makeShape(def, color) {
    const sz = Math.min(W(), H()) * 0.3, fill = color || '#6c3cf0';
    let o;
    switch (def.kind) {
      case 'rect': o = new fabric.Rect({ width: sz, height: sz, fill, strokeWidth: 0, rx: (def.round || 0) * sz, ry: (def.round || 0) * sz }); break;
      case 'circle': o = new fabric.Circle({ radius: sz / 2, fill, strokeWidth: 0 }); break;
      case 'poly': o = new fabric.Polygon(def.pts.map(p => ({ x: p.x * sz / 100, y: p.y * sz / 100 })), { fill, strokeWidth: 0 }); break;
      case 'path': o = new fabric.Path(def.d, { fill, strokeWidth: 0, fillRule: 'evenodd' }); o.scaleToWidth(sz); break;
      case 'pathStroke': {
        o = new fabric.Path(def.d, { fill: '', stroke: color || '#1c1d24', strokeWidth: 8, strokeLineCap: 'round', strokeLineJoin: 'round', strokeUniform: true });
        o.scaleToWidth(sz);
        o.set({ strokeWidth: Math.max(2, 10 * S()) });
        break;
      }
      case 'line': {
        const len = Math.min(W(), H()) * 0.5;
        o = new fabric.Line([0, 0, len, 0], { stroke: '#1c1d24', strokeWidth: (def.width || 1) * Math.max(2, 6 * S()), strokeLineCap: 'round',
          strokeDashArray: def.dash ? [18 * S(), 12 * S()] : null, strokeUniform: true });
        break;
      }
    }
    o.set({ name: def.name });
    return o;
  }
  const addShape = def => place(makeShape(def));

  function downscale(dataURL) {
    return new Promise(res => {
      const im = new Image();
      im.onload = () => {
        const m = Math.max(im.width, im.height);
        if (m <= MAX_IMG) return res(dataURL);
        const k = MAX_IMG / m, c = document.createElement('canvas');
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        res(/^data:image\/(png|webp|gif|svg)/.test(dataURL) ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9));
      };
      im.onerror = () => res(dataURL);
      im.src = dataURL;
    });
  }
  const readFile = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });

  function addImage(url, at) {
    fabric.Image.fromURL(url, img => {
      if (!img || !img.width) { toast('Não foi possível abrir a imagem'); return; }
      const k = Math.min(W() * 0.6 / img.width, H() * 0.6 / img.height, 1);
      img.set({ scaleX: k, scaleY: k, name: 'Imagem' });
      place(img, at);
    }, { crossOrigin: 'anonymous' });
  }
  async function importFiles(files, at) {
    for (const f of files) {
      if (/\.jrstudio$/i.test(f.name) || f.type === 'application/json') { openFromText(await f.text(), null); return; }
      if (!f.type.startsWith('image/')) continue;
      const url = await downscale(await readFile(f));
      doc.uploads.unshift(url); if (doc.uploads.length > 40) doc.uploads.pop();
      renderUploads();
      addImage(url, at);
    }
  }

  // ---------- fundo ----------
  function setBgFill(fill) {
    const bg = ensureBg();
    bg.set('fill', typeof fill === 'string' ? fill : new fabric.Gradient(JSON.parse(JSON.stringify(fill))));
    canvas.requestRenderAll(); commit();
  }
  function setImageAsBg(img) {
    canvas.getObjects().filter(o => o.isBgImg).forEach(o => canvas.remove(o));
    const k = Math.max(W() / img.width, H() / img.height);
    img.set({ scaleX: k, scaleY: k, angle: 0, flipX: false, flipY: false, originX: 'center', originY: 'center',
      left: W() / 2, top: H() / 2, isBgImg: true, selectable: false, evented: false, hoverCursor: 'default', name: 'Imagem de fundo' });
    canvas.discardActiveObject();
    canvas.moveTo(img, 1);
    canvas.requestRenderAll(); commit();
  }
  function removeBgImage() {
    const list = canvas.getObjects().filter(o => o.isBgImg);
    if (!list.length) { toast('Esta página não tem imagem de fundo'); return; }
    list.forEach(o => canvas.remove(o));
  }

  // ---------- modelos ----------
  function templateJSON(t) {
    const r = t.build(W(), H());
    const bg = { type: 'rect', left: 0, top: 0, width: W(), height: H(), fill: r.bg, strokeWidth: 0, selectable: false,
      evented: false, isBg: true, hoverCursor: 'default', originX: 'left', originY: 'top', id: 'bg' };
    const objs = r.objects.map(o => Object.assign({ id: uid() }, o));
    return JSON.stringify({ version: fabric.version, objects: [bg, ...objs] });
  }
  function applyTemplate(t) {
    flushCommitNow();
    if (state) undoStack.push(state);
    redoStack = [];
    loadJSON(templateJSON(t), () => { savePage(); afterChange(); toast('Modelo aplicado — Ctrl+Z para desfazer'); });
  }
  function renderJSONToURL(json, multiplier, format = 'png', quality = 0.92) {
    return new Promise(res => {
      const el = document.createElement('canvas');
      const sc = new fabric.StaticCanvas(el, { width: W(), height: H(), enableRetinaScaling: false, renderOnAddRemove: false });
      sc.loadFromJSON(json || { objects: [] }, () => {
        sc.renderAll();
        const url = sc.toDataURL({ format, quality, multiplier });
        sc.dispose();
        res(url);
      });
    });
  }
  async function renderTemplateThumbs() {
    const grid = $('#templateGrid'); grid.innerHTML = '';
    const mult = 220 / Math.max(W(), H());
    for (const t of D.templates) {
      const b = document.createElement('button'); b.className = 'tpl'; b.title = t.name;
      b.innerHTML = `<img alt=""><span>${t.name}</span>`;
      b.onclick = () => applyTemplate(t);
      grid.appendChild(b);
      renderJSONToURL(templateJSON(t), mult).then(u => { b.querySelector('img').src = u; });
    }
  }

  // ---------- painel ----------
  function setupPanels() {
    $$('.rail button').forEach(b => b.onclick = () => {
      $$('.rail button').forEach(x => x.classList.toggle('active', x === b));
      $$('.panel-page').forEach(p => p.classList.toggle('hidden', p.dataset.page !== b.dataset.panel));
      if (b.dataset.panel === 'layers') refreshLayers();
    });
    const fillGrid = (el, list) => list.forEach(def => {
      const b = document.createElement('button'); b.className = 'shape-btn'; b.title = def.name; b.innerHTML = def.svg;
      b.onclick = () => addShape(def); el.appendChild(b);
    });
    fillGrid($('#shapeGrid'), D.shapes); fillGrid($('#lineGrid'), D.lines); fillGrid($('#iconGrid'), D.icons);
    $$('.text-add').forEach(b => b.onclick = () => addText(b.dataset.text));
    D.textCombos.forEach(c => {
      const b = document.createElement('button'); b.className = 'combo'; b.innerHTML = c.label;
      b.onclick = () => {
        const s = S() * Math.min(1, W() / (900 * S()));
        fabric.util.enlivenObjects(c.build(s), objs => {
          const g = new fabric.Group(objs);
          const items = g._objects.slice();
          g.setPositionByOrigin(new fabric.Point(W() / 2, H() / 2), 'center', 'center');
          const sel = new fabric.ActiveSelection([], { canvas });
          g._restoreObjectsState(); // devolve coordenadas absolutas aos objetos
          items.forEach(o => { o.set({ id: uid() }); canvas.add(o); sel.addWithUpdate(o); });
          canvas.setActiveObject(sel); canvas.requestRenderAll();
        });
      };
      $('#textCombos').appendChild(b);
    });
    const sw = $('#bgSwatches');
    D.colors.forEach(c => { const d = document.createElement('div'); d.className = 'swatch'; d.style.background = c; d.title = c; d.onclick = () => setBgFill(c); sw.appendChild(d); });
    const gw = $('#bgGradients');
    D.gradients.forEach(g => {
      const d = document.createElement('div'); d.className = 'swatch';
      const ang = g.coords.x2 && g.coords.y2 ? '135deg' : g.coords.x2 ? '90deg' : '180deg';
      d.style.background = `linear-gradient(${ang},${g.colorStops[0].color},${g.colorStops[1].color})`;
      d.onclick = () => setBgFill(g); gw.appendChild(d);
    });
    $('#bgColor').oninput = e => setBgFill(e.target.value);
    const rm = document.createElement('button'); rm.className = 'btn wide'; rm.textContent = 'Remover imagem de fundo';
    rm.onclick = removeBgImage;
    document.querySelector('[data-page="background"]').appendChild(rm);

    $('#btnUpload').onclick = () => $('#fileInput').click();
    $('#fileInput').onchange = e => { importFiles([...e.target.files]); e.target.value = ''; };
    const fsel = $('#fontFamily');
    D.fonts.forEach(f => { const o = document.createElement('option'); o.value = f; o.textContent = f; o.style.fontFamily = f; fsel.appendChild(o); });
  }
  function renderUploads() {
    const g = $('#uploadGrid'); g.innerHTML = '';
    (doc.uploads || []).forEach(u => { const i = document.createElement('img'); i.src = u; i.onclick = () => addImage(u); g.appendChild(i); });
  }

  // ---------- camadas ----------
  function layerName(o) {
    if (o.name && !isText(o)) return o.name;
    if (isText(o)) return '“' + (o.text || '').replace(/\s+/g, ' ').slice(0, 28) + '”';
    return { rect: 'Retângulo', circle: 'Círculo', polygon: 'Polígono', path: 'Forma', line: 'Linha', image: 'Imagem', group: 'Grupo' }[o.type] || o.type;
  }
  function refreshLayers() {
    const ul = $('#layerList'); if (!ul || ul.closest('.hidden')) return;
    ul.innerHTML = '';
    const act = canvas.getActiveObjects();
    userObjects().slice().reverse().forEach(o => {
      const li = document.createElement('li'); if (act.includes(o)) li.className = 'sel';
      li.innerHTML = `<span class="nm"></span><button title="Mostrar/ocultar">${o.visible === false ? '◌' : '●'}</button><button title="Bloquear">${o.locked ? '🔒' : '🔓'}</button>`;
      li.querySelector('.nm').textContent = layerName(o);
      li.onclick = () => { canvas.setActiveObject(o); canvas.requestRenderAll(); };
      const [bv, bl] = li.querySelectorAll('button');
      bv.onclick = e => { e.stopPropagation(); o.visible = o.visible === false; canvas.requestRenderAll(); commit(); };
      bl.onclick = e => { e.stopPropagation(); applyLock(o, !o.locked); canvas.requestRenderAll(); commit(); };
      ul.appendChild(li);
    });
  }

  // ---------- barra contextual ----------
  const selObjs = () => {
    const a = canvas.getActiveObject();
    if (!a) return [];
    return a.type === 'activeSelection' ? a.getObjects() : [a];
  };
  function each(fn) {
    const a = canvas.getActiveObject(); if (!a) return;
    selObjs().forEach(fn);
    if (a.type === 'activeSelection') a.addWithUpdate();
    a.setCoords(); canvas.requestRenderAll(); commit();
  }
  function updateCtx() {
    const a = canvas.getActiveObject();
    const objs = selObjs();
    const show = (k, v) => $(`[data-ctx="${k}"]`).classList.toggle('hidden', !v);
    $('#ctxHint').classList.toggle('hidden', !!a);
    show('common', !!a);
    const allText = objs.length && objs.every(isText);
    const allShape = objs.length && objs.every(isShape);
    const oneImg = objs.length === 1 && isImage(objs[0]);
    show('text', allText); show('shape', allShape); show('image', oneImg);
    if (!a) return;
    const o = objs[0];
    if (allText) {
      $('#fontFamily').value = o.fontFamily;
      $('#fontSize').value = Math.round(o.fontSize * (o.scaleX || 1));
      $('#textColor').value = hex(o.fill);
      $('#tBold').classList.toggle('on', o.fontWeight === 'bold' || +o.fontWeight >= 600);
      $('#tItalic').classList.toggle('on', o.fontStyle === 'italic');
      $('#tUnder').classList.toggle('on', !!o.underline);
      $('#tAlign').value = o.textAlign;
      $('#tSpacing').value = o.charSpacing || 0;
      $('#tLine').value = o.lineHeight || 1.16;
    }
    if (allShape) {
      const strokeOnly = o.type === 'line' || (!o.fill && o.stroke);
      $('#shapeFill').value = hex(strokeOnly ? o.stroke : o.fill);
      $('#shapeStroke').value = hex(o.stroke || '#000000');
      $('#strokeWidth').value = Math.round(o.strokeWidth || 0);
      $('#radiusWrap').classList.toggle('hidden', !(objs.length === 1 && o.type === 'rect'));
      if (o.type === 'rect') { $('#shapeRadius').max = Math.round(Math.min(o.width, o.height) / 2); $('#shapeRadius').value = o.rx || 0; }
    }
    if (oneImg) {
      $('#imgGray').classList.toggle('on', (o.filters || []).some(f => f.type === 'Grayscale'));
      const b = (o.filters || []).find(f => f.type === 'Brightness');
      $('#imgBright').value = b ? b.brightness : 0;
    }
    $('#opacity').value = a.opacity ?? 1;
    $('#btnGroup').textContent = a.type === 'group' ? 'Desagrupar' : 'Agrupar';
    $('#btnGroup').classList.toggle('hidden', !(a.type === 'group' || a.type === 'activeSelection'));
    $('#btnLock').classList.toggle('on', !!a.locked);
  }
  canvas.on('selection:created', () => { updateCtx(); refreshLayers(); });
  canvas.on('selection:updated', () => { updateCtx(); refreshLayers(); });
  canvas.on('selection:cleared', () => { updateCtx(); refreshLayers(); });
  canvas.on('object:scaling', e => { if (isText(e.target)) updateCtx(); });

  function setupCtx() {
    $('#fontFamily').onchange = e => each(o => { o.set('fontFamily', e.target.value); });
    $('#fontSize').onchange = e => {
      const v = Math.max(4, +e.target.value || 12);
      each(o => { const k = o.scaleX || 1; o.set({ fontSize: v, width: o.width * k, scaleX: 1, scaleY: 1 }); });
    };
    $('#textColor').oninput = e => each(o => o.set('fill', e.target.value));
    $('#tBold').onclick = () => { const on = !$('#tBold').classList.contains('on'); each(o => o.set('fontWeight', on ? 'bold' : 'normal')); };
    $('#tItalic').onclick = () => { const on = !$('#tItalic').classList.contains('on'); each(o => o.set('fontStyle', on ? 'italic' : 'normal')); };
    $('#tUnder').onclick = () => { const on = !$('#tUnder').classList.contains('on'); each(o => o.set('underline', on)); };
    $('#tUpper').onclick = () => each(o => {
      const up = o.text === o.text.toUpperCase();
      o.set('text', up ? o.text.toLowerCase().replace(/(^|[.!?]\s+|\n)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : o.text.toUpperCase());
    });
    $('#tAlign').onchange = e => each(o => o.set('textAlign', e.target.value));
    $('#tSpacing').oninput = e => each(o => o.set('charSpacing', +e.target.value));
    $('#tLine').oninput = e => each(o => o.set('lineHeight', +e.target.value));

    $('#shapeFill').oninput = e => each(o => {
      if (o.type === 'line' || (!o.fill && o.stroke)) o.set('stroke', e.target.value); else o.set('fill', e.target.value);
    });
    $('#shapeStroke').oninput = e => each(o => { o.set('stroke', e.target.value); if (!o.strokeWidth) o.set('strokeWidth', Math.max(2, 6 * S())); });
    $('#strokeWidth').onchange = e => each(o => o.set({ strokeWidth: +e.target.value, strokeUniform: true, stroke: o.stroke || '#1c1d24' }));
    $('#shapeRadius').oninput = e => each(o => { if (o.type === 'rect') o.set({ rx: +e.target.value, ry: +e.target.value }); });

    const setFilter = (o, type, make) => {
      o.filters = (o.filters || []).filter(f => f.type !== type);
      const f = make(); if (f) o.filters.push(f);
      o.applyFilters();
    };
    $('#imgGray').onclick = () => {
      const on = !$('#imgGray').classList.contains('on');
      each(o => setFilter(o, 'Grayscale', () => on ? new fabric.Image.filters.Grayscale() : null));
    };
    $('#imgBright').onchange = e => {
      const v = +e.target.value;
      each(o => setFilter(o, 'Brightness', () => v ? new fabric.Image.filters.Brightness({ brightness: v }) : null));
    };
    $('#imgBg').onclick = () => { const o = canvas.getActiveObject(); if (isImage(o)) setImageAsBg(o); };

    $('#opacity').oninput = e => { const a = canvas.getActiveObject(); if (!a) return; a.set('opacity', +e.target.value); canvas.requestRenderAll(); commit(); };
    $('#btnDup').onclick = duplicate;
    $('#btnDel').onclick = removeSelected;
    $('#btnLock').onclick = () => { const a = canvas.getActiveObject(); if (!a) return; const on = !a.locked; selObjs().forEach(o => applyLock(o, on)); applyLock(a, on); canvas.requestRenderAll(); commit(); updateCtx(); };
    $('#btnGroup').onclick = () => {
      const a = canvas.getActiveObject(); if (!a) return;
      if (a.type === 'activeSelection') { const g = a.toGroup(); g.set({ id: uid() }); }
      else if (a.type === 'group') a.toActiveSelection();
      canvas.requestRenderAll(); commit(); updateCtx();
    };
    menu($('#btnPos'), $('#posMenu'), act => position(act, 'pos'));
  }

  function applyLock(o, on) {
    o.set({ locked: on, lockMovementX: on, lockMovementY: on, lockRotation: on, lockScalingX: on, lockScalingY: on, hasControls: !on });
    if (isText(o)) o.set('editable', !on);
  }

  function position(act) {
    const a = canvas.getActiveObject(); if (!a) return;
    const br = a.getBoundingRect(true, true);
    const move = (dx, dy) => { a.left += dx; a.top += dy; a.setCoords(); };
    switch (act) {
      case 'front': a.bringToFront(); break;
      case 'forward': a.bringForward(); break;
      case 'backward': {
        const objs = canvas.getObjects(); const minIdx = objs.filter(o => o.isBg || o.isBgImg).length;
        if (objs.indexOf(a) > minIdx) a.sendBackwards();
        break;
      }
      case 'back': { const minIdx = canvas.getObjects().filter(o => o.isBg || o.isBgImg).length; canvas.moveTo(a, minIdx); break; }
      case 'left': move(-br.left, 0); break;
      case 'hcenter': move(W() / 2 - (br.left + br.width / 2), 0); break;
      case 'right': move(W() - (br.left + br.width), 0); break;
      case 'top': move(0, -br.top); break;
      case 'vcenter': move(0, H() / 2 - (br.top + br.height / 2)); break;
      case 'bottom': move(0, H() - (br.top + br.height)); break;
      case 'flipx': a.set('flipX', !a.flipX); break;
      case 'flipy': a.set('flipY', !a.flipY); break;
    }
    if (a.type === 'activeSelection' && /front|forward|backward|back/.test(act)) {
      // reordenar seleção múltipla: aplicar a cada objeto
    }
    canvas.requestRenderAll(); commit();
  }

  function removeSelected() {
    const objs = selObjs().filter(o => !o.locked);
    if (!objs.length) { if (selObjs().length) toast('Elemento bloqueado'); return; }
    canvas.discardActiveObject();
    objs.forEach(o => canvas.remove(o));
    canvas.requestRenderAll();
  }
  function cloneActive(cb) {
    const a = canvas.getActiveObject(); if (!a) return;
    a.clone(c => cb(c), EXTRA);
  }
  function pasteClone(src, offset = 20) {
    src.clone(c => {
      canvas.discardActiveObject();
      c.set({ left: c.left + offset, top: c.top + offset, evented: true });
      if (c.type === 'activeSelection') {
        c.canvas = canvas;
        c.forEachObject(o => { o.set({ id: uid() }); canvas.add(o); });
        c.setCoords();
      } else { c.set({ id: uid() }); canvas.add(c); }
      canvas.setActiveObject(c); canvas.requestRenderAll();
    }, EXTRA);
  }
  function duplicate() { cloneActive(c => pasteClone(c)); }

  // ---------- menus ----------
  function menu(btn, m, onPick) {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const open = m.classList.contains('hidden');
      $$('.menu').forEach(x => x.classList.add('hidden'));
      if (!open) return;
      m.classList.remove('hidden');
      const r = btn.getBoundingClientRect();
      const mw = m.offsetWidth;
      m.style.top = (r.bottom + 6) + 'px';
      m.style.left = Math.max(8, Math.min(window.innerWidth - mw - 8, r.left)) + 'px';
    });
    m.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      m.classList.add('hidden');
      onPick(b.dataset.pos || b.dataset.exp);
    });
  }
  document.addEventListener('click', e => { if (!e.target.closest('.menu')) $$('.menu').forEach(x => x.classList.add('hidden')); });

  // ---------- páginas ----------
  function renderPages() {
    const box = $('#pages'); box.innerHTML = '';
    doc.pages.forEach((p, i) => {
      const b = document.createElement('button'); b.className = 'page-thumb' + (i === cur ? ' active' : '');
      b.style.aspectRatio = `${W()} / ${H()}`;
      b.innerHTML = `${p.thumb ? `<img src="${p.thumb}" alt="">` : ''}<b>${i + 1}</b>`;
      b.onclick = () => gotoPage(i);
      box.appendChild(b);
    });
  }
  function scheduleThumb() {
    clearTimeout(thumbTimer);
    thumbTimer = setTimeout(() => {
      if (!doc) return;
      const mult = 130 / (H() * zoom);
      try { doc.pages[cur].thumb = canvas.toDataURL({ format: 'jpeg', quality: 0.7, multiplier: mult }); } catch { /* imagem externa */ }
      renderPages();
    }, 350);
  }
  function gotoPage(i, cb) {
    flushCommitNow(); savePage();
    cur = Math.max(0, Math.min(doc.pages.length - 1, i));
    undoStack = []; redoStack = [];
    loadJSON(doc.pages[cur].json, () => { savePage(); updateUndoButtons(); renderPages(); refreshLayers(); updateCtx(); scheduleThumb(); cb && cb(); });
  }
  $('#pageAdd').onclick = () => { flushCommitNow(); savePage(); doc.pages.splice(cur + 1, 0, { json: null, thumb: null }); gotoPage(cur + 1); scheduleAutosave(); };
  $('#pageDup').onclick = () => { flushCommitNow(); savePage(); const p = doc.pages[cur]; doc.pages.splice(cur + 1, 0, { json: p.json, thumb: p.thumb }); gotoPage(cur + 1); scheduleAutosave(); };
  $('#pageDel').onclick = () => {
    if (doc.pages.length < 2) { toast('O design precisa de pelo menos uma página'); return; }
    doc.pages.splice(cur, 1); cur = Math.min(cur, doc.pages.length - 1);
    undoStack = []; redoStack = [];
    loadJSON(doc.pages[cur].json, () => { renderPages(); updateUndoButtons(); refreshLayers(); scheduleAutosave(); });
  };
  const movePage = d => {
    const j = cur + d; if (j < 0 || j >= doc.pages.length) return;
    flushCommitNow(); savePage();
    [doc.pages[cur], doc.pages[j]] = [doc.pages[j], doc.pages[cur]]; cur = j; renderPages(); scheduleAutosave();
  };
  $('#pageLeft').onclick = () => movePage(-1);
  $('#pageRight').onclick = () => movePage(1);

  // ---------- guardar / abrir ----------
  function serialize() {
    flushCommitNow(); savePage();
    return JSON.stringify({
      app: 'JR Studio', version: 1, name: doc.name, width: W(), height: H(),
      pages: doc.pages.map(p => (p.json ? JSON.parse(p.json) : null)), uploads: doc.uploads || []
    });
  }
  async function saveDesign(saveAs) {
    const data = serialize();
    const r = native
      ? await native.save({ defaultName: safeName(doc.name) + '.jrstudio', filters: [{ name: 'Design JR Studio', extensions: ['jrstudio'] }], data, filePath: saveAs ? null : doc.filePath })
      : await saveOut({ name: safeName(doc.name) + '.jrstudio', data, mime: 'application/json' });
    if (r) { if (native) doc.filePath = r; $('#saveState').textContent = 'Guardado'; toast('Design guardado'); }
  }
  function openFromText(text, filePath) {
    let d;
    try { d = JSON.parse(text); } catch { toast('Ficheiro inválido'); return; }
    if (!d || !d.width || !Array.isArray(d.pages)) { toast('Este ficheiro não é um design do JR Studio'); return; }
    doc = { name: d.name || 'Design', width: d.width, height: d.height, uploads: d.uploads || [], filePath,
      pages: d.pages.map(p => ({ json: p ? JSON.stringify(p) : null, thumb: null })) };
    if (!doc.pages.length) doc.pages.push({ json: null, thumb: null });
    cur = 0;
    openEditor(true);
  }
  async function openDesign() {
    if (native) { const r = await native.open(); if (r) openFromText(r.data, r.path); return; }
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.jrstudio,.json';
    inp.onchange = async () => { const f = inp.files[0]; if (f) openFromText(await f.text(), null); };
    inp.click();
  }
  async function buildThumbsAll() {
    for (let i = 0; i < doc.pages.length; i++) {
      if (doc.pages[i].thumb) continue;
      doc.pages[i].thumb = await renderJSONToURL(doc.pages[i].json, 130 / H(), 'jpeg', 0.7);
    }
    renderPages();
  }

  function scheduleAutosave() {
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(async () => {
      if (!doc) return;
      try {
        const payload = JSON.parse(serialize());
        payload.filePath = doc.filePath; payload.thumb = doc.pages[0].thumb; payload.savedAt = Date.now();
        const s = JSON.stringify(payload);
        if (native) await native.autosaveWrite(s);
        else { try { localStorage.setItem('jrstudio-autosave', s); } catch { /* sem espaço */ } }
      } catch (e) { console.warn('autosave', e); }
    }, 1500);
  }
  async function readAutosave() {
    try { return native ? await native.autosaveRead() : localStorage.getItem('jrstudio-autosave'); } catch { return null; }
  }

  // ---------- exportar ----------
  async function exportAs(kind) {
    flushCommitNow(); savePage();
    const scale = +$('#exportScale').value || 1;
    const base = safeName(doc.name);
    canvas.discardActiveObject(); canvas.requestRenderAll();
    try {
      if (kind === 'png' || kind === 'jpg') {
        const fmt = kind === 'png' ? 'png' : 'jpeg';
        const url = await renderJSONToURL(doc.pages[cur].json, scale, fmt, 0.92);
        const name = `${base}${doc.pages.length > 1 ? '-p' + (cur + 1) : ''}.${kind}`;
        const r = await saveOut({ name, filters: [{ name: kind.toUpperCase(), extensions: [kind] }], data: dataURLtoB64(url), encoding: 'base64', mime: 'image/' + fmt });
        if (r) toast('Exportado: ' + (r.split(/[\\/]/).pop()));
      } else if (kind === 'png-all') {
        const folder = native ? await native.chooseFolder() : null;
        if (native && !folder) return;
        for (let i = 0; i < doc.pages.length; i++) {
          const url = await renderJSONToURL(doc.pages[i].json, scale, 'png');
          const name = `${base}-p${i + 1}.png`;
          if (native) await native.writeInFolder({ folder, name, data: dataURLtoB64(url) });
          else download(name, b64toBlob(dataURLtoB64(url), 'image/png'));
        }
        toast(`${doc.pages.length} páginas exportadas`);
      } else if (kind === 'pdf') {
        toast('A gerar PDF…', 10000);
        const { jsPDF } = window.jspdf;
        const orient = W() >= H() ? 'landscape' : 'portrait';
        const pdf = new jsPDF({ orientation: orient, unit: 'px', format: [W(), H()], hotfixes: ['px_scaling'], compress: true });
        for (let i = 0; i < doc.pages.length; i++) {
          const url = await renderJSONToURL(doc.pages[i].json, Math.max(scale, 1.5), 'jpeg', 0.93);
          if (i > 0) pdf.addPage([W(), H()], orient);
          pdf.addImage(url, 'JPEG', 0, 0, W(), H(), undefined, 'FAST');
        }
        const buf = new Uint8Array(pdf.output('arraybuffer'));
        const r = await saveOut({ name: base + '.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }], data: buf, encoding: 'binary', mime: 'application/pdf' });
        if (r) toast('PDF exportado');
      } else if (kind === 'svg') {
        const svg = await new Promise(res => {
          const sc = new fabric.StaticCanvas(document.createElement('canvas'), { width: W(), height: H(), enableRetinaScaling: false });
          sc.loadFromJSON(doc.pages[cur].json || { objects: [] }, () => { const s = sc.toSVG(); sc.dispose(); res(s); });
        });
        const r = await saveOut({ name: base + '.svg', filters: [{ name: 'SVG', extensions: ['svg'] }], data: svg, mime: 'image/svg+xml' });
        if (r) toast('SVG exportado');
      }
    } catch (e) { console.error(e); toast('Erro ao exportar: ' + e.message, 5000); }
  }
  menu($('#btnExport'), $('#exportMenu'), exportAs);
  $('#exportScale').addEventListener('click', e => e.stopPropagation());

  // ---------- redimensionar ----------
  function openResize() {
    const list = $('#resizePresets'); list.innerHTML = '';
    D.presets.forEach(p => {
      const b = document.createElement('button'); b.innerHTML = `<b>${p.name}</b><br>${p.w} × ${p.h}`;
      b.onclick = () => { $('#resizeW').value = p.w; $('#resizeH').value = p.h; };
      list.appendChild(b);
    });
    $('#resizeW').value = W(); $('#resizeH').value = H();
    $('#resizeModal').classList.remove('hidden');
  }
  function doResize() {
    const nw = Math.round(+$('#resizeW').value), nh = Math.round(+$('#resizeH').value);
    if (!(nw >= 50 && nh >= 50 && nw <= 8000 && nh <= 8000)) { toast('Tamanho entre 50 e 8000 px'); return; }
    flushCommitNow(); savePage();
    const scaleContent = $('#resizeScale').checked;
    const k = Math.min(nw / W(), nh / H());
    const dx = (nw - W() * k) / 2, dy = (nh - H() * k) / 2;
    doc.pages.forEach(p => {
      if (!p.json) return;
      const j = JSON.parse(p.json);
      j.objects.forEach(o => {
        if (o.isBg) { Object.assign(o, { left: 0, top: 0, width: nw, height: nh, scaleX: 1, scaleY: 1 }); return; }
        if (!scaleContent) return;
        o.left = o.left * k + dx; o.top = o.top * k + dy;
        o.scaleX = (o.scaleX || 1) * k; o.scaleY = (o.scaleY || 1) * k;
      });
      p.json = JSON.stringify(j); p.thumb = null;
    });
    doc.width = nw; doc.height = nh;
    $('#resizeModal').classList.add('hidden');
    $('#docSize').textContent = `${nw} × ${nh} px`;
    gotoPage(cur, () => { fit(); buildThumbsAll(); renderTemplateThumbs(); scheduleAutosave(); });
  }
  $('#btnResize').onclick = openResize;
  $('#resizeCancel').onclick = () => $('#resizeModal').classList.add('hidden');
  $('#resizeOk').onclick = doResize;

  // ---------- teclado / área de transferência ----------
  const typing = e => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || (canvas.getActiveObject() && canvas.getActiveObject().isEditing);
  document.addEventListener('keydown', e => {
    if ($('#editor').classList.contains('hidden')) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (ctrl && k === 's') { e.preventDefault(); saveDesign(e.shiftKey); return; }
    if (ctrl && k === 'o') { e.preventDefault(); openDesign(); return; }
    if (typing(e)) return;
    if (ctrl && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
    else if (ctrl && k === 'd') { e.preventDefault(); duplicate(); }
    else if (ctrl && k === 'a') {
      e.preventDefault(); canvas.discardActiveObject();
      const objs = userObjects().filter(o => o.visible !== false);
      if (objs.length) { canvas.setActiveObject(new fabric.ActiveSelection(objs, { canvas })); canvas.requestRenderAll(); }
    }
    else if (ctrl && k === 'g') { e.preventDefault(); $('#btnGroup').click(); }
    else if (ctrl && (k === '=' || k === '+')) { e.preventDefault(); setZoom(zoom * 1.2); }
    else if (ctrl && k === '-') { e.preventDefault(); setZoom(zoom / 1.2); }
    else if (ctrl && k === '0') { e.preventDefault(); fit(); }
    else if (k === 'delete' || k === 'backspace') { e.preventDefault(); removeSelected(); }
    else if (k === 'escape') { canvas.discardActiveObject(); canvas.requestRenderAll(); }
    else if (k.startsWith('arrow')) {
      const a = canvas.getActiveObject(); if (!a || a.locked) return;
      e.preventDefault(); const st = (e.shiftKey ? 10 : 1);
      if (k === 'arrowleft') a.left -= st; if (k === 'arrowright') a.left += st;
      if (k === 'arrowup') a.top -= st; if (k === 'arrowdown') a.top += st;
      a.setCoords(); canvas.requestRenderAll(); commit();
    }
  });
  document.addEventListener('copy', e => {
    if ($('#editor').classList.contains('hidden') || typing(e) || !canvas.getActiveObject()) return;
    e.preventDefault(); e.clipboardData.setData('text/plain', CLIP_MARK);
    cloneActive(c => { clipboard = c; });
  });
  document.addEventListener('cut', e => {
    if ($('#editor').classList.contains('hidden') || typing(e) || !canvas.getActiveObject()) return;
    e.preventDefault(); e.clipboardData.setData('text/plain', CLIP_MARK);
    cloneActive(c => { clipboard = c; removeSelected(); });
  });
  document.addEventListener('paste', async e => {
    if ($('#editor').classList.contains('hidden') || typing(e)) return;
    const cd = e.clipboardData; if (!cd) return;
    const files = [...cd.files].filter(f => f.type.startsWith('image/'));
    if (files.length) { e.preventDefault(); importFiles(files); return; }
    const txt = cd.getData('text/plain');
    if (txt === CLIP_MARK && clipboard) { e.preventDefault(); pasteClone(clipboard); return; }
    if (txt && txt.trim()) {
      e.preventDefault();
      const t = new fabric.Textbox(txt.trim(), { width: W() * 0.6, fontSize: 40 * S(), fontFamily: 'Segoe UI', fill: '#1c1d24' });
      place(t);
    }
  });

  // arrastar ficheiros
  const ws = $('#workspace');
  ws.addEventListener('dragover', e => { e.preventDefault(); ws.classList.add('drag'); });
  ws.addEventListener('dragleave', () => ws.classList.remove('drag'));
  ws.addEventListener('drop', e => {
    e.preventDefault(); ws.classList.remove('drag');
    const files = [...e.dataTransfer.files]; if (!files.length) return;
    const p = canvas.getPointer(e);
    const inside = p.x >= 0 && p.y >= 0 && p.x <= W() && p.y <= H();
    importFiles(files, inside ? p : null);
  });
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => e.preventDefault());

  // ---------- ecrãs ----------
  function openEditor(fromFile) {
    $('#home').classList.add('hidden'); $('#editor').classList.remove('hidden');
    $('#docName').value = doc.name;
    $('#docSize').textContent = `${W()} × ${H()} px`;
    undoStack = []; redoStack = []; state = null;
    loadJSON(doc.pages[cur].json, () => {
      savePage();
      fit(); renderPages(); renderUploads(); updateUndoButtons(); updateCtx(); refreshLayers();
      renderTemplateThumbs();
      if (fromFile) buildThumbsAll(); else scheduleThumb();
      $('#saveState').textContent = fromFile ? 'Aberto' : '';
      scheduleAutosave();
    });
  }
  async function showHome() {
    if (doc) { flushCommitNow(); savePage(); }
    $('#editor').classList.add('hidden'); $('#home').classList.remove('hidden');
    const raw = await readAutosave();
    const box = $('#continueBox');
    if (raw) {
      try {
        const d = JSON.parse(raw);
        $('#continueName').textContent = `${d.name} · ${d.width}×${d.height} · ${d.pages.length} pág.`;
        $('#continueThumb').src = d.thumb || '';
        $('#btnContinue').onclick = () => openFromText(raw, d.filePath || null);
        box.classList.remove('hidden');
      } catch { box.classList.add('hidden'); }
    } else box.classList.add('hidden');
  }
  function setupHome() {
    const g = $('#presetGrid');
    D.presets.forEach(p => {
      const k = 70 / Math.max(p.w, p.h);
      const b = document.createElement('button'); b.className = 'preset';
      b.innerHTML = `<div class="shape"><div style="width:${p.w * k}px;height:${p.h * k}px"></div></div><b>${p.name}</b><span>${p.w} × ${p.h} px</span>`;
      b.onclick = () => newDoc(p.w, p.h, p.name);
      g.appendChild(b);
    });
    $('#btnCustom').onclick = () => {
      const w = +$('#customW').value, h = +$('#customH').value;
      if (!(w >= 50 && h >= 50 && w <= 8000 && h <= 8000)) { toast('Tamanho entre 50 e 8000 px'); return; }
      newDoc(w, h, 'Design personalizado');
    };
    $('#btnOpenHome').onclick = openDesign;
  }

  $('#btnHome').onclick = showHome;
  $('#btnOpen').onclick = openDesign;
  $('#btnSave').onclick = () => saveDesign(false);
  $('#btnUndo').onclick = undo;
  $('#btnRedo').onclick = redo;
  $('#docName').onchange = e => { doc.name = e.target.value.trim() || 'Design sem título'; scheduleAutosave(); };

  setupHome(); setupPanels(); setupCtx();
  if (native) native.onOpenPath(async p => { const r = await native.readPath(p); openFromText(r.data, r.path); });
  (async () => {
    const pending = native ? await native.getPendingOpen() : null;
    if (pending) openFromText(pending.data, pending.path); else showHome();
  })();

  window.__jr = { canvas, get doc() { return doc; }, exportAs, applyTemplate, addShape, addText, D, undo, redo, serialize, openFromText };
})();
