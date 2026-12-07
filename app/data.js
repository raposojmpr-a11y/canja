/* Dados estáticos do JR Studio: tamanhos, fontes, cores, modelos e formas. */
(function () {
  const grad = (c1, c2, dir = 'diag') => {
    const coords = dir === 'h' ? { x1: 0, y1: 0, x2: 1, y2: 0 }
      : dir === 'v' ? { x1: 0, y1: 0, x2: 0, y2: 1 }
      : { x1: 0, y1: 0, x2: 1, y2: 1 };
    return { type: 'linear', gradientUnits: 'percentage', coords,
      colorStops: [{ offset: 0, color: c1 }, { offset: 1, color: c2 }] };
  };

  const presets = [
    { name: 'Publicação Instagram', w: 1080, h: 1080 },
    { name: 'Story / Reel', w: 1080, h: 1920 },
    { name: 'Publicação Facebook', w: 1200, h: 630 },
    { name: 'Capa LinkedIn', w: 1584, h: 396 },
    { name: 'Apresentação 16:9', w: 1920, h: 1080 },
    { name: 'Miniatura YouTube', w: 1280, h: 720 },
    { name: 'Documento A4', w: 2480, h: 3508 },
    { name: 'Folheto A5', w: 1748, h: 2480 },
    { name: 'Cartaz A3', w: 3508, h: 4961 },
    { name: 'Cartão de visita', w: 1004, h: 650 },
    { name: 'Logótipo', w: 500, h: 500 },
    { name: 'Banner web', w: 1500, h: 500 }
  ];

  // Fontes que vêm com o Windows 10/11 (funcionam offline).
  const fonts = ['Segoe UI', 'Segoe UI Black', 'Segoe UI Semibold', 'Segoe UI Light', 'Bahnschrift', 'Arial', 'Arial Black',
    'Calibri', 'Cambria', 'Candara', 'Consolas', 'Constantia', 'Corbel', 'Courier New', 'Franklin Gothic Medium',
    'Gabriola', 'Georgia', 'Impact', 'Ink Free', 'Lucida Console', 'Palatino Linotype', 'Segoe Print',
    'Segoe Script', 'Sitka Text', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana'];

  const colors = ['#ffffff', '#f4f5f9', '#d9dce6', '#8a8f9e', '#1c1d24', '#000000',
    '#6c3cf0', '#a78bfa', '#00b3c7', '#1e88e5', '#0c6f80', '#2ec27e',
    '#ffb400', '#ffd23f', '#ff7a2f', '#ff5a5f', '#e0306b', '#fbf6ee'];

  const gradients = [grad('#6c3cf0', '#00b3c7'), grad('#ff5a5f', '#ffb400'), grad('#0c6f80', '#2ec27e'),
    grad('#14162b', '#3b1fa0'), grad('#fbc2eb', '#a6c1ee'), grad('#f6d365', '#fda085'),
    grad('#e0306b', '#6c3cf0', 'v'), grad('#ffffff', '#d9dce6', 'v'), grad('#000000', '#434343', 'v'),
    grad('#43e97b', '#38f9d7'), grad('#30cfd0', '#330867'), grad('#ff9a9e', '#fecfef', 'h')];

  // ---------- helpers para modelos ----------
  const T = (text, o) => Object.assign({ type: 'textbox', text, fontFamily: 'Segoe UI', fill: '#1c1d24',
    textAlign: 'center', originX: 'center', lineHeight: 1.16, charSpacing: 0, fontWeight: 'normal', fontStyle: 'normal', styles: [] }, o);
  const R = o => Object.assign({ type: 'rect', strokeWidth: 0, fill: '#6c3cf0' }, o);
  const C = o => Object.assign({ type: 'circle', strokeWidth: 0, originX: 'center', originY: 'center' }, o);

  const templates = [
    { name: 'Promoção', build(W, H) {
      const s = Math.min(W, H) / 1000, M = Math.max(W, H), cw = W * 0.84;
      return { bg: grad('#6c3cf0', '#00b3c7'), objects: [
        C({ radius: M * 0.33, left: W * 0.82, top: H * 0.15, fill: 'rgba(255,255,255,0.12)' }),
        C({ radius: M * 0.2, left: W * 0.1, top: H * 0.92, fill: 'rgba(255,255,255,0.10)' }),
        T('PROMOÇÃO', { left: W / 2, top: H * 0.17, width: cw, fontSize: 70 * s, fontWeight: 800, charSpacing: 300, fill: '#ffffff' }),
        T('-30%', { left: W / 2, top: H * 0.27, width: cw, fontSize: 270 * s, fontWeight: 900, fill: '#ffffff', lineHeight: 1 }),
        T('em toda a coleção · só esta semana', { left: W / 2, top: H * 0.6, width: cw, fontSize: 42 * s, fill: '#ffffff' }),
        R({ left: W / 2, top: H * 0.79, originX: 'center', originY: 'center', width: 380 * s, height: 96 * s, rx: 48 * s, ry: 48 * s, fill: '#ffffff' }),
        T('Saber mais', { left: W / 2, top: H * 0.79, originY: 'center', width: 360 * s, fontSize: 40 * s, fontWeight: 700, fill: '#6c3cf0' })
      ] };
    } },
    { name: 'Convite', build(W, H) {
      const s = Math.min(W, H) / 1000, cw = W * 0.8;
      return { bg: '#14162b', objects: [
        R({ left: W * 0.05, top: H * 0.05, width: W * 0.9, height: H * 0.9, fill: 'transparent', stroke: '#d8b25a', strokeWidth: 4 * s }),
        T('ESTÁS CONVIDADO', { left: W / 2, top: H * 0.2, width: cw, fontSize: 34 * s, charSpacing: 450, fill: '#d8b25a' }),
        T('Jantar de Natal', { left: W / 2, top: H * 0.29, width: cw, fontSize: 120 * s, fontFamily: 'Georgia', fontStyle: 'italic', fill: '#ffffff' }),
        R({ left: W / 2, top: H * 0.56, originX: 'center', width: 200 * s, height: 3 * s, fill: '#d8b25a' }),
        T('Sábado, 20 de dezembro · 20h00', { left: W / 2, top: H * 0.61, width: cw, fontSize: 40 * s, fill: '#ffffff' }),
        T('Nome do local · Cidade', { left: W / 2, top: H * 0.68, width: cw, fontSize: 34 * s, fill: '#b9bdd6' }),
        T('Confirma a presença até 15/12', { left: W / 2, top: H * 0.8, width: cw, fontSize: 30 * s, fill: '#d8b25a' })
      ] };
    } },
    { name: 'Citação', build(W, H) {
      const s = Math.min(W, H) / 1000;
      return { bg: '#fbf6ee', objects: [
        T('“', { left: W / 2, top: H * 0.06, width: 300 * s, fontSize: 380 * s, fontFamily: 'Georgia', fill: '#e86a3a', lineHeight: 1 }),
        T('A simplicidade é o último grau de sofisticação.', { left: W / 2, top: H * 0.38, width: W * 0.76, fontSize: 66 * s, fontFamily: 'Georgia', fontStyle: 'italic', fill: '#2b2420', lineHeight: 1.3 }),
        T('— Leonardo da Vinci', { left: W / 2, top: H * 0.74, width: W * 0.76, fontSize: 34 * s, fill: '#8a7f74', charSpacing: 100 })
      ] };
    } },
    { name: 'Apresentação', build(W, H) {
      const s = Math.min(W, H) / 1000;
      return { bg: '#ffffff', objects: [
        R({ left: 0, top: 0, width: W * 0.05, height: H, fill: grad('#6c3cf0', '#00b3c7', 'v') }),
        R({ left: W * 0.12, top: H * 0.3, width: 120 * s, height: 10 * s, fill: '#00b3c7' }),
        T('Título da apresentação', { left: W * 0.12, top: H * 0.34, originX: 'left', textAlign: 'left', width: W * 0.8, fontSize: 110 * s, fontWeight: 800 }),
        T('Subtítulo ou mensagem principal', { left: W * 0.12, top: H * 0.34 + 150 * s, originX: 'left', textAlign: 'left', width: W * 0.8, fontSize: 46 * s, fill: '#6b6f7e' }),
        T('Nome · Empresa · 2026', { left: W * 0.12, top: H * 0.86, originX: 'left', textAlign: 'left', width: W * 0.8, fontSize: 28 * s, fill: '#6b6f7e' })
      ] };
    } },
    { name: 'Serviço técnico', build(W, H) {
      const s = Math.min(W, H) / 1000;
      return { bg: '#f2f7fb', objects: [
        R({ left: 0, top: 0, width: W, height: H * 0.4, fill: grad('#0c6f80', '#00b3c7', 'h') }),
        T('Instalação e manutenção de ar condicionado', { left: W / 2, top: H * 0.09, width: W * 0.84, fontSize: 72 * s, fontWeight: 800, fill: '#ffffff' }),
        T('✓ Orçamento gratuito\n✓ Técnicos certificados\n✓ Assistência rápida', { left: W * 0.14, top: H * 0.47, originX: 'left', textAlign: 'left', width: W * 0.74, fontSize: 46 * s, lineHeight: 1.5 }),
        R({ left: 0, top: H * 0.84, width: W, height: H * 0.16, fill: '#0c6f80' }),
        T('Telefone · email · site', { left: W / 2, top: H * 0.92, originY: 'center', width: W * 0.84, fontSize: 36 * s, fill: '#ffffff' })
      ] };
    } },
    { name: 'Minimal escuro', build(W, H) {
      const s = Math.min(W, H) / 1000;
      return { bg: '#0f0f12', objects: [
        R({ left: W / 2, top: H * 0.4, originX: 'center', width: W * 0.2, height: 2 * s, fill: '#ffffff' }),
        T('NOVA COLEÇÃO', { left: W / 2, top: H * 0.5, originY: 'center', width: W * 0.9, fontSize: 88 * s, fontFamily: 'Segoe UI Light', charSpacing: 600, fill: '#ffffff' }),
        R({ left: W / 2, top: H * 0.6, originX: 'center', width: W * 0.2, height: 2 * s, fill: '#ffffff' }),
        T('2026', { left: W / 2, top: H * 0.66, width: W * 0.5, fontSize: 30 * s, charSpacing: 400, fill: '#9a9aa5' })
      ] };
    } },
    { name: 'Black Friday', build(W, H) {
      const s = Math.min(W, H) / 1000;
      return { bg: '#111111', objects: [
        R({ left: W / 2, top: H / 2, originX: 'center', originY: 'center', width: W * 0.86, height: H * 0.86, fill: 'transparent', stroke: '#ffd23f', strokeWidth: 10 * s, strokeDashArray: [30 * s, 18 * s] }),
        T('BLACK', { left: W / 2, top: H * 0.22, width: W * 0.9, fontSize: 200 * s, fontFamily: 'Impact', fill: '#ffffff', lineHeight: 1 }),
        T('FRIDAY', { left: W / 2, top: H * 0.42, width: W * 0.9, fontSize: 200 * s, fontFamily: 'Impact', fill: '#ffd23f', lineHeight: 1 }),
        T('Até 50% de desconto', { left: W / 2, top: H * 0.68, width: W * 0.8, fontSize: 48 * s, fontWeight: 700, fill: '#ffffff' })
      ] };
    } },
    { name: 'Em branco', build() { return { bg: '#ffffff', objects: [] }; } }
  ];

  const textCombos = [
    { label: '<b style="font-size:20px">Grande título</b><br><span style="font-size:12px;color:#6b6f7e">com subtítulo por baixo</span>',
      build: s => [
        T('Grande título', { left: 0, top: 0, width: 800 * s, fontSize: 96 * s, fontWeight: 800 }),
        T('com subtítulo por baixo', { left: 0, top: 120 * s, width: 800 * s, fontSize: 40 * s, fill: '#6b6f7e' })
      ] },
    { label: '<span style="font-size:11px;letter-spacing:3px;color:#6c3cf0">OFERTA ESPECIAL</span><br><b style="font-size:26px">50% OFF</b>',
      build: s => [
        T('OFERTA ESPECIAL', { left: 0, top: 0, width: 700 * s, fontSize: 36 * s, charSpacing: 400, fill: '#6c3cf0', fontWeight: 700 }),
        T('50% OFF', { left: 0, top: 50 * s, width: 700 * s, fontSize: 160 * s, fontWeight: 900 })
      ] },
    { label: '<span style="font-family:Georgia;font-style:italic;font-size:20px">Sábado, 20 dez</span><br><span style="font-size:12px">20h00 · Local</span>',
      build: s => [
        T('Sábado, 20 dez', { left: 0, top: 0, width: 800 * s, fontSize: 90 * s, fontFamily: 'Georgia', fontStyle: 'italic' }),
        T('20h00 · Local', { left: 0, top: 120 * s, width: 800 * s, fontSize: 40 * s, charSpacing: 100 })
      ] }
  ];

  // Formas: svg = pré-visualização no painel
  const star = (n, R1, R2) => {
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 ? R2 : R1, a = Math.PI / n * i - Math.PI / 2;
      pts.push({ x: 50 + r * Math.cos(a), y: 50 + r * Math.sin(a) });
    }
    return pts;
  };
  const ngon = n => Array.from({ length: n }, (_, i) => {
    const a = 2 * Math.PI / n * i - Math.PI / 2;
    return { x: 50 + 50 * Math.cos(a), y: 50 + 50 * Math.sin(a) };
  });
  const ptsAttr = pts => pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const svgPoly = pts => `<svg viewBox="-2 -2 104 104"><polygon points="${ptsAttr(pts)}" fill="#6c3cf0"/></svg>`;
  const svgPath = (d, stroke) => stroke
    ? `<svg viewBox="-6 -6 112 112"><path d="${d}" fill="none" stroke="#6c3cf0" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    : `<svg viewBox="-2 -2 104 104"><path d="${d}" fill="#6c3cf0"/></svg>`;

  const shapes = [
    { name: 'Quadrado', kind: 'rect', svg: '<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="#6c3cf0"/></svg>' },
    { name: 'Quadrado arredondado', kind: 'rect', round: 0.18, svg: '<svg viewBox="0 0 100 100"><rect width="100" height="100" rx="18" fill="#6c3cf0"/></svg>' },
    { name: 'Círculo', kind: 'circle', svg: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="#6c3cf0"/></svg>' },
    { name: 'Triângulo', kind: 'poly', pts: [{ x: 50, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }] },
    { name: 'Estrela', kind: 'poly', pts: star(5, 50, 21) },
    { name: 'Hexágono', kind: 'poly', pts: ngon(6) },
    { name: 'Losango', kind: 'poly', pts: [{ x: 50, y: 0 }, { x: 100, y: 50 }, { x: 50, y: 100 }, { x: 0, y: 50 }] },
    { name: 'Pentágono', kind: 'poly', pts: ngon(5) },
    { name: 'Seta', kind: 'poly', pts: [{ x: 0, y: 30 }, { x: 60, y: 30 }, { x: 60, y: 5 }, { x: 100, y: 50 }, { x: 60, y: 95 }, { x: 60, y: 70 }, { x: 0, y: 70 }] },
    { name: 'Balão de fala', kind: 'path', d: 'M10 5 H90 Q100 5 100 15 V65 Q100 75 90 75 H45 L22 98 L27 75 H10 Q0 75 0 65 V15 Q0 5 10 5 Z' },
    { name: 'Coração', kind: 'path', d: 'M50 95 L12 56 C-8 36 4 4 30 6 C40 7 46 13 50 21 C54 13 60 7 70 6 C96 4 108 36 88 56 Z' },
    { name: 'Estrela de 8', kind: 'poly', pts: star(8, 50, 34) }
  ];
  shapes.forEach(s => { if (!s.svg) s.svg = s.kind === 'path' ? svgPath(s.d) : svgPoly(s.pts); });

  const lines = [
    { name: 'Linha', kind: 'line', svg: '<svg viewBox="0 0 100 100"><line x1="5" y1="50" x2="95" y2="50" stroke="#1c1d24" stroke-width="6"/></svg>' },
    { name: 'Linha grossa', kind: 'line', width: 4, svg: '<svg viewBox="0 0 100 100"><line x1="5" y1="50" x2="95" y2="50" stroke="#1c1d24" stroke-width="16"/></svg>' },
    { name: 'Tracejado', kind: 'line', dash: true, svg: '<svg viewBox="0 0 100 100"><line x1="5" y1="50" x2="95" y2="50" stroke="#1c1d24" stroke-width="6" stroke-dasharray="14 8"/></svg>' },
    { name: 'Seta', kind: 'pathStroke', d: 'M0 50 H100 M78 30 L100 50 L78 70', svg: svgPath('M0 50 H100 M78 30 L100 50 L78 70', true) }
  ];

  const icons = [
    { name: 'Visto', kind: 'pathStroke', d: 'M10 52 L38 80 L92 22' },
    { name: 'Cruz', kind: 'pathStroke', d: 'M18 18 L82 82 M82 18 L18 82' },
    { name: 'Mais', kind: 'pathStroke', d: 'M50 12 V88 M12 50 H88' },
    { name: 'Localização', kind: 'path', d: 'M50 100 C50 100 12 58 12 36 A38 38 0 0 1 88 36 C88 58 50 100 50 100 Z M50 22 A14 14 0 1 0 50.01 22 Z' },
    { name: 'Raio', kind: 'poly', pts: [{ x: 58, y: 0 }, { x: 14, y: 58 }, { x: 46, y: 58 }, { x: 38, y: 100 }, { x: 86, y: 38 }, { x: 54, y: 38 }] },
    { name: 'Floco', kind: 'pathStroke', d: 'M50 6 V94 M12 28 L88 72 M12 72 L88 28 M40 12 L50 22 L60 12 M40 88 L50 78 L60 88' },
    { name: 'Sol', kind: 'pathStroke', d: 'M50 30 A20 20 0 1 0 50.01 30 M50 4 V16 M50 84 V96 M4 50 H16 M84 50 H96 M17 17 L26 26 M74 74 L83 83 M17 83 L26 74 M74 26 L83 17' },
    { name: 'Telefone', kind: 'path', d: 'M28 4 C34 4 44 26 40 32 L32 40 C38 54 46 62 60 68 L68 60 C74 56 96 66 96 72 L92 88 C90 94 84 98 76 96 C40 88 12 60 4 24 C2 16 6 10 12 8 Z' }
  ];
  icons.forEach(s => { if (!s.svg) s.svg = s.kind === 'pathStroke' ? svgPath(s.d, true) : s.kind === 'path' ? svgPath(s.d) : svgPoly(s.pts); });

  window.JRDATA = { presets, fonts, colors, gradients, templates, textCombos, shapes, lines, icons, grad };
})();
