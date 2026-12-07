# JR Studio

Editor de design tipo Canva, offline, para Windows (ARM64 e x64). Construído com Electron + Fabric.js.

## Funcionalidades
- Tamanhos prontos (Instagram, Story, A4, A3, apresentação 16:9, cartão de visita…) e tamanho personalizado
- Modelos que se adaptam ao tamanho do design
- Texto, formas, linhas, ícones e imagens (carregar, arrastar ou colar com Ctrl+V)
- Fundo com cor, gradiente ou imagem
- Várias páginas, camadas, agrupar, bloquear, alinhar, guias de centro e margens
- Desfazer/refazer, atalhos de teclado, gravação automática
- Exportar PNG, JPG, SVG e PDF multipágina; guardar/abrir ficheiros `.jrstudio`

## Instalar
Na aba **Actions** → última execução de «Instalador Windows» → artefacto `JR-Studio-Windows`:
- `JR-Studio-<versão>-arm64.exe`: instalador para Surface com Snapdragon (ARM64)
- `JR-Studio-<versão>-x64.exe`: instalador para PCs Intel/AMD
- `.zip`: versão portátil (descompactar e correr `JR Studio.exe`)

Para criar uma release com os instaladores: `git tag v1.0.0 && git push --tags`.

## Desenvolvimento
```
npm install
npm start
npm run dist:arm64   # em Windows
```

## Atalhos
Ctrl+Z / Ctrl+Y desfazer/refazer · Ctrl+C / Ctrl+V / Ctrl+D copiar/colar/duplicar · Ctrl+G agrupar · Ctrl+A selecionar tudo · Del eliminar · setas mover (Shift = 10 px) · Ctrl+S guardar · Ctrl+O abrir · Ctrl+roda zoom · Ctrl+0 ajustar
