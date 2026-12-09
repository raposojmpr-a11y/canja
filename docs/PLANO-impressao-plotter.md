# Plano: exportação para plotter (HP Click) e folha com medidas livres

Estado (09/12/2026): **fase 1 feita e publicada** (versão 1.2.0). Histórico das alterações em `CHANGELOG.md`; capturas em `docs/capturas/`.

### ✅ Feito
- [x] Criar design em mm ou px, com resolução 72/150/300 dpi (ajustada sozinha nas folhas muito grandes, lado máximo 16 000 px).
- [x] Normas de papel pela tabela oficial da HP: ISO 216 · ANSI · ARCH · JIS · DIN 476, mais «Ecrã». O HP Click foi a referência para a **base de dados das normas**, não para imprimir (decisão do João, 09/12).
- [x] Orientação ao alto / horizontal em ícones, ao estilo do diálogo de impressão da HP.
- [x] Botão «Folha» dentro do editor (Ctrl+Shift+P), como no Inkscape: mudar o tamanho a meio do trabalho, mantendo o tamanho real do conteúdo ou ajustando-o.
- [x] Tamanho por página e «Aplicar a: esta página / todas as páginas».
- [x] Tamanho físico exato guardado em cada página (`size`: `width`, `height`, `dpi`, `unit`, `mm`); ficheiros antigos abrem como antes.
- [x] PDF no tamanho real (jsPDF em mm), com páginas de tamanhos diferentes.
- [x] SVG em mm.
- [x] PDF vetorial (svg2pdf.js + opentype.js): texto em contornos; sombras, texto curvo e fontes do sistema como imagem de alta resolução.
- [x] DXF R12 (AC1009) em mm, 1:1 — escolhido em vez do R2000 por abrir em mais programas; texto como TEXT (alinhamento respeitado), acentos como \U+XXXX; layers por tipo (FOLHA, FORMAS, LINHAS, TEXTO, ICONES).
- [x] Menu de exportação DXF · JPG · PDF · PNG · SVG, com «Tamanho de saída» (folha ou qualquer norma) no PDF e no DXF.
- [x] Réguas em mm e barra de estado com norma · mm · dpi.
- [x] Testes (`npm test`) e capturas de ecrã.
- [x] Versão web no GitHub Pages (https://raposojmpr-a11y.github.io/canja/).

### ⏳ Por fazer (fase 2)
- [x] ✅ Margens ao estilo do Word (guias no ecrã, simétricas, medianiz).
- [ ] Sangria e marcas de corte (as opções já aparecem no menu, desativadas).
- [ ] Mosaico para folhas acima de 16 000 px (hoje baixa-se o dpi).
- [ ] Abrir um DXF exportado no LibreCAD e no SketchUp e confirmar.

Registado em 08/12/2026, a pedido do João: o Canva não permite exportar PDF para plotter com as medidas pretendidas.

## 1. Problema atual (v1.1.0)

Verificado em `app/editor.js` e `app/data.js`:

1. **Só há píxeis.** O tamanho personalizado (`#customW` / `#customH`) aceita apenas valores de 50 a 8000 px. Não há mm, cm nem polegadas.
2. **O PDF sai com o tamanho físico errado.** `new jsPDF({ unit: 'px', format: [W(), H()], hotfixes: ['px_scaling'] })` converte 1 px em 0,75 pt (96 dpi).
   Por isso o preset «Documento A4» (2480 × 3508 px, pensado a 300 dpi) gera uma página de ~656 × 928 mm em vez de 210 × 297 mm.
3. **O PDF é rasterizado.** Cada página é exportada como JPEG (`renderJSONToURL(..., 'jpeg', 0.93)`). O texto e os vetores perdem-se, e não há sangria nem marcas de corte.
4. **O limite de 8000 px é baixo para grande formato.** A 300 dpi, 8000 px dão apenas ~677 mm (nem um A1 ao alto).

## 2. Objetivo

- Exportar PDF com o **tamanho físico exato**, pronto a abrir no **HP Click** (ou em qualquer driver DesignJet) e imprimir a 100 %, sem "ajustar à página".
- Ter **presets de folha** com as normas de papel (ISO A/B, ANSI, ARCH) e larguras de rolo comuns.
- Permitir **criar uma folha com as medidas que se quiser**, em mm/cm/in, como no Inkscape e no LibreCAD.

## 3. Referência: HP Click

- Software gratuito da HP para enviar trabalhos para DesignJet e PageWide XL (Windows e macOS), com pré-visualização real e deteção de erros.
- Formatos aceites: PDF, JPEG, TIFF, DWF, HP-GL/2 e PNG, incluindo PDF com várias páginas de tamanhos diferentes.
- Faz nesting (encaixa vários ficheiros no rolo), rotação automática e redimensionamento de página. Usa o Adobe PDF Print Engine.
- O que interessa ao CANJA: o HP Click **lê o tamanho de página do PDF**. Se o PDF tiver o tamanho físico certo, imprime à escala real. Um PDF multipágina com páginas de tamanhos diferentes (por exemplo A0 + A1 + A3) também é suportado, por isso cada página do CANJA deve poder ter o seu tamanho.
- Fonte: https://www.hp.com/uk-en/printers/large-format/click.html

## 4. Presets a incluir (categoria «Normas»)

**Atualização 09/12/2026 (decisão do João):** o HP Click era a referência para a *base de dados das normas*, não para imprimir. A lista da app passou a seguir a tabela oficial da HP «Worldwide Media and Paper Sizes» (https://support.hp.com/us-en/document/bpq04022), organizada como a HP: **ISO 216, ANSI, ARCH, JIS e DIN 476** (inclui ANSI F, ARCH E2/E3, JIS B0–B4 e C0–C4). As tabelas abaixo ficam como histórico.

Na interface aparecem só como **«Normas»**. São normas de papel (ISO 216, ANSI, ARCH), não são exclusivas de plotter nem do HP Click.

Todas as medidas em mm, largura × altura ao alto. Cada preset deve ter um botão para rodar para horizontal.

### ISO 216 – Série A
| Nome | mm |
|---|---|
| A0 | 841 × 1189 |
| A1 | 594 × 841 |
| A2 | 420 × 594 |
| A3 | 297 × 420 |
| A4 | 210 × 297 |
| 2A0 (opcional) | 1189 × 1682 |

### ISO 216 – Série B
| Nome | mm |
|---|---|
| B0 | 1000 × 1414 |
| B1 | 707 × 1000 |
| B2 | 500 × 707 |
| B3 | 353 × 500 |
| B4 | 250 × 353 |

### ANSI (engenharia, EUA)
| Nome | in | mm |
|---|---|---|
| ANSI A (Letter) | 8,5 × 11 | 215,9 × 279,4 |
| ANSI B (Ledger) | 11 × 17 | 279,4 × 431,8 |
| ANSI C | 17 × 22 | 431,8 × 558,8 |
| ANSI D | 22 × 34 | 558,8 × 863,6 |
| ANSI E | 34 × 44 | 863,6 × 1117,6 |

### ARCH (arquitetura, EUA)
| Nome | in | mm |
|---|---|---|
| ARCH A | 9 × 12 | 228,6 × 304,8 |
| ARCH B | 12 × 18 | 304,8 × 457,2 |
| ARCH C | 18 × 24 | 457,2 × 609,6 |
| ARCH D | 24 × 36 | 609,6 × 914,4 |
| ARCH E1 | 30 × 42 | 762 × 1066,8 |
| ARCH E | 36 × 48 | 914,4 × 1219,2 |

### Larguras de rolo comuns (para «rolo com comprimento livre»)
- 24 in (610 mm), 36 in (914 mm), 42 in (1067 mm), 44 in (1118 mm)
- 594 mm (A1/A2), 841 mm (A0/A1), 1000 mm (B0/B1)

Referências: HP Large Format, «Understanding plotter printer paper sizes» (https://largeformat.hp.com/uk/blog/understanding-plotter-printer-paper-sizes); tabelas de tamanhos dos manuais Canon imagePROGRAF, para confirmar ISO B e ANSI em mm.

## 5. Folha com medidas livres (inspirado no Inkscape e no LibreCAD)

- **Inkscape:** em Ficheiro → Propriedades do documento, escolhe-se um tamanho da lista (ISO, ANSI, ARCH…) ou introduz-se largura/altura com a unidade (mm, cm, in, pt, px). A escala do documento mantém-se separada. É este o modelo a seguir.
- **LibreCAD:** em Preferências do desenho atual → Papel, escolhe-se o formato ou «Personalizado», com a orientação e as unidades. A pré-visualização de impressão mostra a folha à escala.

Interface proposta para o CANJA:
- Diálogo «Tamanho da folha» com:
  - Lista de presets (secção 4) + «Personalizado».
  - Largura × Altura + unidade (`mm` | `cm` | `in` | `px`).
  - Orientação (ao alto / horizontal / trocar).
  - **DPI de trabalho** (72 / 150 / 300; por omissão 150 para grande formato), só para a resolução do canvas e das imagens rasterizadas.
  - Sangria opcional (por exemplo 3 mm) e marcas de corte opcionais.
  - Opção «Rolo»: largura fixa (preset de rolo) e comprimento livre.
- Também acessível em Design → «Redimensionar folha», para mudar o tamanho de um design que já existe.

### 5.1 Criar design novo (objetivo confirmado pelo João, 08/12/2026)

No ecrã inicial, ao criar um design novo, há três formas de definir a folha, como no «Tamanho personalizado» do Canva:

1. **Normas:** presets da secção 4 (ISO A/B, ANSI, ARCH, rolos), ao alto ou na horizontal.
2. **Personalizado em mm** (também cm/in): largura × altura físicas + DPI de trabalho.
3. **Personalizado em píxeis:** como hoje, para ecrã e redes sociais. O tamanho físico é calculado pelo DPI (por omissão 96).

Regra de ouro: **o PDF exporta sempre no tamanho real da folha.** Uma folha de 841 × 1189 mm sai como uma página PDF de 841 × 1189 mm, pronta a imprimir a 100 % no HP Click.

## 6. Alterações técnicas previstas

1. **Modelo de documento:** guardar o tamanho físico por página em `doc.pages[i].size = { w_mm, h_mm, dpi }`. `W()`/`H()` em px passam a ser derivados: `px = mm / 25,4 × dpi`. Manter a compatibilidade com os ficheiros `.jrstudio` antigos (sem `size` → assumir 96 dpi).
2. **Exportação PDF com tamanho real:** `new jsPDF({ unit: 'mm', format: [w_mm, h_mm] })` e `pdf.addPage([w_mm, h_mm], orient)` por página, com tamanhos que podem ser diferentes. Colocar a imagem a `0, 0, w_mm, h_mm`.
3. **PDF vetorial (fase 2):** exportar cada página com `canvas.toSVG()` e convertê-lo para PDF com `svg2pdf.js` (MIT, funciona com o jsPDF), para o texto e as formas ficarem vetoriais. Manter o modo raster como alternativa para efeitos que o SVG não suporta (filtros, sombras complexas).
4. **Limite de tamanho:** deixar de usar o limite fixo de 8000 px no documento. Usar uma escala de visualização no ecrã e renderizar a exportação em mosaico (tiles) quando ultrapassar o limite de canvas do Chromium (~16 384 px por lado / ~268 MP).
5. **Sangria e marcas de corte:** aumentar o MediaBox com a sangria e desenhar as marcas fora do TrimBox. Se o jsPDF não suportar TrimBox/BleedBox diretamente, ver `pdf-lib` (MIT) para o pós-processamento.
6. **Verificação:** ao exportar, mostrar «Página 1: 841 × 1189 mm (A0)» e avisar se as imagens ficarem abaixo de ~100 dpi efetivos ao tamanho real.
7. **Testes manuais:** abrir no HP Click um A0, um A1 horizontal, um ARCH D e um rolo de 914 × 2500 mm; confirmar o tamanho na pré-visualização e imprimir a 100 %.

## 7. Menu de exportação (pedido do João, 08/12/2026)

- O tipo de ficheiro escolhe-se num **drop-down ordenado alfabeticamente**: **DXF · JPG · PDF · PNG · SVG**.
  (O João confirmou que o JPG, que já existe, se mantém.)
- Cada formato mostra apenas as opções que lhe dizem respeito:
  - **DXF:** unidades (mm por omissão) e escala 1:1 com o tamanho da folha; camadas do CANJA → layers DXF.
  - **JPG / PNG:** escala/DPI; PNG com fundo transparente.
  - **PDF:** tamanho real (mm), raster/vetorial, sangria e marcas de corte.
  - **SVG:** tamanho em mm (`width="…mm"`, `viewBox` em px).
- **Exportação DXF (nova):**
  - Converter os objetos Fabric para entidades DXF (retângulos/linhas/polígonos → `LWPOLYLINE`, círculos/elipses → `CIRCLE`/`ELLIPSE`, caminhos → polilinhas aproximadas ou `SPLINE`, texto → `MTEXT`).
  - Coordenadas em mm com o eixo Y invertido (no DXF, Y cresce para cima).
  - Imagens raster: ignorar com aviso, ou exportar só o contorno.
  - Biblioteca candidata: `dxf-writer` (MIT), ou um gerador próprio (o formato ASCII R12/R2000 é simples).
  - Validar abrindo o DXF no LibreCAD e no plugin DXF do SketchUp (ClaudeCAD).
- **Entrega:** mostrar ao João capturas de ecrã do novo menu de exportação e dos ficheiros gerados (PDF no HP Click, DXF no LibreCAD) antes de fechar a tarefa.

## 8. Fora de âmbito (por agora)

- Exportação HP-GL/2.
- Gestão de cor CMYK / perfis ICC.
- Nesting dentro do CANJA (o HP Click já o faz).
