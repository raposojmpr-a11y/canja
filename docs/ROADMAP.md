# Roadmap do CANJA

Ideias para versões futuras, a partir de projetos livres parecidos (pesquisa de 09/12/2026).
A parte de impressão (folha em mm, normas, PDF em tamanho real, DXF) está em `PLANO-impressao-plotter.md`.

## Próximas funcionalidades

| # | Estado | Funcionalidade | Inspiração | Notas |
|---|---|---|---|---|
| 1 | ⏳ Em parte | Redimensionamento mágico: adaptar um design existente a outro tamanho/norma (ex.: A1 → A0, A4 → story) | Doory | Escalar e reposicionar os objetos pela proporção. Opção «criar cópia» ou «alterar este». Já existe «Folha» com «Ajustar o conteúdo à nova folha» (09/12); falta reposicionar os elementos de forma inteligente. |
| 2 | ⏳ | Códigos QR (texto/URL, cor, margem) como elemento vetorial | Doory | Biblioteca `qrcode` (MIT). Exporta vetorial em SVG/PDF/DXF. |
| 3 | ⏳ | Máscaras de imagem (imagem dentro de forma ou texto) | Doory | `clipPath` do Fabric.js. Complementa as molduras que já existem. |
| 4 | ⏳ | Sangria e marcas de corte no PDF (fase 2 do plano de impressão) | Doory | Estudar a implementação antes de fazer. |
| 5 | ⏳ | Remoção de fundo offline | Doory Offline | Modelo local (RMBG/U²-Net, ONNX). Sem APIs pagas. |
| 6 | ⏳ | Brand Kit local (cores, fontes, logótipos guardados) | Canva Pro | Ficheiro JSON local. |
| 7 | ⏳ | Melhorar o recorte de imagem e o menu de contexto | ajpgtech/design-editor (MIT) | Comparar com o que o CANJA já tem. |
| 8 | ⏳ | Painel de modelos e pesquisa de elementos | LidoJS, kenvinlu/canva-editor | Só referência de interface (React, sem Fabric). |
| 9 | ✅ Feito (09/12) | Versão web (GitHub Pages) para usar sem instalar | — | https://raposojmpr-a11y.github.io/canja/ — guardar e exportar por descarga do browser. |
| 10 | ⏳ | Botão para mudar a app para inglês na hora (PT ⇄ EN), sem reiniciar | — | Botão na barra de cima (ex.: «PT · EN»). Passar todos os textos da interface (`index.html`, `editor.js`, menus, avisos, normas, nomes das margens, `main.js`) para um dicionário `app/i18n/pt.json` + `en.json` e uma função `t('chave')`. Ao trocar, atualizar os textos no DOM sem perder o trabalho aberto. Guardar a escolha (`localStorage` na web, definições na app). Começar pelo idioma do sistema. Os nomes das normas (A4, ANSI…) não mudam; as margens do Word passam a Normal/Narrow/Moderate/Wide/Mirrored. Rever também o README em inglês. |
| 11 | ⏳ | Início mais limpo: o painel «Tamanho personalizado» sai do ecrã inicial e fica só um botão **«Criar canvas»**; o painel (mm/px, orientação, resolução, normas) abre só depois de carregar no botão | — | Reutilizar o `sizePanel()` que já existe numa janela, como a «Folha» do editor. Junta também os dois sítios de escolher tamanho (grelha de predefinições + painel), que hoje aparecem os dois no início. |

Legenda: ✅ feito · ⏳ por fazer. O que já foi feito está detalhado em `CHANGELOG.md`.

## Licenças a respeitar

- **Doory:** Attribution Assurance License. Se for usado código dele, é preciso creditar o autor e manter a licença e o NOTICE no `THIRD_PARTY_NOTICES.md`.
- **ajpgtech/design-editor:** MIT. Basta manter o aviso de copyright.
- **LidoJS / kenvinlu/canva-editor:** confirmar a licença antes de copiar o que quer que seja.
- **Canva:** só inspiração de experiência de uso. Nunca usar o nome, o logótipo, os modelos ou as imagens deles.

## Referências

- Doory: https://github.com/shaongitbd/doory
- ajpgtech/design-editor: https://github.com/ajpgtech/design-editor
- LidoJS: https://github.com/javascriptclassic/canva-clone
- kenvinlu/canva-editor: https://github.com/kenvinlu/canva-editor
- vue-fabric-editor (referência original do CANJA): https://github.com/nihaojob/vue-fabric-editor
