// Testes das conversões, das normas e do gerador DXF (node --test).
const test = require('node:test');
const assert = require('node:assert/strict');
const U = require('../app/units.js');

test('mm ↔ px ↔ pt', () => {
  assert.equal(Math.round(U.mmToPx(25.4, 150)), 150);
  assert.equal(U.round(U.pxToMm(150, 150), 3), 25.4);
  assert.equal(U.round(U.mmToPt(841), 2), 2383.94);   // A0 ao alto no PDF
  assert.equal(U.round(U.mmToPt(1189), 2), 3370.39);
});

test('folha em mm e em px', () => {
  const a1 = U.sheet('mm', 594, 841, 150);
  assert.deepEqual([a1.pxW, a1.pxH, a1.dpi, a1.mmW, a1.mmH], [3508, 4967, 150, 594, 841]);
  const px = U.sheet('px', 1080, 1080);
  assert.equal(px.dpi, 96);
  assert.equal(U.round(px.mmW, 1), 285.8);
});

test('resolução ajustada nas folhas muito grandes', () => {
  const rolo = U.sheet('mm', 914, 5000, 300);
  assert.ok(rolo.reduced);
  assert.ok(Math.max(rolo.pxW, rolo.pxH) <= U.LIMITS.sideMax);
});

test('validação de tamanhos', () => {
  assert.ok(U.validSize('mm', 841, 1189));
  assert.ok(!U.validSize('mm', 5, 100));
  assert.ok(!U.validSize('px', 40000, 100));
});

test('reconhece as normas, ao alto e na horizontal', () => {
  assert.equal(U.normFor(841, 1189), 'A0');
  assert.equal(U.normFor(1189, 841), 'A0 horizontal');
  assert.equal(U.normFor(609.6, 914.4), 'ARCH D');
  assert.equal(U.normFor(600, 900), null);
});

test('DXF R12 mínimo válido, só ASCII, em mm', () => {
  const d = U.dxf([
    { type: 'poly', layer: 'FOLHA', closed: true, points: [[0, 0], [594, 0], [594, 841], [0, 841]] },
    { type: 'circle', layer: 'FORMAS', cx: 100, cy: 100, r: 50, color: 1 },
    { type: 'text', layer: 'TEXTO', x: 10, y: 800, height: 7, text: 'Canja à portuguesa\nLinha 2' }
  ], { width: 594, height: 841 });
  const lines = d.split('\r\n');
  assert.equal(lines[1], 'SECTION');
  assert.ok(d.includes('AC1009'));
  assert.ok(d.includes('$INSUNITS\r\n70\r\n4'));
  assert.equal(lines.filter(l => l === 'TEXT').length, 2);
  assert.ok(d.includes('\\U+00E0'));
  assert.ok(/^[\x00-\x7f]*$/.test(d));
  assert.equal(lines[lines.length - 2], 'EOF');
  assert.equal(lines.length % 2, 1); // pares código/valor + linha final vazia
});

test('caminhos com curvas passam a polilinhas', () => {
  const polys = U.flattenPath([['M', 0, 0], ['L', 10, 0], ['C', 10, 5, 5, 10, 0, 10], ['Z']], 8);
  assert.equal(polys.length, 1);
  assert.ok(polys[0].closed);
  assert.equal(polys[0].points.length, 2 + 8);
});

test('normas pela tabela da HP: cinco grupos, cada um com tamanhos', () => {
  assert.deepEqual(U.NORM_GROUPS, ['ISO 216', 'ANSI', 'ARCH', 'JIS', 'DIN 476']);
  for (const g of U.NORM_GROUPS) assert.ok(U.NORMS.some(n => n.group === g), g);
  assert.ok(U.NORMS.every(n => U.NORM_GROUPS.includes(n.group) && n.w < n.h));
  assert.equal(U.NORMS.find(n => n.name === 'JIS B0').w, 1030);
  assert.equal(U.NORMS.find(n => n.name === 'ARCH E2').h, 965);
});

test('margens ao estilo do Word', () => {
  const N = U.MARGIN_PRESETS.find(p => p.id === 'normal').m;
  assert.deepEqual(U.marginBox(N, 210, 297, 1), { x: 30, y: 25, w: 150, h: 247, left: 30, right: 30, top: 25, bottom: 25 });
  const E = U.MARGIN_PRESETS.find(p => p.id === 'mirrored').m;
  assert.equal(U.marginBox(E, 210, 297, 1).left, 31.8);   // ímpar: interior à esquerda
  assert.equal(U.marginBox(E, 210, 297, 2).right, 31.8);  // par: interior à direita
  const g = { ...N, gutter: 10 };
  assert.equal(U.marginBox(g, 210, 297).left, 40);
  assert.equal(U.marginBox({ ...g, gutterPos: 'top' }, 210, 297).top, 35);
  assert.equal(U.marginPresetId(N), 'normal');
  assert.equal(U.marginPresetId({ ...N, top: 20 }), 'custom');
  assert.equal(U.marginPresetId(U.noMargins()), 'none');
  assert.equal(U.cleanMargins({ ...N, left: 120, right: 100 }, 210, 297), null); // não cabe
  assert.equal(U.cleanMargins({ ...N, top: -1 }, 210, 297), null);
  assert.ok(U.cleanMargins(N, 210, 297));
});
