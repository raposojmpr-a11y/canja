# Handover para o Codex — botão ✕ para apagar o projeto (ecrã inicial)

Repositório: https://github.com/raposojmpr-a11y/canja (ramo `main`)
App: Electron + Fabric.js 5.3. A versão web (GitHub Pages) é publicada a partir de `app/`.
Língua da interface e dos commits: português de Portugal.

## O que o João quer

No ecrã inicial, o cartão **«Último design»** (`#continueBox`) tem de ter um botão **✕** que **apaga mesmo o projeto**, e não só o tira da lista.

- **Posição:** canto **superior direito** do cartão, por dentro, com cerca de 8 px de margem.
- **Estilo:** como o fecho do macOS ou do Canva. Um círculo pequeno (≈ 22–24 px) com um ✕ fino.
  - Em repouso é cinzento claro e discreto.
  - Ao passar o rato fica vermelho, com o ✕ branco ou escuro.
  - Não pode parecer um botão nativo do sistema, com caixa cinzenta e borda (ver «Estado atual»).
- **Ação:** pede confirmação e apaga o projeto.

## Estado atual (commit `bebcb59`) e o problema

Já existe uma primeira versão:

- **`app/index.html`:**
  - `#btnForget`, que tem a classe `continue-x` e o ícone `data-ic="x"`;
  - a camada de confirmação `#forgetAsk`, com os botões `#forgetNo` e `#forgetYes`.
- **`app/style.css`:** `.continue-x`, `.continue-ask` e `.btn.danger`, no fim do bloco `.continue`.
- **`app/editor.js`:**
  - `clearAutosave()`, junto a `readAutosave()`;
  - em `showHome()`, os handlers `#btnForget`, `#forgetNo` e `#forgetYes`.
- **`main.js` / `preload.js`:** IPC `autosave-clear` → `native.autosaveClear()`.

Os testes Playwright com o servidor local passaram. **No browser do João, na versão publicada, o ✕ aparece à esquerda, com aspeto nativo, e não faz nada.** É sintoma de **cache**: o `index.html` novo carregou com o `style.css` e o `editor.js` antigos. Os ficheiros são pedidos sem versão (`style.css`, `editor.js`). Confirmar primeiro com Ctrl+F5 e, de seguida, corrigir na raiz:

1. **Quebrar a cache.** Acrescentar `?v=<versão>` a todos os `<link>` e `<script>` locais de `app/index.html`. A versão vem do `package.json`, ou do hash do commit no workflow `pages.yml`, por exemplo com um `sed` antes do upload. Na app Electron não faz mal.
2. **Tornar o botão robusto.** Mesmo que o CSS falhe, o botão não deve ficar no fluxo do flex: colocá-lo **depois** do `<img>` e do bloco de texto no HTML. Garantir `position:absolute; top:8px; right:8px` e `.continue{position:relative}`.

## O que «apagar o projeto» deve fazer

- **App Electron:**
  - Se o design tiver ficheiro (`filePath` no JSON da gravação automática, campo `d.filePath`), enviar esse `.canja` para a **Reciclagem** com `shell.trashItem(filePath)`. Nunca usar `fs.rm`: assim pode ser recuperado.
  - Apagar também a gravação automática (`autosave.jrstudio` em `userData`, através do IPC `autosave-clear`, que já existe).
  - Criar um IPC novo, por exemplo `trash-design`, que:
    - aceita só caminhos `.canja`, `.jrstudio` ou `.json`;
    - valida que o ficheiro existe;
    - devolve `true`/`false`.
  - O caminho tem de vir da gravação automática lida pelo processo principal, nunca de texto livre do renderer. Em alternativa, validar a extensão e `path.resolve`.
- **Versão web:** apaga `localStorage['jrstudio-autosave']`, como hoje. Não há ficheiro para apagar.
- **Texto da confirmação** (camada dentro do cartão, sem `confirm()` nativo):
  - com ficheiro: «Apagar "Nome do design"? O ficheiro vai para a Reciclagem.» [Cancelar] [Apagar];
  - sem ficheiro (web ou nunca guardado): «Apagar "Nome do design"? Esta ação não pode ser anulada.» [Cancelar] [Apagar].
- **Depois de apagar:**
  - esconder o cartão;
  - mostrar o toast «Projeto apagado»;
  - pôr `doc = null` (já está), para a gravação automática não o voltar a criar ao regressar ao início;
  - limpar `autosaveTimer` (já está em `clearAutosave`).

## Como testar

1. `npm test` (testes de unidade de `units.js`).
2. **Web:**
   - `python3 -m http.server -d app`;
   - criar um design, recarregar e confirmar que o ✕ está no canto superior direito com estilo circular;
   - Cancelar mantém o cartão;
   - Apagar esconde o cartão e, depois de recarregar, continua escondido (`localStorage` vazio).
3. **Electron:**
   - guardar um design como `.canja`, voltar ao início e apagar;
   - o ficheiro tem de estar na Reciclagem e a gravação automática tem de ter desaparecido.
4. Publicar e confirmar a versão web **sem** Ctrl+F5 (a quebra de cache tem de funcionar).

## Ao terminar

- Juntar uma linha ao `CHANGELOG.md`, secção «Por lançar», a substituir a do «Remover o último design».
- Fazer o commit em português e o push para `main`. O workflow `pages.yml` publica a versão web.
