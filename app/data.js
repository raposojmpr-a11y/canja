/* Dados estáticos do JR Studio: tamanhos, fontes, cores, modelos, formas, emojis. */
(function () {
  const grad = (c1, c2, dir = 'diag', c3) => {
    const coords = dir === 'h' ? { x1: 0, y1: 0, x2: 1, y2: 0 }
      : dir === 'v' ? { x1: 0, y1: 0, x2: 0, y2: 1 }
      : { x1: 0, y1: 0, x2: 1, y2: 1 };
    const stops = c3 ? [{ offset: 0, color: c1 }, { offset: 0.5, color: c2 }, { offset: 1, color: c3 }]
      : [{ offset: 0, color: c1 }, { offset: 1, color: c2 }];
    return { type: 'linear', gradientUnits: 'percentage', coords, colorStops: stops };
  };

  const presets = [
    { name: 'Publicação Instagram', w: 1080, h: 1080, cat: 'Redes sociais' },
    { name: 'Publicação Instagram (retrato)', w: 1080, h: 1350, cat: 'Redes sociais' },
    { name: 'Story / Reel', w: 1080, h: 1920, cat: 'Redes sociais' },
    { name: 'Publicação Facebook', w: 1200, h: 630, cat: 'Redes sociais' },
    { name: 'Capa LinkedIn', w: 1584, h: 396, cat: 'Redes sociais' },
    { name: 'Publicação LinkedIn', w: 1200, h: 1200, cat: 'Redes sociais' },
    { name: 'Apresentação 16:9', w: 1920, h: 1080, cat: 'Apresentações' },
    { name: 'Miniatura YouTube', w: 1280, h: 720, cat: 'Vídeo' },
    { name: 'Documento A4', w: 2480, h: 3508, cat: 'Impressão' },
    { name: 'Folheto A5', w: 1748, h: 2480, cat: 'Impressão' },
    { name: 'Cartaz A3', w: 3508, h: 4961, cat: 'Impressão' },
    { name: 'Cartão de visita', w: 1004, h: 650, cat: 'Impressão' },
    { name: 'Convite', w: 1500, h: 2100, cat: 'Impressão' },
    { name: 'Logótipo', w: 500, h: 500, cat: 'Marca' },
    { name: 'Banner web', w: 1500, h: 500, cat: 'Web' },
    { name: 'Currículo', w: 2480, h: 3508, cat: 'Documentos' }
  ];

  const bundled = (window.BUNDLED_FONTS || []);
  const systemFonts = ['Segoe UI', 'Segoe UI Black', 'Segoe UI Semibold', 'Segoe UI Light', 'Bahnschrift', 'Arial', 'Arial Black',
    'Calibri', 'Cambria', 'Candara', 'Consolas', 'Constantia', 'Corbel', 'Courier New', 'Franklin Gothic Medium',
    'Gabriola', 'Georgia', 'Impact', 'Ink Free', 'Lucida Console', 'Palatino Linotype', 'Segoe Print',
    'Segoe Script', 'Sitka Text', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana'];

  const colors = ['#000000', '#545454', '#737373', '#a6a6a6', '#d9d9d9', '#ffffff', '#ff3131',
    '#ff5757', '#ff66c4', '#cb6ce6', '#8c52ff', '#5e17eb', '#0097b2', '#0cc0df',
    '#5ce1e6', '#38b6ff', '#5271ff', '#004aad', '#00bf63', '#7ed957', '#c1ff72',
    '#ffde59', '#ffbd59', '#ff914d', '#fbf6ee', '#f2e8dc', '#14162b', '#0f3d3e'];

  const gradients = [grad('#7b3ff2', '#0bb5c9'), grad('#ff5a5f', '#ffb400'), grad('#0c6f80', '#2ec27e'),
    grad('#14162b', '#3b1fa0'), grad('#fbc2eb', '#a6c1ee'), grad('#f6d365', '#fda085'),
    grad('#e0306b', '#7b3ff2', 'v'), grad('#ffffff', '#d9dce6', 'v'), grad('#000000', '#434343', 'v'),
    grad('#43e97b', '#38f9d7'), grad('#30cfd0', '#330867'), grad('#ff9a9e', '#fecfef', 'h'),
    grad('#5ee7df', '#b490ca'), grad('#fa709a', '#fee140')];

  // ---------- helpers para modelos ----------
  const T = (text, o) => Object.assign({ type: 'textbox', text, fontFamily: 'Montserrat', fill: '#0e1318',
    textAlign: 'center', originX: 'center', lineHeight: 1.16, charSpacing: 0, fontWeight: 'normal', fontStyle: 'normal', styles: [] }, o);
  const R = o => Object.assign({ type: 'rect', strokeWidth: 0, fill: '#7b3ff2' }, o);
  const C = o => Object.assign({ type: 'circle', strokeWidth: 0, originX: 'center', originY: 'center' }, o);

  const templates = [
    { name: 'Promoção', tags: 'venda desconto saldos', build(W, H) {
      const s = Math.min(W, H) / 1000, M = Math.max(W, H), cw = W * 0.84;
      return { bg: grad('#7b3ff2', '#0bb5c9'), objects: [
        C({ radius: M * 0.33, left: W * 0.82, top: H * 0.15, fill: 'rgba(255,255,255,0.12)' }),
        C({ radius: M * 0.2, left: W * 0.1, top: H * 0.92, fill: 'rgba(255,255,255,0.10)' }),
        T('PROMOÇÃO', { left: W / 2, top: H * 0.17, width: cw, fontSize: 70 * s, fontWeight: 700, charSpacing: 300, fill: '#ffffff' }),
        T('-30%', { left: W / 2, top: H * 0.26, width: cw, fontSize: 280 * s, fontWeight: 900, fill: '#ffffff', lineHeight: 1 }),
        T('em toda a coleção · só esta semana', { left: W / 2, top: H * 0.6, width: cw, fontSize: 42 * s, fill: '#ffffff' }),
        R({ left: W / 2, top: H * 0.79, originX: 'center', originY: 'center', width: 380 * s, height: 96 * s, rx: 48 * s, ry: 48 * s, fill: '#ffffff' }),
        T('Saber mais', { left: W / 2, top: H * 0.79, originY: 'center', width: 360 * s, fontSize: 40 * s, fontWeight: 700, fill: '#7b3ff2' })
      ] };
    } },
    { name: 'Convite', tags: 'evento jantar festa', build(W, H) {
      const s = Math.min(W, H) / 1000, cw = W * 0.8;
      return { bg: '#14162b', objects: [
        R({ left: W * 0.05, top: H * 0.05, width: W * 0.9, height: H * 0.9, fill: 'transparent', stroke: '#d8b25a', strokeWidth: 4 * s }),
        T('ESTÁS CONVIDADO', { left: W / 2, top: H * 0.2, width: cw, fontSize: 34 * s, charSpacing: 450, fill: '#d8b25a' }),
        T('Jantar de Natal', { left: W / 2, top: H * 0.28, width: cw, fontSize: 130 * s, fontFamily: 'Playfair Display', fontStyle: 'italic', fill: '#ffffff' }),
        R({ left: W / 2, top: H * 0.56, originX: 'center', width: 200 * s, height: 3 * s, fill: '#d8b25a' }),
        T('Sábado, 20 de dezembro · 20h00', { left: W / 2, top: H * 0.61, width: cw, fontSize: 40 * s, fill: '#ffffff' }),
        T('Nome do local · Cidade', { left: W / 2, top: H * 0.68, width: cw, fontSize: 34 * s, fill: '#b9bdd6' }),
        T('Confirma a presença até 15/12', { left: W / 2, top: H * 0.8, width: cw, fontSize: 30 * s, fill: '#d8b25a' })
      ] };
    } },
    { name: 'Citação', tags: 'frase quote', build(W, H) {
      const s = Math.min(W, H) / 1000;
      return { bg: '#fbf6ee', objects: [
        T('“', { left: W / 2, top: H * 0.06, width: 300 * s, fontSize: 380 * s, fontFamily: 'Playfair Display', fill: '#e86a3a', lineHeight: 1 }),
        T('A simplicidade é o último grau de sofisticação.', { left: W / 2, top: H * 0.38, width: W * 0.76, fontSize: 70 * s, fontFamily: 'Playfair Display', fontStyle: 'italic', fill: '#2b2420', lineHeight: 1.25 }),
        T('— LEONARDO DA VINCI', { left: W / 2, top: H * 0.75, width: W * 0.76, fontSize: 30 * s, fill: '#8a7f74', charSpacing: 300 })
      ] };
    } },
    { name: 'Apresentação', tags: 'slide capa reunião', build(W, H) {
      const s = Math.min(W, H) / 1000;
      return { bg: '#ffffff', objects: [
        R({ left: 0, top: 0, width: W * 0.05, height: H, fill: grad('#7b3ff2', '#0bb5c9', 'v') }),
        R({ left: W * 0.12, top: H * 0.3, width: 120 * s, height: 10 * s, fill: '#0bb5c9' }),
        T('Título da apresentação', { left: W * 0.12, top: H * 0.34, originX: 'left', textAlign: 'left', width: W * 0.8, fontSize: Math.min(110 * s, W * 0.055), fontFamily: 'Poppins', fontWeight: 700 }),
        T('Subtítulo ou mensagem principal', { left: W * 0.12, top: H * 0.34 + Math.min(110 * s, W * 0.055) * 1.5, originX: 'left', textAlign: 'left', width: W * 0.8, fontSize: 46 * s, fontFamily: 'Poppins', fill: '#5e6573' }),
        T('Nome · Empresa · 2026', { left: W * 0.12, top: H * 0.86, originX: 'left', textAlign: 'left', width: W * 0.8, fontSize: 28 * s, fontFamily: 'Poppins', fill: '#5e6573' })
      ] };
    } },
    { name: 'Serviço técnico', tags: 'avac ar condicionado empresa anúncio', build(W, H) {
      const s = Math.min(W, H) / 1000;
      return { bg: '#f2f7fb', objects: [
        R({ left: 0, top: 0, width: W, height: H * 0.4, fill: grad('#0c6f80', '#0bb5c9', 'h') }),
        T('Instalação e manutenção de ar condicionado', { left: W / 2, top: H * 0.08, width: W * 0.84, fontSize: 74 * s, fontFamily: 'Poppins', fontWeight: 700, fill: '#ffffff', lineHeight: 1.1 }),
        T('✓ Orçamento gratuito\n✓ Técnicos certificados\n✓ Assistência rápida', { left: W * 0.14, top: H * 0.47, originX: 'left', textAlign: 'left', width: W * 0.74, fontSize: 46 * s, fontFamily: 'Poppins', lineHeight: 1.5 }),
        R({ left: 0, top: H * 0.84, width: W, height: H * 0.16, fill: '#0c6f80' }),
        T('Telefone · email · site', { left: W / 2, top: H * 0.92, originY: 'center', width: W * 0.84, fontSize: 36 * s, fontFamily: 'Poppins', fill: '#ffffff' })
      ] };
    } },
    { name: 'Minimal escuro', tags: 'moda coleção elegante', build(W, H) {
      const s = Math.min(W, H) / 1000;
      return { bg: '#0f0f12', objects: [
        R({ left: W / 2, top: H * 0.4, originX: 'center', width: W * 0.2, height: 2 * s, fill: '#ffffff' }),
        T('NOVA COLEÇÃO', { left: W / 2, top: H * 0.5, originY: 'center', width: W * 0.92, fontSize: 88 * s, fontFamily: 'Raleway', fontWeight: 300, charSpacing: 600, fill: '#ffffff' }),
        R({ left: W / 2, top: H * 0.6, originX: 'center', width: W * 0.2, height: 2 * s, fill: '#ffffff' }),
        T('2026', { left: W / 2, top: H * 0.66, width: W * 0.5, fontSize: 30 * s, fontFamily: 'Raleway', charSpacing: 400, fill: '#9a9aa5' })
      ] };
    } },
    { name: 'Black Friday', tags: 'desconto venda saldos', build(W, H) {
      const s = Math.min(W, H) / 1000;
      return { bg: '#111111', objects: [
        R({ left: W / 2, top: H / 2, originX: 'center', originY: 'center', width: W * 0.86, height: H * 0.86, fill: 'transparent', stroke: '#ffde59', strokeWidth: 10 * s, strokeDashArray: [30 * s, 18 * s] }),
        T('BLACK', { left: W / 2, top: H * 0.2, width: W * 0.9, fontSize: 240 * s, fontFamily: 'Bebas Neue', fill: '#ffffff', lineHeight: 0.9 }),
        T('FRIDAY', { left: W / 2, top: H * 0.42, width: W * 0.9, fontSize: 240 * s, fontFamily: 'Bebas Neue', fill: '#ffde59', lineHeight: 0.9 }),
        T('Até 50% de desconto', { left: W / 2, top: H * 0.7, width: W * 0.8, fontSize: 48 * s, fontWeight: 700, fill: '#ffffff' })
      ] };
    } },
    { name: 'Feliz Natal', tags: 'natal festas boas festas postal', build(W, H) {
      const s = Math.min(W, H) / 1000;
      return { bg: grad('#7a0f1d', '#c0172d', 'v'), objects: [
        C({ radius: 6 * s, left: W * 0.15, top: H * 0.15, fill: '#ffffff' }), C({ radius: 9 * s, left: W * 0.82, top: H * 0.22, fill: '#ffffff' }),
        C({ radius: 5 * s, left: W * 0.28, top: H * 0.82, fill: '#ffffff' }), C({ radius: 8 * s, left: W * 0.7, top: H * 0.86, fill: '#ffffff' }),
        C({ radius: 4 * s, left: W * 0.9, top: H * 0.6, fill: '#ffffff' }), C({ radius: 6 * s, left: W * 0.08, top: H * 0.55, fill: '#ffffff' }),
        T('Feliz Natal', { left: W / 2, top: H * 0.3, width: W * 0.9, fontSize: 200 * s, fontFamily: 'Great Vibes', fill: '#ffffff', lineHeight: 1 }),
        T('E UM PRÓSPERO ANO NOVO', { left: W / 2, top: H * 0.56, width: W * 0.9, fontSize: Math.min(34 * s, W * 0.03), fontFamily: 'Montserrat', fontWeight: 600, charSpacing: 250, fill: '#ffde59' }),
        T('da família', { left: W / 2, top: H * 0.67, width: W * 0.8, fontSize: 36 * s, fontFamily: 'Playfair Display', fontStyle: 'italic', fill: '#ffffff' })
      ] };
    } },
    { name: 'Estamos a contratar', tags: 'emprego vaga recrutamento trabalho', build(W, H) {
      const s = Math.min(W, H) / 1000;
      return { bg: '#ffde59', objects: [
        C({ radius: Math.max(W, H) * 0.3, left: W, top: 0, fill: '#0e1318' }),
        T('ESTAMOS A', { left: W * 0.08, top: H * 0.28, originX: 'left', textAlign: 'left', width: W * 0.84, fontSize: 90 * s, fontFamily: 'Poppins', fontWeight: 700 }),
        T('CONTRATAR', { left: W * 0.08, top: H * 0.28 + 100 * s, originX: 'left', textAlign: 'left', width: W * 0.84, fontSize: 150 * s, fontFamily: 'Poppins', fontWeight: 900, lineHeight: 1 }),
        R({ left: W * 0.08, top: H * 0.58, width: W * 0.5, height: 80 * s, rx: 12 * s, ry: 12 * s, fill: '#0e1318' }),
        T('Técnico/a de AVAC', { left: W * 0.08 + 24 * s, top: H * 0.58 + 40 * s, originX: 'left', originY: 'center', textAlign: 'left', width: W * 0.46, fontSize: 38 * s, fontFamily: 'Poppins', fontWeight: 600, fill: '#ffde59' }),
        T('Envia o CV para email@empresa.pt', { left: W * 0.08, top: H * 0.82, originX: 'left', textAlign: 'left', width: W * 0.84, fontSize: 34 * s, fontFamily: 'Poppins' })
      ] };
    } },
    { name: 'Cartão de visita', tags: 'contacto empresa marca', build(W, H) {
      const s = Math.min(W, H) / 1000;
      return { bg: '#ffffff', objects: [
        R({ left: W * 0.62, top: 0, width: W * 0.38, height: H, fill: grad('#7b3ff2', '#0bb5c9', 'v') }),
        T('JR', { left: W * 0.81, top: H * 0.5, originY: 'center', width: W * 0.3, fontSize: 160 * s, fontFamily: 'Montserrat', fontWeight: 900, fill: '#ffffff' }),
        T('Nome Apelido', { left: W * 0.07, top: H * 0.24, originX: 'left', textAlign: 'left', width: W * 0.52, fontSize: 70 * s, fontFamily: 'Montserrat', fontWeight: 700 }),
        T('Cargo · Empresa', { left: W * 0.07, top: H * 0.24 + 90 * s, originX: 'left', textAlign: 'left', width: W * 0.52, fontSize: 36 * s, fontFamily: 'Montserrat', fill: '#7b3ff2' }),
        T('+351 900 000 000\nnome@empresa.pt\nempresa.pt', { left: W * 0.07, top: H * 0.62, originX: 'left', textAlign: 'left', width: W * 0.52, fontSize: 32 * s, fontFamily: 'Montserrat', fill: '#5e6573', lineHeight: 1.4 })
      ] };
    } },
    { name: 'Webinar', tags: 'evento online aula formação', build(W, H) {
      const s = Math.min(W, H) / 1000;
      return { bg: '#0e1318', objects: [
        C({ radius: Math.min(W, H) * 0.42, left: W * 0.5, top: H * 0.5, fill: grad('#7b3ff2', '#0bb5c9'), opacity: 0.25 }),
        R({ left: W / 2, top: H * 0.22, originX: 'center', originY: 'center', width: 260 * s, height: 60 * s, rx: 30 * s, ry: 30 * s, fill: '#0bb5c9' }),
        T('WEBINAR GRÁTIS', { left: W / 2, top: H * 0.22, originY: 'center', width: 260 * s, fontSize: 26 * s, fontFamily: 'Space Grotesk', fontWeight: 700, charSpacing: 150, fill: '#0e1318' }),
        T('Como poupar energia em casa', { left: W / 2, top: H * 0.32, width: W * 0.84, fontSize: 100 * s, fontFamily: 'Space Grotesk', fontWeight: 700, fill: '#ffffff', lineHeight: 1.05 }),
        T('Quinta-feira · 18h30 · Online', { left: W / 2, top: H * 0.7, width: W * 0.8, fontSize: 38 * s, fontFamily: 'Space Grotesk', fill: '#c7c9d1' })
      ] };
    } },
    { name: 'Inauguração', tags: 'abertura loja nova festa', build(W, H) {
      const s = Math.min(W, H) / 1000;
      return { bg: '#fff4e6', objects: [
        C({ radius: Math.min(W, H) * 0.36, left: W / 2, top: H / 2, fill: '#ff914d' }),
        T('Grande', { left: W / 2, top: H * 0.3, width: W * 0.8, fontSize: 110 * s, fontFamily: 'Pacifico', fill: '#ffffff', lineHeight: 1.2 }),
        T('INAUGURAÇÃO', { left: W / 2, top: H * 0.45, width: W * 0.9, fontSize: 100 * s, fontFamily: 'Anton', fill: '#ffffff', charSpacing: 50 }),
        T('Sábado às 10h · Oferta de boas-vindas', { left: W / 2, top: H * 0.6, width: W * 0.6, fontSize: 30 * s, fontWeight: 600, fill: '#ffffff' })
      ] };
    } },
    { name: 'Em branco', tags: 'vazio', build() { return { bg: '#ffffff', objects: [] }; } }
  ];

  const textCombos = [
    { label: '<b style="font:900 22px Montserrat">GRANDE</b><span style="font:400 12px Montserrat;color:#5e6573">título com subtítulo</span>',
      build: s => [T('GRANDE TÍTULO', { left: 0, top: 0, width: 900 * s, fontSize: 110 * s, fontWeight: 900 }),
        T('com subtítulo por baixo', { left: 0, top: 130 * s, width: 900 * s, fontSize: 40 * s, fill: '#5e6573' })] },
    { label: '<span style="font:600 10px Montserrat;letter-spacing:3px;color:#7b3ff2">OFERTA ESPECIAL</span><b style="font:900 28px Montserrat">50% OFF</b>',
      build: s => [T('OFERTA ESPECIAL', { left: 0, top: 0, width: 700 * s, fontSize: 36 * s, charSpacing: 400, fill: '#7b3ff2', fontWeight: 600 }),
        T('50% OFF', { left: 0, top: 50 * s, width: 700 * s, fontSize: 170 * s, fontWeight: 900, lineHeight: 1 })] },
    { label: '<span style="font:italic 400 22px \'Playfair Display\'">Elegante</span><span style="font:500 9px Montserrat;letter-spacing:3px">SERIF + SANS</span>',
      build: s => [T('Elegante', { left: 0, top: 0, width: 800 * s, fontSize: 120 * s, fontFamily: 'Playfair Display', fontStyle: 'italic' }),
        T('SERIF + SANS', { left: 0, top: 150 * s, width: 800 * s, fontSize: 30 * s, charSpacing: 500, fontWeight: 500 })] },
    { label: '<b style="font:400 30px \'Bebas Neue\';letter-spacing:1px">IMPACTO</b><span style="font:400 11px Poppins">texto curto e forte</span>',
      build: s => [T('IMPACTO', { left: 0, top: 0, width: 800 * s, fontSize: 200 * s, fontFamily: 'Bebas Neue', lineHeight: 0.9 }),
        T('texto curto e forte', { left: 0, top: 190 * s, width: 800 * s, fontSize: 38 * s, fontFamily: 'Poppins' })] },
    { label: '<span style="font:400 24px Pacifico;color:#ff5757">Olá Verão</span><span style="font:600 10px Poppins;letter-spacing:2px">FESTA NA PRAIA</span>',
      build: s => [T('Olá Verão', { left: 0, top: 0, width: 800 * s, fontSize: 130 * s, fontFamily: 'Pacifico', fill: '#ff5757' }),
        T('FESTA NA PRAIA', { left: 0, top: 200 * s, width: 800 * s, fontSize: 36 * s, fontFamily: 'Poppins', fontWeight: 600, charSpacing: 300 })] },
    { label: '<span style="font:400 26px \'Great Vibes\'">Obrigado</span><span style="font:italic 400 10px Lora">pela tua confiança</span>',
      build: s => [T('Obrigado', { left: 0, top: 0, width: 800 * s, fontSize: 170 * s, fontFamily: 'Great Vibes' }),
        T('pela tua confiança', { left: 0, top: 200 * s, width: 800 * s, fontSize: 40 * s, fontFamily: 'Lora', fontStyle: 'italic' })] },
    { label: '<b style="font:400 20px \'Permanent Marker\'">Feito à mão</b><span style="font:400 15px Caveat">notas rápidas</span>',
      build: s => [T('Feito à mão', { left: 0, top: 0, width: 800 * s, fontSize: 110 * s, fontFamily: 'Permanent Marker' }),
        T('notas rápidas e descontraídas', { left: 0, top: 150 * s, width: 800 * s, fontSize: 56 * s, fontFamily: 'Caveat' })] },
    { label: '<b style="font:700 18px \'Space Grotesk\'">Tech &amp; Futuro</b><span style="font:400 10px \'Space Grotesk\';color:#0bb5c9">MODERNO · LIMPO</span>',
      build: s => [T('Tech & Futuro', { left: 0, top: 0, width: 800 * s, fontSize: 110 * s, fontFamily: 'Space Grotesk', fontWeight: 700 }),
        T('MODERNO · LIMPO', { left: 0, top: 140 * s, width: 800 * s, fontSize: 34 * s, fontFamily: 'Space Grotesk', fill: '#0bb5c9', charSpacing: 300 })] }
  ];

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
  const svgPoly = (pts, c = '#7b3ff2') => `<svg viewBox="-2 -2 104 104"><polygon points="${ptsAttr(pts)}" fill="${c}"/></svg>`;
  const svgPath = (d, stroke, c = '#7b3ff2') => stroke
    ? `<svg viewBox="-6 -6 112 112"><path d="${d}" fill="none" stroke="#0e1318" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    : `<svg viewBox="-2 -2 104 104"><path d="${d}" fill="${c}" fill-rule="evenodd"/></svg>`;

  const HEART = 'M50 95 L12 56 C-8 36 4 4 30 6 C40 7 46 13 50 21 C54 13 60 7 70 6 C96 4 108 36 88 56 Z';
  const shapes = [
    { name: 'Quadrado', kind: 'rect', svg: '<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="#7b3ff2"/></svg>' },
    { name: 'Quadrado arredondado', kind: 'rect', round: 0.18, svg: '<svg viewBox="0 0 100 100"><rect width="100" height="100" rx="18" fill="#7b3ff2"/></svg>' },
    { name: 'Círculo', kind: 'circle', svg: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="#7b3ff2"/></svg>' },
    { name: 'Triângulo', kind: 'poly', pts: [{ x: 50, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }] },
    { name: 'Estrela', kind: 'poly', pts: star(5, 50, 21) },
    { name: 'Hexágono', kind: 'poly', pts: ngon(6) },
    { name: 'Losango', kind: 'poly', pts: [{ x: 50, y: 0 }, { x: 100, y: 50 }, { x: 50, y: 100 }, { x: 0, y: 50 }] },
    { name: 'Pentágono', kind: 'poly', pts: ngon(5) },
    { name: 'Seta', kind: 'poly', pts: [{ x: 0, y: 30 }, { x: 60, y: 30 }, { x: 60, y: 5 }, { x: 100, y: 50 }, { x: 60, y: 95 }, { x: 60, y: 70 }, { x: 0, y: 70 }] },
    { name: 'Balão de fala', kind: 'path', d: 'M10 5 H90 Q100 5 100 15 V65 Q100 75 90 75 H45 L22 98 L27 75 H10 Q0 75 0 65 V15 Q0 5 10 5 Z' },
    { name: 'Coração', kind: 'path', d: HEART },
    { name: 'Estrela de 8', kind: 'poly', pts: star(8, 50, 34) },
    { name: 'Selo', kind: 'poly', pts: star(16, 50, 43) },
    { name: 'Paralelogramo', kind: 'poly', pts: [{ x: 25, y: 10 }, { x: 100, y: 10 }, { x: 75, y: 90 }, { x: 0, y: 90 }] },
    { name: 'Cruz', kind: 'poly', pts: [{ x: 35, y: 0 }, { x: 65, y: 0 }, { x: 65, y: 35 }, { x: 100, y: 35 }, { x: 100, y: 65 }, { x: 65, y: 65 }, { x: 65, y: 100 }, { x: 35, y: 100 }, { x: 35, y: 65 }, { x: 0, y: 65 }, { x: 0, y: 35 }, { x: 35, y: 35 }] },
    { name: 'Nuvem', kind: 'path', d: 'M25 85 C8 85 0 72 4 60 C8 48 20 46 24 48 C24 30 40 18 56 22 C68 25 74 34 75 42 C90 40 100 52 98 64 C96 78 86 85 76 85 Z' }
  ];
  shapes.forEach(s => { if (!s.svg) s.svg = s.kind === 'path' ? svgPath(s.d) : svgPoly(s.pts); });

  const lines = [
    { name: 'Linha', kind: 'line', svg: '<svg viewBox="0 0 100 100"><line x1="5" y1="50" x2="95" y2="50" stroke="#0e1318" stroke-width="6"/></svg>' },
    { name: 'Linha grossa', kind: 'line', width: 4, svg: '<svg viewBox="0 0 100 100"><line x1="5" y1="50" x2="95" y2="50" stroke="#0e1318" stroke-width="16"/></svg>' },
    { name: 'Tracejado', kind: 'line', dash: true, svg: '<svg viewBox="0 0 100 100"><line x1="5" y1="50" x2="95" y2="50" stroke="#0e1318" stroke-width="6" stroke-dasharray="14 8"/></svg>' },
    { name: 'Pontilhado', kind: 'line', dot: true, svg: '<svg viewBox="0 0 100 100"><line x1="5" y1="50" x2="95" y2="50" stroke="#0e1318" stroke-width="8" stroke-linecap="round" stroke-dasharray="0.1 14"/></svg>' },
    { name: 'Seta', kind: 'pathStroke', d: 'M0 50 H100 M78 30 L100 50 L78 70', svg: svgPath('M0 50 H100 M78 30 L100 50 L78 70', true) },
    { name: 'Seta dupla', kind: 'pathStroke', d: 'M0 50 H100 M78 30 L100 50 L78 70 M22 30 L0 50 L22 70', svg: svgPath('M0 50 H100 M78 30 L100 50 L78 70 M22 30 L0 50 L22 70', true) },
    { name: 'Onda', kind: 'pathStroke', d: 'M0 50 C12 30 25 30 37 50 C50 70 62 70 75 50 C87 30 100 30 100 30', svg: svgPath('M0 50 C12 30 25 30 37 50 C50 70 62 70 75 50 C87 30 100 30 100 30', true) },
    { name: 'Curva', kind: 'pathStroke', d: 'M0 80 Q50 0 100 80', svg: svgPath('M0 80 Q50 0 100 80', true) }
  ];

  const frames = [
    { name: 'Quadrado', shape: 'rect', svg: '<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="#c9cbd3"/></svg>' },
    { name: 'Arredondado', shape: 'rounded', svg: '<svg viewBox="0 0 100 100"><rect width="100" height="100" rx="16" fill="#c9cbd3"/></svg>' },
    { name: 'Círculo', shape: 'circle', svg: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="#c9cbd3"/></svg>' },
    { name: 'Arco', shape: 'arch', svg: '<svg viewBox="0 0 100 100"><path d="M0 100 V50 A50 50 0 0 1 100 50 V100 Z" fill="#c9cbd3"/></svg>' },
    { name: 'Estrela', shape: 'star', svg: svgPoly(star(5, 50, 21), '#c9cbd3') },
    { name: 'Coração', shape: 'heart', svg: svgPath(HEART, false, '#c9cbd3') },
    { name: 'Hexágono', shape: 'hexagon', svg: svgPoly(ngon(6), '#c9cbd3') },
    { name: 'Losango', shape: 'diamond', svg: svgPoly([{ x: 50, y: 0 }, { x: 100, y: 50 }, { x: 50, y: 100 }, { x: 0, y: 50 }], '#c9cbd3') }
  ];
  const frameShapes = { star: star(5, 50, 21), hexagon: ngon(6), diamond: [{ x: 50, y: 0 }, { x: 100, y: 50 }, { x: 50, y: 100 }, { x: 0, y: 50 }], heart: HEART };

  const emojis = '😀 😂 😍 🥰 😎 🤩 🥳 😇 🤔 😴 😭 😡 👍 👏 🙌 🙏 💪 👌 ✌️ 🤝 ❤️ 🧡 💛 💚 💙 💜 🖤 🤍 ⭐ 🌟 ✨ 🔥 💯 ✅ ❌ ⚠️ 📌 📍 📞 📧 💡 🎉 🎁 🎄 🎂 🎈 🏆 🥇 📷 🎵 ☀️ 🌙 ⛄ ❄️ 🌊 🌴 🌸 🍀 🍕 ☕ 🍷 🚗 ✈️ 🏠 🏢 🔧 🛠️ ⚡ 🌡️ 💧 🌱 💰 📈 🛒 ⏰ 📅 🇵🇹'.split(' ');

  const ptEn = {
    casa: 'home house', telefone: 'phone', telemovel: 'device-mobile phone', email: 'mail', correio: 'mail', estrela: 'star', coracao: 'heart',
    pessoa: 'user', pessoas: 'users', utilizador: 'user', carro: 'car', mapa: 'map', localizacao: 'map-pin', local: 'map-pin',
    calendario: 'calendar', relogio: 'clock', tempo: 'clock cloud', sol: 'sun', lua: 'moon', chuva: 'cloud-rain', nuvem: 'cloud',
    neve: 'snowflake', frio: 'snowflake temperature', calor: 'flame sun', fogo: 'flame', agua: 'droplet', ar: 'wind',
    vento: 'wind', temperatura: 'temperature', termometro: 'temperature', ferramenta: 'tool', ferramentas: 'tools',
    chave: 'key', energia: 'bolt battery plug', eletricidade: 'bolt plug', luz: 'bulb', lampada: 'bulb', camara: 'camera',
    foto: 'photo', video: 'video movie', musica: 'music', compras: 'shopping', carrinho: 'shopping-cart', loja: 'building-store',
    dinheiro: 'cash coin', euro: 'currency-euro', cartao: 'credit-card', presente: 'gift', festa: 'confetti balloon',
    natal: 'christmas gift', arvore: 'tree', planta: 'plant', folha: 'leaf', flor: 'flower', animal: 'paw', cao: 'dog',
    gato: 'cat', comida: 'tools-kitchen pizza', cafe: 'coffee', bebida: 'glass cup', livro: 'book', escola: 'school', trabalho: 'briefcase',
    empresa: 'building', edificio: 'building', fabrica: 'building-factory', saude: 'heart-rate medical', medico: 'stethoscope',
    seta: 'arrow', certo: 'check', visto: 'check', errado: 'x', cruz: 'x', mais: 'plus', menos: 'minus', pesquisar: 'search', lupa: 'search',
    definicoes: 'settings', configuracao: 'settings', cadeado: 'lock', seguranca: 'shield', escudo: 'shield',
    aviso: 'alert-triangle', alerta: 'alert', informacao: 'info', pergunta: 'help', mensagem: 'message', chat: 'message',
    partilhar: 'share', gosto: 'thumb-up', mundo: 'world', internet: 'world', wifi: 'wifi', computador: 'device-desktop',
    portatil: 'device-laptop', impressora: 'printer', documento: 'file', ficheiro: 'file', pasta: 'folder', grafico: 'chart',
    estatistica: 'chart', aviao: 'plane', viagem: 'plane luggage', praia: 'beach', montanha: 'mountain',
    bicicleta: 'bike', mota: 'motorbike', camiao: 'truck', entrega: 'truck-delivery', ventoinha: 'propeller', ventilador: 'propeller',
    aquecimento: 'flame temperature', reciclar: 'recycle', ambiente: 'leaf recycle', solar: 'solar-panel', painel: 'solar-panel',
    bateria: 'battery', instagram: 'brand-instagram', facebook: 'brand-facebook', linkedin: 'brand-linkedin',
    whatsapp: 'brand-whatsapp', youtube: 'brand-youtube', tiktok: 'brand-tiktok'
  };

  const photoChips = ['Natureza', 'Escritório', 'Cidade', 'Pessoas', 'Comida', 'Praia', 'Tecnologia', 'Casa', 'Natal', 'Textura'];
  const photoPtEn = { natureza: 'nature', escritorio: 'office', cidade: 'city', pessoas: 'people', comida: 'food', praia: 'beach',
    tecnologia: 'technology', casa: 'house interior', natal: 'christmas', textura: 'texture', montanha: 'mountain',
    flores: 'flowers', flor: 'flower', mar: 'sea', ceu: 'sky', cafe: 'coffee', carro: 'car', festa: 'party', inverno: 'winter',
    verao: 'summer', fundo: 'background', trabalho: 'work', negocio: 'business', engenharia: 'engineering', obra: 'construction' };

  window.JRDATA = { presets, bundled, systemFonts, colors, gradients, templates, textCombos, shapes, lines, frames,
    frameShapes, emojis, ptEn, photoChips, photoPtEn, grad };
})();
