/* Unidades, normas de papel e exportação DXF do CANJA.
   Funciona no browser (window.CANJA_UNITS) e no Node (module.exports), para os testes. */
(function (root) {
  'use strict';

  const MM_PER_IN = 25.4;

  // Normas de papel (mm, ao alto), pela tabela oficial da HP «Worldwide Media and Paper Sizes»
  // (support.hp.com/us-en/document/bpq04022), a mesma organização dos tamanhos que o HP Click usa:
  // ISO 216, ANSI, ARCH, JIS e DIN 476. «destaque» = tamanho mostrado por omissão no painel.
  const NORM_GROUPS = ['ISO 216', 'ANSI', 'ARCH', 'JIS', 'DIN 476'];
  const NORMS = [
    { name: 'A4', w: 210, h: 297, group: 'ISO 216' },
    { name: 'A3', w: 297, h: 420, group: 'ISO 216' },
    { name: 'A2', w: 420, h: 594, group: 'ISO 216' },
    { name: 'A1', w: 594, h: 841, group: 'ISO 216', destaque: true },
    { name: 'A0', w: 841, h: 1189, group: 'ISO 216' },
    { name: 'B4', w: 250, h: 353, group: 'ISO 216' },
    { name: 'B3', w: 353, h: 500, group: 'ISO 216' },
    { name: 'B2', w: 500, h: 707, group: 'ISO 216' },
    { name: 'B1', w: 707, h: 1000, group: 'ISO 216' },
    { name: 'ANSI A', w: 215.9, h: 279.4, group: 'ANSI' },
    { name: 'ANSI B', w: 279.4, h: 431.8, group: 'ANSI' },
    { name: 'ANSI C', w: 431.8, h: 558.8, group: 'ANSI' },
    { name: 'ANSI D', w: 558.8, h: 863.6, group: 'ANSI' },
    { name: 'ANSI E', w: 863.6, h: 1117.6, group: 'ANSI' },
    { name: 'ANSI F', w: 711.2, h: 1016, group: 'ANSI' },
    { name: 'ARCH A', w: 228.6, h: 304.8, group: 'ARCH' },
    { name: 'ARCH B', w: 304.8, h: 457.2, group: 'ARCH' },
    { name: 'ARCH C', w: 457.2, h: 609.6, group: 'ARCH' },
    { name: 'ARCH D', w: 609.6, h: 914.4, group: 'ARCH' },
    { name: 'ARCH E', w: 914.4, h: 1219.2, group: 'ARCH' },
    { name: 'ARCH E1', w: 762, h: 1066.8, group: 'ARCH' },
    { name: 'ARCH E2', w: 660, h: 965, group: 'ARCH' },
    { name: 'ARCH E3', w: 686, h: 991, group: 'ARCH' },
    { name: 'JIS A4', w: 210, h: 297, group: 'JIS' },
    { name: 'JIS A3', w: 297, h: 420, group: 'JIS' },
    { name: 'JIS A2', w: 420, h: 594, group: 'JIS' },
    { name: 'JIS A1', w: 594, h: 841, group: 'JIS' },
    { name: 'JIS A0', w: 841, h: 1189, group: 'JIS' },
    { name: 'JIS B4', w: 257, h: 364, group: 'JIS' },
    { name: 'JIS B3', w: 364, h: 515, group: 'JIS' },
    { name: 'JIS B2', w: 515, h: 728, group: 'JIS' },
    { name: 'JIS B1', w: 728, h: 1030, group: 'JIS' },
    { name: 'JIS B0', w: 1030, h: 1456, group: 'JIS' },
    { name: 'C4', w: 229, h: 324, group: 'DIN 476' },
    { name: 'C3', w: 324, h: 458, group: 'DIN 476' },
    { name: 'C2', w: 458, h: 648, group: 'DIN 476' },
    { name: 'C1', w: 648, h: 917, group: 'DIN 476' },
    { name: 'C0', w: 917, h: 1297, group: 'DIN 476' }
  ];

  const LIMITS = { mmMin: 10, mmMax: 5000, pxMin: 50, pxMax: 30000, sideMax: 16000 };
  const DEFAULT_DPI = { mm: 150, px: 96 };

  const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
  const mmToPx = (mm, dpi) => mm / MM_PER_IN * dpi;
  const pxToMm = (px, dpi) => px * MM_PER_IN / dpi;
  const mmToPt = mm => mm / MM_PER_IN * 72;

  // Resolução efetiva: o lado maior do canvas nunca passa de LIMITS.sideMax px.
  function effectiveDpi(wMm, hMm, dpi) {
    const maxIn = Math.max(wMm, hMm) / MM_PER_IN;
    return Math.max(10, Math.min(dpi, Math.floor(LIMITS.sideMax / maxIn)));
  }

  // Tamanho da folha a partir do que o utilizador pediu.
  // unit 'mm': w,h em mm. unit 'px': w,h em px. Devolve px inteiros, mm exatos e dpi efetivo.
  function sheet(unit, w, h, dpi) {
    if (unit === 'mm') {
      const d = effectiveDpi(w, h, dpi || DEFAULT_DPI.mm);
      return { unit, mmW: w, mmH: h, dpi: d, pxW: Math.round(mmToPx(w, d)), pxH: Math.round(mmToPx(h, d)), reduced: d < (dpi || DEFAULT_DPI.mm) };
    }
    const d = dpi || DEFAULT_DPI.px;
    return { unit: 'px', pxW: Math.round(w), pxH: Math.round(h), dpi: d, mmW: round(pxToMm(w, d)), mmH: round(pxToMm(h, d)), reduced: false };
  }

  function validSize(unit, w, h) {
    if (!Number.isFinite(w) || !Number.isFinite(h)) return false;
    return unit === 'mm'
      ? w >= LIMITS.mmMin && h >= LIMITS.mmMin && w <= LIMITS.mmMax && h <= LIMITS.mmMax
      : w >= LIMITS.pxMin && h >= LIMITS.pxMin && w <= LIMITS.pxMax && h <= LIMITS.pxMax;
  }

  // Nome da norma que corresponde a um tamanho (ao alto ou na horizontal), com 0,5 mm de tolerância.
  function normFor(wMm, hMm) {
    const near = (a, b) => Math.abs(a - b) <= 0.5;
    const n = NORMS.find(n => (near(n.w, wMm) && near(n.h, hMm)) || (near(n.h, wMm) && near(n.w, hMm)));
    return n ? n.name + (wMm > hMm ? ' horizontal' : '') : null;
  }

  const fmtMm = v => new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 1 }).format(v);

  // ---------- DXF (AutoCAD R12 / AC1009, ASCII, em mm) ----------
  // R12 é o formato que mais programas abrem (LibreCAD, AutoCAD, SketchUp, Inkscape, FreeCAD).
  // Entidades aceites: { type:'poly', points:[[x,y],…], closed, layer, color }
  //                    { type:'circle', cx, cy, r, layer, color }
  //                    { type:'text', x, y, height, rotation, text, layer, color }
  // As coordenadas já vêm em mm, com Y para cima.
  const ACI = [ // cores base do AutoCAD
    [1, 255, 0, 0], [2, 255, 255, 0], [3, 0, 255, 0], [4, 0, 255, 255], [5, 0, 0, 255], [6, 255, 0, 255],
    [7, 0, 0, 0], [8, 128, 128, 128], [9, 192, 192, 192]
  ];
  function aciFromRgb(rgb) {
    if (!rgb) return 7;
    let best = 7, dist = Infinity;
    for (const [n, r, g, b] of ACI) {
      const d = (r - rgb[0]) ** 2 + (g - rgb[1]) ** 2 + (b - rgb[2]) ** 2;
      if (d < dist) { dist = d; best = n; }
    }
    return best;
  }
  const num = v => (Math.round(v * 10000) / 10000).toString();
  // Só ASCII no ficheiro: acentos e outros caracteres vão como \U+XXXX (lido pelo AutoCAD, LibreCAD e ezdxf).
  const dxfText = s => String(s).replace(/[\r\n]+/g, ' ').replace(/[^\x20-\x7e]/gu, ch => ch.codePointAt(0) > 0xffff ? '?' : '\\U+' + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0'));

  function dxf(entities, opts = {}) {
    const layers = [...new Set(['0', ...entities.map(e => e.layer || '0')])];
    const out = [];
    const g = (code, value) => { out.push(String(code), String(value)); };
    const [ew, eh] = [opts.width || 0, opts.height || 0];
    g(0, 'SECTION'); g(2, 'HEADER');
    g(9, '$ACADVER'); g(1, 'AC1009');
    g(9, '$DWGCODEPAGE'); g(3, 'ANSI_1252');
    g(9, '$INSUNITS'); g(70, 4);
    g(9, '$MEASUREMENT'); g(70, 1);
    g(9, '$EXTMIN'); g(10, 0); g(20, 0); g(30, 0);
    g(9, '$EXTMAX'); g(10, num(ew)); g(20, num(eh)); g(30, 0);
    g(9, '$LIMMIN'); g(10, 0); g(20, 0);
    g(9, '$LIMMAX'); g(10, num(ew)); g(20, num(eh));
    g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'TABLES');
    g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 1);
    g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, 0);
    g(0, 'ENDTAB');
    g(0, 'TABLE'); g(2, 'LAYER'); g(70, layers.length);
    for (const name of layers) { g(0, 'LAYER'); g(2, name); g(70, 0); g(62, 7); g(6, 'CONTINUOUS'); }
    g(0, 'ENDTAB');
    g(0, 'TABLE'); g(2, 'STYLE'); g(70, 1);
    g(0, 'STYLE'); g(2, 'STANDARD'); g(70, 0); g(40, 0); g(41, 1); g(50, 0); g(71, 0); g(42, 2.5); g(3, 'txt'); g(4, '');
    g(0, 'ENDTAB');
    g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'BLOCKS'); g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'ENTITIES');
    for (const e of entities) {
      const layer = e.layer || '0', color = e.color || 256;
      if (e.type === 'poly' && e.points.length >= 2) {
        g(0, 'POLYLINE'); g(8, layer); g(62, color); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, e.closed ? 1 : 0);
        for (const [x, y] of e.points) { g(0, 'VERTEX'); g(8, layer); g(10, num(x)); g(20, num(y)); g(30, 0); }
        g(0, 'SEQEND'); g(8, layer);
      } else if (e.type === 'circle') {
        g(0, 'CIRCLE'); g(8, layer); g(62, color); g(10, num(e.cx)); g(20, num(e.cy)); g(30, 0); g(40, num(e.r));
      } else if (e.type === 'text' && e.text && e.height > 0) {
        String(e.text).split(/\r?\n/).forEach((line, i) => {
          if (!line.trim()) return;
          const a = (e.rotation || 0) * Math.PI / 180, dy = i * (e.lineGap || e.height * 1.4);
          const px = e.x + dy * Math.sin(a), py = e.y - dy * Math.cos(a);
          const h72 = e.align === 'center' ? 1 : e.align === 'right' ? 2 : 0;
          g(0, 'TEXT'); g(8, layer); g(62, color);
          g(10, num(px)); g(20, num(py)); g(30, 0);
          g(40, num(e.height)); g(1, dxfText(line)); if (e.rotation) g(50, num(e.rotation)); g(7, 'STANDARD');
          if (h72) { g(72, h72); g(11, num(px)); g(21, num(py)); g(31, 0); }
        });
      }
    }
    g(0, 'ENDSEC');
    g(0, 'EOF');
    return out.join('\r\n') + '\r\n';
  }

  // ---------- geometria comum ----------
  const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

  // Converte os comandos de um path (absolutos: M L H V C Q Z, como o Fabric guarda) em polilinhas.
  function flattenPath(path, steps = 16) {
    const polys = []; let cur = null, x = 0, y = 0, sx = 0, sy = 0;
    const start = (px, py) => { if (cur && cur.points.length > 1) polys.push(cur); cur = { points: [[px, py]], closed: false }; sx = px; sy = py; };
    for (const seg of path) {
      const c = seg[0];
      if (c === 'M') { x = seg[1]; y = seg[2]; start(x, y); }
      else if (c === 'L') { x = seg[1]; y = seg[2]; (cur || start(x, y), cur).points.push([x, y]); }
      else if (c === 'H') { x = seg[1]; cur && cur.points.push([x, y]); }
      else if (c === 'V') { y = seg[1]; cur && cur.points.push([x, y]); }
      else if (c === 'C' || c === 'Q') {
        if (!cur) start(x, y);
        const p = c === 'C' ? [x, y, seg[1], seg[2], seg[3], seg[4], seg[5], seg[6]] : [x, y, seg[1], seg[2], seg[3], seg[4]];
        for (let i = 1; i <= steps; i++) {
          const t = i / steps, u = 1 - t;
          if (c === 'C') cur.points.push([u ** 3 * p[0] + 3 * u * u * t * p[2] + 3 * u * t * t * p[4] + t ** 3 * p[6], u ** 3 * p[1] + 3 * u * u * t * p[3] + 3 * u * t * t * p[5] + t ** 3 * p[7]]);
          else cur.points.push([u * u * p[0] + 2 * u * t * p[2] + t * t * p[4], u * u * p[1] + 2 * u * t * p[3] + t * t * p[5]]);
        }
        x = seg[c === 'C' ? 5 : 3]; y = seg[c === 'C' ? 6 : 4];
      } else if (c === 'Z' || c === 'z') { if (cur) { cur.closed = true; polys.push(cur); cur = null; x = sx; y = sy; } }
    }
    if (cur && cur.points.length > 1) polys.push(cur);
    return polys;
  }

  function ellipsePoints(rx, ry, n = 72) {
    const pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pts.push([rx * Math.cos(a), ry * Math.sin(a)]); }
    return pts;
  }

  // Margens ao estilo do Word (Esquema › Margens), em mm. Guias de ecrã: não são impressas.
  const MARGIN_PRESETS = [
    { id: 'none', name: 'Nenhuma', m: { top: 0, bottom: 0, left: 0, right: 0, gutter: 0, gutterPos: 'left', mirror: false } },
    { id: 'normal', name: 'Normal', m: { top: 25, bottom: 25, left: 30, right: 30, gutter: 0, gutterPos: 'left', mirror: false } },
    { id: 'narrow', name: 'Estreita', m: { top: 12.7, bottom: 12.7, left: 12.7, right: 12.7, gutter: 0, gutterPos: 'left', mirror: false } },
    { id: 'moderate', name: 'Moderada', m: { top: 25.4, bottom: 25.4, left: 19.1, right: 19.1, gutter: 0, gutterPos: 'left', mirror: false } },
    { id: 'wide', name: 'Larga', m: { top: 25.4, bottom: 25.4, left: 50.8, right: 50.8, gutter: 0, gutterPos: 'left', mirror: false } },
    { id: 'mirrored', name: 'Espelhada', m: { top: 25.4, bottom: 25.4, left: 31.8, right: 25.4, gutter: 0, gutterPos: 'left', mirror: true } }
  ];
  const MARGIN_KEYS = ['top', 'bottom', 'left', 'right', 'gutter'];
  const noMargins = () => ({ ...MARGIN_PRESETS[0].m });
  // Aceita só valores coerentes com a folha; devolve null se não couber.
  function cleanMargins(m, w, h) {
    if (!m || typeof m !== 'object') return null;
    const o = { gutterPos: m.gutterPos === 'top' ? 'top' : 'left', mirror: !!m.mirror };
    for (const k of MARGIN_KEYS) {
      const v = Number(m[k] || 0);
      if (!Number.isFinite(v) || v < 0 || v > 2000) return null;
      o[k] = round(v, 2);
    }
    const g = o.gutter, side = o.gutterPos === 'left';
    if (o.left + o.right + (side ? g : 0) >= w || o.top + o.bottom + (side ? 0 : g) >= h) return null;
    return o;
  }
  // Retângulo útil (mm) da página n (1, 2, 3…). Margens simétricas: páginas pares trocam interior/exterior.
  function marginBox(m, w, h, n = 1) {
    const z = m || noMargins();
    let left = z.left, right = z.right, top = z.top;
    if (z.gutterPos === 'top' && !z.mirror) top += z.gutter; else left += z.gutter;
    if (z.mirror && n % 2 === 0) [left, right] = [right, left];
    return { x: left, y: top, w: w - left - right, h: h - top - z.bottom, left, right, top, bottom: z.bottom };
  }
  const hasMargins = m => !!m && MARGIN_KEYS.some(k => m[k] > 0);
  function marginPresetId(m) {
    if (!hasMargins(m)) return 'none';
    const p = MARGIN_PRESETS.find(x => MARGIN_KEYS.every(k => Math.abs(x.m[k] - m[k]) < 0.05) && x.m.mirror === !!m.mirror);
    return p ? p.id : 'custom';
  }

  const api = { MM_PER_IN, NORMS, NORM_GROUPS, LIMITS, DEFAULT_DPI, round, mmToPx, pxToMm, mmToPt, effectiveDpi, sheet, validSize, normFor, fmtMm,
    dxf, aciFromRgb, apply, flattenPath, ellipsePoints, MARGIN_PRESETS, noMargins, cleanMargins, marginBox, hasMargins, marginPresetId };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CANJA_UNITS = api;
})(typeof window !== 'undefined' ? window : globalThis);
