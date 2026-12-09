# Prompt de implementação: folha em mm, normas e exportação

> ✅ **Executado a 09/12/2026** (PR #3 e seguintes, versão 1.2.0). Ver `CHANGELOG.md`. Fica como registo do pedido original.

Para usar no Claude Code depois do rebranding para CANJA (09/12/2026). Se for antes, trocar `canja` por `jr-studio`.

```text
Repositório: raposojmpr-a11y/canja (app Electron + Fabric.js 5.3 + jsPDF 2.5, antes "JR Studio").
Lê primeiro docs/PLANO-impressao-plotter.md: é a especificação. Implementa as secções 4, 5, 5.1, 6 (pontos 1, 2, 4, 6) e 7. O PDF vetorial (6.3), a sangria e as marcas de corte (6.5) ficam para uma fase 2: deixa só a opção na interface, desativada com a indicação "em breve".

1) Criar design novo (ecrã inicial, inspirado no "Tamanho personalizado" do Canva)
- Botão roxo "Criar design" que abre o painel "Tamanho personalizado".
- Seletor de unidade com dois botões: "Milímetros (mm)" e "Píxeis (px)". Ao mudar de unidade, converte os valores a 150 dpi.
- Campos Largura × Altura e um botão para rodar (trocar L/A).
- Validação inline: 10–5000 mm ou 50–30000 px.
- Miniatura da folha à proporção, com info: nome · L × A mm · "150 dpi · W × H px" · "PDF em tamanho real". Em px: equivalente em mm a 150 dpi + "Ideal para ecrã e redes".
- Secção com o título "Normas" (apenas "Normas", sem falar em plotter nem HP Click). Cartões em grelha de 2 colunas: A0 841×1189, A1 594×841, A2 420×594, A3 297×420, A4 210×297, B1 707×1000, ANSI E 863,6×1117,6, ARCH D 609,6×914,4 mm. Um "Ver mais" mostra o resto da secção 4 (série B completa, ANSI A–E, ARCH A–E, 2A0).
- Botão "Criar design novo".
- Os presets atuais em px (redes sociais, etc.) continuam como estão.

2) Modelo de documento
- Cada página passa a ter size = { w_mm, h_mm, dpi }. Os px do canvas são derivados: px = mm / 25,4 × dpi (150 por omissão nos designs em mm).
- Designs criados em px ficam com dpi 96 e mm calculados.
- Compatibilidade: ficheiros .jrstudio sem "size" abrem como dpi 96.
- Remove o limite fixo de 8000 px no documento. Usa zoom de visualização no ecrã e, na exportação acima do limite de canvas do Chromium, renderiza em mosaico (tiles).
- No editor: réguas em mm quando o design é em mm, e uma barra de estado com "A1 · 594 × 841 mm · 150 dpi · zoom N %".

3) Menu de exportação
- Drop-down por ordem alfabética: DXF · JPG · PDF · PNG · SVG (o JPG mantém-se).
- Cada formato mostra só as suas opções (ver secção 7 do plano). O botão diz "Exportar <FORMATO>".
- PDF: jsPDF com unit 'mm' e format [w_mm, h_mm] por página (cada página pode ter tamanho diferente). Nunca usar px_scaling. Mostra "Página N: L × A mm (norma)" e avisa se as imagens ficarem abaixo de ~100 dpi efetivos.
- SVG: width/height em mm e viewBox em px.
- DXF (novo): R2000 ASCII, mm, escala 1:1, eixo Y invertido. Rect/linha/polígono → LWPOLYLINE, círculo/elipse → CIRCLE/ELLIPSE, path → polilinha aproximada, texto → MTEXT, uma layer DXF por camada do CANJA. As imagens raster são ignoradas com aviso. Usa dxf-writer (MIT) ou um gerador próprio; acrescenta-o ao THIRD_PARTY_NOTICES.md.

4) Testes e entrega
- Testes em node para as conversões mm↔px, para o tamanho das páginas do PDF (lê o MediaBox: A0 tem de dar 2383,94 × 3370,39 pt) e para um DXF mínimo válido.
- Confirma que um .jrstudio antigo abre sem erros.
- Faz capturas de ecrã (Playwright/Electron) do painel "Criar design", do editor com uma folha A1 e do menu de exportação com o PDF e o DXF selecionados, e guarda-as em docs/capturas/.
- Trabalha num ramo feat/folha-mm-exportacao e abre um PR com as capturas na descrição. Não faças merge sem eu ver.
- Interface toda em português de Portugal, sentence case.
- Atualiza o README (funcionalidades) e marca no PLANO o que ficou feito e o que fica para a fase 2.
```
