/* CANJA — editor de design (Fabric.js 5.3)
 * Partes inspiradas no vue-fabric-editor (MIT, © 2022 秦少卫): controlos de seleção,
 * guias de alinhamento entre objetos, molduras/recorte de imagens e menu de contexto. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const D = window.JRDATA;
  const UI = window.UI_ICONS || {};
  const native = window.native || null;
  const projectHistory = window.CanjaProjectHistory;
  const webHistory = native ? null : projectHistory.createWebHistory();
  const EXTRA = ['id', 'name', 'locked', 'isBg', 'isBgImg', 'isTemp', 'isIcon', 'frameShape', 'selectable', 'evented', 'hasControls',
    'lockMovementX', 'lockMovementY', 'lockRotation', 'lockScalingX', 'lockScalingY', 'editable', 'hoverCursor', 'effect'];
  const CLIP_MARK = '__JRSTUDIO_CLIP__';
  const MAX_IMG = 2560;
  const BUNDLED = new Set(D.bundled.map(f => f.family));
  const DEFAULT_FONT = 'Montserrat';

  const svgIcon = (name, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${UI[name] || ''}</svg>`;
  const paintIcons = (root = document) => root.querySelectorAll('i[data-ic]').forEach(i => { if (!i.firstChild) i.innerHTML = svgIcon(i.dataset.ic); });
  const setIcon = (el, name) => { const i = el.querySelector('i[data-ic]'); if (i) { i.dataset.ic = name; i.innerHTML = svgIcon(name); } };
  paintIcons();

  fabric.enableGLFiltering = false;
  fabric.Object.NUM_FRACTION_DIGITS = 4;
  fabric.Object.prototype.set({
    transparentCorners: false, cornerColor: '#ffffff', cornerStrokeColor: '#c2c5cc', borderColor: '#8b3dff',
    cornerSize: 12, cornerStyle: 'circle', borderScaleFactor: 2, padding: 0, borderOpacityWhenMoving: 0.8
  });
  fabric.Textbox.prototype._controlsVisibility = { mt: false, mb: false };

  // ---------- recursos de imagem ----------
  const assets = new Map(), elementAssets = new WeakMap();
  const assetPrefix = 'jrasset:';
  const isImageData = src => typeof src === 'string' && /^data:image\//i.test(src);
  const isAsset = src => typeof src === 'string' && src.startsWith(assetPrefix);
  const assetURL = src => isAsset(src) ? assets.get(src.slice(assetPrefix.length)) : src;

  function storeAsset(src) {
    if (!isImageData(src) || src.length < 4096) return src;
    let hash = 2166136261;
    for (let i = 0; i < src.length; i++) hash = Math.imul(hash ^ src.charCodeAt(i), 16777619);
    const base = (hash >>> 0).toString(36) + '-' + src.length.toString(36);
    let id = base, collision = 0;
    while (assets.has(id) && assets.get(id) !== src) id = base + '-' + ++collision;
    assets.set(id, src);
    return assetPrefix + id;
  }

  const imageToObject = fabric.Image.prototype.toObject;
  fabric.Image.prototype.toObject = function (properties) {
    const object = imageToObject.call(this, properties);
    const element = this._originalElement;
    if (element && isImageData(object.src) && object.src.length >= 4096) {
      let entry = elementAssets.get(element);
      if (entry?.src !== object.src) {
        entry = { src: object.src, ref: storeAsset(object.src) };
        elementAssets.set(element, entry);
      }
      object.src = entry.ref;
    }
    return object;
  };
  const loadImage = fabric.util.loadImage;
  fabric.util.loadImage = function (src, callback, context, crossOrigin) {
    const url = assetURL(src);
    if (isAsset(src) && !url) {
      callback?.call(context, null, true);
      return;
    }
    return loadImage.call(this, url, callback, context, crossOrigin);
  };

  function visitCanvasJSON(value, visit) {
    if (value && typeof value === 'object') {
      visit(value);
      Object.values(value).forEach(child => visitCanvasJSON(child, visit));
    }
  }

  // ---------- estado ----------
  let doc = null;            // { name, width, height, pages:[{json,thumb,title,preview,previewZoom}], uploads:[], filePath }
  let cur = 0, zoom = 1;
  let loading = false, suspend = 0;
  let loadQueue = Promise.resolve(), loadSequence = 0;
  let state = null;
  const pageHistories = new WeakMap();
  let confirmingReplacement = false;
  let clipboard = null, styleClip = null;
  let commitTimer = null, autosaveTimer = null, thumbTimer = null, previewTimer = null;
  let previewSequence = 0;
  let guides = [];
  let cropCtx = null;
  let drawMode = null;

  const canvas = new fabric.Canvas(document.createElement('canvas'), {
    preserveObjectStacking: true, backgroundColor: '#ffffff', stopContextMenu: true, fireRightClick: true,
    selectionColor: 'rgba(139,61,255,0.08)', selectionBorderColor: '#8b3dff', selectionLineWidth: 1, targetFindTolerance: 4
  });

  // ---------- util ----------
  const uid = () => Math.random().toString(36).slice(2, 10);
  const W = () => doc.width, H = () => doc.height;
  const U = window.CANJA_UNITS;
  // Tamanho físico da folha em mm: exato para designs criados em mm, derivado do dpi nos outros.
  const docMm = () => doc.mm && doc.mm.w > 0 && doc.mm.h > 0 ? doc.mm : { w: U.pxToMm(W(), doc.dpi), h: U.pxToMm(H(), doc.dpi) };
  // Cada página tem o seu tamanho; doc.width/height/dpi/unit/mm espelham a página atual.
  const curSize = () => ({ width: doc.width, height: doc.height, dpi: doc.dpi, unit: doc.unit || 'px', mm: doc.mm ? { ...doc.mm } : null });
  const sizeOf = p => p.size || curSize();
  const mmOf = z => z.mm && z.mm.w > 0 ? z.mm : { w: U.pxToMm(z.width, z.dpi), h: U.pxToMm(z.height, z.dpi) };
  const sizeLabelOf = z => {
    if (z.unit !== 'mm') return `${z.width} × ${z.height} px`;
    const m = mmOf(z), n = U.normFor(m.w, m.h);
    return `${n ? n + ' · ' : ''}${U.fmtMm(m.w)} × ${U.fmtMm(m.h)} mm`;
  };
  const mixedSizes = () => new Set(doc.pages.map(p => { const z = sizeOf(p); return z.width + 'x' + z.height + 'x' + z.dpi; })).size > 1;
  function applyPageSize(i) {
    const z = doc.pages[i].size;
    if (!z) return false;
    const changed = z.width !== doc.width || z.height !== doc.height || z.dpi !== doc.dpi;
    Object.assign(doc, { width: z.width, height: z.height, dpi: z.dpi, unit: z.unit, mm: z.mm ? { ...z.mm } : null });
    return changed;
  }
  const docSizeLabel = () => {
    const m = docMm(), norm = U.normFor(m.w, m.h);
    return `${norm ? norm + ' · ' : ''}${U.fmtMm(m.w)} × ${U.fmtMm(m.h)} mm`;
  };
  const S = () => Math.min(W(), H()) / 1000;
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  function toast(msg, ms = 2400) {
    const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), ms);
  }
  function hex(c) {
    if (!c || typeof c !== 'string' || c === 'transparent') return null;
    try { const col = new fabric.Color(c); return col.getAlpha() === 0 ? null : '#' + col.toHex().toLowerCase(); } catch { return null; }
  }
  const cssFill = f => !f ? 'transparent' : typeof f === 'string' ? f
    : f.colorStops ? `linear-gradient(135deg,${f.colorStops.map(s => s.color).join(',')})` : '#fff';
  const isText = o => o && /^(textbox|i-text|text)$/.test(o.type);
  const isImage = o => o && o.type === 'image';
  const isLineish = o => o && (o.type === 'line' || (o.type === 'path' && !o.fill && o.stroke));
  const isIcon = o => o && o.isIcon;
  const isShape = o => o && !isText(o) && !isImage(o) && !/^(group|activeSelection)$/.test(o.type) || isIcon(o);
  const userObjects = () => canvas.getObjects().filter(o => !o.isBg && !o.isBgImg && !o.isTemp);
  const safeName = n => (n || 'design').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim() || 'design';

  // ---------- fontes ----------
  const fontLoads = new Map();
  function loadFont(family, weight = 400, style = 'normal') {
    if (!BUNDLED.has(family)) return Promise.resolve();
    const key = `${family}|${weight}|${style}`;
    if (!fontLoads.has(key)) fontLoads.set(key, document.fonts.load(`${style} ${weight} 40px "${family}"`).catch(() => {}));
    return fontLoads.get(key);
  }
  function fontsInJSON(json) {
    const fonts = new Map();
    function visit(node, inherited = ['Times New Roman', 400, 'normal']) {
      if (!node || typeof node !== 'object') return;
      const weight = node.fontWeight ?? inherited[1];
      const font = [node.fontFamily ?? inherited[0], weight === 'bold' ? 700 : weight === 'normal' ? 400 : weight,
        node.fontStyle ?? inherited[2]];
      if (node.fontFamily || node.fontWeight || node.fontStyle || typeof node.text === 'string') {
        fonts.set(JSON.stringify(font), font);
      }
      for (const [key, value] of Object.entries(node)) {
        if (key === 'styles') visit(value, font);
        else if (key !== 'path') visit(value, inherited);
      }
    }
    visit(typeof json === 'string' ? JSON.parse(json) : json);
    return [...fonts.values()];
  }
  const ensureFonts = json => Promise.all(fontsInJSON(json).map(([f, w, st]) => loadFont(f, w, st)));
  async function applyFont(objs, family) {
    await Promise.all([loadFont(family, 400), loadFont(family, 700), loadFont(family, 900), loadFont(family, 400, 'italic')]);
    fabric.util.clearFabricFontCache(family);
    objs.forEach(o => { o.set('fontFamily', family); o.initDimensions && o.initDimensions(); o.setCoords(); });
    canvas.requestRenderAll(); commit();
  }

  // ---------- controlos de seleção ----------
  (function setupControls() {
    const C = fabric.Object.prototype.controls, TB = fabric.Textbox.prototype.controls;
    const shadow = ctx => { ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1; };
    const circle = (ctx, left, top) => {
      ctx.save(); shadow(ctx); ctx.beginPath(); ctx.arc(left, top, 6.5, 0, 2 * Math.PI); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.shadowColor = 'transparent'; ctx.lineWidth = 1; ctx.strokeStyle = '#d0d3da'; ctx.stroke(); ctx.restore();
    };
    const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
    const pill = horiz => (ctx, left, top, st, obj) => {
      const w = horiz ? 22 : 7, h = horiz ? 7 : 22;
      ctx.save(); ctx.translate(left, top); ctx.rotate(fabric.util.degreesToRadians(obj.angle || 0)); shadow(ctx);
      rr(ctx, -w / 2, -h / 2, w, h, 3.5); ctx.fillStyle = '#fff'; ctx.fill(); ctx.shadowColor = 'transparent';
      ctx.lineWidth = 1; ctx.strokeStyle = '#d0d3da'; ctx.stroke(); ctx.restore();
    };
    const rotate = (ctx, left, top) => {
      ctx.save(); shadow(ctx); ctx.beginPath(); ctx.arc(left, top, 12, 0, 2 * Math.PI); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.shadowColor = 'transparent'; ctx.lineWidth = 1; ctx.strokeStyle = '#d0d3da'; ctx.stroke();
      ctx.beginPath(); ctx.arc(left, top, 5.5, -Math.PI * 0.15, Math.PI * 1.45); ctx.strokeStyle = '#0e1318'; ctx.lineWidth = 1.6; ctx.stroke();
      const a = -Math.PI * 0.15, x = left + 5.5 * Math.cos(a), y = top + 5.5 * Math.sin(a);
      ctx.beginPath(); ctx.moveTo(x - 3.2, y - 1.2); ctx.lineTo(x + 0.6, y + 0.2); ctx.lineTo(x + 0.4, y - 3.8); ctx.stroke(); ctx.restore();
    };
    ['tl', 'tr', 'bl', 'br'].forEach(k => { C[k].render = circle; });
    C.ml.render = C.mr.render = pill(false); C.mt.render = C.mb.render = pill(true);
    C.ml.sizeX = C.mr.sizeX = 14; C.ml.sizeY = C.mr.sizeY = 28; C.mt.sizeX = C.mb.sizeX = 28; C.mt.sizeY = C.mb.sizeY = 14;
    Object.assign(C.mtr, { y: 0.5, offsetY: 32, withConnection: false, render: rotate, sizeX: 26, sizeY: 26, cursorStyle: 'grab' });
    if (TB) {
      ['ml', 'mr'].forEach(k => { if (TB[k]) { TB[k].render = pill(false); TB[k].sizeX = 14; TB[k].sizeY = 28; } });
      ['tl', 'tr', 'bl', 'br'].forEach(k => { if (TB[k]) TB[k].render = circle; });
      if (TB.mtr && TB.mtr !== C.mtr) Object.assign(TB.mtr, { y: 0.5, offsetY: 32, withConnection: false, render: rotate, sizeX: 26, sizeY: 26 });
    }
  })();

  // ---------- ficheiros ----------
  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  async function saveOut({ name, filters, data, encoding, mime }) {
    if (native) return native.save({ defaultName: name, filters, data: data instanceof Blob ? await data.arrayBuffer() : data, encoding });
    download(name, data instanceof Blob ? data : new Blob([data], { type: mime }));
    return name;
  }

  // ---------- documento ----------
  const printPreset = p => p && ['Impressão', 'Documentos'].includes(p.cat);
  const presetDpi = (width, height) => D.presets.some(p => printPreset(p) &&
    ((p.w === width && p.h === height) || (p.h === width && p.w === height))) ? 300 : 96;
  async function newDoc(w, h, name, dpi = 96, size = null, initialPage = null) {
    const previous = doc;
    if (!(await confirmReplacement()) || doc !== previous) return;
    preservePreviousDesign();
    doc = { projectId: projectHistory.newProjectId(), name: name || 'Design sem título', width: Math.round(w), height: Math.round(h), dpi, pages: [blankPage()], uploads: [], filePath: null,
      unit: size && size.unit === 'mm' ? 'mm' : 'px', mm: size && size.unit === 'mm' ? { w: size.mmW, h: size.mmH } : null };
    doc.pages[0].size = curSize();
    doc.pages[0].json = initialPage;
    cur = 0;
    return openEditor(false, Boolean(initialPage));
  }
  const blankPage = () => ({ json: null, thumb: null, title: '', preview: null, previewZoom: 0 });

  function bgRect(fill) {
    return new fabric.Rect({ left: 0, top: 0, width: W(), height: H(), fill: fill || '#ffffff', strokeWidth: 0,
      selectable: false, evented: false, isBg: true, hoverCursor: 'default', originX: 'left', originY: 'top', id: 'bg' });
  }
  function ensureBg() {
    let bg = canvas.getObjects().find(o => o.isBg);
    if (!bg) { bg = bgRect(); canvas.insertAt(bg, 0); }
    bg.set({ left: 0, top: 0, width: W(), height: H(), scaleX: 1, scaleY: 1, angle: 0, selectable: false, evented: false });
    canvas.moveTo(bg, 0);
    const bi = canvas.getObjects().find(o => o.isBgImg);
    if (bi) canvas.moveTo(bi, 1);
    return bg;
  }
  function snapshot() {
    const j = canvas.toJSON(EXTRA);
    j.objects = j.objects.filter(o => !o.isTemp);
    return JSON.stringify(j);
  }

  function loadJSON(json, cb) {
    const sequence = ++loadSequence;
    loading = true;
    state = json;
    savePage();
    updateUndoButtons();
    loadQueue = loadQueue.then(async () => {
      if (sequence !== loadSequence) return;
      if (json) await ensureFonts(json);
      if (sequence !== loadSequence) return;
      canvas.discardActiveObject();
      if (json) {
        await new Promise(resolve => canvas.loadFromJSON(json, resolve));
      } else {
        canvas.clear();
        canvas.backgroundColor = '#ffffff';
      }
      if (sequence !== loadSequence) return;
      ensureBg();
      canvas.getObjects().forEach(o => { if (o.locked) applyLock(o, true); });
      canvas.requestRenderAll();
      state = snapshot();
      loading = false;
      cb?.();
    }).catch(error => {
      console.error(error);
      if (sequence !== loadSequence) return;
      loading = false;
      toast('Não foi possível carregar a página');
    });
    return loadQueue;
  }
  function savePage() { if (doc) doc.pages[cur].json = state; }

  // ---------- histórico ----------
  function pageHistory(page = doc.pages[cur]) {
    if (!pageHistories.has(page)) pageHistories.set(page, { undo: [], redo: [] });
    return pageHistories.get(page);
  }

  function rememberState() {
    const history = pageHistory();
    if (state) history.undo.push(state);
    if (history.undo.length > 120) history.undo.shift();
    history.redo.length = 0;
  }

  function commit() {
    if (loading || suspend) return;
    clearTimeout(commitTimer);
    commitTimer = setTimeout(flushCommit, 40);
  }
  function flushCommit() {
    commitTimer = null;
    if (loading || suspend || !doc) return;
    const snap = snapshot();
    if (snap === state) return;
    rememberState();
    state = snap;
    savePage();
    designChanged();
    afterChange();
  }
  function flushCommitNow() { if (commitTimer) { clearTimeout(commitTimer); flushCommit(); } }
  function afterChange() {
    updateUndoButtons(); refreshLayers(); updateCtx(); scheduleThumb();
  }
  function undo() {
    if (cropCtx) return;
    flushCommitNow();
    const history = pageHistory();
    if (!history.undo.length) return;
    history.redo.push(state);
    const loaded = loadJSON(history.undo.pop(), () => { savePage(); afterChange(); });
    designChanged();
    return loaded;
  }
  function redo() {
    if (cropCtx) return;
    flushCommitNow();
    const history = pageHistory();
    if (!history.redo.length) return;
    history.undo.push(state);
    const loaded = loadJSON(history.redo.pop(), () => { savePage(); afterChange(); });
    designChanged();
    return loaded;
  }
  function updateUndoButtons() {
    const history = pageHistory();
    $('#btnUndo').disabled = !history.undo.length;
    $('#btnRedo').disabled = !history.redo.length;
  }

  canvas.on('object:added', commit);
  canvas.on('object:removed', commit);
  canvas.on('object:modified', commit);
  canvas.on('text:changed', commit);

  // ---------- páginas empilhadas ----------
  const pagesCol = $('#pagesCol');
  function buildPages() {
    const sequence = ++previewSequence;
    pagesCol.innerHTML = '';
    const pw = canvas.getWidth(), ph = canvas.getHeight();
    doc.pages.forEach((p, i) => {
      const block = el('div', 'page-block' + (i === cur ? ' active' : ''));
      block.style.width = Math.max(pw, 300) + 'px';
      const head = el('div', 'page-head');
      head.innerHTML = `<span class="pg-no">Página ${i + 1}</span>${mixedSizes() ? `<span class="pg-size">${sizeLabelOf(i === cur ? curSize() : sizeOf(p))}</span>` : ''}<input placeholder="Adicionar título da página">
        <div class="page-tools">
          <button data-a="up" title="Mover para cima"><i data-ic="chevron-up"></i></button>
          <button data-a="down" title="Mover para baixo"><i data-ic="chevron-down"></i></button>
          <button data-a="dup" title="Duplicar página"><i data-ic="copy"></i></button>
          <button data-a="del" title="Eliminar página"><i data-ic="trash"></i></button>
          <button data-a="add" title="Adicionar página"><i data-ic="plus"></i></button>
        </div>`;
      const inp = head.querySelector('input'); inp.value = p.title || '';
      inp.onchange = () => { if (p.title !== inp.value) { p.title = inp.value; designChanged(); } };
      head.querySelectorAll('button').forEach(b => b.onclick = e => { e.stopPropagation(); pageAction(b.dataset.a, i); });
      const surf = el('div', 'page-surface');
      if (i === cur) { surf.style.width = pw + 'px'; surf.style.height = ph + 'px'; }
      else {
        const z = sizeOf(p), m = mmOf(z), pxPerMm = pw / docMm().w;
        surf.style.width = Math.round(m.w * pxPerMm) + 'px'; surf.style.height = Math.round(m.h * pxPerMm) + 'px';
        block.style.width = Math.max(Math.round(m.w * pxPerMm), 300) + 'px';
      }
      if (i === cur) { surf.appendChild(canvas.wrapperEl); if (doc.unit === 'mm') addRulers(surf, pw, ph); }
      else {
        const img = el('img'); img.alt = ''; if (p.preview) img.src = p.preview; surf.appendChild(img);
        surf.addEventListener('mousedown', () => gotoPage(i));
      }
      addMarginGuides(surf, p, i, i === cur ? curSize() : sizeOf(p));
      block.append(head, surf);
      pagesCol.appendChild(block);
    });
    const add = el('button', 'add-page', `<i data-ic="plus"></i>Adicionar página`);
    add.style.width = Math.max(pw, 300) + 'px';
    add.onclick = () => pageAction('add', doc.pages.length - 1);
    pagesCol.appendChild(add);
    paintIcons(pagesCol);
    canvas.calcOffset();
    $('#pageCounter').textContent = `${cur + 1} / ${doc.pages.length}`;
    schedulePreviews(sequence);
  }
  // Guias das margens (tracejado), só no ecrã; a medianiz aparece sombreada.
  function addMarginGuides(surf, p, i, z) {
    if (!U.hasMargins(p.margins)) return;
    const m = mmOf(z), b = U.marginBox(p.margins, m.w, m.h, i + 1);
    const k = parseFloat(surf.style.width) / m.w;
    const box = el('div', 'margin-guide');
    Object.assign(box.style, { left: b.x * k + 'px', top: b.y * k + 'px', width: Math.max(0, b.w * k) + 'px', height: Math.max(0, b.h * k) + 'px' });
    surf.appendChild(box);
    const g = p.margins.gutter;
    if (g > 0) {
      const gb = el('div', 'margin-guide gutter'), top = p.margins.gutterPos === 'top' && !p.margins.mirror;
      const onRight = p.margins.mirror && (i + 1) % 2 === 0;
      Object.assign(gb.style, top
        ? { left: 0, top: 0, width: '100%', height: g * k + 'px' }
        : { left: onRight ? (m.w - g) * k + 'px' : 0, top: 0, width: g * k + 'px', height: '100%' });
      surf.appendChild(gb);
    }
  }
  // Réguas em mm à volta da página ativa (designs criados em mm).
  function addRulers(surf, pw, ph) {
    const m = docMm(), dpr = window.devicePixelRatio || 1, T = 18;
    const pxPerMm = pw / m.w;
    const step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(s => s * pxPerMm >= 50) || 1000;
    const minor = step / (step % 5 === 0 ? 5 : 2);
    const make = (horiz) => {
      const c = document.createElement('canvas'); c.className = 'ruler ' + (horiz ? 'ruler-h' : 'ruler-v');
      const len = horiz ? pw : ph;
      c.width = (horiz ? len : T) * dpr; c.height = (horiz ? T : len) * dpr;
      c.style.width = (horiz ? len : T) + 'px'; c.style.height = (horiz ? T : len) + 'px';
      const g = c.getContext('2d'); g.scale(dpr, dpr);
      g.fillStyle = '#f7f7fa'; g.fillRect(0, 0, horiz ? len : T, horiz ? T : len);
      g.strokeStyle = '#9a9fab'; g.fillStyle = '#5e6573'; g.font = '10px Segoe UI, sans-serif'; g.lineWidth = 1;
      const total = horiz ? m.w : m.h;
      for (let v = 0; v <= total + 1e-6; v += minor) {
        const p = Math.round(v * pxPerMm) + 0.5, major = Math.abs(v / step - Math.round(v / step)) < 1e-6, t = major ? 9 : 4;
        g.beginPath();
        if (horiz) { g.moveTo(p, T); g.lineTo(p, T - t); } else { g.moveTo(T, p); g.lineTo(T - t, p); }
        g.stroke();
        if (major && v > 0) {
          const label = String(Math.round(v));
          if (horiz) g.fillText(label, p + 2, 9);
          else { g.save(); g.translate(9, p - 2); g.rotate(-Math.PI / 2); g.fillText(label, 0, 0); g.restore(); }
        }
      }
      return c;
    };
    const corner = el('div', 'ruler-corner', 'mm');
    surf.classList.add('with-rulers');
    surf.append(make(true), make(false), corner);
  }
  const previewScale = (z = curSize()) => {
    const screenPerPx = zoom * doc.dpi / z.dpi; // mesma escala física da página atual
    return Math.min(screenPerPx * (window.devicePixelRatio || 1), 2, pixelScaleLimit(z.width, z.height, 2.5e6));
  };
  const previewIsCurrent = (page, mult) => page.preview && page.previewJSON === page.json &&
    Math.max(page.previewZoom / mult, mult / page.previewZoom) <= 1.25;

  function schedulePreviews(sequence) {
    clearTimeout(previewTimer);
    const design = doc, mult = previewScale();
    previewTimer = setTimeout(async () => {
      for (const [i, p] of design.pages.entries()) {
        if (sequence !== previewSequence) return;
        const pm = previewScale(sizeOf(p));
        if (i === cur || previewIsCurrent(p, pm)) continue;
        const json = p.json;
        try {
          const preview = await renderJSONToURL(json, pm, 'jpeg', 0.85, false, sizeOf(p));
          if (sequence !== previewSequence) return;
          if (p.json !== json) continue;
          Object.assign(p, { preview, previewZoom: pm, previewJSON: json });
          const img = pagesCol.children[i]?.querySelector('.page-surface>img');
          if (img) img.src = preview;
        } catch (error) { console.warn('Pré-visualização', error); }
      }
    }, 120);
  }
  function capturePreview() {
    if (loading) return;
    const page = doc.pages[cur], mult = previewScale();
    if (previewIsCurrent(page, mult)) return;
    try {
      canvas.discardActiveObject();
      const preview = canvas.toDataURL({ format: 'jpeg', quality: 0.85, multiplier: mult / zoom });
      Object.assign(page, { preview, previewZoom: mult, previewJSON: page.json });
    } catch { /* imagem externa */ }
  }
  function gotoPage(i, cb) {
    if (i === cur && !cb) return;
    if (cropCtx) finishCrop(false);
    flushCommitNow(); savePage(); capturePreview();
    cur = Math.max(0, Math.min(doc.pages.length - 1, i));
    if (applyPageSize(cur)) { tplKey = ''; setZoom(zoom, true); renderTemplateThumbs(); }
    return loadJSON(doc.pages[cur].json, () => {
      savePage(); buildPages(); updateUndoButtons(); refreshLayers(); updateCtx(); scheduleThumb(); updateBgDot();
      const blk = pagesCol.children[cur]; if (blk) blk.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      cb && cb();
    });
  }
  function pageAction(a, i) {
    if (cropCtx) finishCrop(false);
    flushCommitNow(); savePage(); capturePreview();
    const P = doc.pages;
    if ((a === 'add' || a === 'dup') && i < cur) cur++;
    if (a === 'add') { P.splice(i + 1, 0, { ...blankPage(), size: { ...sizeOf(P[i]) }, margins: P[i].margins ? { ...P[i].margins } : null }); gotoPage(i + 1, () => {}); }
    else if (a === 'dup') { const p = P[i]; P.splice(i + 1, 0, { ...p, title: p.title ? p.title + ' (cópia)' : '' }); gotoPage(i + 1, () => {}); }
    else if (a === 'del') {
      if (P.length < 2) { toast('O design precisa de pelo menos uma página'); return; }
      P.splice(i, 1); cur = Math.min(i === cur ? i : cur > i ? cur - 1 : cur, P.length - 1);
      if (applyPageSize(cur)) setZoom(zoom, true);
      loadJSON(P[cur].json, () => { buildPages(); updateUndoButtons(); refreshLayers(); });
    } else if (a === 'up' || a === 'down') {
      const j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= P.length) return;
      [P[i], P[j]] = [P[j], P[i]];
      if (cur === i) cur = j; else if (cur === j) cur = i;
      buildPages();
    }
    designChanged();
  }

  // ---------- zoom ----------
  const pixelScaleLimit = (width, height, area, side = 16384) =>
    Math.min(side / width, side / height, Math.sqrt(area / (width * height)));
  function setZoom(z, keep) {
    const dpr = Math.max(1, fabric.devicePixelRatio || 1);
    zoom = Math.min(4, pixelScaleLimit(W() * dpr, H() * dpr, 50e6), Math.max(0.05, z));
    const width = Math.floor(W() * zoom), height = Math.floor(H() * zoom);
    canvas.enableRetinaScaling = width * height * dpr ** 2 <= 16e6;
    canvas.setDimensions({ width, height });
    canvas.setZoom(zoom);
    $('#zoomLabel').textContent = Math.round(zoom * 100) + '%';
    $('#zoomRange').value = Math.round(zoom * 100);
    $('#sizeStatus').textContent = doc.unit === 'mm' ? `${docSizeLabel()} · ${doc.dpi} dpi` : `${W()} × ${H()} px`;
    if (!keep) buildPages();
    updateFloatbar();
  }
  function fit() {
    const ws = $('#workspace');
    setZoom(Math.min((ws.clientWidth - 100) / W(), (ws.clientHeight - 110) / H()));
  }
  window.addEventListener('resize', () => { if (doc) { canvas.calcOffset(); updateFloatbar(); } });
  $('#workspace').addEventListener('scroll', () => { canvas.calcOffset(); updateFloatbar(); });
  $('#workspace').addEventListener('wheel', e => {
    if (!e.ctrlKey) return;
    e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
  }, { passive: false });
  $('#zoomRange').oninput = e => setZoom(+e.target.value / 100);
  $('#zoomFit').onclick = fit;
  $('#zoomLabel').onclick = () => openPopover($('#zoomLabel'), pop => {
    pop.innerHTML = '<h4>Zoom</h4>' + [25, 50, 75, 100, 150, 200, 300].map(v => `<button class="btn wide" style="margin-bottom:4px" data-z="${v}">${v}%</button>`).join('') + '<button class="btn wide" data-z="fit">Ajustar</button>';
    pop.querySelectorAll('[data-z]').forEach(b => b.onclick = () => { b.dataset.z === 'fit' ? fit() : setZoom(+b.dataset.z / 100); closePopover(); });
  }, 'up');

  // ---------- guias inteligentes ----------
  canvas.on('object:moving', e => {
    hideFloatbar();
    const a = e.target, t = 7 / zoom;
    const br = a.getBoundingRect(true, true);
    const mx = [br.left, br.left + br.width / 2, br.left + br.width];
    const my = [br.top, br.top + br.height / 2, br.top + br.height];
    const skip = new Set(a.type === 'activeSelection' ? a.getObjects() : [a]);
    const targets = [{ x: [0, W() / 2, W()], y: [0, H() / 2, H()], r: { left: 0, top: 0, width: W(), height: H() }, page: true }];
    userObjects().forEach(o => {
      if (skip.has(o) || o.visible === false) return;
      const r = o.getBoundingRect(true, true);
      targets.push({ x: [r.left, r.left + r.width / 2, r.left + r.width], y: [r.top, r.top + r.height / 2, r.top + r.height], r });
    });
    let bx = { d: t + 1 }, by = { d: t + 1 };
    targets.forEach(tg => {
      tg.x.forEach(tx => mx.forEach(m => { const d = tx - m; if (Math.abs(d) < Math.abs(bx.d)) bx = { d, x: tx, tg }; }));
      tg.y.forEach(ty => my.forEach(m => { const d = ty - m; if (Math.abs(d) < Math.abs(by.d)) by = { d, y: ty, tg }; }));
    });
    guides = [];
    if (Math.abs(bx.d) <= t) {
      a.left += bx.d;
      const r = bx.tg.r, y1 = Math.min(r.top, br.top), y2 = Math.max(r.top + r.height, br.top + br.height);
      guides.push({ x1: bx.x, y1: bx.tg.page ? 0 : y1, x2: bx.x, y2: bx.tg.page ? H() : y2 });
    }
    if (Math.abs(by.d) <= t) {
      a.top += by.d;
      const r = by.tg.r, x1 = Math.min(r.left, br.left), x2 = Math.max(r.left + r.width, br.left + br.width);
      guides.push({ x1: by.tg.page ? 0 : x1, y1: by.y, x2: by.tg.page ? W() : x2, y2: by.y });
    }
    a.setCoords();
  });
  canvas.on('mouse:up', () => { if (guides.length) { guides = []; canvas.requestRenderAll(); } updateFloatbar(); });
  canvas.on('after:render', opt => {
    if (!guides.length || (opt && opt.ctx && opt.ctx !== canvas.contextContainer)) return;
    const ctx = canvas.contextContainer;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    const r = canvas.getRetinaScaling ? canvas.getRetinaScaling() : 1; ctx.scale(r, r);
    ctx.strokeStyle = '#ff3eb5'; ctx.lineWidth = 1;
    guides.forEach(g => { ctx.beginPath(); ctx.moveTo(g.x1 * zoom + 0.5, g.y1 * zoom + 0.5); ctx.lineTo(g.x2 * zoom + 0.5, g.y2 * zoom + 0.5); ctx.stroke(); });
    ctx.restore();
  });
  ['object:scaling', 'object:rotating'].forEach(ev => canvas.on(ev, () => { hideFloatbar(); if (ev === 'object:scaling') updateCtxSizeOnly(); }));

  // ---------- adicionar objetos ----------
  function place(o, at, noSelect) {
    o.set({ id: o.id || uid() });
    o.setPositionByOrigin(new fabric.Point(at ? at.x : W() / 2, at ? at.y : H() / 2), 'center', 'center');
    canvas.add(o); o.setCoords();
    if (!noSelect) canvas.setActiveObject(o);
    canvas.requestRenderAll();
    return o;
  }
  async function addText(kind) {
    const s = S();
    const cfg = {
      box: { text: 'Adicionar texto', fontSize: 48 * s, fontWeight: 'normal' },
      title: { text: 'Adicionar um título', fontSize: 96 * s, fontWeight: 700 },
      subtitle: { text: 'Adicionar um subtítulo', fontSize: 56 * s, fontWeight: 500 },
      body: { text: 'Adicionar um pouco de texto ao corpo do design.', fontSize: 34 * s, fontWeight: 'normal' }
    }[kind];
    await loadFont(DEFAULT_FONT, cfg.fontWeight === 'normal' ? 400 : cfg.fontWeight);
    const t = new fabric.Textbox(cfg.text, { width: Math.min(W() * 0.7, cfg.fontSize * 14), fontFamily: DEFAULT_FONT, fill: '#0e1318',
      textAlign: 'center', lineHeight: 1.2, fontSize: cfg.fontSize, fontWeight: cfg.fontWeight });
    place(t);
    if (kind === 'box') { t.enterEditing(); t.selectAll(); }
  }
  function makeShape(def) {
    const sz = Math.min(W(), H()) * 0.3, fill = '#7b3ff2';
    let o;
    switch (def.kind) {
      case 'rect': o = new fabric.Rect({ width: sz, height: sz, fill, strokeWidth: 0, rx: (def.round || 0) * sz, ry: (def.round || 0) * sz }); break;
      case 'circle': o = new fabric.Circle({ radius: sz / 2, fill, strokeWidth: 0 }); break;
      case 'poly': o = new fabric.Polygon(def.pts.map(p => ({ x: p.x * sz / 100, y: p.y * sz / 100 })), { fill, strokeWidth: 0 }); break;
      case 'path': o = new fabric.Path(def.d, { fill, strokeWidth: 0, fillRule: 'evenodd' }); o.scaleToWidth(sz); break;
      case 'pathStroke':
        o = new fabric.Path(def.d, { fill: '', stroke: '#0e1318', strokeWidth: 8, strokeLineCap: 'round', strokeLineJoin: 'round', strokeUniform: true });
        o.scaleToWidth(sz * 1.4); o.set({ strokeWidth: Math.max(2, 8 * S()) });
        break;
      case 'line': {
        const len = Math.min(W(), H()) * 0.5, w = (def.width || 1) * Math.max(2, 6 * S());
        o = new fabric.Line([0, 0, len, 0], { stroke: '#0e1318', strokeWidth: w, strokeLineCap: 'round', strokeUniform: true,
          strokeDashArray: def.dash ? [w * 3, w * 2] : def.dot ? [0.1, w * 2.2] : null });
        break;
      }
    }
    o.set({ name: def.name });
    return o;
  }
  const addShape = (def, at) => place(makeShape(def), at);

  function addIcon(ic, at) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" ${ic.s === 'f' ? 'fill="#0e1318" stroke="none"' : 'fill="none" stroke="#0e1318" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'}>${ic.d}</svg>`;
    const page = doc.pages[cur];
    return new Promise(resolve => fabric.loadSVGFromString(svg, (objs, opts) => {
      if (doc?.pages[cur] !== page) { resolve(null); return; }
      objs = objs.filter(o => !(o.type === 'path' && o.stroke === 'none' && (!o.fill || o.fill === 'none')));
      const g = fabric.util.groupSVGElements(objs, opts);
      g.set({ isIcon: true, name: 'Ícone ' + ic.n.replace(/-/g, ' ') });
      g.scaleToWidth(Math.min(W(), H()) * 0.22);
      resolve(place(g, at));
    }));
  }
  function addEmoji(e) {
    const t = new fabric.Textbox(e, { fontSize: 200 * S(), fontFamily: 'Segoe UI Emoji', width: 260 * S(), textAlign: 'center', name: 'Emoji ' + e });
    return place(t);
  }

  function downscale(dataURL) {
    return new Promise(res => {
      const im = new Image();
      im.onload = () => {
        const m = Math.max(im.width, im.height);
        if (m <= MAX_IMG || /^data:image\/svg/.test(dataURL)) return res(dataURL);
        const k = MAX_IMG / m, c = document.createElement('canvas');
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        res(/^data:image\/(png|webp|gif)/.test(dataURL) ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9));
      };
      im.onerror = () => res(dataURL);
      im.src = dataURL;
    });
  }
  const readFile = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });

  function addImage(url, at, name, target) {
    const page = doc.pages[cur];
    return new Promise(resolve => fabric.Image.fromURL(url, img => {
      if (doc?.pages[cur] !== page) { resolve(null); return; }
      if (!img || !img.width) { toast('Não foi possível abrir a imagem'); resolve(null); return; }
      if (target && isImage(target) && target.frameShape) { replaceFrameImage(target, img.getElement()); resolve(target); return; }
      const k = Math.min(W() * 0.6 / img.width, H() * 0.6 / img.height, 1);
      img.set({ scaleX: k, scaleY: k, name: name || 'Imagem' });
      resolve(place(img, at));
    }, { crossOrigin: 'anonymous' }));
  }
  function svgObjects(text) {
    const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
    if (svg.localName !== 'svg') return Promise.resolve({ objects: [], options: {} });
    for (const image of [...svg.getElementsByTagNameNS('*', 'image')]) {
      const href = image.getAttribute('href') ?? image.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
      if (!href || !/^data:/i.test(href.trim())) image.remove();
      else image.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', href.trim());
    }
    return new Promise(resolve => fabric.loadSVGFromString(new XMLSerializer().serializeToString(svg),
      (objects, options) => resolve({ objects, options })));
  }
  async function addSVGFile(text, at) {
    const page = doc.pages[cur];
    const { objects, options } = await svgObjects(text);
    if (doc?.pages[cur] !== page) return;
    if (!objects?.length) { toast('SVG sem elementos'); return; }
    const group = fabric.util.groupSVGElements(objects, options);
    group.set({ name: 'Gráfico SVG' });
    group.scaleToWidth(Math.min(W(), H()) * 0.5);
    return place(group, at);
  }
  async function importFiles(files, at, target) {
    const page = doc.pages[cur];
    for (const f of files) {
      if (doc?.pages[cur] !== page) return;
      if (/\.(canja|jrstudio|pdf)$/i.test(f.name)) { await openBrowserFile(f); return; }
      if (f.type === 'image/svg+xml' || /\.svg$/i.test(f.name)) {
        const svg = await f.text();
        if (doc?.pages[cur] !== page) return;
        await addSVGFile(svg, at);
        continue;
      }
      if (!f.type.startsWith('image/')) continue;
      const url = await downscale(await readFile(f));
      if (doc?.pages[cur] !== page) return;
      doc.uploads.unshift(storeAsset(url)); if (doc.uploads.length > 60) doc.uploads.pop();
      renderUploads();
      await addImage(url, at, f.name.replace(/\.[^.]+$/, ''), target);
    }
  }

  // ---------- molduras / forma de imagem ----------
  function frameClip(shape, w, h) {
    const base = { originX: 'center', originY: 'center', left: 0, top: 0 };
    switch (shape) {
      case 'circle': return new fabric.Ellipse({ ...base, rx: w / 2, ry: h / 2 });
      case 'rounded': return new fabric.Rect({ ...base, width: w, height: h, rx: Math.min(w, h) * 0.12, ry: Math.min(w, h) * 0.12 });
      case 'arch': return new fabric.Path(`M0 ${h} V${w / 2} A${w / 2} ${w / 2} 0 0 1 ${w} ${w / 2} V${h} Z`, { ...base });
      case 'heart': { const p = new fabric.Path(D.frameShapes.heart, base); p.set({ scaleX: w / p.width, scaleY: h / p.height }); return p; }
      case 'star': case 'hexagon': case 'diamond':
        return new fabric.Polygon(D.frameShapes[shape].map(p => ({ x: p.x * w / 100, y: p.y * h / 100 })), base);
      default: return null;
    }
  }
  function applyImageShape(img, shape) {
    img.frameShape = shape === 'none' ? null : shape;
    img.clipPath = img.frameShape && img.frameShape !== 'rect' ? frameClip(shape, img.width, img.height) : null;
    img.dirty = true; canvas.requestRenderAll(); commit();
  }
  function placeholderURL() {
    const c = document.createElement('canvas'); c.width = 600; c.height = 600;
    const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 600, 600);
    g.addColorStop(0, '#d9dce6'); g.addColorStop(1, '#c4c8d4'); x.fillStyle = g; x.fillRect(0, 0, 600, 600);
    x.fillStyle = '#8b90a0'; x.font = '600 34px Inter, Segoe UI, sans-serif'; x.textAlign = 'center';
    x.fillText('Arrasta uma imagem', 300, 300); x.font = '24px Inter, Segoe UI, sans-serif'; x.fillText('para esta moldura', 300, 340);
    return c.toDataURL('image/png');
  }
  function addFrame(fr) {
    const a = canvas.getActiveObject();
    if (isImage(a)) { applyImageShape(a, fr.shape); return Promise.resolve(a); }
    const page = doc.pages[cur];
    return new Promise(resolve => fabric.Image.fromURL(placeholderURL(), img => {
      if (!img || doc?.pages[cur] !== page) { resolve(null); return; }
      const sz = Math.min(W(), H()) * 0.45;
      img.set({ scaleX: sz / 600, scaleY: sz / 600, name: 'Moldura ' + fr.name });
      img.frameShape = fr.shape;
      img.clipPath = fr.shape !== 'rect' ? frameClip(fr.shape, 600, 600) : null;
      resolve(place(img));
    }));
  }
  function replaceFrameImage(target, element) {
    const fw = target.getScaledWidth(), fh = target.getScaledHeight();
    const iw = element.naturalWidth || element.width, ih = element.naturalHeight || element.height;
    const k = Math.max(fw / iw, fh / ih), w = fw / k, h = fh / k;
    const center = target.getCenterPoint();
    target.set({ filters: [], filterPreset: 'none', adjust: {} });
    target.setElement(element);
    target.set({ cropX: (iw - w) / 2, cropY: (ih - h) / 2, width: w, height: h, scaleX: k, scaleY: k, filters: [] });
    target.setPositionByOrigin(center, 'center', 'center');
    if (target.frameShape && target.frameShape !== 'rect') target.clipPath = frameClip(target.frameShape, w, h);
    target.setCoords(); canvas.setActiveObject(target); canvas.requestRenderAll(); commit();
  }

  // ---------- recortar ----------
  // Recorte: as contas são feitas no referencial local da imagem (sem rotação), por isso funciona com imagens
  // rodadas e viradas. A moldura e a «sombra» da imagem completa têm o mesmo ângulo que a imagem.
  const rotPt = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return { x: x * c - y * s, y: x * s + y * c }; };
  function startCrop(img) {
    if (!isImage(img) || cropCtx) return;
    if (img.locked) { toast('Elemento bloqueado — desbloqueia-o primeiro'); return; }
    if (img.skewX || img.skewY) { toast('Não é possível recortar uma imagem inclinada'); return; }
    const el0 = img._originalElement || img.getElement(), iw = el0.naturalWidth || el0.width, ih = el0.naturalHeight || el0.height;
    const kx = img.scaleX, ky = img.scaleY, angle = img.angle || 0, rad = fabric.util.degreesToRadians(angle);
    const tl = img.getPointByOrigin('left', 'top');
    const off = rotPt((img.flipX ? iw - img.cropX - img.width : img.cropX) * kx, (img.flipY ? ih - img.cropY - img.height : img.cropY) * ky, rad);
    suspend++;
    canvas.discardActiveObject();
    const ghost = new fabric.Image(img.getElement(), { left: tl.x - off.x, top: tl.y - off.y, angle, scaleX: kx, scaleY: ky, flipX: img.flipX, flipY: img.flipY,
      opacity: 0.35, selectable: false, evented: false, isTemp: true, originX: 'left', originY: 'top' });
    const frame = new fabric.Rect({ left: tl.x, top: tl.y, angle, width: img.width * kx, height: img.height * ky, fill: 'rgba(0,0,0,0)',
      stroke: '#ffffff', strokeWidth: 2, strokeDashArray: [6, 4], strokeUniform: true, isTemp: true, lockRotation: true,
      originX: 'left', originY: 'top', cornerStyle: 'circle', hasRotatingPoint: false });
    frame.setControlVisible('mtr', false);
    img.visible = false;
    const idx = canvas.getObjects().indexOf(img);
    canvas.insertAt(ghost, idx); canvas.add(frame);
    const local = () => rotPt(frame.left - ghost.left, frame.top - ghost.top, -rad);
    const clamp = () => {
      let w = Math.min(frame.width * frame.scaleX, iw * kx), h = Math.min(frame.height * frame.scaleY, ih * ky);
      w = Math.max(w, 4); h = Math.max(h, 4);
      frame.set({ width: w, height: h, scaleX: 1, scaleY: 1 });
      const d = local();
      const p = rotPt(Math.min(Math.max(d.x, 0), iw * kx - w), Math.min(Math.max(d.y, 0), ih * ky - h), rad);
      frame.set({ left: ghost.left + p.x, top: ghost.top + p.y });
      frame.setCoords();
    };
    frame.on('moving', clamp); frame.on('scaling', clamp);
    canvas.setActiveObject(frame); canvas.requestRenderAll();
    cropCtx = { img, ghost, frame, iw, ih, kx, ky, local };
    updateCtx(); hideFloatbar();
  }
  function finishCrop(apply) {
    if (!cropCtx) return;
    const { img, ghost, frame, iw, ih, kx, ky, local } = cropCtx;
    cropCtx = null;
    if (apply) {
      const w = Math.min(frame.width * frame.scaleX / kx, iw), h = Math.min(frame.height * frame.scaleY / ky, ih);
      const d = local();
      let cx = d.x / kx, cy = d.y / ky;
      if (img.flipX) cx = iw - cx - w;
      if (img.flipY) cy = ih - cy - h;
      img.set({ cropX: Math.min(Math.max(0, cx), iw - w), cropY: Math.min(Math.max(0, cy), ih - h), width: w, height: h });
      img.setPositionByOrigin(new fabric.Point(frame.left, frame.top), 'left', 'top');
      if (img.frameShape && img.frameShape !== 'rect') img.clipPath = frameClip(img.frameShape, img.width, img.height);
    }
    img.visible = true;
    canvas.remove(ghost); canvas.remove(frame);
    img.setCoords(); img.dirty = true;
    suspend = Math.max(0, suspend - 1);
    canvas.setActiveObject(img); canvas.requestRenderAll();
    commit(); updateCtx();
  }
  canvas.on('mouse:dblclick', e => { if (isImage(e.target) && !cropCtx) startCrop(e.target); });

  // ---------- fundo ----------
  function setBgFill(fill) {
    const bg = ensureBg();
    bg.set('fill', !fill ? '#ffffff' : typeof fill === 'string' ? fill : new fabric.Gradient(JSON.parse(JSON.stringify(fill))));
    canvas.requestRenderAll(); commit(); updateBgDot();
  }
  function updateBgDot() { const bg = canvas.getObjects().find(o => o.isBg); $('#ctxBgDot').style.background = cssFill(bg && bg.fill); }
  function setImageAsBg(img) {
    canvas.getObjects().filter(o => o.isBgImg).forEach(o => canvas.remove(o));
    const k = Math.max(W() / img.width, H() / img.height);
    img.set({ scaleX: k, scaleY: k, angle: 0, originX: 'center', originY: 'center', left: W() / 2, top: H() / 2, clipPath: null, frameShape: null,
      isBgImg: true, selectable: false, evented: false, hoverCursor: 'default', name: 'Imagem de fundo' });
    canvas.discardActiveObject();
    canvas.moveTo(img, 1);
    canvas.requestRenderAll(); commit();
    toast('Imagem definida como fundo');
  }
  function removeBgImage() {
    const list = canvas.getObjects().filter(o => o.isBgImg);
    if (!list.length) { toast('Esta página não tem imagem de fundo'); return; }
    list.forEach(o => canvas.remove(o));
  }

  // ---------- modelos ----------
  function templateJSON(t, width = W(), height = H()) {
    const r = t.build(width, height);
    const bg = { type: 'rect', left: 0, top: 0, width, height, fill: r.bg, strokeWidth: 0, selectable: false,
      evented: false, isBg: true, hoverCursor: 'default', originX: 'left', originY: 'top', id: 'bg' };
    return JSON.stringify({ version: fabric.version, objects: [bg, ...r.objects.map(o => Object.assign({ id: uid() }, o))] });
  }
  function applyTemplate(t) {
    if (cropCtx) finishCrop(false);
    flushCommitNow();
    rememberState();
    const loaded = loadJSON(templateJSON(t), () => { savePage(); afterChange(); updateBgDot(); toast('Modelo aplicado — Ctrl+Z para desfazer'); });
    designChanged();
    return loaded;
  }
  async function renderPage(json, render) {
    await ensureFonts(json);
    const sc = new fabric.StaticCanvas(document.createElement('canvas'), {
      width: 1, height: 1, enableRetinaScaling: false, renderOnAddRemove: false
    });
    try {
      await new Promise(resolve => sc.loadFromJSON(json || { objects: [] }, resolve));
      return await render(sc);
    } finally { sc.dispose(); }
  }
  function pageBitmap(sc, width, height, multiplier, transparent) {
    sc.getObjects().filter(o => o.isTemp || (transparent && o.isBg)).forEach(o => sc.remove(o));
    sc.backgroundColor = transparent ? null : '#ffffff';
    return sc.toCanvasElement(multiplier, { width, height });
  }
  function renderJSONToURL(json, multiplier, format = 'png', quality = 0.92, transparent = false, size = null) {
    const width = size ? size.width : W(), height = size ? size.height : H();
    return renderPage(json, sc => pageBitmap(sc, width, height, multiplier, transparent).toDataURL('image/' + format, quality));
  }
  function renderPageBlob(json, width, height, scale, mime, quality, transparent) {
    return renderPage(json, sc => new Promise((resolve, reject) => {
      const bitmap = pageBitmap(sc, width, height, scale, transparent);
      bitmap.toBlob(blob => {
        bitmap.width = bitmap.height = 1;
        if (blob) resolve(blob);
        else reject(new Error('Não foi possível gerar a imagem'));
      }, mime, quality);
    }));
  }
  let tplKey = '';
  async function renderTemplateThumbs() {
    const key = `${W()}x${H()}`; if (key === tplKey) return; tplKey = key;
    const grid = $('#templateGrid'); grid.innerHTML = '';
    const mult = 260 / Math.max(W(), H());
    for (const t of D.templates) {
      const b = el('button', 'tpl', `<img alt=""><span>${t.name}</span>`); b.title = t.name; b.dataset.q = norm(t.name + ' ' + (t.tags || ''));
      b.onclick = () => applyTemplate(t);
      grid.appendChild(b);
    }
    for (const [i, t] of D.templates.entries()) {
      const u = await renderJSONToURL(templateJSON(t), mult, 'jpeg', 0.85);
      const img = grid.children[i] && grid.children[i].querySelector('img'); if (img) img.src = u;
    }
  }
  $('#tplSearch').oninput = e => { const q = norm(e.target.value); $$('#templateGrid .tpl').forEach(b => b.classList.toggle('hidden', !!q && !b.dataset.q.includes(q))); };

  // ---------- painel lateral ----------
  let activePanel = 'templates';
  function showPanel(name) {
    const panel = $('#panel');
    if (name === activePanel && !panel.classList.contains('collapsed')) { panel.classList.add('collapsed'); setTimeout(() => canvas.calcOffset(), 0); return; }
    panel.classList.remove('collapsed');
    activePanel = name;
    $$('.rail button').forEach(x => x.classList.toggle('active', x.dataset.panel === name));
    $$('.panel-page').forEach(p => p.classList.toggle('hidden', p.dataset.page !== name));
    if (name === 'layers') refreshLayers();
    if (name === 'elements') ensureIcons();
    if (name === 'photos' && !$('#photoGrid').children.length) searchPhotos('natureza');
    setDrawMode(name === 'draw' ? (drawMode || 'pen') : null);
    setTimeout(() => canvas.calcOffset(), 0);
  }
  $('#panelCollapse').onclick = () => { $('#panel').classList.add('collapsed'); setTimeout(() => canvas.calcOffset(), 0); };

  let iconsLoaded = null;
  function ensureIcons() {
    if (iconsLoaded) return iconsLoaded;
    iconsLoaded = new Promise(res => {
      const s = document.createElement('script'); s.src = 'assets/icons.js'; s.onload = () => res(window.TABLER || []); s.onerror = () => res([]);
      document.body.appendChild(s);
    });
    iconsLoaded.then(list => {
      const pv = $('#iconPreview'); pv.innerHTML = '';
      ['home', 'phone', 'mail', 'map-pin', 'star', 'heart', 'check', 'bolt', 'sun', 'snowflake', 'temperature', 'tool',
        'building', 'world', 'clock'].forEach(n => { const ic = list.find(x => x.n === n); if (ic) pv.appendChild(iconBtn(ic)); });
    });
    return iconsLoaded;
  }
  const iconBtn = ic => {
    const b = el('button', '', `<svg viewBox="0 0 24 24" ${ic.s === 'f' ? 'fill="#0e1318"' : 'fill="none" stroke="#0e1318" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'}>${ic.d}</svg>`);
    b.title = ic.n.replace(/-/g, ' '); b.onclick = () => addIcon(ic); return b;
  };
  let elResults = [], elShown = 0;
  async function searchElements(q) {
    q = norm(q);
    if (!q) { $('#elResults').classList.add('hidden'); $('#elBrowse').classList.remove('hidden'); return; }
    const list = await ensureIcons();
    const terms = new Set(q.split(/\s+/));
    Object.entries(D.ptEn).forEach(([pt, en]) => { if (q.includes(norm(pt))) en.split(' ').forEach(t => terms.add(t)); });
    const tt = [...terms];
    elResults = list.filter(ic => tt.some(t => ic.n.includes(t) || ic.t.includes(t)))
      .map(ic => ({ ic, sc: tt.reduce((s, t) => s + (ic.n === t ? 100 : ic.n.startsWith(t) ? 40 : ic.n.includes(t) ? 20 : 1), 0) + (ic.s === 'o' ? 1 : 0) }))
      .sort((a, b) => b.sc - a.sc).map(x => x.ic);
    const shapes = [...D.shapes, ...D.lines].filter(s => norm(s.name).includes(q));
    $('#elBrowse').classList.add('hidden'); $('#elResults').classList.remove('hidden');
    const g = $('#elResultsGrid'); g.innerHTML = '';
    shapes.forEach(s => { const b = el('button', '', s.svg); b.title = s.name; b.onclick = () => addShape(s); g.appendChild(b); });
    elShown = 0; moreElements();
    $('#elResultsTitle').textContent = `${elResults.length + shapes.length} resultados para «${q}»`;
  }
  function moreElements() {
    const g = $('#elResultsGrid');
    elResults.slice(elShown, elShown + 100).forEach(ic => g.appendChild(iconBtn(ic)));
    elShown += 100;
    $('#elMore').classList.toggle('hidden', elShown >= elResults.length);
  }
  $('#elMore').onclick = moreElements;
  let elT; $('#elSearch').oninput = e => { clearTimeout(elT); elT = setTimeout(() => searchElements(e.target.value), 200); };
  $$('[data-icon-cat]').forEach(b => b.onclick = async () => {
    const list = await ensureIcons(); elResults = list.filter(i => i.s === 'o'); elShown = 0;
    $('#elBrowse').classList.add('hidden'); $('#elResults').classList.remove('hidden'); $('#elResultsGrid').innerHTML = '';
    $('#elResultsTitle').textContent = `${elResults.length} ícones`; moreElements();
  });

  // fotos (Openverse)
  let photoQ = '', photoPage = 1;
  async function searchPhotos(q, more) {
    q = q || photoQ; if (!q) return;
    if (!more) { photoQ = q; photoPage = 1; $('#photoGrid').innerHTML = ''; } else photoPage++;
    const en = norm(q).split(/\s+/).map(w => D.photoPtEn[w] || w).join(' ');
    const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(en)}&page=${photoPage}&page_size=24&mature=false`;
    try {
      const r = native && native.fetchJSON ? await native.fetchJSON(url) : await (await fetch(url)).json();
      (r.results || []).forEach(p => {
        const img = el('img'); img.src = p.thumbnail; img.loading = 'lazy';
        const lic = `${(p.license || '').toUpperCase()} ${p.license_version || ''}`.trim();
        img.title = `${p.title || 'Foto'} — ${p.creator || 'autor desconhecido'} (${lic === 'CC0' || lic.startsWith('CC0') ? 'CC0' : 'CC ' + lic})\nClica para adicionar`;
        img.onclick = () => addPhoto(p);
        $('#photoGrid').appendChild(img);
      });
      $('#photoMore').classList.toggle('hidden', !r.results || r.results.length < 24);
      if (!more && !(r.results || []).length) $('#photoGrid').innerHTML = '<p class="muted small">Sem resultados.</p>';
    } catch (e) {
      $('#photoGrid').innerHTML = '<p class="muted small">Sem ligação à internet ou serviço indisponível.</p>';
    }
  }
  async function addPhoto(p) {
    toast('A transferir fotografia…', 8000);
    const name = `Foto: ${p.title || ''} — ${p.creator || ''} (${(p.license || '').toUpperCase()} ${p.license_version || ''})`.slice(0, 160);
    for (const u of [p.url, p.thumbnail]) {
      try {
        const data = native && native.fetchDataURL ? await native.fetchDataURL(u) : await fetchAsDataURL(u);
        if (!data) continue;
        const url = await downscale(data);
        doc.uploads.unshift(storeAsset(url)); renderUploads();
        addImage(url, null, name); toast('Fotografia adicionada'); return;
      } catch { /* tenta a seguinte */ }
    }
    toast('Não foi possível transferir esta fotografia');
  }
  async function fetchAsDataURL(u) {
    const b = await (await fetch(u)).blob();
    return new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });
  }
  let phT; $('#photoSearch').oninput = e => { clearTimeout(phT); phT = setTimeout(() => searchPhotos(e.target.value), 400); };
  $('#photoMore').onclick = () => searchPhotos(null, true);

  // desenhar
  let penColor = '#0e1318';
  function setDrawMode(m) {
    drawMode = m === 'off' ? null : m;
    canvas.isDrawingMode = !!drawMode;
    if (drawMode) {
      if (cropCtx) finishCrop(true);
      const b = new fabric.PencilBrush(canvas);
      const op = +$('#penOp').value / 100 * (drawMode === 'marker' ? 0.5 : 1);
      const c = new fabric.Color(penColor); c.setAlpha(op);
      b.color = c.toRgba(); b.width = +$('#penWidth').value * (drawMode === 'marker' ? 2.5 : 1) / zoom * Math.max(1, S());
      b.strokeLineCap = drawMode === 'marker' ? 'square' : 'round';
      canvas.freeDrawingBrush = b;
      canvas.discardActiveObject(); canvas.requestRenderAll();
    }
    $$('#penRow .pen').forEach(p => p.classList.toggle('active', p.dataset.pen === (m || 'off')));
  }
  canvas.on('path:created', e => { e.path.set({ name: 'Desenho', id: uid() }); commit(); });

  function setupPanels() {
    $$('.rail button').forEach(b => b.onclick = () => showPanel(b.dataset.panel));
    const fillGrid = (elx, list, fn) => list.forEach(def => {
      const b = el('button', 'shape-btn', def.svg); b.title = def.name; b.onclick = () => fn(def); elx.appendChild(b);
      b.draggable = true; b.ondragstart = ev => { ev.dataTransfer.setData('text/jr-shape', JSON.stringify({ list: list === D.lines ? 'lines' : 'shapes', name: def.name })); };
    });
    fillGrid($('#shapeGrid'), D.shapes, addShape); fillGrid($('#lineGrid'), D.lines, addShape); fillGrid($('#frameGrid'), D.frames, addFrame);
    D.emojis.forEach(e => { const b = el('button', '', e); b.onclick = () => addEmoji(e); $('#emojiGrid').appendChild(b); });
    $$('[data-text]').forEach(b => b.onclick = () => addText(b.dataset.text));
    D.textCombos.forEach(c => {
      const b = el('button', 'combo', c.label);
      b.onclick = async () => {
        const s = S() * Math.min(1, W() / (950 * S()));
        const specs = c.build(s); await ensureFonts(specs);
        fabric.util.enlivenObjects(specs, objs => {
          const g = new fabric.Group(objs);
          g.setPositionByOrigin(new fabric.Point(W() / 2, H() / 2), 'center', 'center');
          const items = g._objects.slice(); g._restoreObjectsState();
          canvas.discardActiveObject();
          items.forEach(o => { o.set({ id: uid() }); canvas.add(o); });
          canvas.setActiveObject(new fabric.ActiveSelection(items, { canvas })); canvas.requestRenderAll();
        });
      };
      $('#textCombos').appendChild(b);
    });
    $('#fontSearchPanel').oninput = e => { const q = norm(e.target.value); $$('#textCombos .combo').forEach(b => b.classList.toggle('hidden', !!q && !norm(b.textContent + ' ' + b.innerHTML).includes(q))); };

    const sw = $('#bgSwatches');
    const addSw = (box, fill, fn) => { const d = el('div', 'swatch'); d.style.background = cssFill(fill); d.title = typeof fill === 'string' ? fill : 'Gradiente'; d.onclick = () => fn(fill); box.appendChild(d); };
    D.colors.forEach(c => addSw(sw, c, setBgFill));
    const more = el('div', 'swatch'); more.style.background = 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)'; more.title = 'Mais cores';
    more.onclick = () => openColorPanel('Cor de fundo', canvas.getObjects().find(o => o.isBg)?.fill, setBgFill, true); sw.appendChild(more);
    D.gradients.forEach(g => addSw($('#bgGradients'), g, setBgFill));
    $('#btnRemoveBgImg').onclick = removeBgImage;
    $('#ctxBgColor').onclick = () => openColorPanel('Cor de fundo', canvas.getObjects().find(o => o.isBg)?.fill, setBgFill, true);

    $('#btnUpload').onclick = () => $('#fileInput').click();
    $('#fileInput').onchange = e => { importFiles([...e.target.files]); e.target.value = ''; };

    D.photoChips.forEach(c => { const b = el('button', '', c); b.onclick = () => { $('#photoSearch').value = c; searchPhotos(c); }; $('#photoChips').appendChild(b); });

    ['#000000', '#ffffff', '#ff3131', '#ff914d', '#ffde59', '#00bf63', '#0cc0df', '#5271ff', '#8c52ff', '#ff66c4', '#737373', '#7b3ff2', '#0e1318', '#004aad']
      .forEach(c => { const d = el('div', 'swatch'); d.style.background = c; d.onclick = () => { penColor = c; setDrawMode(drawMode || 'pen'); }; $('#penColors').appendChild(d); });
    $$('#penRow .pen').forEach(p => p.onclick = () => setDrawMode(p.dataset.pen));
    $('#penWidth').oninput = e => { $('#penWidthVal').textContent = e.target.value; if (drawMode) setDrawMode(drawMode); };
    $('#penOp').oninput = e => { $('#penOpVal').textContent = e.target.value + '%'; if (drawMode) setDrawMode(drawMode); };
  }
  function renderUploads() {
    const g = $('#uploadGrid'); g.innerHTML = '';
    (doc.uploads || []).forEach(u => { const i = el('img'); i.src = assetURL(u); i.onclick = () => addImage(u);
      i.ondragstart = event => {
        event.dataTransfer.setData('text/uri-list', i.src);
        event.dataTransfer.effectAllowed = 'copy';
      }; g.appendChild(i); });
    if (!(doc.uploads || []).length) g.innerHTML = '<p class="muted small">Ainda não carregaste imagens neste design.</p>';
  }

  // ---------- camadas ----------
  const typeIcon = o => isText(o) ? 'typography' : isImage(o) ? 'photo' : o.isIcon ? 'sticker' : o.type === 'group' ? 'layers-subtract' : o.type === 'path' && o.name === 'Desenho' ? 'brush' : 'shape';
  function layerName(o) {
    if (isText(o)) return (o.text || '').replace(/\s+/g, ' ').slice(0, 40) || 'Texto';
    if (o.name) return o.name;
    return { rect: 'Retângulo', circle: 'Círculo', polygon: 'Polígono', path: 'Forma', line: 'Linha', image: 'Imagem', group: 'Grupo' }[o.type] || o.type;
  }
  let dragLayer = null;
  function refreshLayers() {
    const ul = $('#layerList'); if (!ul || $('[data-page="layers"]').classList.contains('hidden')) return;
    ul.innerHTML = '';
    const act = canvas.getActiveObjects();
    const objs = userObjects().slice().reverse();
    objs.forEach(o => {
      const li = el('li', act.includes(o) ? 'sel' : '');
      li.draggable = true;
      li.innerHTML = `<span class="ty"><i data-ic="${typeIcon(o)}"></i></span><span class="nm"></span>
        <button data-a="vis" title="Mostrar/ocultar"><i data-ic="${o.visible === false ? 'eye-off' : 'eye'}"></i></button>
        <button data-a="lock" title="Bloquear"><i data-ic="${o.locked ? 'lock' : 'lock-open'}"></i></button>`;
      li.querySelector('.nm').textContent = layerName(o);
      li.onclick = () => { if (o.visible === false) return; canvas.setActiveObject(o); canvas.requestRenderAll(); };
      li.querySelector('[data-a=vis]').onclick = e => { e.stopPropagation(); o.visible = o.visible === false; if (!o.visible) canvas.discardActiveObject(); canvas.requestRenderAll(); commit(); };
      li.querySelector('[data-a=lock]').onclick = e => { e.stopPropagation(); applyLock(o, !o.locked); canvas.requestRenderAll(); commit(); };
      li.ondragstart = () => { dragLayer = o; };
      li.ondragover = e => { e.preventDefault(); li.classList.add('drag-over'); };
      li.ondragleave = () => li.classList.remove('drag-over');
      li.ondrop = e => {
        e.preventDefault(); li.classList.remove('drag-over');
        if (!dragLayer || dragLayer === o) return;
        canvas.moveTo(dragLayer, canvas.getObjects().indexOf(o) + (canvas.getObjects().indexOf(dragLayer) > canvas.getObjects().indexOf(o) ? 1 : 0));
        dragLayer = null; canvas.requestRenderAll(); commit();
      };
      ul.appendChild(li);
    });
    if (!objs.length) ul.innerHTML = '<p class="muted small">Esta página ainda não tem elementos.</p>';
    paintIcons(ul);
  }

  // ---------- barra contextual ----------
  const selObjs = () => { const a = canvas.getActiveObject(); if (!a) return []; return a.type === 'activeSelection' ? a.getObjects() : [a]; };
  function each(fn, noCommit) {
    const a = canvas.getActiveObject(); if (!a) return;
    selObjs().forEach(fn);
    if (a.type === 'activeSelection') a.addWithUpdate();
    a.setCoords(); canvas.requestRenderAll(); if (!noCommit) commit(); updateCtx();
  }
  const fillOf = o => isLineish(o) ? o.stroke : o.isIcon ? iconColor(o) : o.fill;
  const iconColor = g => { const c = (g._objects || []).find(x => (x.stroke && x.stroke !== 'none') || (x.fill && x.fill !== 'none')); return c ? (c.stroke && c.stroke !== 'none' ? c.stroke : c.fill) : '#000'; };
  function setFillOf(o, c) {
    if (isLineish(o)) o.set('stroke', c || '#000000');
    else if (o.isIcon) (o._objects || []).forEach(x => { if (x.stroke && x.stroke !== 'none') x.set('stroke', c); if (x.fill && x.fill !== 'none' && x.fill !== '') x.set('fill', c); x.dirty = true; });
    else o.set('fill', !c ? 'transparent' : typeof c === 'string' ? c : new fabric.Gradient(JSON.parse(JSON.stringify(c))));
    o.dirty = true;
  }
  function updateCtx() {
    const a = canvas.getActiveObject();
    const objs = selObjs();
    const show = (k, v) => $(`[data-ctx="${k}"]`).classList.toggle('hidden', !v);
    if (cropCtx) { ['text', 'shape', 'image', 'common'].forEach(k => show(k, false)); show('crop', true); $('#ctxEmpty').classList.add('hidden'); return; }
    show('crop', false);
    $('#ctxEmpty').classList.toggle('hidden', !!a);
    const allText = objs.length && objs.every(isText);
    const allShape = objs.length && objs.every(isShape);
    const oneImg = objs.length === 1 && isImage(objs[0]);
    show('common', !!a); show('text', allText); show('shape', allShape); show('image', oneImg);
    if (!a) { updateFloatbar(); return; }
    const o = objs[0];
    if (allText) {
      $('#fontName').textContent = o.fontFamily; $('#fontName').style.fontFamily = `"${o.fontFamily}"`;
      $('#fontSize').value = Math.round(o.fontSize * (o.scaleY || 1) * 10) / 10;
      $('#textColorBar').style.background = cssFill(o.fill);
      $('#tBold').classList.toggle('on', o.fontWeight === 'bold' || +o.fontWeight >= 600);
      $('#tItalic').classList.toggle('on', o.fontStyle === 'italic');
      $('#tUnder').classList.toggle('on', !!o.underline);
      $('#tStrike').classList.toggle('on', !!o.linethrough);
      setIcon($('#tAlign'), { left: 'align-left', center: 'align-center', right: 'align-right', justify: 'align-left-justified' }[o.textAlign] || 'align-center');
    }
    if (allShape) {
      $('#shapeFillDot').style.background = cssFill(fillOf(o));
      $('#shapeRadiusBtn').classList.toggle('hidden', !(objs.length === 1 && o.type === 'rect'));
      $('#shapeBorderBtn').classList.toggle('hidden', !!o.isIcon);
    }
    $('#btnGroup').textContent = a.type === 'group' && !a.isIcon ? 'Desagrupar' : 'Agrupar';
    $('#btnGroup').classList.toggle('hidden', !((a.type === 'group' && !a.isIcon) || a.type === 'activeSelection'));
    setIcon($('#btnLock'), a.locked ? 'lock' : 'lock-open'); $('#btnLock').classList.toggle('on', !!a.locked);
    setIcon($('#fbLock'), a.locked ? 'lock' : 'lock-open');
    updateFloatbar();
  }
  function updateCtxSizeOnly() { const o = canvas.getActiveObject(); if (isText(o)) $('#fontSize').value = Math.round(o.fontSize * o.scaleY * 10) / 10; }
  canvas.on('selection:created', () => { updateCtx(); refreshLayers(); });
  canvas.on('selection:updated', () => { updateCtx(); refreshLayers(); });
  canvas.on('selection:cleared', () => { if (cropCtx) return; updateCtx(); refreshLayers(); closeSidepops(true); });
  canvas.on('object:modified', e => {
    const o = e.target;
    if (isText(o) && (o.scaleX !== 1 || o.scaleY !== 1) && Math.abs(o.scaleX - o.scaleY) < 0.001) {
      if (o.curve && o.flatWidth) o.flatWidth *= o.scaleX;
      o.set({ fontSize: o.fontSize * o.scaleY, width: o.width * o.scaleX, scaleX: 1, scaleY: 1 }); o.setCoords();
    }
    updateFloatbar();
  });

  function setFontSize(v) {
    v = Math.max(1, Math.min(2000, v));
    each(o => { const k = o.scaleY || 1; o.set({ fontSize: v / k }); o.initDimensions(); });
  }
  function setupCtx() {
    $('#fontBtn').onclick = () => openFontPanel();
    $('#fontSize').onchange = e => setFontSize(+e.target.value || 12);
    $('#fsMinus').onclick = () => setFontSize(Math.round((+$('#fontSize').value || 12) - 1));
    $('#fsPlus').onclick = () => setFontSize(Math.round((+$('#fontSize').value || 12) + 1));
    $('#textColorBtn').onclick = () => openColorPanel('Cor do texto', selObjs()[0]?.fill, c => each(o => o.set('fill', !c ? '#000000' : typeof c === 'string' ? c : new fabric.Gradient(JSON.parse(JSON.stringify(c))))), true);
    const toggle = (btn, prop, onV, offV) => () => { const on = !$(btn).classList.contains('on'); each(o => o.set(prop, on ? onV : offV)); };
    $('#tBold').onclick = toggle('#tBold', 'fontWeight', 'bold', 'normal');
    $('#tItalic').onclick = toggle('#tItalic', 'fontStyle', 'italic', 'normal');
    $('#tUnder').onclick = toggle('#tUnder', 'underline', true, false);
    $('#tStrike').onclick = toggle('#tStrike', 'linethrough', true, false);
    $('#tCase').onclick = () => each(o => {
      const t = o.text, up = t === t.toUpperCase();
      o.set('text', up ? t.toLowerCase().replace(/(^|[.!?]\s+|\n)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : t.toUpperCase());
    });
    $('#tAlign').onclick = () => { const order = ['left', 'center', 'right', 'justify']; const o = selObjs()[0]; const n = order[(order.indexOf(o.textAlign) + 1) % 4]; each(x => x.set('textAlign', n)); };
    $('#tSpacingBtn').onclick = () => openPopover($('#tSpacingBtn'), pop => {
      const o = selObjs()[0];
      pop.innerHTML = `<label class="field">Espaçamento entre letras <span class="range-val">${o.charSpacing || 0}</span><input type="range" id="pLs" min="-200" max="1200" step="10" value="${o.charSpacing || 0}"></label>
        <label class="field">Espaçamento entre linhas <span class="range-val">${(o.lineHeight || 1.16).toFixed(2)}</span><input type="range" id="pLh" min="0.5" max="3" step="0.02" value="${o.lineHeight || 1.16}"></label>`;
      pop.querySelector('#pLs').oninput = e => { e.target.previousElementSibling.textContent = e.target.value; each(x => x.set('charSpacing', +e.target.value), true); };
      pop.querySelector('#pLh').oninput = e => { e.target.previousElementSibling.textContent = (+e.target.value).toFixed(2); each(x => x.set('lineHeight', +e.target.value), true); };
      pop.querySelectorAll('input').forEach(i => i.onchange = () => commit());
    });
    $('#tEffectsBtn').onclick = openEffects;

    $('#shapeFillBtn').onclick = () => openColorPanel('Cor', fillOf(selObjs()[0]), c => each(o => setFillOf(o, c)), !selObjs().some(o => isLineish(o) || o.isIcon));
    $('#shapeBorderBtn').onclick = () => openPopover($('#shapeBorderBtn'), pop => {
      const o = selObjs()[0]; const line = isLineish(o);
      const sw = Math.round(o.strokeWidth || 0), dash = o.strokeDashArray ? (o.strokeDashArray[0] < 1 ? 'dot' : 'dash') : (sw ? 'solid' : 'none');
      pop.innerHTML = `<h4>Estilo ${line ? 'da linha' : 'do contorno'}</h4><div class="btn-row">
        ${line ? '' : '<button data-st="none" title="Sem contorno"><i data-ic="x"></i></button>'}
        <button data-st="solid" title="Contínuo"><svg viewBox="0 0 24 24" width="22"><line x1="2" y1="12" x2="22" y2="12" stroke="#000" stroke-width="2"/></svg></button>
        <button data-st="dash" title="Tracejado"><svg viewBox="0 0 24 24" width="22"><line x1="2" y1="12" x2="22" y2="12" stroke="#000" stroke-width="2" stroke-dasharray="5 3"/></svg></button>
        <button data-st="dot" title="Pontilhado"><svg viewBox="0 0 24 24" width="22"><line x1="2" y1="12" x2="22" y2="12" stroke="#000" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="0.1 4"/></svg></button></div>
        <label class="field">Espessura <span class="range-val">${sw}</span><input type="range" id="pSw" min="0" max="${Math.round(60 * Math.max(1, S()))}" value="${sw}"></label>
        ${line ? '' : '<button class="btn wide" id="pStrokeColor"><span class="color-dot" style="background:' + cssFill(o.stroke || '#000') + '"></span>Cor do contorno</button>'}`;
      paintIcons(pop);
      pop.querySelectorAll('[data-st]').forEach(b => { b.classList.toggle('on', b.dataset.st === dash); b.onclick = () => {
        const st = b.dataset.st;
        each(x => {
          let w = x.strokeWidth || 0;
          if (st === 'none') { x.set({ strokeWidth: 0, strokeDashArray: null }); return; }
          if (!w) { w = Math.max(2, 6 * S()); x.set({ strokeWidth: w, stroke: x.stroke || '#0e1318', strokeUniform: true }); }
          x.set({ strokeDashArray: st === 'dash' ? [w * 3, w * 2] : st === 'dot' ? [0.1, w * 2] : null, strokeLineCap: st === 'dot' ? 'round' : x.strokeLineCap });
        });
        pop.querySelectorAll('[data-st]').forEach(z => z.classList.toggle('on', z === b));
      }; });
      pop.querySelector('#pSw').oninput = e => { e.target.previousElementSibling.textContent = e.target.value; each(x => x.set({ strokeWidth: +e.target.value, strokeUniform: true, stroke: x.stroke || '#0e1318' }), true); };
      pop.querySelector('#pSw').onchange = () => commit();
      const sc = pop.querySelector('#pStrokeColor');
      if (sc) sc.onclick = () => { closePopover(); openColorPanel('Cor do contorno', o.stroke, c => each(x => x.set({ stroke: c || 'transparent', strokeWidth: x.strokeWidth || Math.max(2, 6 * S()), strokeUniform: true }))); };
    });
    $('#shapeRadiusBtn').onclick = () => openPopover($('#shapeRadiusBtn'), pop => {
      const o = selObjs()[0]; const max = Math.round(Math.min(o.width, o.height) / 2);
      pop.innerHTML = `<label class="field">Arredondar cantos <span class="range-val">${Math.round(o.rx || 0)}</span><input type="range" min="0" max="${max}" value="${o.rx || 0}"></label>`;
      const r = pop.querySelector('input'); r.oninput = () => { r.previousElementSibling.textContent = r.value; each(x => x.set({ rx: +r.value, ry: +r.value }), true); }; r.onchange = () => commit();
    });

    $('#imgEditBtn').onclick = openImageEdit;
    $('#imgCropBtn').onclick = () => startCrop(canvas.getActiveObject());
    $('#imgShapeBtn').onclick = () => openPopover($('#imgShapeBtn'), pop => {
      const o = canvas.getActiveObject();
      pop.innerHTML = '<h4>Forma da imagem</h4><div class="opt-grid">' + [{ shape: 'none', name: 'Original', svg: '<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="#c9cbd3"/></svg>' }, ...D.frames.filter(f => f.shape !== 'rect')]
        .map(f => `<button class="opt ${(o.frameShape || 'none') === f.shape ? 'on' : ''}" data-sh="${f.shape}"><span class="prev">${f.svg}</span>${f.name}</button>`).join('') + '</div>';
      pop.querySelectorAll('.prev svg').forEach(s => { s.style.width = '34px'; s.style.height = '34px'; });
      pop.querySelectorAll('[data-sh]').forEach(b => b.onclick = () => { applyImageShape(o, b.dataset.sh); pop.querySelectorAll('[data-sh]').forEach(z => z.classList.toggle('on', z === b)); });
    });
    $('#imgBgBtn').onclick = () => { const o = canvas.getActiveObject(); if (isImage(o)) setImageAsBg(o); };
    $('#cropDone').onclick = () => finishCrop(true);
    $('#cropCancel').onclick = () => finishCrop(false);

    $('#btnPos').onclick = openPosition;
    $('#btnOpacity').onclick = () => openPopover($('#btnOpacity'), pop => {
      const v = Math.round((selObjs()[0]?.opacity ?? 1) * 100);
      pop.innerHTML = `<label class="field">Transparência <span class="range-val">${v}</span><input type="range" min="0" max="100" value="${v}"></label>`;
      const r = pop.querySelector('input'); r.oninput = () => { r.previousElementSibling.textContent = r.value; each(o => o.set('opacity', +r.value / 100), true); }; r.onchange = () => commit();
    });
    $('#btnFlip').onclick = () => openPopover($('#btnFlip'), pop => {
      pop.innerHTML = '<div class="menu-in"><button class="btn wide" data-f="x" style="margin-bottom:6px"><i data-ic="flip-horizontal"></i>Virar na horizontal</button><button class="btn wide" data-f="y"><i data-ic="flip-vertical"></i>Virar na vertical</button></div>';
      paintIcons(pop);
      pop.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { const a = canvas.getActiveObject(); a.set(b.dataset.f === 'x' ? 'flipX' : 'flipY', !a[b.dataset.f === 'x' ? 'flipX' : 'flipY']); canvas.requestRenderAll(); commit(); });
    });
    $('#btnLock').onclick = toggleLock;
    $('#btnGroup').onclick = toggleGroup;
    $('#fbDup').onclick = duplicate;
    $('#fbDel').onclick = removeSelected;
    $('#fbLock').onclick = toggleLock;
    $('#fbMore').onclick = e => { const r = e.currentTarget.getBoundingClientRect(); showCtxMenu(r.left, r.bottom + 4); };
  }

  function toggleLock() {
    const a = canvas.getActiveObject(); if (!a) return;
    const on = !a.locked; selObjs().forEach(o => applyLock(o, on)); if (a.type === 'activeSelection') applyLock(a, on);
    canvas.requestRenderAll(); commit(); updateCtx(); toast(on ? 'Elemento bloqueado' : 'Elemento desbloqueado', 1200);
  }
  function toggleGroup() {
    const a = canvas.getActiveObject(); if (!a) return;
    if (a.type === 'activeSelection') { const g = a.toGroup(); g.set({ id: uid(), name: 'Grupo' }); }
    else if (a.type === 'group' && !a.isIcon) a.toActiveSelection();
    canvas.requestRenderAll(); commit(); updateCtx();
  }
  function applyLock(o, on) {
    o.set({ locked: on, lockMovementX: on, lockMovementY: on, lockRotation: on, lockScalingX: on, lockScalingY: on, hasControls: !on });
    if (isText(o)) o.set('editable', !on);
  }

  // efeitos de texto
  const EFFECTS = [
    { k: 'none', n: 'Nenhum' }, { k: 'shadow', n: 'Sombra' }, { k: 'lift', n: 'Elevar' }, { k: 'outline', n: 'Contorno' },
    { k: 'hollow', n: 'Oco' }, { k: 'neon', n: 'Néon' }, { k: 'background', n: 'Fundo' }, { k: 'glitch', n: 'Falha' }, { k: 'echo', n: 'Eco' }
  ];
  function applyEffect(o, k, intensity = 50) {
    const s = o.fontSize / 100, i = intensity / 50;
    const base = typeof o.fill === 'string' ? o.fill : '#0e1318';
    const col = o.effect && o.effect.color || base;
    o.set({ shadow: null, stroke: null, strokeWidth: 0, paintFirst: 'fill', textBackgroundColor: '', backgroundColor: '' });
    if (o.effect && o.effect.k === 'hollow' && o.effect.fill) o.set('fill', o.effect.fill);
    switch (k) {
      case 'shadow': o.set('shadow', new fabric.Shadow({ color: 'rgba(0,0,0,0.45)', blur: 6 * s * i, offsetX: 6 * s * i, offsetY: 6 * s * i })); break;
      case 'lift': o.set('shadow', new fabric.Shadow({ color: 'rgba(0,0,0,0.35)', blur: 25 * s * i, offsetX: 0, offsetY: 10 * s * i })); break;
      case 'outline': o.set({ stroke: '#ffffff', strokeWidth: 6 * s * i, paintFirst: 'stroke', strokeLineJoin: 'round' }); break;
      case 'hollow': o.set({ stroke: col, strokeWidth: 2.5 * s * i, fill: 'transparent', strokeLineJoin: 'round' }); break;
      case 'neon': o.set('shadow', new fabric.Shadow({ color: col, blur: 30 * s * i, offsetX: 0, offsetY: 0 })); break;
      case 'background': o.set({ backgroundColor: '#ffde59' }); break;
      case 'glitch': o.set('shadow', new fabric.Shadow({ color: '#00ffff', blur: 0, offsetX: -4 * s * i, offsetY: 0 })); o.set({ stroke: '#ff00ff', strokeWidth: 1.5 * s, paintFirst: 'stroke' }); break;
      case 'echo': o.set('shadow', new fabric.Shadow({ color: 'rgba(0,0,0,0.25)', blur: 0, offsetX: 8 * s * i, offsetY: 8 * s * i })); break;
    }
    o.effect = k === 'none' ? null : { k, intensity, color: col, fill: k === 'hollow' ? base : null };
    o.dirty = true;
  }
  function openEffects() {
    openSidepop('Efeitos', pop => {
      const o = selObjs()[0]; const curK = o.effect ? o.effect.k : 'none';
      pop.innerHTML = '<h4>Estilo</h4><div class="opt-grid">' + EFFECTS.map(e => `<button class="opt ${curK === e.k ? 'on' : ''}" data-e="${e.k}"><span class="prev" id="pv-${e.k}">Ag</span>${e.n}</button>`).join('') +
        `</div><label class="field">Intensidade <span class="range-val" id="effV">${o.effect ? o.effect.intensity : 50}</span><input type="range" id="effI" min="0" max="100" value="${o.effect ? o.effect.intensity : 50}"></label>
        <h4>Forma</h4><div class="opt-grid"><button class="opt ${o.path ? '' : 'on'}" data-curve="0"><span class="prev">Ag</span>Nenhuma</button><button class="opt ${o.path ? 'on' : ''}" data-curve="1"><span class="prev" style="font-size:14px">⌒ Curvar</span>Curvar</button></div>
        <label class="field ${o.path ? '' : 'hidden'}" id="curveF">Curvatura <span class="range-val">${o.curve || 50}</span><input type="range" id="curveI" min="-100" max="100" value="${o.curve || 50}"></label>`;
      const pv = { shadow: 'text-shadow:2px 2px 2px rgba(0,0,0,.45)', lift: 'text-shadow:0 4px 8px rgba(0,0,0,.35)', outline: '-webkit-text-stroke:1px #000;color:#fff',
        hollow: '-webkit-text-stroke:1px #000;color:transparent', neon: 'color:#ff66c4;text-shadow:0 0 8px #ff66c4', background: 'background:#ffde59;padding:0 4px',
        glitch: 'text-shadow:-2px 0 #0ff;-webkit-text-stroke:.5px #f0f', echo: 'text-shadow:3px 3px 0 rgba(0,0,0,.25)' };
      Object.entries(pv).forEach(([k, css]) => { const p = pop.querySelector('#pv-' + k); if (p) p.innerHTML = `<span style="${css}">Ag</span>`; });
      const apply = k => { each(x => applyEffect(x, k, +pop.querySelector('#effI').value)); pop.querySelectorAll('[data-e]').forEach(z => z.classList.toggle('on', z.dataset.e === k)); };
      pop.querySelectorAll('[data-e]').forEach(b => b.onclick = () => apply(b.dataset.e));
      pop.querySelector('#effI').oninput = e => { pop.querySelector('#effV').textContent = e.target.value; const k = selObjs()[0].effect?.k; if (k) each(x => applyEffect(x, k, +e.target.value), true); };
      pop.querySelector('#effI').onchange = () => commit();
      pop.querySelectorAll('[data-curve]').forEach(b => b.onclick = () => {
        const on = b.dataset.curve === '1'; pop.querySelectorAll('[data-curve]').forEach(z => z.classList.toggle('on', z === b));
        pop.querySelector('#curveF').classList.toggle('hidden', !on);
        each(x => setCurve(x, on ? (x.curve || 50) : 0));
      });
      pop.querySelector('#curveI').oninput = e => { e.target.previousElementSibling.textContent = e.target.value; each(x => setCurve(x, +e.target.value), true); };
      pop.querySelector('#curveI').onchange = () => commit();
    });
  }
  // Texto curvo. O Fabric 5 só suporta «texto num caminho» em fabric.Text: num Textbox a caixa continua
  // retangular, as linhas quebram pela largura e o caminho não é reconstruído ao abrir o JSON (rebentava o
  // render depois de desfazer ou reabrir). Aqui o arco é sempre recalculado a partir de `curve` dentro de
  // initDimensions, com o comprimento exato do texto, e a caixa passa a acompanhar o arco.
  function setCurve(o, amount) {
    const center = o.getCenterPoint();
    if (amount && !o.curve) o.flatWidth = o.width;
    o.curve = amount || 0;
    if (!amount) { o.path = null; if (o.flatWidth) o.width = o.flatWidth; o.flatWidth = null; }
    o.initDimensions();
    o.setPositionByOrigin(center, 'center', 'center');
    o.setCoords(); o.dirty = true;
  }
  (function patchCurvedTextbox() {
    const TB = fabric.Textbox.prototype;
    const initDim = TB.initDimensions, wrap = TB._wrapText;
    TB._wrapText = function (lines, desiredWidth) { return wrap.call(this, lines, this.curve ? Infinity : desiredWidth); };
    TB.initDimensions = function () {
      if (this.__skipDimension) return;
      if (!this.curve) { if (this.path) this.path = null; return initDim.call(this); }
      this.path = null;
      initDim.call(this);
      const len = Math.max(1, this.calcTextWidth());
      const theta = Math.min(Math.abs(this.curve), 100) / 100 * 1.8 * Math.PI, r = len / theta;
      const s = Math.sin(theta / 2) * r, cy = Math.cos(theta / 2) * r, up = this.curve > 0;
      const d = `M ${-s} ${up ? -cy : cy} A ${r} ${r} 0 ${theta > Math.PI ? 1 : 0} ${up ? 1 : 0} ${s} ${up ? -cy : cy}`;
      this.path = new fabric.Path(d, { visible: false, fill: '', stroke: '' });
      this.pathAlign = 'center'; this.pathSide = 'left'; this.pathStartOffset = 0; // sem set(): evita recursão
      this.setPathInfo(); this._clearCache();
      this.calcTextWidth();                      // posiciona os carateres no arco
      this.width = this.path.width; this.height = this.path.height;
      this.padding = this.getHeightOfLine(0) / 2; // a seleção inclui a altura das letras
    };
    // ao abrir, o caminho é recriado a partir de `curve`; nunca confiar no `path` gravado
    const fromObject = fabric.Textbox.fromObject;
    fabric.Textbox.fromObject = (object, callback) => {
      const copy = Object.assign({}, object); delete copy.path;
      if (!copy.curve) copy.padding = 0;
      return fromObject(copy, callback);
    };
  })();
  if (!EXTRA.includes('curve')) EXTRA.push('curve', 'flatWidth');

  // editar imagem
  const FILTERS = [
    { k: 'none', n: 'Original', f: () => [] },
    { k: 'bw', n: 'P&B', f: () => [new fabric.Image.filters.Grayscale()] },
    { k: 'sepia', n: 'Sépia', f: () => [new fabric.Image.filters.Sepia()] },
    { k: 'vintage', n: 'Vintage', f: () => [new fabric.Image.filters.Sepia(), new fabric.Image.filters.Contrast({ contrast: -0.1 }), new fabric.Image.filters.Brightness({ brightness: 0.05 })] },
    { k: 'warm', n: 'Quente', f: () => [new fabric.Image.filters.ColorMatrix({ matrix: [1.12, 0, 0, 0, 0.02, 0, 1.02, 0, 0, 0, 0, 0, 0.88, 0, 0, 0, 0, 0, 1, 0] })] },
    { k: 'cool', n: 'Frio', f: () => [new fabric.Image.filters.ColorMatrix({ matrix: [0.9, 0, 0, 0, 0, 0, 1.0, 0, 0, 0, 0, 0, 1.15, 0, 0.03, 0, 0, 0, 1, 0] })] },
    { k: 'drama', n: 'Dramático', f: () => [new fabric.Image.filters.Contrast({ contrast: 0.35 }), new fabric.Image.filters.Saturation({ saturation: -0.3 })] },
    { k: 'vivid', n: 'Vívido', f: () => [new fabric.Image.filters.Saturation({ saturation: 0.45 }), new fabric.Image.filters.Contrast({ contrast: 0.1 })] },
    { k: 'fade', n: 'Desvanecer', f: () => [new fabric.Image.filters.Contrast({ contrast: -0.25 }), new fabric.Image.filters.Brightness({ brightness: 0.08 })] }
  ];
  const ADJ = [
    { k: 'Brightness', n: 'Brilho', p: 'brightness', min: -0.6, max: 0.6 },
    { k: 'Contrast', n: 'Contraste', p: 'contrast', min: -0.6, max: 0.6 },
    { k: 'Saturation', n: 'Saturação', p: 'saturation', min: -1, max: 1 },
    { k: 'Blur', n: 'Desfocar', p: 'blur', min: 0, max: 0.6 }
  ];
  function rebuildImageFilters(o) {
    const fl = (FILTERS.find(f => f.k === (o.filterPreset || 'none')) || FILTERS[0]).f();
    const adj = o.adjust || {};
    ADJ.forEach(a => { if (adj[a.k]) fl.push(new fabric.Image.filters[a.k]({ [a.p]: adj[a.k] })); });
    o.filters = fl; o.applyFilters(); canvas.requestRenderAll();
  }
  if (!EXTRA.includes('filterPreset')) EXTRA.push('filterPreset', 'adjust');
  function openImageEdit() {
    const o = canvas.getActiveObject(); if (!isImage(o)) return;
    openSidepop('Editar imagem', async pop => {
      pop.innerHTML = '<h4>Filtros</h4><div class="opt-grid" id="flt"></div><h4>Ajustes</h4>' +
        ADJ.map(a => { const v = (o.adjust || {})[a.k] || 0; return `<label class="field">${a.n} <span class="range-val">${Math.round(v / a.max * 100)}</span><input type="range" data-k="${a.k}" min="${a.min}" max="${a.max}" step="0.01" value="${v}"></label>`; }).join('') +
        '<button class="btn wide" id="adjReset">Repor ajustes</button>';
      const box = pop.querySelector('#flt');
      const small = document.createElement('canvas'); const src = o.getElement(); const k = 120 / Math.max(src.width, src.height);
      small.width = Math.max(1, src.width * k); small.height = Math.max(1, src.height * k); small.getContext('2d').drawImage(src, 0, 0, small.width, small.height);
      for (const f of FILTERS) {
        const b = el('button', 'opt' + ((o.filterPreset || 'none') === f.k ? ' on' : ''), `<span class="prev"><img alt=""></span>${f.n}`);
        b.onclick = () => { o.filterPreset = f.k; rebuildImageFilters(o); commit(); box.querySelectorAll('.opt').forEach(z => z.classList.toggle('on', z === b)); };
        box.appendChild(b);
        const tmp = new fabric.Image(small); tmp.filters = f.f(); tmp.applyFilters();
        b.querySelector('img').src = tmp.toDataURL({ format: 'jpeg', quality: 0.8 });
      }
      pop.querySelectorAll('input[data-k]').forEach(r => {
        r.oninput = () => { const a = ADJ.find(x => x.k === r.dataset.k); r.previousElementSibling.textContent = Math.round(+r.value / a.max * 100); o.adjust = { ...(o.adjust || {}), [r.dataset.k]: +r.value }; rebuildImageFilters(o); };
        r.onchange = () => commit();
      });
      pop.querySelector('#adjReset').onclick = () => { o.adjust = {}; rebuildImageFilters(o); commit(); pop.querySelectorAll('input[data-k]').forEach(r => { r.value = 0; r.previousElementSibling.textContent = 0; }); };
    });
  }

  // posição
  function openPosition() {
    openSidepop('Posição', pop => {
      const a = canvas.getActiveObject(); if (!a) return;
      const multi = a.type === 'activeSelection';
      const r = a.getBoundingRect(true, true);
      pop.innerHTML = `<h4>Ordenar</h4><div class="opt-grid" style="grid-template-columns:1fr 1fr">
          <button class="btn" data-p="forward"><i data-ic="arrow-up"></i>Avançar</button><button class="btn" data-p="backward"><i data-ic="arrow-down"></i>Recuar</button>
          <button class="btn" data-p="front"><i data-ic="chevron-up"></i>Para a frente</button><button class="btn" data-p="back"><i data-ic="chevron-down"></i>Para trás</button></div>
        <h4>${multi ? 'Alinhar elementos' : 'Alinhar à página'}</h4><div class="opt-grid" style="grid-template-columns:1fr 1fr">
          <button class="btn" data-p="top"><i data-ic="layout-align-top"></i>Topo</button><button class="btn" data-p="left"><i data-ic="layout-align-left"></i>Esquerda</button>
          <button class="btn" data-p="vcenter"><i data-ic="layout-align-middle"></i>Meio</button><button class="btn" data-p="hcenter"><i data-ic="layout-align-center"></i>Centro</button>
          <button class="btn" data-p="bottom"><i data-ic="layout-align-bottom"></i>Fundo</button><button class="btn" data-p="right"><i data-ic="layout-align-right"></i>Direita</button></div>
        ${multi ? '<h4>Espaçamento</h4><div class="opt-grid" style="grid-template-columns:1fr 1fr"><button class="btn" data-p="distH">Distribuir horizontal</button><button class="btn" data-p="distV">Distribuir vertical</button></div>' : ''}
        <h4>Avançado</h4><div class="opt-grid" style="grid-template-columns:1fr 1fr">
          <label class="field">Largura<input type="number" id="pW" value="${Math.round(r.width)}"></label><label class="field">Altura<input type="number" id="pH" value="${Math.round(r.height)}"></label>
          <label class="field">X<input type="number" id="pX" value="${Math.round(r.left)}"></label><label class="field">Y<input type="number" id="pY" value="${Math.round(r.top)}"></label>
          <label class="field">Rotação (°)<input type="number" id="pR" value="${Math.round(a.angle || 0)}"></label></div>`;
      pop.querySelectorAll('.field input').forEach(i => { i.style.cssText = 'padding:7px;border:1px solid var(--line2);border-radius:8px'; });
      paintIcons(pop);
      pop.querySelectorAll('[data-p]').forEach(b => b.onclick = () => position(b.dataset.p));
      const upd = () => {
        const o = canvas.getActiveObject(); const br = o.getBoundingRect(true, true);
        const w = +pop.querySelector('#pW').value, h = +pop.querySelector('#pH').value;
        if (w > 0 && Math.abs(w - br.width) > 0.5) o.scaleX *= w / br.width;
        if (h > 0 && Math.abs(h - br.height) > 0.5) o.scaleY *= h / br.height;
        o.rotate(+pop.querySelector('#pR').value || 0); o.setCoords();
        const nb = o.getBoundingRect(true, true);
        o.left += (+pop.querySelector('#pX').value) - nb.left; o.top += (+pop.querySelector('#pY').value) - nb.top;
        o.setCoords(); canvas.requestRenderAll(); commit();
      };
      pop.querySelectorAll('#pW,#pH,#pX,#pY,#pR').forEach(i => i.onchange = upd);
    });
  }
  function position(act) {
    const a = canvas.getActiveObject(); if (!a) return;
    const minIdx = () => canvas.getObjects().filter(o => o.isBg || o.isBgImg).length;
    const items = a.type === 'activeSelection' ? a.getObjects().slice() : null;
    const move = (o, dx, dy) => { o.left += dx; o.top += dy; o.setCoords(); };
    if (items && /^(left|right|top|bottom|hcenter|vcenter|distH|distV)$/.test(act)) {
      // desfaz a seleção para trabalhar em coordenadas absolutas (rotação, origem e escala incluídas)
      canvas.discardActiveObject();
      const L = items.filter(o => !o.locked).map(o => ({ o, r: o.getBoundingRect(true, true) }));
      const all = items.map(o => o.getBoundingRect(true, true));
      const box = { l: Math.min(...all.map(r => r.left)), t: Math.min(...all.map(r => r.top)) };
      box.r = Math.max(...all.map(r => r.left + r.width)); box.b = Math.max(...all.map(r => r.top + r.height));
      if (act === 'distH' || act === 'distV') {
        const h = act === 'distH', k = h ? 'left' : 'top', sz = h ? 'width' : 'height';
        if (L.length < 3) toast('Seleciona pelo menos 3 elementos desbloqueados');
        else {
          L.sort((x, y) => (x.r[k] + x.r[sz] / 2) - (y.r[k] + y.r[sz] / 2));
          const first = L[0].r, last = L[L.length - 1].r;
          const total = L.reduce((t, x) => t + x.r[sz], 0), span = last[k] + last[sz] - first[k];
          const gap = (span - total) / (L.length - 1); let pos = first[k];
          L.forEach(x => { const d = pos - x.r[k]; h ? move(x.o, d, 0) : move(x.o, 0, d); pos += x.r[sz] + gap; });
        }
      } else L.forEach(({ o, r }) => {
        if (act === 'left') move(o, box.l - r.left, 0);
        if (act === 'right') move(o, box.r - (r.left + r.width), 0);
        if (act === 'hcenter') move(o, (box.l + box.r) / 2 - (r.left + r.width / 2), 0);
        if (act === 'top') move(o, 0, box.t - r.top);
        if (act === 'bottom') move(o, 0, box.b - (r.top + r.height));
        if (act === 'vcenter') move(o, 0, (box.t + box.b) / 2 - (r.top + r.height / 2));
      });
      canvas.setActiveObject(new fabric.ActiveSelection(items, { canvas }));
      canvas.requestRenderAll(); commit(); return;
    }
    if (/^(front|forward|backward|back)$/.test(act)) {
      const objs = canvas.getObjects();
      const sel = (items || [a]).slice().sort((x, y) => objs.indexOf(x) - objs.indexOf(y));
      if (items) canvas.discardActiveObject();
      if (act === 'front') sel.forEach(o => canvas.bringToFront(o));
      else if (act === 'back') sel.forEach((o, n) => canvas.moveTo(o, minIdx() + n));
      else if (act === 'forward') sel.slice().reverse().forEach(o => { const i = canvas.getObjects().indexOf(o), nx = canvas.getObjects()[i + 1]; if (nx && !sel.includes(nx)) canvas.moveTo(o, i + 1); });
      else sel.forEach(o => { const i = canvas.getObjects().indexOf(o), pv = canvas.getObjects()[i - 1]; if (i - 1 >= minIdx() && !sel.includes(pv)) canvas.moveTo(o, i - 1); });
      if (items) canvas.setActiveObject(new fabric.ActiveSelection(items, { canvas }));
      canvas.requestRenderAll(); commit(); refreshLayers(); return;
    }
    const br = a.getBoundingRect(true, true);
    switch (act) {
      case 'left': move(a, -br.left, 0); break;
      case 'hcenter': move(a, W() / 2 - (br.left + br.width / 2), 0); break;
      case 'right': move(a, W() - (br.left + br.width), 0); break;
      case 'top': move(a, 0, -br.top); break;
      case 'vcenter': move(a, 0, H() / 2 - (br.top + br.height / 2)); break;
      case 'bottom': move(a, 0, H() - (br.top + br.height)); break;
    }
    canvas.requestRenderAll(); commit(); refreshLayers();
  }

  function removeSelected() {
    const objs = selObjs().filter(o => !o.locked);
    if (!objs.length) { if (selObjs().length) toast('Elemento bloqueado — desbloqueia-o primeiro'); return; }
    canvas.discardActiveObject();
    objs.forEach(o => canvas.remove(o));
    canvas.requestRenderAll(); hideFloatbar();
  }
  function cloneActive(cb) { const a = canvas.getActiveObject(); if (a) a.clone(c => cb(c), EXTRA.concat(['curve', 'filterPreset', 'adjust'])); }
  function pasteClone(src, offset = 20) {
    const page = doc.pages[cur];
    return new Promise(resolve => src.clone(c => {
      if (doc?.pages[cur] !== page) { resolve(null); return; }
      canvas.discardActiveObject();
      c.set({ left: c.left + offset, top: c.top + offset, evented: true });
      if (c.type === 'activeSelection') { c.canvas = canvas; c.forEachObject(o => { o.set({ id: uid() }); canvas.add(o); }); c.setCoords(); }
      else { c.set({ id: uid() }); canvas.add(c); }
      canvas.setActiveObject(c); canvas.requestRenderAll();
      resolve(c);
    }, EXTRA.concat(['curve', 'filterPreset', 'adjust'])));
  }
  function duplicate() {
    const selected = canvas.getActiveObject();
    return selected ? pasteClone(selected) : Promise.resolve(null);
  }
  const STYLE_PROPS = ['fill', 'stroke', 'strokeWidth', 'strokeDashArray', 'opacity', 'shadow', 'fontFamily', 'fontWeight', 'fontStyle', 'underline',
    'linethrough', 'charSpacing', 'lineHeight', 'textAlign', 'backgroundColor', 'paintFirst', 'effect'];
  function copyStyle() { const o = selObjs()[0]; if (!o) return; styleClip = {}; STYLE_PROPS.forEach(p => { if (o[p] !== undefined) styleClip[p] = o[p] && o[p].toObject ? o[p].toObject() : o[p]; }); if (isText(o)) styleClip.fontSize = o.fontSize * o.scaleY; toast('Estilo copiado'); }
  function pasteStyle() {
    if (!styleClip) return;
    each(o => {
      Object.entries(styleClip).forEach(([k, v]) => {
        if (!isText(o) && /^(font|charSpacing|lineHeight|textAlign|underline|linethrough)/.test(k)) return;
        if (k === 'fontSize') { o.set('fontSize', v / (o.scaleY || 1)); return; }
        if (k === 'shadow') { o.set('shadow', v ? new fabric.Shadow(v) : null); return; }
        if ((k === 'fill' || k === 'stroke') && v && typeof v === 'object') { o.set(k, new fabric.Gradient(v)); return; }
        o.set(k, v);
      });
      o.initDimensions && o.initDimensions();
    });
  }

  // ---------- barra flutuante ----------
  function hideFloatbar() { $('#floatbar').classList.add('hidden'); }
  function updateFloatbar() {
    const fb = $('#floatbar'); const a = canvas.getActiveObject();
    if (!a || cropCtx || a.isEditing || drawMode || $('#editor').classList.contains('hidden')) { fb.classList.add('hidden'); return; }
    const br = a.getBoundingRect();
    const cr = canvas.upperCanvasEl.getBoundingClientRect(), wr = $('#workspace').getBoundingClientRect();
    fb.classList.remove('hidden');
    const fw = fb.offsetWidth;
    let x = cr.left + br.left + br.width / 2 - fw / 2, y = cr.top + br.top - 56;
    if (y < wr.top + 6) y = cr.top + br.top + br.height + 52;
    x = Math.max(wr.left + 6, Math.min(wr.right - fw - 6, x));
    if (y > wr.bottom - 50 || y < wr.top) { fb.classList.add('hidden'); return; }
    fb.style.left = x + 'px'; fb.style.top = y + 'px';
  }
  canvas.on('text:editing:entered', hideFloatbar);
  canvas.on('text:editing:exited', updateFloatbar);

  // ---------- menu de contexto ----------
  function showCtxMenu(x, y) {
    const m = $('#ctxMenu'); const a = canvas.getActiveObject();
    const items = a ? [
      ['copy', 'Copiar', 'Ctrl+C', 'clipboard'], ['paste', 'Colar', 'Ctrl+V', 'clipboard'], ['dup', 'Duplicar', 'Ctrl+D', 'copy'], ['del', 'Eliminar', 'Del', 'trash', 'danger'], '-',
      ['copystyle', 'Copiar estilo', '', 'palette'], ['pastestyle', 'Colar estilo', '', 'palette'], '-',
      ['front', 'Trazer para a frente', 'Ctrl+Shift+]', 'chevron-up'], ['forward', 'Avançar', 'Ctrl+]', 'arrow-up'], ['backward', 'Recuar', 'Ctrl+[', 'arrow-down'], ['back', 'Enviar para trás', 'Ctrl+Shift+[', 'chevron-down'], '-',
      ['hcenter', 'Centrar na página', '', 'layout-align-center'], ['lock', a.locked ? 'Desbloquear' : 'Bloquear', '', a.locked ? 'lock-open' : 'lock'],
      ...(a.type === 'activeSelection' || (a.type === 'group' && !a.isIcon) ? [['group', a.type === 'group' ? 'Desagrupar' : 'Agrupar', 'Ctrl+G', 'layers-subtract']] : []),
      ...(isImage(a) ? [['crop', 'Recortar imagem', 'Duplo clique', 'crop'], ['asbg', 'Definir imagem como fundo', '', 'background']] : [])
    ] : [['paste', 'Colar', 'Ctrl+V', 'clipboard'], ['selall', 'Selecionar tudo', 'Ctrl+A', 'arrows-maximize'], ['bgcolor', 'Cor de fundo', '', 'palette'], ['addpage', 'Adicionar página', '', 'plus']];
    m.innerHTML = items.map(it => it === '-' ? '<hr>' : `<button data-a="${it[0]}" class="${it[4] || ''}"><i data-ic="${it[3]}"></i>${it[1]}<kbd>${it[2]}</kbd></button>`).join('');
    paintIcons(m);
    m.classList.remove('hidden');
    m.style.left = Math.min(x, window.innerWidth - m.offsetWidth - 8) + 'px';
    m.style.top = Math.min(y, window.innerHeight - m.offsetHeight - 8) + 'px';
    m.onclick = e => {
      const b = e.target.closest('button'); if (!b) return; m.classList.add('hidden');
      ({ copy: () => cloneActive(c => { clipboard = c; }), paste: () => clipboard && pasteClone(clipboard), dup: duplicate, del: removeSelected,
        copystyle: copyStyle, pastestyle: pasteStyle, lock: toggleLock, group: toggleGroup, crop: () => startCrop(a), asbg: () => setImageAsBg(a),
        selall: selectAll, bgcolor: () => $('#ctxBgColor').click(), addpage: () => pageAction('add', cur) }[b.dataset.a] || (() => position(b.dataset.a)))();
    };
  }
  canvas.on('mouse:down', opt => {
    $('#ctxMenu').classList.add('hidden');
    if (opt.e.button === 2) {
      if (opt.target && !opt.target.isBg && !canvas.getActiveObjects().includes(opt.target)) { canvas.setActiveObject(opt.target); canvas.requestRenderAll(); }
      showCtxMenu(opt.e.clientX, opt.e.clientY);
    }
  });
  function selectAll() {
    canvas.discardActiveObject();
    const objs = userObjects().filter(o => o.visible !== false && !o.locked);
    if (objs.length) { canvas.setActiveObject(new fabric.ActiveSelection(objs, { canvas })); canvas.requestRenderAll(); }
  }

  // ---------- popovers / painéis laterais ----------
  function openPopover(anchor, build, dir) {
    const pop = $('#popover');
    if (!pop.classList.contains('hidden') && pop._anchor === anchor) { closePopover(); return; }
    pop._anchor = anchor; pop.innerHTML = ''; build(pop); pop.classList.remove('hidden');
    const r = anchor.getBoundingClientRect();
    const top = dir === 'up' ? r.top - pop.offsetHeight - 8 : r.bottom + 8;
    pop.style.top = Math.max(8, top) + 'px';
    pop.style.left = Math.max(8, Math.min(window.innerWidth - pop.offsetWidth - 8, r.left)) + 'px';
  }
  function closePopover() { const p = $('#popover'); p.classList.add('hidden'); p._anchor = null; }
  document.addEventListener('mousedown', e => {
    if (!e.target.closest('#popover') && !e.target.closest('.ctxbar') && !e.target.closest('.bottombar')) closePopover();
    if (!e.target.closest('.menu') && !e.target.closest('.dropdown')) $$('.menu').forEach(m => { if (m.id !== 'ctxMenu' || !e.target.closest('.canvas-container')) m.classList.add('hidden'); });
  });
  let sidepopEl = null;
  function openSidepop(title, build) {
    closeSidepops();
    const sp = el('div', 'sidepop', `<div class="sidepop-head"><b>${title}</b><button class="sq"><i data-ic="x"></i></button></div><div class="sp-body"></div>`);
    sp.querySelector('.sq').onclick = () => closeSidepops();
    document.body.appendChild(sp); paintIcons(sp);
    sidepopEl = sp; build(sp.querySelector('.sp-body')); paintIcons(sp);
    positionSidepop(sp);
  }
  function positionSidepop(sp) { const p = $('#panel'), r = (p.classList.contains('collapsed') ? $('.rail') : p).getBoundingClientRect(); sp.style.left = (r.right + 8) + 'px'; }
  function closeSidepops(keepColor) {
    if (sidepopEl) { sidepopEl.remove(); sidepopEl = null; }
    if (!keepColor) { $('#colorPanel').classList.add('hidden'); $('#fontPanel').classList.add('hidden'); }
    else { $('#colorPanel').classList.add('hidden'); $('#fontPanel').classList.add('hidden'); }
  }

  // painel de cor
  let colorCb = null;
  function docColors() {
    const set = new Set();
    canvas.getObjects().forEach(o => {
      [o.fill, o.stroke].forEach(c => { const h = hex(c); if (h) set.add(h); });
      if (o.fill && o.fill.colorStops) o.fill.colorStops.forEach(s => { const h = hex(s.color); if (h) set.add(h); });
      if (o.isIcon) { const h = hex(iconColor(o)); if (h) set.add(h); }
    });
    return [...set].slice(0, 21);
  }
  function openColorPanel(title, current, cb, allowGrad) {
    closeSidepops(); colorCb = cb;
    const p = $('#colorPanel'); $('#colorPanelTitle').textContent = title;
    const mk = (box, list) => { box.innerHTML = ''; list.forEach(c => { const d = el('div', 'swatch'); d.style.background = cssFill(c); d.title = typeof c === 'string' ? c : 'Gradiente'; d.onclick = () => colorCb && colorCb(c); box.appendChild(d); }); };
    mk($('#docColors'), docColors()); mk($('#defColors'), D.colors);
    mk($('#defGradients'), allowGrad ? D.gradients : []);
    $('#defGradients').previousElementSibling.classList.toggle('hidden', !allowGrad);
    const h = hex(typeof current === 'string' ? current : null); $('#colorCustom').value = h || '#7b3ff2'; $('#colorHex').value = h || '';
    p.classList.remove('hidden'); positionSidepop(p);
  }
  $('#colorPanelClose').onclick = () => $('#colorPanel').classList.add('hidden');
  $('#colorCustom').oninput = e => { colorCb && colorCb(e.target.value); $('#colorHex').value = e.target.value; };
  $('#colorHex').onchange = e => { let v = e.target.value.trim(); if (/^[0-9a-f]{3,8}$/i.test(v)) v = '#' + v; if (hex(v)) colorCb && colorCb(hex(v)); };
  $('#colorNone').onclick = () => colorCb && colorCb(null);
  $('#eyeDropper').onclick = async () => {
    if (!window.EyeDropper) { toast('Conta-gotas não suportado neste sistema'); return; }
    try { const r = await new window.EyeDropper().open(); colorCb && colorCb(r.sRGBHex); $('#colorCustom').value = r.sRGBHex; } catch { /* cancelado */ }
  };

  // painel de fontes
  function openFontPanel() {
    closeSidepops();
    const p = $('#fontPanel'); p.classList.remove('hidden'); positionSidepop(p);
    renderFontList(''); $('#fontSearch').value = ''; setTimeout(() => $('#fontSearch').focus(), 0);
  }
  function renderFontList(q) {
    q = norm(q); const curF = selObjs()[0]?.fontFamily;
    const ul = $('#fontList'); ul.innerHTML = '';
    const add = (f, sub) => { if (q && !norm(f).includes(q)) return; const li = el('li', f === curF ? 'on' : ''); li.innerHTML = `<span style="font-family:'${f}'">${f}</span><small>${sub}</small>`; li.onclick = () => { applyFont(selObjs().filter(isText), f); $('#fontName').textContent = f; ul.querySelectorAll('li').forEach(x => x.classList.toggle('on', x === li)); }; ul.appendChild(li); };
    ul.appendChild(el('li', 'sep', 'Fontes incluídas'));
    D.bundled.forEach(f => add(f.family, f.weights.length > 1 ? `${f.weights.length} pesos` : ''));
    ul.appendChild(el('li', 'sep', 'Fontes do Windows'));
    D.systemFonts.forEach(f => add(f, ''));
  }
  $('#fontSearch').oninput = e => renderFontList(e.target.value);
  $('#fontPanelClose').onclick = () => $('#fontPanel').classList.add('hidden');

  // ---------- guardar / abrir ----------
  function designPayload() {
    flushCommitNow(); savePage();
    const resources = {};
    const includeAsset = src => {
      if (!isAsset(src)) return;
      const id = src.slice(assetPrefix.length);
      if (assets.has(id)) resources[id] = assets.get(id);
    };
    const pages = doc.pages.map(p => {
      const canvas = p.json ? JSON.parse(p.json) : null;
      visitCanvasJSON(canvas, object => includeAsset(object.src));
      const z = p === doc.pages[cur] ? curSize() : sizeOf(p);
      return { title: p.title || '', canvas, size: z, margins: U.hasMargins(p.margins) ? p.margins : null };
    });
    doc.uploads.forEach(includeAsset);
    return {
      app: 'CANJA', version: 4, projectId: doc.projectId, name: doc.name, width: W(), height: H(), dpi: doc.dpi, unit: doc.unit || 'px', mm: doc.mm || null,
      pages, uploads: doc.uploads, assets: resources
    };
  }
  function serialize() { return JSON.stringify(designPayload()); }
  function hasUnsavedChanges(design = doc) {
    return Boolean(design && design.revision !== design.savedRevision);
  }
  function designChanged() {
    doc.revision++;
    $('#saveState').textContent = 'Alterações por guardar';
    scheduleAutosave();
  }
  async function confirmReplacement() {
    if (confirmingReplacement) return false;
    flushCommitNow();
    if (!hasUnsavedChanges() && !cropCtx) return true;
    const previous = doc;
    const dialog = $('#unsavedDialog');
    $('#unsavedMessage').textContent = `Queres guardar as alterações a «${previous.name}» antes de continuar?`;
    confirmingReplacement = true;
    try {
      dialog.returnValue = 'cancel';
      const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
      dialog.showModal();
      await closed;
      if (doc !== previous) return false;
      if (dialog.returnValue === 'continue') return true;
      if (dialog.returnValue !== 'save') return false;
      if (!(await saveDesign(false))) return false;
      flushCommitNow();
      return doc === previous && !hasUnsavedChanges();
    } catch (error) {
      console.error(error);
      toast('Não foi possível guardar o design');
      return false;
    } finally { confirmingReplacement = false; }
  }
  async function saveDesign(saveAs) {
    const saving = doc;
    await loadQueue;
    if (doc !== saving) return;
    if (cropCtx) finishCrop(true);
    const data = serialize();
    const revision = saving.revision;
    const copyOf = saveAs ? saving.filePath : null;
    const filePath = !saveAs && /\.canja$/i.test(saving.filePath || '') ? saving.filePath : null;
    let result;
    try {
      result = native
        ? await native.save({ defaultName: safeName(saving.name) + '.canja', filters: [{ name: 'Design CANJA', extensions: ['canja'] }],
          data, filePath, copyOf, copyId: copyOf ? projectHistory.newProjectId() : null })
        : await saveOut({ name: safeName(saving.name) + '.canja', data, mime: 'application/json' });
    } catch (error) {
      console.error(error);
      toast('Não foi possível guardar o design. Escolhe um ficheiro .canja.');
      return;
    }
    const r = result?.path || result;
    if (r) {
      if (result.projectId) {
        if (doc === saving) preservePreviousDesign(result.projectId);
        saving.projectId = result.projectId;
      }
      if (native) saving.filePath = r;
      if (doc !== saving) return r;
      saving.savedRevision = revision;
      await saveAutosave();
      if (doc !== saving) return r;
      $('#saveState').textContent = hasUnsavedChanges() ? 'Alterações por guardar' : 'Guardado';
      toast('Design guardado');
    }
    return r;
  }
  async function openFromText(text, filePath, historyId) {
    let d;
    try {
      d = JSON.parse(text, (key, value) => ['__proto__', 'constructor', 'prototype'].includes(key) ? undefined : value);
    } catch { toast('Ficheiro inválido'); return; }
    const validSize = value => Number.isInteger(value) && value >= U.LIMITS.pxMin && value <= U.LIMITS.pxMax;
    if (!d || !validSize(d.width) || !validSize(d.height) || !Array.isArray(d.pages)) {
      toast('Este ficheiro não é um design válido do CANJA');
      return;
    }
    const projectId = historyId || projectHistory.projectId(d, filePath);
    const previous = doc;
    if (!(await confirmReplacement()) || doc !== previous) return;
    preservePreviousDesign(projectId);
    const importedAssets = new Map();
    const importSource = src => {
      if (isImageData(src)) return storeAsset(src);
      if (!isAsset(src)) return null;
      const id = src.slice(assetPrefix.length);
      if (!importedAssets.has(id)) {
        const data = Object.hasOwn(d.assets || {}, id) ? d.assets[id] : null;
        importedAssets.set(id, isImageData(data) ? storeAsset(data) : null);
      }
      return importedAssets.get(id);
    };
    const dpi = Number.isFinite(d.dpi) && d.dpi >= 10 && d.dpi <= 1200 ? d.dpi : presetDpi(d.width, d.height);
    const mm = d.unit === 'mm' && d.mm && U.validSize('mm', d.mm.w, d.mm.h) ? { w: d.mm.w, h: d.mm.h } : null;
    doc = { projectId, name: typeof d.name === 'string' && d.name || 'Design', width: d.width, height: d.height, dpi, unit: mm ? 'mm' : 'px', mm, uploads: (Array.isArray(d.uploads) ? d.uploads : []).map(importSource).filter(Boolean), filePath,
      pages: d.pages.map(p => {
        const raw = p && p.canvas !== undefined ? p.canvas : p; // compatível com a versão 1
        const title = typeof p?.title === 'string' ? p.title : '';
        const ps = p && p.size, okPx = v => Number.isInteger(v) && v >= U.LIMITS.pxMin && v <= U.LIMITS.pxMax;
        const size = ps && okPx(ps.width) && okPx(ps.height) && Number.isFinite(ps.dpi) && ps.dpi >= 10 && ps.dpi <= 1200
          ? { width: ps.width, height: ps.height, dpi: ps.dpi, unit: ps.unit === 'mm' && ps.mm && U.validSize('mm', ps.mm.w, ps.mm.h) ? 'mm' : 'px',
            mm: ps.unit === 'mm' && ps.mm && U.validSize('mm', ps.mm.w, ps.mm.h) ? { w: ps.mm.w, h: ps.mm.h } : null }
          : { width: d.width, height: d.height, dpi, unit: mm ? 'mm' : 'px', mm: mm ? { ...mm } : null };
        const zm = mmOf(size), margins = p && p.margins ? U.cleanMargins(p.margins, zm.w, zm.h) : null;
        if (!raw || typeof raw !== 'object') return { ...blankPage(), title, size, margins };
        const c = {};
        for (const key of ['version', 'objects', 'background', 'backgroundImage', 'overlay', 'overlayImage', 'clipPath']) {
          if (Object.hasOwn(raw, key)) c[key] = raw[key];
        }
        if (!Array.isArray(c.objects)) c.objects = [];
        visitCanvasJSON(c, object => {
          if (typeof object.type === 'string' && object.type.toLowerCase() === 'image') {
            object.src = importSource(object.src) || assetPrefix;
          }
          if (object.type === 'pattern' && typeof object.source === 'string' && !isImageData(object.source)) {
            object.source = null;
          }
        });
        return { ...blankPage(), json: JSON.stringify(c), title, size, margins };
      }) };
    if (!doc.pages.length) doc.pages.push({ ...blankPage(), size: curSize() });
    doc.pages[0].thumb = projectHistory.projectSummary(d, filePath).thumb || null;
    cur = 0;
    applyPageSize(0);
    return openEditor(true, Boolean(historyId && d.unsavedChanges === true));
  }
  async function openPDF(data, name) {
    const previous = doc;
    toast('A abrir PDF…', 20000);
    const { width, height, pages } = await window.readPDFPages(data,
      (i, total) => toast(`A importar página ${i} de ${total}…`, 20000), storeAsset);
    if (doc !== previous || !(await confirmReplacement()) || doc !== previous) return;
    preservePreviousDesign();
    doc = { projectId: projectHistory.newProjectId(), name, width, height, dpi: 96, uploads: [], filePath: null,
      pages: pages.map(page => ({
        ...blankPage(),
        json: JSON.stringify({ objects: [{
          type: 'image', src: page.src, width: page.width, height: page.height,
          left: (width - page.width) / 2, top: (height - page.height) / 2,
          isBgImg: true, selectable: false, evented: false, name: 'Página do PDF'
        }] })
      })) };
    cur = 0;
    await openEditor(true, true);
    toast('PDF importado');
  }

  async function openSVG(text, name) {
    const previous = doc;
    const { objects, options } = await svgObjects(text);
    if (!objects?.length) throw new Error('SVG sem elementos');
    const group = new fabric.Group(objects, options);
    const bounds = group.getBoundingRect();
    const scale = Math.min(1, 8000 / bounds.width, 8000 / bounds.height);
    const width = Math.max(50, Math.ceil(bounds.width * scale)), height = Math.max(50, Math.ceil(bounds.height * scale));
    group.set({ scaleX: scale, scaleY: scale, name: 'Gráfico SVG' });
    group.setPositionByOrigin(new fabric.Point((width - bounds.width * scale) / 2, (height - bounds.height * scale) / 2), 'left', 'top');
    if (doc !== previous || !(await confirmReplacement()) || doc !== previous) return;
    preservePreviousDesign();
    doc = { projectId: projectHistory.newProjectId(), name, width, height, dpi: 96, uploads: [], filePath: null, pages: [{
      ...blankPage(), json: JSON.stringify({ objects: [group.toObject(EXTRA)] })
    }] };
    cur = 0;
    return openEditor(true, true);
  }

  async function openFile(data, filename, filePath = null) {
    const name = filename.split(/[\\/]/).pop().replace(/\.[^.]*$/, '') || 'Design';
    try {
      if (/\.pdf$/i.test(filename)) await openPDF(data, name);
      else if (/\.svg$/i.test(filename)) await openSVG(data, name);
      else await openFromText(data, filePath);
    } catch (error) {
      console.error(error);
      toast('Não foi possível importar o ficheiro: ' + error.message, 5000);
    }
  }

  async function openBrowserFile(file) {
    await openFile(/\.pdf$/i.test(file.name) ? await file.arrayBuffer() : await file.text(), file.name);
  }

  async function openDesign() {
    if (native) {
      try {
        const result = await native.open();
        if (result) await openFile(result.data, result.path, result.path);
      } catch (error) {
        console.error(error);
        toast('Não foi possível abrir o ficheiro');
      }
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.canja,.jrstudio,.json,.pdf,.svg';
    input.onchange = () => { if (input.files[0]) openBrowserFile(input.files[0]); };
    input.click();
  }
  function scheduleThumb() {
    clearTimeout(thumbTimer);
    thumbTimer = setTimeout(() => {
      if (!doc || loading) return;
      try { doc.pages[cur].thumb = canvas.toDataURL({ format: 'jpeg', quality: 0.7, multiplier: 200 / (Math.max(W(), H()) * zoom) }); } catch { /* */ }
    }, 400);
  }
  let lastSnapshotAt = 0;
  function autosaveSnapshot() {
    let thumb = doc.pages[0].thumb;
    if (!loading && cur === 0) {
      try { thumb = canvas.toDataURL({ format: 'jpeg', quality: 0.7, multiplier: 200 / (Math.max(W(), H()) * zoom) }); }
      catch { /* manter a última miniatura disponível */ }
    }
    lastSnapshotAt = Math.max(Date.now(), lastSnapshotAt + 1);
    return { ...designPayload(), filePath: doc.filePath, thumb, savedAt: lastSnapshotAt, unsavedChanges: hasUnsavedChanges() };
  }
  function historySave(raw, design) {
    return native ? native.historySave(raw) : webHistory.save(raw, design);
  }
  function historyFailure(error) {
    console.warn('Histórico do projeto', error);
    toast('Não foi possível guardar este design no Histórico');
  }
  function preservePreviousDesign(nextId) {
    if (!doc) return;
    const sameProject = doc.projectId === nextId;
    if (cropCtx) finishCrop(!sameProject);
    flushCommitNow();
    clearTimeout(autosaveTimer);
    autosaveTimer = null;
    if (sameProject) return;
    try {
      const design = autosaveSnapshot();
      historySave(JSON.stringify(design), design).catch(historyFailure);
    } catch (error) { historyFailure(error); }
  }
  async function saveAutosave() {
    clearTimeout(autosaveTimer);
    autosaveTimer = null;
    if (!doc || cropCtx) return;
    try {
      const design = autosaveSnapshot(), raw = JSON.stringify(design);
      if (native) await native.autosaveWrite(raw);
      else {
        try { localStorage.setItem('jrstudio-autosave', raw); } catch { /* histórico em IndexedDB */ }
        await historySave(raw, design);
      }
    } catch (error) { historyFailure(error); }
  }
  function scheduleAutosave() {
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(saveAutosave, 1500);
  }
  async function deleteRecentDesign(entry, raw) {
    if (doc?.projectId === entry.id) {
      clearTimeout(autosaveTimer);
      autosaveTimer = null;
    }
    try {
      if (native) return await native.trashDesign(entry.id, entry.savedAt, Boolean(raw));
      const currentRaw = localStorage.getItem('jrstudio-autosave');
      if (raw && currentRaw !== raw) return false;
      if (!raw && currentRaw && projectHistory.projectId(JSON.parse(currentRaw)) === entry.id) return false;
      if (!(await webHistory.remove(entry.id, entry.savedAt))) return false;
      if (raw && localStorage.getItem('jrstudio-autosave') === raw) localStorage.removeItem('jrstudio-autosave');
      return true;
    } catch (error) {
      console.warn('Não foi possível apagar o projeto', error);
      return false;
    }
  }
  async function readAutosave() {
    try {
      if (native) return await native.autosaveRead();
      const raw = localStorage.getItem('jrstudio-autosave');
      if (raw) {
        try { await webHistory.save(raw); }
        catch (error) { console.warn('Histórico do projeto', error); }
      }
      return raw;
    } catch { return null; }
  }
  window.addEventListener('pagehide', () => { if (autosaveTimer) void saveAutosave(); });

  // ---------- exportar ----------
  $('#exportScale').oninput = e => { $('#exportScaleVal').textContent = e.target.value + '×'; };
  function updateExportMenu() {
    const kind = $('#exportType').value;
    $$('#exportMenu [data-for]').forEach(x => x.classList.toggle('hidden', !x.dataset.for.split(' ').includes(kind)));
    if (doc.pages.length < 2) $('#exportPages').closest('label').classList.add('hidden');
    $('#btnDoExport').textContent = 'Exportar ' + kind.toUpperCase();
    const fitSel = $('#exportFit'), keep = fitSel.value;
    fitSel.innerHTML = '';
    const opt0 = el('option', '', ''); opt0.value = ''; opt0.textContent = mixedSizes() ? 'Tamanho de cada página' : 'Tamanho da folha · ' + docSizeLabel(); fitSel.appendChild(opt0);
    U.NORM_GROUPS.forEach(g => {
      const og = document.createElement('optgroup'); og.label = g;
      U.NORMS.filter(n => n.group === g).forEach(n => { const o = el('option', '', ''); o.value = n.name; o.textContent = `${n.name} · ${U.fmtMm(n.w)} × ${U.fmtMm(n.h)} mm`; og.appendChild(o); });
      fitSel.appendChild(og);
    });
    fitSel.value = keep && U.NORMS.some(n => n.name === keep) ? keep : '';
    const m = docMm(), n = doc.pages.length;
    const info = {
      dxf: `Em mm · folha ${outLabel()}${outFit() ? ' (design ajustado à norma)' : ', escala 1:1'}. As imagens não passam para DXF.`,
      jpg: `${W()} × ${H()} px por página (a 1×).`,
      pdf: `${n > 1 ? n + ' páginas · ' : ''}Página: ${outLabel()}. ${$('#exportPdfMode').value === 'vector' ? 'Vetorial: texto e formas nítidos a qualquer escala.' : 'Imagem de alta resolução.'} Imprime a 100 % (sem «ajustar à página»).`,
      png: `${W()} × ${H()} px por página (a 1×).`,
      svg: `${U.fmtMm(m.w)} × ${U.fmtMm(m.h)} mm, vetorial.`
    }[kind];
    $('#exportInfo').textContent = info;
  }
  $('#exportType').onchange = updateExportMenu;
  $('#exportFit').onchange = updateExportMenu;
  $('#exportPdfMode').onchange = updateExportMenu;
  // Saída numa norma diferente da folha: encaixa o design ao centro, mantendo as proporções.
  function outFit(m = docMm()) {
    const n = U.NORMS.find(x => x.name === $('#exportFit').value);
    if (!n) return null;
    const land = m.w > m.h;
    const tw = land ? n.h : n.w, th = land ? n.w : n.h;
    const s = Math.min(tw / m.w, th / m.h);
    return { name: n.name + (land ? ' horizontal' : ''), w: tw, h: th, s, ox: (tw - m.w * s) / 2, oy: (th - m.h * s) / 2 };
  }
  const outLabel = () => { const f = outFit(); return f ? `${f.name} · ${U.fmtMm(f.w)} × ${U.fmtMm(f.h)} mm` : mixedSizes() ? 'tamanho de cada página' : docSizeLabel(); };
  $('#btnExport').onclick = e => {
    e.stopPropagation(); const m = $('#exportMenu'); const open = m.classList.contains('hidden'); $$('.menu').forEach(x => x.classList.add('hidden'));
    if (!open) return; m.classList.remove('hidden');
    const r = $('#btnExport').getBoundingClientRect(); m.style.top = (r.bottom + 8) + 'px'; m.style.left = (r.right - m.offsetWidth) + 'px';
    updateExportMenu();
  };
  $('#btnDoExport').onclick = () => { $('#exportMenu').classList.add('hidden'); exportAs($('#exportType').value, $('#exportPages').value, +$('#exportScale').value, $('#exportTransparent').checked); };
  async function exportAs(kind, pages = 'all', scale = 1, transparent = false) {
    if (cropCtx) finishCrop(true);
    flushCommitNow(); savePage();
    const base = safeName(doc.name);
    canvas.discardActiveObject(); canvas.requestRenderAll();
    doc.pages[cur].size = curSize();
    const list = doc.pages.map((p, index) => ({ json: p.json, index, size: sizeOf(p) }))
      .filter(({ index }) => kind === 'pdf' || pages === 'all' || index === cur);
    const total = doc.pages.length;
    const requested = kind === 'pdf' ? Math.max(scale, 1.5) : scale;
    const multOf = z => Math.min(requested, pixelScaleLimit(z.width, z.height, 120e6));
    const multiplier = Math.min(...list.map(x => multOf(x.size)));
    const reduction = kind !== 'svg' && multiplier < requested
      ? ` · escala reduzida para ${new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 2 }).format(multiplier)}×` : '';
    try {
      if (kind === 'pdf') {
        toast('A gerar PDF…' + reduction, 20000);
        const { jsPDF } = window.jspdf;
        let pdf = null, rasterized = 0, fellBack = 0;
        const vector = $('#exportPdfMode').value === 'vector' && typeof pdfVectorReady === 'function' && pdfVectorReady();
        for (const { json, size: z } of list) {
          const mm = mmOf(z), fitTo = outFit(mm);
          const size = fitTo ? [fitTo.w, fitTo.h] : [mm.w, mm.h];
          const orient = size[0] >= size[1] ? 'landscape' : 'portrait';
          const place = fitTo ? [fitTo.ox, fitTo.oy, mm.w * fitTo.s, mm.h * fitTo.s] : [0, 0, ...size];
          if (!pdf) pdf = new jsPDF({ orientation: orient, unit: 'mm', format: size, compress: true });
          else pdf.addPage(size, orient);
          if (vector) {
            const r = await vectorPdfPage(pdf, json, z, place);
            rasterized += r.rasterized; if (r.fallback) fellBack++;
          } else {
            const image = await renderPageBlob(json, z.width, z.height, multOf(z), 'image/jpeg', 0.93, false);
            pdf.addImage(new Uint8Array(await image.arrayBuffer()), 'JPEG', ...place, undefined, 'FAST');
          }
        }
        const data = pdf.output('arraybuffer');
        const r = await saveOut({ name: base + '.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }], data, encoding: 'binary', mime: 'application/pdf' });
        const how = vector ? ' · vetorial' + (rasterized ? ` (${rasterized} efeito(s) como imagem)` : '') + (fellBack ? ` · ${fellBack} página(s) como imagem` : '') : '';
        if (r) toast(`PDF exportado · ${outLabel()}` + how + (vector ? '' : reduction), 6000);
        return Boolean(r);
      } else if (kind === 'dxf') {
        return await exportDxf(list, base, total);
      } else {
        const multiple = list.length > 1;
        const folder = native && multiple ? await native.chooseFolder() : null;
        if (native && multiple && !folder) return;
        toast('A preparar…' + reduction, 20000);
        const svg = kind === 'svg';
        const mime = svg ? 'image/svg+xml' : kind === 'jpg' ? 'image/jpeg' : 'image/png';
        const encoding = svg ? undefined : 'binary';
        for (const { json, index, size: z } of list) {
          const name = `${base}${total > 1 ? '-' + (index + 1) : ''}.${kind}`;
          const { width, height } = z, mm = mmOf(z);
          const data = svg
            ? await renderPage(json, sc => sc.toSVG({ width: U.round(mm.w, 3) + 'mm', height: U.round(mm.h, 3) + 'mm', viewBox: { x: 0, y: 0, width, height } }))
            : await renderPageBlob(json, width, height, multOf(z), mime, 0.92, transparent && kind === 'png');
          if (folder) {
            await native.writeInFolder({ folder, name, data: svg ? data : await data.arrayBuffer(), encoding });
          } else if (multiple) {
            download(name, svg ? new Blob([data], { type: mime }) : data);
          } else {
            const r = await saveOut({ name, filters: [{ name: kind.toUpperCase(), extensions: [kind] }], data, encoding, mime });
            if (r) toast('Transferido: ' + name + reduction, 5000);
            return Boolean(r);
          }
        }
        if (multiple) toast(`${list.length} páginas transferidas` + reduction, 5000);
        return true;
      }
    } catch (e) { console.error(e); toast('Erro ao exportar: ' + e.message, 5000); }
  }

  // ---------- PDF vetorial ----------
  // Cada página passa a SVG (Fabric) e depois a PDF (svg2pdf.js). O texto é convertido em contornos com as
  // fontes incluídas (opentype.js), por isso o PDF não depende das fontes do computador onde é aberto.
  // Sombras, texto curvo e fontes do sistema não têm equivalente seguro em SVG/PDF: esses objetos entram como
  // imagem de alta resolução, no sítio certo.
  const pdfVectorReady = () => !!(window.jspdf && window.jspdf.jsPDF.API.svg && window.opentype);
  const pdfFontCache = new Map();
  function pdfFontURL(family, weight = 400, style = 'normal') {
    const f = (window.PDF_FONTS || {})[family]; if (!f) return null;
    const st = /italic|oblique/i.test(style) ? 'italic' : 'normal', w = +weight || (String(weight) === 'bold' ? 700 : 400);
    const keys = Object.keys(f).filter(k => k.endsWith(st));
    const pool = keys.length ? keys : Object.keys(f);
    const best = pool.sort((a, b) => Math.abs(parseInt(a) - w) - Math.abs(parseInt(b) - w))[0];
    return best ? f[best] : null;
  }
  function loadPdfFont(family, weight, style) {
    const url = pdfFontURL(family, weight, style);
    if (!url) return Promise.resolve(null);
    if (!pdfFontCache.has(url) && native && native.readPdfFont) pdfFontCache.set(url, native.readPdfFont(url)
      .then(bytes => opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))).catch(() => null));
    if (!pdfFontCache.has(url)) pdfFontCache.set(url, new Promise(resolve => {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', url); xhr.responseType = 'arraybuffer';
      xhr.onload = () => { try { resolve(xhr.response ? opentype.parse(xhr.response) : null); } catch { resolve(null); } };
      xhr.onerror = () => resolve(null);
      xhr.send();
    }));
    return pdfFontCache.get(url);
  }
  const fontKey = o => `${o.fontFamily}|${o.fontWeight}|${o.fontStyle}`;
  function textRuns(o) { // estilos diferentes dentro do mesmo texto
    const runs = [{ fontFamily: o.fontFamily, fontWeight: o.fontWeight, fontStyle: o.fontStyle }];
    Object.values(o.styles || {}).forEach(line => Object.values(line || {}).forEach(st => runs.push({
      fontFamily: st.fontFamily || o.fontFamily, fontWeight: st.fontWeight || o.fontWeight, fontStyle: st.fontStyle || o.fontStyle })));
    return runs;
  }
  async function vectorPdfPage(pdf, json, z, place) {
    let rasterized = 0;
    try {
      const svgText = await renderPage(json, async sc => {
        sc.getObjects().filter(o => o.isTemp).forEach(o => sc.remove(o));
        sc.backgroundColor = '#ffffff';
        // fontes de cada texto
        const fonts = new Map();
        const texts = [];
        const collect = o => { if (isText(o)) texts.push(o); if (o.type === 'group') o.getObjects().forEach(collect); };
        sc.getObjects().forEach(collect);
        for (const t of texts) for (const r of textRuns(t)) {
          const k = fontKey(r); if (!fonts.has(k)) fonts.set(k, await loadPdfFont(r.fontFamily, r.fontWeight, r.fontStyle));
        }
        // Só converte em contornos se a fonte tiver todos os caracteres (ex.: ✓ não existe nas fontes latinas).
        const hasGlyphs = (font, text) => [...String(text || '')].every(ch => /\s/.test(ch) || font.charToGlyphIndex(ch) > 0);
        const textOK = t => !t.path && textRuns(t).every(r => { const f = fonts.get(fontKey(r)); return f && hasGlyphs(f, t.text); });
        const needsRaster = o => !!o.shadow || (o.globalCompositeOperation && o.globalCompositeOperation !== 'source-over') ||
          (isText(o) && !textOK(o)) || (o.type === 'group' && o.getObjects().some(needsRaster));
        const mult = Math.max(1, Math.min(300 / z.dpi, pixelScaleLimit(z.width, z.height, 60e6)));
        const objs = sc.getObjects();
        for (let i = 0; i < objs.length; i++) {
          const o = objs[i];
          if (o.isBg || !needsRaster(o)) continue;
          const sh = o.shadow ? Math.abs(o.shadow.blur || 0) + Math.max(Math.abs(o.shadow.offsetX || 0), Math.abs(o.shadow.offsetY || 0)) : 0;
          const br = o.getBoundingRect(true, true), pad = sh * 2 + 2;
          const left = Math.max(0, br.left - pad), top = Math.max(0, br.top - pad);
          const width = Math.min(z.width - left, br.width + pad * 2), height = Math.min(z.height - top, br.height + pad * 2);
          if (width <= 0 || height <= 0) { sc.remove(o); continue; }
          const vis = objs.map(x => x.visible);
          objs.forEach(x => { x.visible = x === o; });
          const bg = sc.backgroundColor; sc.backgroundColor = null;
          const c = sc.toCanvasElement(mult, { left, top, width, height });
          sc.backgroundColor = bg; objs.forEach((x, j) => { x.visible = vis[j]; });
          const url = c.toDataURL('image/png'); c.width = c.height = 1;
          const imgEl = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
          const img = new fabric.Image(imgEl, { left, top, scaleX: 1 / mult, scaleY: 1 / mult, originX: 'left', originY: 'top' });
          sc.remove(o); sc.insertAt(img, i); objs[i] = img; rasterized++;
        }
        return sc.toSVG({ width: z.width, height: z.height, viewBox: { x: 0, y: 0, width: z.width, height: z.height } });
      });
      const doc2 = new DOMParser().parseFromString(svgText, 'image/svg+xml');
      const svg = doc2.documentElement;
      await textToPaths(svg);
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-99999px;top:0;width:10px;height:10px;overflow:hidden';
      const live = document.importNode(svg, true); host.appendChild(live); document.body.appendChild(host);
      try { await pdf.svg(live, { x: place[0], y: place[1], width: place[2], height: place[3] }); }
      finally { host.remove(); }
      return { rasterized, fallback: false };
    } catch (e) {
      console.warn('PDF vetorial: página como imagem', e);
      const image = await renderPageBlob(json, z.width, z.height, Math.min(1.5, pixelScaleLimit(z.width, z.height, 120e6)), 'image/jpeg', 0.93, false);
      pdf.addImage(new Uint8Array(await image.arrayBuffer()), 'JPEG', ...place, undefined, 'FAST');
      return { rasterized, fallback: true };
    }
  }
  const SVGNS = 'http://www.w3.org/2000/svg';
  const styleMap = s => Object.fromEntries((s || '').split(';').map(x => x.split(':').map(y => y && y.trim())).filter(x => x[0]));
  async function textToPaths(svg) {
    for (const t of [...svg.querySelectorAll('text')]) {
      const tStyle = styleMap(t.getAttribute('style'));
      const fam = (t.getAttribute('font-family') || tStyle['font-family'] || '').split(',')[0].replace(/['"]/g, '').trim();
      const baseSize = parseFloat(t.getAttribute('font-size') || tStyle['font-size']) || 16;
      const g = document.createElementNS(SVGNS, 'g');
      for (const a of ['transform', 'opacity']) if (t.getAttribute(a)) g.setAttribute(a, t.getAttribute(a));
      const spans = t.querySelectorAll('tspan').length ? [...t.querySelectorAll('tspan')] : [t];
      for (const sp of spans) {
        const text = sp.textContent; if (!text || !text.trim()) continue;
        const sStyle = { ...tStyle, ...styleMap(sp.getAttribute('style')) };
        const size = parseFloat(sp.getAttribute('font-size') || sStyle['font-size']) || baseSize;
        const weight = sp.getAttribute('font-weight') || sStyle['font-weight'] || t.getAttribute('font-weight') || 400;
        const fstyle = sp.getAttribute('font-style') || sStyle['font-style'] || t.getAttribute('font-style') || 'normal';
        const family = ((sp.getAttribute('font-family') || sStyle['font-family'] || fam).split(',')[0]).replace(/['"]/g, '').trim();
        const font = await loadPdfFont(family, weight, fstyle);
        if (!font) continue;
        const x = parseFloat(sp.getAttribute('x') || t.getAttribute('x') || 0), y = parseFloat(sp.getAttribute('y') || t.getAttribute('y') || 0);
        const ls = parseFloat(sp.getAttribute('letter-spacing') || sStyle['letter-spacing'] || t.getAttribute('letter-spacing')) || 0;
        const d = font.getPath(text, x, y, size, { kerning: true, letterSpacing: ls / size }).toPathData(3);
        if (!d) continue;
        const p = document.createElementNS(SVGNS, 'path');
        p.setAttribute('d', d);
        const keep = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linejoin', 'stroke-linecap', 'opacity', 'fill-rule', 'paint-order'];
        p.setAttribute('style', keep.filter(k => sStyle[k]).map(k => `${k}:${sStyle[k]}`).join(';'));
        for (const a of ['fill', 'stroke', 'stroke-width']) if (sp.getAttribute(a) || t.getAttribute(a)) p.setAttribute(a, sp.getAttribute(a) || t.getAttribute(a));
        g.appendChild(p);
      }
      t.replaceWith(g);
    }
  }

  // ---------- DXF ----------
  function rgbOf(c) {
    if (!c || typeof c !== 'string' || c === 'transparent') return null;
    try { const col = new fabric.Color(c); return col.getAlpha() === 0 ? null : col.getSource(); } catch { return null; }
  }
  function dxfEntities(sc, z = curSize()) {
    const m = mmOf(z), kx = m.w / z.width, ky = m.h / z.height;
    const toMm = ([x, y]) => [x * kx, m.h - y * ky];
    const out = [{ type: 'poly', layer: 'FOLHA', closed: true, color: 8, points: [[0, 0], [m.w, 0], [m.w, m.h], [0, m.h]] }];
    let skipped = 0;
    const walk = objs => objs.forEach(o => {
      if (!o || o.isTemp || o.isBg || o.visible === false) return;
      if (o.isBgImg || o.type === 'image') { skipped++; return; }
      if (o.type === 'group' && !o.isIcon) { walk(o.getObjects()); return; }
      if (o.type === 'group') { walk(o.getObjects().map(c => Object.assign(c, { isIcon: true }))); return; }
      const M = o.calcTransformMatrix();
      const color = U.aciFromRgb(rgbOf(o.stroke) || rgbOf(o.fill));
      const layer = isText(o) ? 'TEXTO' : o.isIcon ? 'ICONES' : (o.type === 'line' || isLineish(o)) ? 'LINHAS' : 'FORMAS';
      const poly = (local, closed) => out.push({ type: 'poly', layer, color, closed, points: local.map(([x, y]) => toMm(U.apply(M, x, y))) });
      const w = o.width || 0, h = o.height || 0;
      const off = o.pathOffset || { x: 0, y: 0 };
      if (isText(o)) {
        const lines = (o.textLines && o.textLines.length ? o.textLines : String(o.text || '').split('\n')).map(l => Array.isArray(l) ? l.join('') : l);
        const sy = Math.hypot(M[2], M[3]);
        const fs = (o.fontSize || 40) * sy * ky;
        const align = o.textAlign === 'center' || o.textAlign === 'justify-center' ? 'center' : /right/.test(o.textAlign || '') ? 'right' : 'left';
        const ax = align === 'center' ? 0 : align === 'right' ? w / 2 : -w / 2;
        const [x, y] = toMm(U.apply(M, ax, -h / 2 + (o.fontSize || 40) * 0.85));
        out.push({ type: 'text', layer, color, x, y, align, height: fs * 0.7, lineGap: fs * (o.lineHeight || 1.16), rotation: -Math.atan2(M[1], M[0]) * 180 / Math.PI, text: lines.join('\n') });
      } else if (o.type === 'rect') poly([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], true);
      else if (o.type === 'triangle') poly([[0, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], true);
      else if (o.type === 'circle') {
        const sx = Math.hypot(M[0], M[1]), sy = Math.hypot(M[2], M[3]);
        if (Math.abs(sx - sy) < 1e-6 && Math.abs(M[0] * M[2] + M[1] * M[3]) < 1e-6 && Math.abs(kx - ky) < 1e-9) {
          const [cx, cy] = toMm(U.apply(M, 0, 0));
          out.push({ type: 'circle', layer, color, cx, cy, r: o.radius * sx * kx });
        } else poly(U.ellipsePoints(o.radius, o.radius), true);
      } else if (o.type === 'ellipse') poly(U.ellipsePoints(o.rx, o.ry), true);
      else if (o.type === 'polygon' || o.type === 'polyline') poly(o.points.map(p => [p.x - off.x, p.y - off.y]), o.type === 'polygon');
      else if (o.type === 'line') { const p = o.calcLinePoints(); poly([[p.x1, p.y1], [p.x2, p.y2]], false); }
      else if (o.type === 'path' && Array.isArray(o.path)) U.flattenPath(o.path).forEach(pl => poly(pl.points.map(([x, y]) => [x - off.x, y - off.y]), pl.closed));
      else skipped++;
    });
    walk(sc.getObjects());
    return { entities: out, skipped };
  }
  async function exportDxf(list, base, total) {
    const multiple = list.length > 1;
    const folder = native && multiple ? await native.chooseFolder() : null;
    if (native && multiple && !folder) return;
    toast('A gerar DXF…', 20000);
    let skippedAll = 0, fitted = false;
    for (const { json, index, size: z } of list) {
      const fitTo = outFit(mmOf(z));
      if (fitTo) fitted = true;
      const m = fitTo ? { w: fitTo.w, h: fitTo.h } : mmOf(z);
      const fitEntities = ents => !fitTo ? ents : [
        { type: 'poly', layer: 'FOLHA', closed: true, color: 8, points: [[0, 0], [m.w, 0], [m.w, m.h], [0, m.h]] },
        ...ents.map(e => {
          const T = ([x, y]) => [x * fitTo.s + fitTo.ox, y * fitTo.s + fitTo.oy];
          if (e.type === 'poly') return { ...e, layer: e.layer === 'FOLHA' ? 'DESIGN' : e.layer, points: e.points.map(T) };
          if (e.type === 'circle') { const [cx, cy] = T([e.cx, e.cy]); return { ...e, cx, cy, r: e.r * fitTo.s }; }
          const [x, y] = T([e.x, e.y]); return { ...e, x, y, height: e.height * fitTo.s, lineGap: (e.lineGap || 0) * fitTo.s };
        })];
      const { entities, skipped } = await renderPage(json, sc => dxfEntities(sc, z));
      skippedAll += skipped;
      const data = U.dxf(fitEntities(entities), { width: m.w, height: m.h });
      const name = `${base}${total > 1 ? '-' + (index + 1) : ''}.dxf`;
      if (folder) await native.writeInFolder({ folder, name, data });
      else if (multiple) download(name, new Blob([data], { type: 'application/dxf' }));
      else {
        const r = await saveOut({ name, filters: [{ name: 'DXF', extensions: ['dxf'] }], data, mime: 'application/dxf' });
        if (!r) return;
      }
    }
    toast(`DXF exportado · ${outLabel()}${fitted ? '' : ' · 1:1 em mm'}` + (skippedAll ? ` · ${skippedAll} imagem(ns) não exportada(s)` : ''), 6000);
    return true;
  }
  window.__dxfEntities = json => renderPage(json, sc => dxfEntities(sc));

  // ---------- apresentar ----------
  let presIdx = 0;
  async function present(start = cur) {
    flushCommitNow(); savePage();
    presIdx = start; $('#present').classList.remove('hidden');
    try { await document.documentElement.requestFullscreen(); } catch { /* */ }
    showPresent();
  }
  async function showPresent() {
    const z = sizeOf(doc.pages[presIdx]);
    const m = Math.min(screen.width / z.width, screen.height / z.height) * (window.devicePixelRatio || 1);
    $('#presentImg').src = await renderJSONToURL(doc.pages[presIdx].json, m, 'jpeg', 0.92, false, z);
  }
  function endPresent() { $('#present').classList.add('hidden'); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  $('#present').onclick = () => { if (presIdx < doc.pages.length - 1) { presIdx++; showPresent(); } else endPresent(); };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) $('#present').classList.add('hidden'); });

  // ---------- redimensionar ----------
  let sheetPanel = null;
  function openResize() {
    const m = docMm();
    const named = U.normFor(m.w, m.h);
    sheetPanel = doc.unit === 'mm'
      ? sizePanel($('#sheetPanel'), { unit: 'mm', w: U.round(m.w, 1), h: U.round(m.h, 1), dpi: doc.dpi, name: named ? named.replace(' horizontal', '') : 'Personalizado' })
      : sizePanel($('#sheetPanel'), { unit: 'px', w: W(), h: H(), dpi: 150, name: 'Personalizado' });
    $('#sheetNow').textContent = `Página ${cur + 1} de ${doc.pages.length}: ` + (doc.unit === 'mm' ? `${docSizeLabel()} · ${doc.dpi} dpi` : `${W()} × ${H()} px`) + (mixedSizes() ? ' · as páginas têm tamanhos diferentes' : '');
    $('#resizeScopeRow').classList.toggle('hidden', doc.pages.length < 2);
    $('#resizeScope').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.s === 'cur'));
    setMarginsUI(doc.pages[cur].margins);
    $('#resizeModal').classList.remove('hidden');
  }
  // ---------- margens (como no Word: Esquema › Margens) ----------
  const mIds = { top: '#mTop', bottom: '#mBottom', left: '#mLeft', right: '#mRight', gutter: '#mGutter' };
  function presetIcon(m) {
    const k = 26 / 210, kh = 34 / 297; // proporção de um A4
    return `<span class="mp-ic">${m && U.hasMargins(m) ? `<i style="left:${(m.left + m.gutter) * k}px;right:${m.right * k}px;top:${m.top * kh}px;bottom:${m.bottom * kh}px"></i>` : ''}</span>`;
  }
  (function buildMarginPresets() {
    const box = $('#marginPresets');
    [...U.MARGIN_PRESETS, { id: 'custom', name: 'Personalizadas' }].forEach(p => {
      const b = el('button', '', presetIcon(p.m) + p.name);
      b.type = 'button'; b.dataset.p = p.id;
      b.onclick = () => { if (p.m) setMarginsUI(p.m); else { markPreset('custom'); $('#mTop').focus(); } };
      box.appendChild(b);
    });
  })();
  const markPreset = id => $$('#marginPresets button').forEach(b => b.classList.toggle('on', b.dataset.p === id));
  function readMarginsUI() {
    const o = { gutterPos: $('#mGutterPos').value, mirror: $('#mMirror').checked };
    for (const [k, sel] of Object.entries(mIds)) o[k] = parseFloat(String($(sel).value).replace(',', '.')) || 0;
    return o;
  }
  function syncMarginLabels() {
    const mir = $('#mMirror').checked;
    $('#mLeftLbl').textContent = mir ? 'Interior' : 'Esquerda';
    $('#mRightLbl').textContent = mir ? 'Exterior' : 'Direita';
    $('#mGutterPos').disabled = mir;
    if (mir) $('#mGutterPos').value = 'left';
  }
  function setMarginsUI(m) {
    const z = m || U.noMargins();
    for (const [k, sel] of Object.entries(mIds)) $(sel).value = z[k] || 0;
    $('#mGutterPos').value = z.gutterPos === 'top' ? 'top' : 'left';
    $('#mMirror').checked = !!z.mirror;
    syncMarginLabels();
    markPreset(U.marginPresetId(z));
  }
  [...Object.values(mIds), '#mGutterPos', '#mMirror'].forEach(sel => $(sel).addEventListener('input', () => { syncMarginLabels(); markPreset(U.marginPresetId(readMarginsUI())); }));
  function doResize() {
    const r = sheetPanel && sheetPanel.read();
    if (!r) { toast($('#sheetPanel .size-err').textContent || 'Tamanho inválido'); return; }
    const { sz } = r;
    const margins = U.hasMargins(readMarginsUI()) ? U.cleanMargins(readMarginsUI(), sz.mmW, sz.mmH) : null;
    if (U.hasMargins(readMarginsUI()) && !margins) { toast('As margens não cabem nesta folha'); return; }
    resizeDesign(sz, margins, $('#resizeScale').checked, $('#resizeScope [data-s="all"]').classList.contains('on'));
  }
  function resizeDesign(sz, margins, scaleContent, all) {
    const nw = sz.pxW, nh = sz.pxH;
    if (cropCtx) finishCrop(true);
    flushCommitNow(); savePage();
    doc.pages[cur].size = curSize();
    const newSize = { width: nw, height: nh, dpi: sz.dpi, unit: sz.unit, mm: sz.unit === 'mm' ? { w: sz.mmW, h: sz.mmH } : null };
    doc.pages.forEach((p, i) => {
      if (!all && i !== cur) return;
      const old = sizeOf(p);
      // Ajustar: encaixa o conteúdo na nova folha. Sem ajustar: mantém o tamanho real (mm) e a posição a partir do canto.
      const k = scaleContent ? Math.min(nw / old.width, nh / old.height) : sz.dpi / old.dpi;
      const dx = scaleContent ? (nw - old.width * k) / 2 : 0, dy = scaleContent ? (nh - old.height * k) / 2 : 0;
      const resizeSnapshot = json => {
        if (!json) return json;
        const j = JSON.parse(json);
        j.objects.forEach(o => {
          if (o.isBg) { Object.assign(o, { left: 0, top: 0, width: nw, height: nh, scaleX: 1, scaleY: 1 }); return; }
          if (o.isBgImg) { const kk = Math.max(nw / o.width, nh / o.height); Object.assign(o, { left: nw / 2, top: nh / 2, scaleX: kk, scaleY: kk }); return; }
          if (k === 1 && !dx && !dy) return;
          o.left = o.left * k + dx; o.top = o.top * k + dy;
          o.scaleX = (o.scaleX || 1) * k; o.scaleY = (o.scaleY || 1) * k;
        });
        return JSON.stringify(j);
      };
      p.json = resizeSnapshot(p.json);
      const history = pageHistories.get(p);
      if (history && (nw !== old.width || nh !== old.height || k !== 1 || dx || dy)) {
        history.undo = history.undo.map(resizeSnapshot);
        history.redo = history.redo.map(resizeSnapshot);
      }
      p.thumb = null; p.preview = null;
      p.size = { ...newSize, mm: newSize.mm ? { ...newSize.mm } : null };
      p.margins = margins ? { ...margins } : null;
    });
    applyPageSize(cur);
    $('#resizeModal').classList.add('hidden');
    tplKey = '';
    state = doc.pages[cur].json;
    designChanged();
    return gotoPage(cur, () => { fit(); renderTemplateThumbs(); toast((all ? 'Todas as páginas: ' : `Página ${cur + 1}: `) + sizeLabelOf(newSize)); });
  }
  $('#resizeScope').querySelectorAll('button').forEach(b => b.onclick = () =>
    $('#resizeScope').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)));
  $('#btnResize').onclick = openResize;
  $('#resizeCancel').onclick = () => $('#resizeModal').classList.add('hidden');
  $('#resizeOk').onclick = doResize;

  // ---------- grelha de páginas ----------
  function openGrid() {
    flushCommitNow(); savePage(); capturePreview();
    const g = $('#gridPages'); g.innerHTML = '';
    doc.pages.forEach((p, i) => {
      const b = el('button', i === cur ? 'active' : '', '<img alt=""><span></span>');
      b.querySelector('span').textContent = `${i + 1}${p.title ? ' · ' + p.title : ''}`;
      b.querySelector('img').src = p.preview || p.thumb || '';
      b.onclick = () => { $('#gridModal').classList.add('hidden'); gotoPage(i); };
      g.appendChild(b);
    });
    $('#gridModal').classList.remove('hidden');
  }
  $('#btnPagesGrid').onclick = openGrid;
  $('#gridClose').onclick = () => $('#gridModal').classList.add('hidden');
  $$('[data-close]').forEach(b => b.onclick = () => $('#' + b.dataset.close).classList.add('hidden'));

  // ---------- teclado / área de transferência ----------
  const typing = e => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || (canvas.getActiveObject() && canvas.getActiveObject().isEditing);
  document.addEventListener('keydown', e => {
    if (!$('#present').classList.contains('hidden')) {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { if (presIdx < doc.pages.length - 1) { presIdx++; showPresent(); } }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { if (presIdx > 0) { presIdx--; showPresent(); } }
      else if (e.key === 'Escape') endPresent();
      return;
    }
    if ($('#editor').classList.contains('hidden') || $('#unsavedDialog').open) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (ctrl && e.shiftKey && k === 'p') { e.preventDefault(); openResize(); return; }
    if (ctrl && k === 's') { e.preventDefault(); saveDesign(e.shiftKey); return; }
    if (ctrl && k === 'o') { e.preventDefault(); openDesign(); return; }
    if (ctrl && e.altKey && k === 'p') { e.preventDefault(); present(); return; }
    if (cropCtx) { if (k === 'enter') finishCrop(true); if (k === 'escape') finishCrop(false); return; }
    if (typing(e)) return;
    const a = canvas.getActiveObject();
    if (ctrl && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
    else if (ctrl && k === 'd') { e.preventDefault(); duplicate(); }
    else if (ctrl && k === 'a') { e.preventDefault(); selectAll(); }
    else if (ctrl && k === 'g') { e.preventDefault(); if (e.shiftKey ? a && a.type === 'group' : a && a.type === 'activeSelection') toggleGroup(); }
    else if (ctrl && (k === 'b' || k === 'i' || k === 'u') && selObjs().length && selObjs().every(isText)) { e.preventDefault(); ({ b: $('#tBold'), i: $('#tItalic'), u: $('#tUnder') })[k].click(); }
    else if (ctrl && (k === ']' || k === '[')) { e.preventDefault(); position(k === ']' ? (e.shiftKey ? 'front' : 'forward') : (e.shiftKey ? 'back' : 'backward')); }
    else if (ctrl && (k === '=' || k === '+')) { e.preventDefault(); setZoom(zoom * 1.2); }
    else if (ctrl && k === '-') { e.preventDefault(); setZoom(zoom / 1.2); }
    else if (ctrl && k === '0') { e.preventDefault(); fit(); }
    else if (k === 'delete' || k === 'backspace') { e.preventDefault(); removeSelected(); }
    else if (k === 'escape') { canvas.discardActiveObject(); canvas.requestRenderAll(); closePopover(); closeSidepops(); }
    else if (!ctrl && !e.altKey && k === 't') { e.preventDefault(); addText('box'); }
    else if (!ctrl && !e.altKey && k === 'r') addShape(D.shapes[0]);
    else if (!ctrl && !e.altKey && k === 'c') addShape(D.shapes[2]);
    else if (!ctrl && !e.altKey && k === 'l') addShape(D.lines[0]);
    else if (k.startsWith('arrow')) {
      if (!a || a.locked) return;
      e.preventDefault(); const st = e.shiftKey ? 10 : 1;
      if (k === 'arrowleft') a.left -= st; if (k === 'arrowright') a.left += st;
      if (k === 'arrowup') a.top -= st; if (k === 'arrowdown') a.top += st;
      a.setCoords(); canvas.requestRenderAll(); commit(); updateFloatbar();
    }
  });
  document.addEventListener('copy', e => {
    if ($('#editor').classList.contains('hidden') || typing(e) || !canvas.getActiveObject()) return;
    e.preventDefault(); e.clipboardData.setData('text/plain', CLIP_MARK); cloneActive(c => { clipboard = c; });
  });
  document.addEventListener('cut', e => {
    if ($('#editor').classList.contains('hidden') || typing(e) || !canvas.getActiveObject()) return;
    e.preventDefault(); e.clipboardData.setData('text/plain', CLIP_MARK); cloneActive(c => { clipboard = c; removeSelected(); });
  });
  document.addEventListener('paste', e => {
    if ($('#editor').classList.contains('hidden') || typing(e)) return;
    const cd = e.clipboardData; if (!cd) return;
    const files = [...cd.files].filter(f => f.type.startsWith('image/'));
    if (files.length) { e.preventDefault(); importFiles(files); return; }
    const txt = cd.getData('text/plain');
    if (txt === CLIP_MARK) {
      e.preventDefault();
      if (clipboard) pasteClone(clipboard);
      return;
    }
    if (txt && txt.trim()) {
      e.preventDefault();
      if (/^\s*<svg[\s>]/i.test(txt)) { addSVGFile(txt); return; }
      place(new fabric.Textbox(txt.trim(), { width: W() * 0.6, fontSize: 40 * S(), fontFamily: DEFAULT_FONT, fill: '#0e1318' }));
    }
  });

  // arrastar ficheiros e elementos
  const ws = $('#workspace');
  ws.addEventListener('dragover', e => { e.preventDefault(); ws.classList.add('drag'); });
  ws.addEventListener('dragleave', e => { if (e.target === ws) ws.classList.remove('drag'); });
  ws.addEventListener('drop', e => {
    e.preventDefault(); ws.classList.remove('drag');
    const p = canvas.getPointer(e);
    const inside = p.x >= 0 && p.y >= 0 && p.x <= W() && p.y <= H();
    const shape = e.dataTransfer.getData('text/jr-shape');
    if (shape) { const s = JSON.parse(shape); const def = (s.list === 'lines' ? D.lines : D.shapes).find(x => x.name === s.name); if (def) addShape(def, inside ? p : null); return; }
    const files = [...e.dataTransfer.files];
    const target = inside ? canvas.findTarget(e, false) : null;
    const frame = target?.frameShape ? target : null;
    const point = inside ? p : null;
    const uri = e.dataTransfer.getData('text/uri-list').split(/\r?\n/).map(line => line.trim()).find(isImageData);
    if (uri) addImage(uri, point, null, frame);
    else if (files.length) importFiles(files, point, frame);
  });
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => {
    e.preventDefault();
    if (!$('#home').classList.contains('hidden')) {
      const file = [...e.dataTransfer.files].find(f => /\.(canja|jrstudio|json|pdf|svg)$/i.test(f.name));
      if (file) openBrowserFile(file);
    }
  });

  // ---------- ecrãs ----------
  function openEditor(fromFile, unsaved = false) {
    doc.revision = Number(unsaved);
    doc.savedRevision = 0;
    doc.pages.forEach((p, i) => { if (!p.size && i === cur) p.size = curSize(); });
    { const z0 = curSize(); doc.pages.forEach(p => { if (!p.size) p.size = { ...z0, mm: z0.mm ? { ...z0.mm } : null }; }); }
    $('#home').classList.add('hidden'); $('#editor').classList.remove('hidden');
    $('#docName').value = doc.name;
    tplKey = '';
    fit(); renderUploads(); renderTemplateThumbs();
    return loadJSON(doc.pages[cur].json, () => {
      savePage();
      updateUndoButtons(); updateCtx(); refreshLayers(); updateBgDot();
      $('#saveState').textContent = unsaved ? 'Alterações por guardar' : fromFile ? 'Aberto' : '';
      scheduleThumb();
      void saveAutosave();
    });
  }
  async function showHome() {
    const visit = ++homeVisit;
    $('#homeRecent').classList.add('hidden');
    $('#homeProjectsEmpty').classList.add('hidden');
    if (cropCtx) finishCrop(true);
    const saved = doc && saveAutosave();
    hideFloatbar(); closeSidepops(); closePopover();
    $('#editor').classList.add('hidden'); $('#home').classList.remove('hidden');
    if (homeView !== 'start') {
      showHomeView('start');
      $('#homeSearch').value = '';
      filterHome('');
    }
    await saved;
    await loadRecentDesigns(visit);
  }

  async function loadRecentDesigns(visit) {
    const raw = await readAutosave();
    let latest = null;
    if (raw) {
      try {
        const design = JSON.parse(raw);
        latest = { ...projectHistory.projectSummary(design, native ? design.filePath : null), design };
      } catch (error) { console.warn('Projeto recente indisponível', error); }
    }
    const projects = await listDesignHistory().catch(error => {
      console.warn('Histórico do projeto', error);
      return [];
    });
    if (visit !== homeVisit || $('#home').classList.contains('hidden')) return;

    const entries = latest ? [latest, ...projects.filter(entry => entry.id !== latest.id)] : projects;
    const cards = $('#homeRecentCards');
    cards.replaceChildren();
    for (const entry of entries.slice(0, 5)) {
      const item = el('div', 'recent-item');
      const card = historyCard(entry, async () => {
        if (doc?.projectId === entry.id) {
          $('#home').classList.add('hidden');
          $('#editor').classList.remove('hidden');
          fit();
          return;
        }
        const record = entry === latest
          ? { raw, filePath: native ? latest.design.filePath || null : null }
          : await readDesignHistory(entry.id);
        if (visit !== homeVisit || $('#home').classList.contains('hidden') ||
            !['start', 'projects'].includes(homeView)) return;
        await openFromText(record.raw, record.filePath, entry.id);
      });
      item.appendChild(card);
      const remove = el('button', 'recent-remove', '<i data-ic="x" aria-hidden="true"></i>');
      remove.type = 'button';
      remove.title = 'Apagar projeto';
      remove.setAttribute('aria-label', `Apagar ${entry.name}`);
      remove.onclick = () => confirmRecentDeletion(entry, entry === latest ? raw : null, visit);
      paintIcons(remove);
      item.appendChild(remove);
      cards.appendChild(item);
    }
    $('#homeRecent').classList.toggle('hidden', !entries.length);
    $('#homeProjectsEmpty').classList.toggle('hidden', Boolean(entries.length));
  }

  async function confirmRecentDeletion(entry, raw, visit) {
    const dialog = $('#forgetDialog');
    const warning = native
      ? 'Se o ficheiro original estiver disponível, vai para a Reciclagem.'
      : 'Esta ação não pode ser anulada.';
    $('#forgetMessage').textContent = `Apagar «${entry.name}»? ${warning}`;
    dialog.returnValue = 'cancel';
    const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
    dialog.showModal();
    await closed;
    if (dialog.returnValue !== 'delete') return;
    const home = $('#home');
    home.inert = true;
    try {
      if (!(await deleteRecentDesign(entry, raw))) {
        toast('Não foi possível apagar o projeto');
        return;
      }
      if (doc?.projectId === entry.id) doc = null;
      await loadRecentDesigns(visit);
    } finally { home.inert = false; }
    if (visit === homeVisit && !$('#home').classList.contains('hidden')) {
      ($('#homeRecentCards .preset') || $(homeView === 'projects' ? '#btnOpenProjects' : '#btnOpenHome')).focus();
    }
    toast('Projeto apagado');
  }

  let homeVisit = 0;
  let homeView = 'start';
  let historyVersion = 0;
  let historyEntries = null;
  const historyDate = new Intl.DateTimeFormat('pt-PT', { dateStyle: 'long' });

  async function listDesignHistory() {
    const entries = native ? await native.historyList() : await webHistory.list();
    return entries.sort((a, b) => b.savedAt - a.savedAt || a.name.localeCompare(b.name, 'pt-PT'));
  }

  async function readDesignHistory(id) {
    const record = native ? await native.historyOpen(id) : { raw: await webHistory.read(id), filePath: null };
    if (!record?.raw) throw new Error('Design indisponível');
    return record;
  }

  function historyCard(entry, open) {
    const card = el('button', 'preset history-project', '<div class="shape"></div><b></b>');
    card.type = 'button';
    card.querySelector('b').textContent = entry.name;
    card.title = entry.name;
    const shape = card.querySelector('.shape');
    if (entry.thumb) {
      const image = new Image();
      image.alt = '';
      image.loading = 'lazy';
      image.src = entry.thumb;
      shape.appendChild(image);
    } else shape.innerHTML = '<i data-ic="file" aria-hidden="true"></i>';
    paintIcons(card);
    card.onclick = async () => {
      card.disabled = true;
      try { await open(); }
      catch (error) {
        console.warn('Histórico do projeto', error);
        toast('Não foi possível abrir o design do histórico');
      } finally { card.disabled = false; }
    };
    return card;
  }

  function renderHistory(query) {
    if (!historyEntries) return;
    const groups = $('#homeHistoryGroups'), status = $('#homeHistoryStatus');
    const found = historyEntries.filter(entry => norm(entry.name).includes(norm(query)));
    groups.replaceChildren();
    status.textContent = found.length ? '' : historyEntries.length
      ? 'Não foram encontrados designs com esse nome.' : 'Ainda não há designs no histórico.';
    let activeDay, grid;
    for (const entry of found) {
      const day = entry.savedAt ? historyDate.format(entry.savedAt) : 'Sem data';
      if (day !== activeDay) {
        activeDay = day;
        const section = el('section', 'history-group');
        const title = el('h3');
        title.textContent = day;
        grid = el('div', 'preset-grid');
        section.append(title, grid);
        groups.appendChild(section);
      }
      const card = historyCard(entry, async () => {
        const record = await readDesignHistory(entry.id);
        if (homeView !== 'history' || $('#home').classList.contains('hidden')) return;
        await openFromText(record.raw, record.filePath, entry.id);
      });
      grid.appendChild(card);
    }
  }

  async function loadHistory() {
    const version = ++historyVersion;
    historyEntries = null;
    $('#homeHistoryGroups').replaceChildren();
    $('#homeHistoryStatus').textContent = 'A carregar o histórico…';
    try {
      const entries = await listDesignHistory();
      if (homeView !== 'history' || version !== historyVersion) return;
      historyEntries = entries;
      renderHistory($('#homeSearch').value);
    } catch (error) {
      console.warn('Histórico do projeto', error);
      if (homeView === 'history' && version === historyVersion) $('#homeHistoryStatus').textContent = 'Não foi possível carregar o histórico.';
    }
  }

  function showHomeView(view) {
    homeView = view;
    $('#homeWelcome').classList.toggle('hidden', view !== 'start');
    $('#homeProjects').classList.toggle('hidden', view !== 'start' && view !== 'projects' && view !== 'history');
    $('#homeProjects').classList.toggle('home-projects-start', view === 'start');
    $('#homeProjectsHead').classList.toggle('hidden', view !== 'projects');
    $('#btnOpenHistory').classList.toggle('hidden', view !== 'projects');
    $('#homeProjectsOverview').classList.toggle('hidden', view === 'history');
    $('#homeHistory').classList.toggle('hidden', view !== 'history');
    $('#homeCreate').classList.toggle('hidden', view !== 'start' && view !== 'create');
    $('#homeTemplates').classList.toggle('hidden', view !== 'templates');
    $$('#homeNav [data-view]').forEach(button => {
      if (button.dataset.view === (view === 'history' ? 'projects' : view)) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    const search = $('#homeSearch');
    const searchLabel = view === 'history' ? 'Pesquisar no histórico' : view === 'templates' ? 'Pesquisar modelos' : 'Pesquisar formatos';
    search.placeholder = view === 'start' || view === 'create' ? 'Que tipo de design queres criar?' : searchLabel;
    search.setAttribute('aria-label', searchLabel);
    if (view === 'templates') populateHomeTemplates();
    if (view === 'history') loadHistory();
    $('#homeContent').scrollTop = 0;
  }
  function populateHomeTemplates() {
    const grid = $('#homeTemplateGrid');
    if (grid.childElementCount) return;
    const size = { width: 1080, height: 1080 };
    for (const t of D.templates) {
      const b = el('button', 'preset home-template', '<div class="shape"><img alt="" decoding="async"></div><b></b>');
      b.querySelector('b').textContent = t.name;
      b.dataset.q = norm(t.name + ' ' + (t.tags || ''));
      b.onclick = () => newDoc(size.width, size.height, t.name, 96, null, templateJSON(t, size.width, size.height));
      grid.appendChild(b);
      renderJSONToURL(templateJSON(t, size.width, size.height), 280 / size.width, 'jpeg', 0.85, false, size)
        .then(url => { b.querySelector('img').src = url; })
        .catch(error => console.warn('Pré-visualização do modelo', error));
    }
  }
  function setupHome() {
    const toggle = $('#btnHomeSidebar'), search = $('#homeSearch');
    toggle.onclick = () => {
      const compact = $('#homeSidebar').classList.toggle('compact');
      const label = compact ? 'Expandir barra lateral' : 'Recolher barra lateral';
      toggle.setAttribute('aria-expanded', String(!compact));
      toggle.setAttribute('aria-label', label);
      toggle.title = label;
    };
    $$('#homeNav [data-view]').forEach(button => {
      button.onclick = () => {
        showHomeView(button.dataset.view);
        search.value = '';
        filterHome('');
        document.getElementById(button.getAttribute('aria-controls')).querySelector('h1,h2').focus();
      };
    });
    $('#btnOpenHistory').onclick = () => {
      search.value = '';
      showHomeView('history');
      $('#homeHistoryTitle').focus();
    };
    $('#btnBackProjects').onclick = () => {
      search.value = '';
      showHomeView('projects');
      $('#btnOpenHistory').focus();
    };
    const g = $('#presetGrid');
    D.presets.forEach(p => {
      const k = 90 / Math.max(p.w, p.h);
      const b = el('button', 'preset', `<div class="shape"><div style="width:${p.w * k}px;height:${p.h * k}px"></div></div><b>${p.name}</b><span>${p.w} × ${p.h} px</span>`);
      b.dataset.q = norm(p.name + ' ' + p.cat);
      b.onclick = () => newDoc(p.w, p.h, p.name, printPreset(p) ? 300 : 96);
      g.appendChild(b);
    });
    [...new Set(D.presets.map(p => p.cat))].forEach(c => {
      const b = el('button', '', c); b.onclick = () => { $('#homeSearch').value = c; filterHome(c); }; $('#heroChips').appendChild(b);
    });
    search.oninput = () => {
      if (homeView === 'history') { renderHistory(search.value); return; }
      if (homeView === 'projects') showHomeView('create');
      filterHome(search.value);
    };
    setupSizePanel();
    $('#btnOpenHome').onclick = openDesign;
    $('#btnOpenProjects').onclick = openDesign;
  }
  // Painel da folha (mm ou px, rodar, resolução, Normas e Ecrã). Usado no início («Criar design»)
  // e dentro do editor («Configurar folha»), como as propriedades do documento no Inkscape.
  function sizePanel(root, { unit: u0 = 'mm', w: w0 = 594, h: h0 = 841, dpi: d0 = 150, name: n0 = 'A1' } = {}) {
    root.innerHTML = `
      <div class="unit-toggle" role="group" aria-label="Unidade"><button data-u="mm">Milímetros (mm)</button><button data-u="px">Píxeis (px)</button></div>
      <div class="size-row">
        <label>Largura<input type="number" class="sp-w" step="any"></label><span class="times">×</span>
        <label>Altura<input type="number" class="sp-h" step="any"></label>
        <div class="seg-field"><span class="seg-label">Orientação <i data-ic="info-circle" title="Ao alto (retrato) ou horizontal (paisagem). Troca a largura com a altura."></i></span>
          <div class="seg orient-toggle" role="group" aria-label="Orientação">
            <button data-o="portrait" title="Ao alto (retrato)" aria-label="Ao alto (retrato)"><span class="o-ic o-portrait"></span></button>
            <button data-o="landscape" title="Horizontal (paisagem)" aria-label="Horizontal (paisagem)"><span class="o-ic o-landscape"></span></button>
          </div></div>
        <label class="sp-dpi-field">Resolução<select class="sp-dpi"><option value="72">72 dpi</option><option value="150">150 dpi</option><option value="300">300 dpi</option></select></label>
      </div>
      <div class="size-err" role="alert"></div>
      <div class="size-info"><div class="size-thumb"><div class="sp-thumb"></div></div>
        <div><div class="strong sp-i1"></div><div class="muted small sp-i2"></div><div class="muted small sp-i3"></div></div></div>
      <div class="norms-title"><i data-ic="file"></i>Normas
        <span class="norms-conversion hidden">Conversão a ${U.DEFAULT_DPI.px} dpi</span></div>
      <div class="norm-groups" role="tablist" aria-label="Normas"></div>
      <div class="norms-grid"></div>`;
    const q = c => root.querySelector(c);
    const w = q('.sp-w'), h = q('.sp-h'), dpiSel = q('.sp-dpi'), grid = q('.norms-grid'), groups = q('.norm-groups');
    const conversion = q('.norms-conversion');
    const paperCards = new Map();
    let unit = u0, name = n0, group;
    w.value = w0; h.value = h0;
    dpiSel.value = [72, 150, 300].includes(d0) ? d0 : 150;
    if (dpiSel.value != d0) { const o = el('option', '', ''); o.value = d0; o.textContent = d0 + ' dpi'; dpiSel.appendChild(o); dpiSel.value = d0; }
    const markConversion = () => conversion.classList.toggle('hidden', unit !== 'px' || group === 'Ecrã');
    const markUnit = () => {
      root.querySelectorAll('.unit-toggle button').forEach(x => x.classList.toggle('on', x.dataset.u === unit));
      for (const { caption, labels } of paperCards.values()) caption.textContent = labels[unit];
      markConversion();
    };
    const fillPaperSize = paper => {
      const landscape = +w.value > +h.value;
      const [width, height] = paper.sizes[unit];
      w.value = landscape ? height : width;
      h.value = landscape ? width : height;
    };
    const setUnit = nu => {
      if (nu === unit) return;
      const a = +w.value, b = +h.value, dpi = +dpiSel.value || U.DEFAULT_DPI.mm;
      const paper = paperCards.get(name);
      const matchesPaper = paper && paper.sizes[unit][0] === Math.min(a, b) && paper.sizes[unit][1] === Math.max(a, b);
      unit = nu;
      if (matchesPaper) {
        fillPaperSize(paper);
      } else {
        name = 'Personalizado';
        if (unit === 'px') { w.value = Math.round(U.mmToPx(a, dpi)); h.value = Math.round(U.mmToPx(b, dpi)); }
        else { w.value = U.round(U.pxToMm(a, dpi), 1); h.value = U.round(U.pxToMm(b, dpi), 1); }
      }
      markUnit(); update();
    };
    const isNamed = () => name !== 'Personalizado' && (U.NORMS.some(n => n.name === name) || D.presets.some(p => p.name === name));
    function update() {
      const a = +w.value, b = +h.value;
      const ok = U.validSize(unit, a, b);
      root.querySelectorAll('.orient-toggle button').forEach(x => x.classList.toggle('on', a === b ? false : (x.dataset.o === 'landscape') === (a > b)));
      q('.size-err').textContent = ok ? '' : unit === 'mm'
        ? `Usa entre ${U.LIMITS.mmMin} e ${U.LIMITS.mmMax} mm` : `Usa entre ${U.LIMITS.pxMin} e ${U.LIMITS.pxMax} px`;
      q('.sp-dpi-field').classList.toggle('hidden', unit !== 'mm');
      if (!ok) return null;
      const sz = U.sheet(unit, a, b, unit === 'mm' ? +dpiSel.value : U.DEFAULT_DPI.px);
      const k = 56 / Math.max(sz.pxW, sz.pxH);
      q('.sp-thumb').style.width = sz.pxW * k + 'px'; q('.sp-thumb').style.height = sz.pxH * k + 'px';
      const label = isNamed() ? name + (unit === 'mm' && a > b ? ' horizontal' : '') : unit === 'mm' ? U.normFor(a, b) : null;
      if (unit === 'mm') {
        q('.sp-i1').textContent = `${label || 'Personalizado'} · ${U.fmtMm(a)} × ${U.fmtMm(b)} mm`;
        q('.sp-i2').textContent = `${sz.dpi} dpi · ${sz.pxW} × ${sz.pxH} px` + (sz.reduced ? ' (resolução ajustada ao tamanho)' : '');
        q('.sp-i3').textContent = 'PDF em tamanho real';
      } else {
        q('.sp-i1').textContent = `${label || 'Personalizado'} · ${sz.pxW} × ${sz.pxH} px`;
        q('.sp-i2').textContent = `a ${sz.dpi} dpi = ${U.fmtMm(sz.mmW)} × ${U.fmtMm(sz.mmH)} mm`;
        q('.sp-i3').textContent = 'Ideal para ecrã e redes sociais';
      }
      grid.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.n === name));
      return { sz, label: label || 'Personalizado' };
    }
    root.querySelectorAll('.unit-toggle button').forEach(b => b.onclick = () => setUnit(b.dataset.u));
    w.oninput = h.oninput = () => { name = 'Personalizado'; update(); };
    dpiSel.onchange = update;
    root.querySelectorAll('.orient-toggle button').forEach(b => b.onclick = () => {
      const a = +w.value, c = +h.value, wantLand = b.dataset.o === 'landscape';
      if ((a > c) !== wantLand && a !== c) { w.value = c; h.value = a; }
      update();
    });
    const showGroup = g => {
      group = g;
      groups.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.g === g));
      grid.querySelectorAll('.norm').forEach(x => x.classList.toggle('hidden', x.dataset.g !== g));
      markConversion();
    };
    const card = (title, sub, g, pick) => {
      const b = el('button', 'norm', ''); b.dataset.n = title; b.dataset.g = g;
      const caption = el('span', '', '');
      caption.textContent = sub;
      b.append(el('b', '', ''), caption);
      b.firstElementChild.textContent = title;
      b.onclick = pick; grid.appendChild(b);
      return caption;
    };
    [...U.NORM_GROUPS, 'Ecrã'].forEach(g => {
      const b = el('button', '', ''); b.textContent = g; b.dataset.g = g; b.setAttribute('role', 'tab');
      b.onclick = () => showGroup(g); groups.appendChild(b);
    });
    U.NORMS.forEach(n => {
      const { pxW, pxH } = U.sheet('mm', n.w, n.h, U.DEFAULT_DPI.px);
      const sizes = { mm: [n.w, n.h], px: [pxW, pxH] };
      const labels = {
        mm: `${U.fmtMm(n.w)} × ${U.fmtMm(n.h)} mm`,
        px: `${pxW} × ${pxH} px`
      };
      const paper = { sizes, labels, caption: card(n.name, labels[unit], n.group, () => {
        fillPaperSize(paper);
        name = n.name;
        update();
      }) };
      paperCards.set(n.name, paper);
    });
    D.presets.filter(p => !printPreset(p)).forEach(p => card(p.name, `${p.w} × ${p.h} px`, 'Ecrã', () => {
      unit = 'px'; markUnit(); w.value = p.w; h.value = p.h; name = p.name; update();
    }));
    const startGroup = (U.NORMS.find(n => n.name === name) || {}).group || (unit === 'px' ? 'Ecrã' : 'ISO 216');
    markUnit(); showGroup(startGroup); paintIcons(root); update();
    return { read: update };
  }
  function setupSizePanel() {
    const panel = sizePanel($('#sizePanelBody'));
    $('#btnCustom').onclick = () => {
      const r = panel.read();
      if (!r) { toast($('#sizePanel .size-err').textContent); return; }
      newDoc(r.sz.pxW, r.sz.pxH, r.label === 'Personalizado' ? 'Design personalizado' : 'Design ' + r.label, r.sz.dpi, r.sz);
    };
  }
  function filterHome(query) {
    const templates = homeView === 'templates';
    const q = norm(query);
    let matches = 0;
    for (const b of $$(templates ? '#homeTemplateGrid .preset' : '#presetGrid .preset')) {
      const match = b.dataset.q.includes(q);
      b.classList.toggle('hidden', !match);
      if (match) matches++;
    }
    $(templates ? '#homeTemplatesEmpty' : '#homePresetsEmpty').classList.toggle('hidden', matches > 0);
  }

  // ---------- ligação MCP ----------
  function activeAiDesign() {
    return doc && !$('#editor').classList.contains('hidden') ? doc : null;
  }

  function flushAiEdit() {
    commit();
    flushCommitNow();
    canvas.requestRenderAll();
  }

  const aiLegacyIds = new WeakMap();
  function aiIdentifier(o) {
    if (o.id) return o.id;
    if (!aiLegacyIds.has(o)) aiLegacyIds.set(o, uid());
    return aiLegacyIds.get(o);
  }

  function aiElement(o) {
    return { id: aiIdentifier(o), tipo: o.type, nome: o.name, texto: isText(o) ? o.text : undefined,
      fonte: o.fontFamily, tamanhoTexto: o.fontSize, cor: hex(o.fill), contorno: hex(o.stroke),
      x: o.left, y: o.top, largura: o.getScaledWidth(), altura: o.getScaledHeight(),
      rotacao: o.angle, opacidade: o.opacity, visivel: o.visible, bloqueado: Boolean(o.locked) };
  }

  function aiReadDesign({ inicio = 0, limite = 50 } = {}) {
    if (!activeAiDesign()) return { aberto: false };
    const objects = userObjects();
    return {
      aberto: true, nome: doc.name, paginaAtiva: cur + 1, totalElementos: objects.length,
      paginas: doc.pages.map((p, i) => ({ pagina: i + 1, nome: p.title || '', tamanho: sizeOf(p), margens: p.margins })),
      fundo: hex(canvas.getObjects().find(o => o.isBg)?.fill),
      selecao: selObjs().filter(o => objects.includes(o)).map(aiIdentifier),
      elementos: objects.slice(inicio, inicio + limite).map(aiElement)
    };
  }

  function aiResources(tipo) {
    switch (tipo) {
      case 'modelos': return D.templates;
      case 'formatos': return D.presets;
      case 'formas': return [...D.shapes, ...D.lines];
      case 'molduras': return D.frames;
      case 'icones': return window.TABLER || [];
      case 'fontes': return [...new Set([...D.bundled.map(f => f.family), ...D.systemFonts])];
      case 'cores': return D.colors;
    }
  }

  function aiResourceName(value) { return typeof value === 'string' ? value : value.name || value.n; }

  function findAiResource(tipo, name) {
    const value = aiResources(tipo).find(item => norm(aiResourceName(item)) === norm(name));
    if (!value) throw new Error('Recurso desconhecido. Consulta listar_recursos.');
    return value;
  }

  async function aiStyleElement(o, args) {
    if (o.locked && args.bloqueado !== false) throw new Error('O elemento está bloqueado.');
    await prepareAiFont(args, o);
    if (!activeAiDesign() || !userObjects().includes(o)) throw new Error('A página ativa mudou.');
    applyAiStyle(o, args);
    flushAiEdit();
    return aiElement(o);
  }

  function prepareAiFont(args, o) {
    const font = args.fonte ? findAiResource('fontes', args.fonte) : o?.fontFamily || DEFAULT_FONT;
    return loadFont(font, args.negrito === undefined ? o?.fontWeight || 400 : args.negrito ? 700 : 400,
      args.italico === undefined ? o?.fontStyle || 'normal' : args.italico ? 'italic' : 'normal');
  }

  function applyAiStyle(o, a) {
    const props = {};
    for (const [key, prop] of Object.entries({
      x: 'left', y: 'top', rotacao: 'angle', opacidade: 'opacity', contorno: 'stroke',
      espessura: 'strokeWidth', visivel: 'visible'
    })) if (a[key] !== undefined) props[prop] = a[key];
    if (a.cor !== undefined) props[isLineish(o) ? 'stroke' : 'fill'] = a.cor;
    if (isText(o)) {
      if (a.texto !== undefined) props.text = a.texto;
      if (a.fonte !== undefined) props.fontFamily = findAiResource('fontes', a.fonte);
      if (a.tamanhoTexto !== undefined) props.fontSize = a.tamanhoTexto;
      if (a.negrito !== undefined) props.fontWeight = a.negrito ? 700 : 400;
      if (a.italico !== undefined) props.fontStyle = a.italico ? 'italic' : 'normal';
      if (a.alinhamento) props.textAlign = { esquerda: 'left', centro: 'center', direita: 'right', justificado: 'justify' }[a.alinhamento];
    }
    o.set(props);
    if (isText(o)) {
      if (a.efeito) applyEffect(o, {
        nenhum: 'none', sombra: 'shadow', elevar: 'lift', contorno: 'outline', oco: 'hollow',
        neon: 'neon', fundo: 'background', falha: 'glitch', eco: 'echo'
      }[a.efeito]);
      o.initDimensions();
    }
    if (a.largura && o.getScaledWidth()) o.set('scaleX', o.scaleX * a.largura / o.getScaledWidth());
    if (a.altura && o.getScaledHeight()) o.set('scaleY', o.scaleY * a.altura / o.getScaledHeight());
    if (a.bloqueado !== undefined) applyLock(o, a.bloqueado);
    o.setCoords();
  }

  const aiActions = {
    ler_design: aiReadDesign,
    listar_recursos({ tipo, pesquisa = '' }) {
      const q = norm(pesquisa);
      const items = aiResources(tipo).filter(item => norm(aiResourceName(item) + ' ' + (item.tags || item.t || item.cat || '')).includes(q));
      return { total: items.length, recursos: items.slice(0, 100).map(item => {
        if (tipo === 'formatos') return { nome: item.name, largura: item.w, altura: item.h, categoria: item.cat };
        return aiResourceName(item);
      }) };
    },
    async criar_design(a) {
      const preset = a.formato && findAiResource('formatos', a.formato);
      const model = a.modelo && findAiResource('modelos', a.modelo);
      const width = a.largura ?? preset?.w ?? 1080, height = a.altura ?? preset?.h ?? 1080;
      const unit = a.unidade || 'px';
      if (preset && (a.largura || a.altura || unit !== 'px')) throw new Error('Escolhe um formato ou um tamanho personalizado.');
      if (!U.validSize(unit, width, height)) throw new Error('O tamanho está fora dos limites da CANJA.');
      const size = U.sheet(unit, width, height, a.dpi || (unit === 'mm' ? U.DEFAULT_DPI.mm : printPreset(preset) ? 300 : 96));
      if (activeAiDesign()) { flushCommitNow(); savePage(); }
      await newDoc(size.pxW, size.pxH, a.nome || model?.name || preset?.name, size.dpi, size,
        model ? templateJSON(model, size.pxW, size.pxH) : null);
      return aiReadDesign();
    },
    configurar_design({ nome, fundo, margens }) {
      const mm = docMm(), validMargins = margens && U.cleanMargins(margens, mm.w, mm.h);
      if (margens && !validMargins) throw new Error('As margens não cabem na folha.');
      if (nome) { doc.name = nome; $('#docName').value = nome; }
      if (fundo) setBgFill(fundo);
      if (validMargins) { doc.pages[cur].margins = validMargins; buildPages(); }
      flushAiEdit();
      if (nome || validMargins) designChanged();
      return aiReadDesign();
    },
    async redimensionar_folha(a) {
      if (!U.validSize(a.unidade, a.largura, a.altura)) throw new Error('O tamanho está fora dos limites da CANJA.');
      const size = U.sheet(a.unidade, a.largura, a.altura, a.dpi || doc.dpi);
      const oldMargins = doc.pages[cur].margins;
      const margins = oldMargins && U.cleanMargins(oldMargins, size.mmW, size.mmH);
      if (oldMargins && !margins) throw new Error('As margens atuais não cabem na nova folha.');
      await resizeDesign(size, margins, Boolean(a.ajustarConteudo), Boolean(a.todas));
      return aiReadDesign();
    },
    async gerir_pagina({ acao, pagina = cur + 1, nome }) {
      const i = pagina - 1;
      if (!doc.pages[i]) throw new Error('A página indicada não existe.');
      if (acao === 'eliminar' && doc.pages.length === 1) throw new Error('O design precisa de pelo menos uma página.');
      if (acao === 'selecionar') await gotoPage(i);
      else if (acao === 'renomear') {
        if (!nome) throw new Error('Indica o nome da página.');
        doc.pages[i].title = nome;
        buildPages();
        designChanged();
      } else {
        pageAction({ adicionar: 'add', duplicar: 'dup', subir: 'up', descer: 'down', eliminar: 'del' }[acao], i);
        await loadQueue;
      }
      return aiReadDesign();
    },
    async aplicar_modelo({ nome }) {
      await applyTemplate(findAiResource('modelos', nome));
      return aiReadDesign();
    },
    async adicionar_elemento(a) {
      const page = doc.pages[cur];
      await prepareAiFont(a);
      if (activeAiDesign()?.pages[cur] !== page) throw new Error('A página ativa mudou.');
      let o;
      if (a.tipo === 'texto') {
        o = place(new fabric.Textbox(a.texto ?? 'Texto', {
          width: W() * 0.6, fontFamily: DEFAULT_FONT, fontSize: Math.max(12, 48 * S()), fill: '#0e1318'
        }));
      } else if (a.tipo === 'emoji') o = addEmoji(a.nome || '⭐');
      else if (a.tipo === 'forma') o = addShape(findAiResource('formas', a.nome));
      else if (a.tipo === 'icone') o = await addIcon(findAiResource('icones', a.nome));
      else if (a.tipo === 'moldura') {
        const frame = findAiResource('molduras', a.nome);
        canvas.discardActiveObject();
        o = await addFrame(frame);
      }
      if (!o || activeAiDesign()?.pages[cur] !== page) throw new Error('A página ativa mudou.');
      applyAiStyle(o, a);
      flushAiEdit();
      return aiElement(o);
    },
    async editar_elemento(a) {
      const o = userObjects().find(item => aiIdentifier(item) === a.id);
      if (!o) throw new Error('O elemento indicado não está na página ativa.');
      if (canvas.getActiveObject()?.type === 'activeSelection') canvas.discardActiveObject();
      return aiStyleElement(o, a);
    },
    editar_imagem(a) {
      const image = userObjects().find(o => aiIdentifier(o) === a.id);
      if (!isImage(image) || image.locked) throw new Error('Escolhe uma imagem desbloqueada da página ativa.');
      const shape = a.moldura && (norm(a.moldura) === 'original' ? 'none' : findAiResource('molduras', a.moldura).shape);
      if (shape) applyImageShape(image, shape);
      if (a.filtro !== undefined) image.filterPreset = a.filtro;
      for (const [key, property] of Object.entries({ brilho: 'Brightness', contraste: 'Contrast', saturacao: 'Saturation', desfoque: 'Blur' })) {
        if (a[key] !== undefined) image.adjust = { ...image.adjust, [property]: a[key] };
      }
      rebuildImageFilters(image);
      if (a.definirComoFundo) setImageAsBg(image);
      flushAiEdit();
      if (a.abrirRecorte && !a.definirComoFundo) startCrop(image);
      return aiElement(image);
    },
    async organizar_elementos({ acao, ids }) {
      const available = new Map(userObjects().map(o => [aiIdentifier(o), o]));
      const objects = [...new Set(ids)].map(id => available.get(id));
      if (objects.some(o => !o)) throw new Error('Há elementos que não estão na página ativa.');
      if (acao !== 'selecionar' && objects.some(o => o.locked)) throw new Error('Há elementos bloqueados.');
      if (acao === 'agrupar' && objects.length < 2) throw new Error('Escolhe pelo menos dois elementos para agrupar.');
      if (acao === 'desagrupar' && (objects.length !== 1 || objects[0].type !== 'group' || objects[0].isIcon)) {
        throw new Error('Escolhe um grupo editável para desagrupar.');
      }
      canvas.discardActiveObject();
      canvas.setActiveObject(objects.length === 1 ? objects[0] : new fabric.ActiveSelection(objects, { canvas }));
      if (acao === 'eliminar') removeSelected();
      else if (acao === 'duplicar') await duplicate();
      else if (acao === 'agrupar' || acao === 'desagrupar') toggleGroup();
      else if (acao !== 'selecionar') position({
        frente: 'front', tras: 'back', avancar: 'forward', recuar: 'backward', esquerda: 'left', direita: 'right',
        topo: 'top', base: 'bottom', centro_horizontal: 'hcenter', centro_vertical: 'vcenter',
        distribuir_horizontal: 'distH', distribuir_vertical: 'distV'
      }[acao]);
      flushAiEdit();
      updateCtx();
      return aiReadDesign();
    },
    async gravar_design({ guardarComo }) {
      return { guardado: Boolean(await saveDesign(Boolean(guardarComo))) };
    },
    async exportar_design({ formato, paginas, escala, transparente }) {
      return { exportado: Boolean(await exportAs(formato, paginas === 'atual' ? 'current' : 'all', escala, transparente)) };
    },
    async usar_canja({ acao }) {
      const command = {
        abrir_ficheiro: openDesign,
        importar_imagem: async () => {
          const currentPage = doc.pages[cur];
          const images = await native.aiPickImages();
          if (activeAiDesign()?.pages[cur] !== currentPage) throw new Error('A página ativa mudou.');
          if (images.length) await importFiles(images.map(({ name, mime, data }) => new File([data], name, { type: mime })));
        },
        configurar_folha: openResize, apresentar: present, desfazer: undo, refazer: redo
      }[acao];
      await command();
      await loadQueue;
      return aiReadDesign();
    }
  };

  function setupAi() {
    if (!native?.aiStart) return;
    const dialog = $('#aiDialog'), status = $('#aiStatus'), toggle = $('#btnAiToggle');
    let active = false;
    const buttons = $$('#aiClients button');
    function showStatus(state) {
      active = state.ativo;
      buttons.forEach(button => { button.disabled = !active; });
      toggle.textContent = active ? 'Desligar IA' : 'Ativar ligação';
      status.textContent = active ? 'Ligação local ativa. Escolhe uma app de IA.' : 'Ligação desligada.';
    }
    async function changeLink(start) {
      toggle.disabled = true;
      buttons.forEach(button => { button.disabled = true; });
      try { showStatus(await (start ? native.aiStart() : native.aiStop())); }
      catch (error) {
        showStatus({ ativo: active });
        status.textContent = error.message.replace(/^Error invoking remote method '[^']+': Error: /, '');
      } finally { toggle.disabled = false; }
    }
    for (const id of ['#btnHomeAi', '#btnEditorAi']) {
      const button = $(id);
      button.classList.remove('hidden');
      button.onclick = () => { dialog.showModal(); changeLink(true); };
    }
    toggle.onclick = () => changeLink(!active);
    for (const button of buttons) {
      button.onclick = async () => {
        try {
          const target = button.dataset.ai;
          await native.aiConnect(target);
          status.textContent = {
            vscode: 'Confirma a instalação no VS Code.',
            cursor: 'Confirma a instalação no Cursor.',
            claude: 'Comando copiado. Cola-o no terminal do Claude Code.',
            codex: 'Configuração copiada. Cola-a no config.toml do Codex.',
            config: 'Configuração copiada. Adiciona-a à tua app MCP.'
          }[target];
        } catch { status.textContent = 'Não foi possível abrir a app. Confirma que está instalada ou copia a configuração.'; }
      };
    }
    native.onAiRequest(async (name, args) => {
      if (!Object.hasOwn(aiActions, name)) throw new Error('Ação CANJA desconhecida.');
      if (name !== 'listar_recursos') await loadQueue;
      if (!['listar_recursos', 'ler_design', 'criar_design'].includes(name) &&
          !(name === 'usar_canja' && args.acao === 'abrir_ficheiro') && !activeAiDesign()) {
        throw new Error('Abre ou cria um design na CANJA primeiro.');
      }
      if (cropCtx) throw new Error('Termina o recorte no editor antes de usar a IA.');
      return aiActions[name](args);
    });
  }

  $('#btnHome').onclick = showHome;
  $('#btnUndo').onclick = undo;
  $('#btnRedo').onclick = redo;
  $('#btnPresent').onclick = () => present(0);
  $('#btnFullscreen').onclick = () => present(cur);
  $('#docName').onchange = e => {
    const name = e.target.value.trim() || 'Design sem título';
    if (doc.name === name) return;
    doc.name = name;
    designChanged();
  };
  $('#btnFile').onclick = e => {
    e.stopPropagation(); const m = $('#fileMenu'); const open = m.classList.contains('hidden'); $$('.menu').forEach(x => x.classList.add('hidden'));
    if (!open) return; m.classList.remove('hidden'); const r = $('#btnFile').getBoundingClientRect(); m.style.top = (r.bottom + 6) + 'px'; m.style.left = r.left + 'px';
  };
  $('#fileMenu').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; $('#fileMenu').classList.add('hidden');
    ({ new: showHome, open: openDesign, save: () => saveDesign(false), saveas: () => saveDesign(true), resize: openResize, present: () => present(0),
      shortcuts: () => $('#shortcutsModal').classList.remove('hidden') })[b.dataset.act]();
  };

  setupHome(); setupPanels(); setupCtx(); setupAi();
  if (native) native.onOpenPath(async p => {
    try {
      const r = await native.readPath(p);
      await openFile(r.data, r.path, r.path);
    } catch (error) {
      console.error(error);
      toast('Não foi possível abrir o ficheiro');
    }
  });
  (async () => {
    const pending = native ? await native.getPendingOpen() : null;
    if (pending) await openFile(pending.data, pending.path, pending.path); else showHome();
  })();

  window.__jr = { canvas, get doc() { return doc; }, get cur() { return cur; }, exportAs, applyTemplate, addShape, addText, addIcon, addFrame, D,
    undo, redo, serialize, openFromText, startCrop, finishCrop, setZoom, gotoPage, pageAction, openEffects, openImageEdit, openPosition, applyEffect, ensureIcons, searchElements };
})();
