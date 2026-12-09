# CANJA

Editor de design offline, para Windows (x86, x64 e ARM64). Construído com Electron + Fabric.js.

## Porquê CANJA?

O nome soa a «Canva», a ferramenta que inspirou a aplicação, e é também a canja, a sopa portuguesa de sempre: simples, caseira e reconfortante. É isso que o CANJA quer ser — um editor de design descomplicado, que funciona no teu computador, sem conta nem internet.

## Funcionalidades
- Interface do editor: barra lateral (Design, Elementos, Texto, Carregar, Fotos, Desenhar, Fundo, Camadas), barra contextual, barra flutuante sobre a seleção e menu do botão direito
- 16 tamanhos prontos + tamanho personalizado em **mm ou px**, com as **Normas** de papel (ISO A/B, ANSI, ARCH); 13 modelos que se adaptam ao tamanho
- Réguas em mm e tamanho real na barra de baixo nos designs em mm
- **Folha** (no editor, ou Ctrl+Shift+P): muda o tamanho, a unidade e a norma do design a meio do trabalho, como as propriedades do documento no Inkscape; mantém o tamanho real do conteúdo ou ajusta-o à nova folha
- PDF e DXF podem sair numa norma diferente da folha (o design é encaixado ao centro)
- Páginas empilhadas com título, mover, duplicar, eliminar; grelha de páginas; modo Apresentar
- Texto com 30 fontes Google incluídas (offline) + fontes do Windows, efeitos (sombra, elevar, contorno, oco, néon, fundo, falha, eco) e texto curvo
- Formas, linhas, ~6 900 ícones Tabler pesquisáveis (também em português), emojis e molduras de imagem
- Imagens: carregar/arrastar/colar, fotografias Creative Commons (Openverse), filtros, ajustes, recortar (duplo clique), forma, definir como fundo
- Painel de cores com cores do documento, gradientes e conta-gotas
- Guias inteligentes entre objetos, alinhar/distribuir, posição exata, transparência, bloquear, agrupar, copiar/colar estilo
- Desenho livre (caneta e marcador)
- Desfazer/refazer, atalhos, gravação automática
- Exportar **DXF** (CAD, mm, 1:1), JPG, **PDF vetorial no tamanho real** (imprime a 100 % no HP Click ou noutro plotter), PNG (fundo transparente opcional) e **SVG em mm**; ficheiros `.canja` (os antigos `.jrstudio` continuam a abrir)

## Usar no browser

Versão web, sem instalar nada: https://raposojmpr-a11y.github.io/canja/

## Instalar ou usar sem instalação

Para usar o mesmo executável em Windows x86 (32 bits), x64 (Intel/AMD de 64 bits) ou ARM64 (por exemplo, Surface com Snapdragon), descarrega o artefacto `CANJA-Portatil-Windows`, extrai-o e abre `CANJA-<versão>-Portatil.exe`. A gravação automática fica em `CANJA-dados`, junto ao executável.

No separador **Actions**, abre a execução de «Instalador Windows» e descarrega o instalador da arquitetura do teu PC:
- `CANJA-<versão>-arm64-Instalador.exe`: instalador para Surface com Snapdragon (ARM64)
- `CANJA-<versão>-x64-Instalador.exe`: instalador para PCs Intel/AMD com Windows de 64 bits
- `CANJA-<versão>-ia32-Instalador.exe`: instalador para PCs com Windows de 32 bits

Para criar uma release com os instaladores: `git tag v1.0.0 && git push --tags`.

## Importar ficheiros

- Para abrir um PDF exportado do Canva, escolhe **Abrir ficheiro** e seleciona o PDF. Cada página é importada como fundo, sobre o qual podes acrescentar elementos.
- Podes abrir um SVG como design ou arrastá-lo para um design aberto. As formas vetoriais suportadas pelo Fabric.js ficam disponíveis para edição.

## Ligar apps de IA

Na aplicação instalada, clica em **Ligar IA** no início ou no editor. O botão ativa o servidor MCP local. Escolhe **Abrir VS Code** ou **Abrir Cursor** e confirma a instalação se o cliente pedir. Para o **Claude Code**, copia o comando e executa-o no terminal. Para o **Codex**, copia o bloco para o `config.toml` e reabre a sessão. Outros clientes locais podem usar **Copiar configuração HTTP**.

O servidor fica disponível no mesmo computador enquanto a CANJA estiver aberta e a ligação ativa. A configuração contém a chave de acesso, que deve ficar no cliente local. Podes usar **Desligar IA** a qualquer momento. A edição web do GitHub Pages não serve esta ligação local.

As ferramentas MCP permitem consultar, criar e editar designs, acrescentar texto, formas, ícones e molduras, aplicar modelos, gerir páginas e elementos, desfazer e refazer, guardar e exportar. A CANJA apresenta os seus diálogos habituais para escolher um ficheiro ou pasta.

## Desenvolvimento
```
npm install
npm start
npm run dist:arm64   # em Windows
npm run dist:portable # portátil universal para Windows
```

## Atalhos
Ctrl+Z / Ctrl+Y desfazer/refazer · Ctrl+C / Ctrl+V / Ctrl+D copiar/colar/duplicar · Ctrl+G agrupar · Ctrl+A selecionar tudo · Del eliminar · setas mover (Shift = 10 px) · Ctrl+S guardar · Ctrl+O abrir · Ctrl+roda zoom · Ctrl+0 ajustar

## Recursos
Os ícones e as fontes são gerados a partir dos pacotes npm com `node scripts/build-assets.js`. Ver `THIRD_PARTY_NOTICES.md`.
