// Gera app/assets: fontes (OFL, via @fontsource) e ícones Tabler (MIT). Corre com: node scripts/build-assets.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'app', 'assets');
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });

const FONTS = {
  'montserrat': 'Montserrat', 'poppins': 'Poppins', 'inter': 'Inter', 'roboto': 'Roboto', 'open-sans': 'Open Sans',
  'lato': 'Lato', 'raleway': 'Raleway', 'nunito': 'Nunito', 'oswald': 'Oswald', 'playfair-display': 'Playfair Display',
  'merriweather': 'Merriweather', 'lora': 'Lora', 'bebas-neue': 'Bebas Neue', 'anton': 'Anton', 'archivo-black': 'Archivo Black',
  'abril-fatface': 'Abril Fatface', 'righteous': 'Righteous', 'lobster': 'Lobster', 'pacifico': 'Pacifico',
  'dancing-script': 'Dancing Script', 'great-vibes': 'Great Vibes', 'caveat': 'Caveat', 'permanent-marker': 'Permanent Marker',
  'amatic-sc': 'Amatic SC', 'comfortaa': 'Comfortaa', 'quicksand': 'Quicksand', 'fredoka': 'Fredoka',
  'josefin-sans': 'Josefin Sans', 'dm-serif-display': 'DM Serif Display', 'space-grotesk': 'Space Grotesk'
};
const WANT = [[300, 'normal'], [400, 'normal'], [700, 'normal'], [900, 'normal'], [400, 'italic'], [700, 'italic']];
let css = '/* Fontes com licença SIL Open Font License, empacotadas via @fontsource */\n';
const list = [];
// Para o PDF vetorial: as mesmas fontes em .woff (o opentype.js não lê .woff2), carregadas só ao exportar.
const pdfFonts = {};
fs.mkdirSync(path.join(out, 'fonts', 'pdf'), { recursive: true });
for (const [pkg, family] of Object.entries(FONTS)) {
  const dir = path.join(root, 'node_modules', '@fontsource', pkg, 'files');
  const weights = new Set();
  for (const [w, st] of WANT) {
    const f = `${pkg}-latin-${w}-${st}.woff2`;
    if (!fs.existsSync(path.join(dir, f))) continue;
    fs.copyFileSync(path.join(dir, f), path.join(out, 'fonts', f));
    css += `@font-face{font-family:"${family}";font-style:${st};font-weight:${w};font-display:block;src:url("fonts/${f}") format("woff2")}\n`;
    if (st === 'normal') weights.add(w);
    const woff = f.replace(/\.woff2$/, '.woff');
    if (fs.existsSync(path.join(dir, woff))) {
      fs.copyFileSync(path.join(dir, woff), path.join(out, 'fonts', 'pdf', woff));
      (pdfFonts[family] ||= {})[`${w}${st}`] = `assets/fonts/pdf/${woff}`;
    }
  }
  list.push({ family, weights: [...weights] });
  const lic = path.join(root, 'node_modules', '@fontsource', pkg, 'LICENSE');
  if (fs.existsSync(lic)) fs.copyFileSync(lic, path.join(out, 'fonts', `${pkg}-LICENSE.txt`));
}
fs.writeFileSync(path.join(out, 'fonts.css'), css);
fs.writeFileSync(path.join(out, 'pdf-fonts.js'), 'window.PDF_FONTS=' + JSON.stringify(pdfFonts) + ';\n');
// Bibliotecas do PDF vetorial (MIT)
for (const [src, dst] of [['svg2pdf.js/dist/svg2pdf.umd.min.js', 'svg2pdf.umd.min.js'], ['opentype.js/dist/opentype.min.js', 'opentype.min.js']]) {
  fs.copyFileSync(path.join(root, 'node_modules', src), path.join(root, 'app', 'vendor', dst));
}

// Ícones
const tdir = path.join(root, 'node_modules', '@tabler', 'icons');
const meta = JSON.parse(fs.readFileSync(path.join(tdir, 'icons.json'), 'utf8'));
const nodesO = JSON.parse(fs.readFileSync(path.join(tdir, 'tabler-nodes-outline.json'), 'utf8'));
const nodesF = JSON.parse(fs.readFileSync(path.join(tdir, 'tabler-nodes-filled.json'), 'utf8'));
const toSvg = nodes => nodes.map(([tag, a]) => `<${tag} ${Object.entries(a).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');
const icons = [];
for (const [name, m] of Object.entries(meta)) {
  const tags = [name.replace(/-/g, ' '), m.category || '', ...(m.tags || [])].join(' ').toLowerCase();
  if (nodesO[name]) icons.push({ n: name, t: tags, s: 'o', d: toSvg(nodesO[name]) });
  if (nodesF[name]) icons.push({ n: name + '-filled', t: tags + ' filled cheio', s: 'f', d: toSvg(nodesF[name]) });
}
fs.writeFileSync(path.join(out, 'icons.js'), 'window.TABLER=' + JSON.stringify(icons) + ';');
fs.copyFileSync(path.join(tdir, 'LICENSE'), path.join(out, 'TABLER-LICENSE.txt'));

// Ícones usados na própria interface
const UI = ['layout-grid', 'category', 'typography', 'cloud-upload', 'photo', 'brush', 'stack-2', 'home', 'arrow-back-up',
  'arrow-forward-up', 'download', 'player-play', 'chevron-down', 'chevron-up', 'chevron-left', 'copy', 'trash', 'lock',
  'lock-open', 'plus', 'minus', 'bold', 'italic', 'underline', 'strikethrough', 'letter-case', 'align-left', 'align-center',
  'align-right', 'align-left-justified', 'line-height', 'sparkles', 'adjustments-horizontal', 'crop', 'flip-horizontal',
  'flip-vertical', 'droplet', 'border-style-2', 'border-radius', 'eye', 'eye-off', 'dots', 'search', 'x', 'check',
  'layers-subtract', 'arrow-up', 'arrow-down', 'file', 'device-floppy', 'folder-open', 'resize', 'maximize', 'zoom-in',
  'grid-dots', 'color-picker', 'palette', 'texture', 'background', 'square-rounded', 'circle', 'pencil', 'highlight',
  'clipboard', 'scissors', 'layers-intersect', 'arrows-maximize', 'layout-align-left', 'layout-align-center',
  'layout-align-right', 'layout-align-top', 'layout-align-middle', 'layout-align-bottom', 'shape', 'opacity', 'link',
  'info-circle', 'sticker', 'mood-smile', 'presentation', 'chevron-right', 'arrows-move', 'rotate-clockwise', 'list'];
const ui = {};
for (const n of UI) if (nodesO[n]) ui[n] = toSvg(nodesO[n]); else console.warn('falta ícone UI', n);
fs.writeFileSync(path.join(out, 'ui-icons.js'), 'window.UI_ICONS=' + JSON.stringify(ui) + ';');
fs.writeFileSync(path.join(out, 'fontlist.js'), 'window.BUNDLED_FONTS=' + JSON.stringify(list) + ';');
console.log('fontes:', list.length, 'ícones:', icons.length, 'ui:', Object.keys(ui).length);
