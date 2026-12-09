# Changelog

Alterações do CANJA (antes JR Studio). Datas no formato AAAA-MM-DD.

## [Por lançar]

### Novo
- **Aberto recentemente:** o ecrã inicial mostra os cinco designs mais recentes em fila, com miniaturas e acesso direto à edição.
- **Margens ao estilo do Word** (Folha › Margens), com os mesmos nomes do Word em português: predefinições **Normal, Estreita, Moderada, Larga e Espelhada**, ou **Personalizadas** com Superior, Inferior, Esquerda, Direita, **Medianiz** e Posição da medianiz.
  - **Margens simétricas** para frente e verso: Esquerda/Direita passam a Interior/Exterior e trocam nas páginas pares.
  - Aparecem como guias tracejadas no ecrã, com a medianiz sombreada. Não são impressas nem exportadas.
  - Aplicam-se a esta página ou a todas, ficam gravadas no ficheiro `.canja`, e as páginas novas ou duplicadas herdam-nas.
- **Apagar o último design do início:** botão ✕ no canto superior direito do cartão «Último design», com confirmação. O ficheiro guardado vai para a Reciclagem na app, e a gravação automática é apagada na app e na web.
- **Barra lateral no início:** acessos a **Criar**, **Início**, **Projetos** e **Modelos**. A barra pode ser recolhida. Em **Projetos**, podes retomar o último design guardado automaticamente ou escolher **Abrir ficheiro** para abrir um design guardado. Em **Modelos**, podes pré-visualizar um modelo e abri-lo como novo design editável.
- **Projetos › Histórico:** galeria local de designs criados ou abertos na CANJA, com miniaturas, pesquisa por nome e agrupamento pela data da última gravação. Abre um design a partir da galeria para continuar a trabalhar nele, tanto na aplicação instalada como na web. A última gravação automática da versão anterior também entra no histórico, mesmo quando abres a CANJA a partir de um ficheiro.
- **Ligar IA na aplicação instalada:** inicia um servidor MCP local e abre a instalação da ligação no VS Code ou no Cursor. Inclui configuração para Claude Code, Codex e outros clientes MCP por HTTP. A IA pode ler, criar, editar, gravar e exportar designs e gerir páginas, modelos e elementos.

### Corrigido
- Em «Aberto recentemente», todos os cartões têm um botão para apagar o respetivo design com confirmação, tanto no Início como em Projetos.
- Em «Criar» e «Configurar folha», os cartões das normas de papel seguem a unidade selecionada. Em píxeis, indicam a conversão a 96 dpi e preenchem os campos com as dimensões convertidas.
- Ao abrir ou criar outro design com alterações por guardar, a CANJA pergunta se queres guardar, continuar sem guardar ou cancelar.
- Os ficheiros legados `.jrstudio` abrem para edição. Ao guardar, a CANJA cria um ficheiro `.canja` e preserva o original.
- Desfazer e refazer mantêm o histórico de cada página ao navegar e reordenar páginas.
- O botão ✕ de apagar o último design fica branco em repouso e fica vermelho ao passar o rato.

## [1.2.0] — 2026-12-09

### Novo
- **PDF vetorial** (por omissão): texto convertido em contornos com as fontes incluídas, formas, gradientes e imagens nítidos a qualquer escala, ficheiros mais leves. Sombras, texto curvo, fontes do sistema e caracteres que as fontes não têm entram como imagem de alta resolução no sítio certo. A opção «Imagem de alta resolução» continua disponível.
- **Folha em mm ou px.** Ao criar um design, o painel «Tamanho personalizado» aceita milímetros ou píxeis, com resolução de 72, 150 ou 300 dpi. Nas folhas muito grandes a resolução é ajustada sozinha (lado máximo de 16 000 px).
- **Normas de papel pela tabela oficial da HP** («Worldwide Media and Paper Sizes»), agrupadas como a HP: ISO 216, ANSI, ARCH, JIS e DIN 476, mais o grupo **Ecrã** com os tamanhos para redes sociais.
- **Orientação** em ícones (ao alto / horizontal), ao estilo do diálogo de impressão da HP.
- **Botão «Folha» dentro do editor** (também em Ficheiro → Configurar folha…, Ctrl+Shift+P), como as propriedades do documento no Inkscape:
  - mudar o tamanho, a unidade, a norma e a orientação a meio do trabalho;
  - **aplicar a esta página ou a todas as páginas**;
  - manter o tamanho real do conteúdo ou ajustá-lo à nova folha.
- **Cada página com o seu tamanho** (por exemplo A4 + A3 horizontal no mesmo design), com uma etiqueta do tamanho em cada página.
- **Réguas em mm** à volta da página e barra de baixo com norma · mm · dpi.
- **Exportação:** menu por ordem alfabética **DXF · JPG · PDF · PNG · SVG**, com as opções de cada formato.
  - **PDF no tamanho real** (A1 → 594 × 841 mm), uma página do PDF por página do design, cada uma com o seu tamanho.
  - **DXF** (AutoCAD R12, em mm, 1:1), com layers FOLHA, FORMAS, LINHAS, TEXTO e ICONES; acentos preservados; as imagens não passam (é mostrado um aviso).
  - **SVG em mm.**
  - **«Tamanho de saída»** no PDF e no DXF: a folha do design ou qualquer norma, com o design encaixado ao centro.
- **Versão web** no GitHub Pages: https://raposojmpr-a11y.github.io/canja/
- Os designs passam a ser guardados como **`.canja`**; os `.jrstudio` continuam a abrir.
- Testes automáticos (`npm test`): conversões mm/px/pt, normas, tamanho do PDF e DXF válido.

### Alterado
- Nome da app, do pacote e do repositório: **CANJA** (`raposojmpr-a11y/canja`). O README explica o nome («Porquê CANJA?»).
- O `appId` e a pasta de dados mantêm-se, para a nova versão atualizar a instalação existente sem perder a gravação automática.
- O repositório passou a público, com licença MIT.

### Corrigido
- O PDF saía com o tamanho físico errado (um A4 dava ~656 × 928 mm).

## [1.1.0 — revisão] — 2026-12-07

### Novo
- Marca CANJA no editor e no instalador, com o logótipo azul e branco.
- Instaladores para Windows x86, x64 e ARM64 e versão portátil universal.
- Abrir documentos PDF e gráficos SVG pelo comando Abrir.

### Corrigido
- Texto curvo (arco ao abrir/desfazer, caixa ajustada ao texto).
- Recorte de imagens rodadas e de imagens com filtros.
- Alinhar, distribuir, ordenar e transparência com seleção múltipla.
- Perda de conteúdo ao mudar de página ou desfazer depressa.
- Zoom limitado às dimensões que o canvas suporta; pré-visualizações das páginas reutilizadas.
- Variantes das fontes em texto, grupos e estilos.
- Tamanho do PDF e exportação de todas as páginas em SVG.
- Recursos de imagem sem duplicados e gravação automática atómica.
- Marcador de colagem e arrasto de imagens para molduras.

### Segurança
- Permissões, navegação e acesso a ficheiros restringidos no Electron; designs validados e referências externas descartadas nos SVG.

## [1.1.0] — 2026-12-07
- Interface ao estilo Canva: barra lateral, barra contextual, barra flutuante sobre a seleção e menu do botão direito.

## [1.0.0] — 2026-12-07
- Primeira versão: editor de design offline para Windows (Electron + Fabric.js), com modelos, texto, formas, ícones, fotos, várias páginas e exportação PNG/JPG/SVG/PDF.
