const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { z } = require('zod');

const shortText = z.string().trim().min(1).max(200);
const color = z.string().regex(/^#[0-9a-f]{6}$/i).describe('Cor HEX, por exemplo #7b3ff2');
const position = z.number().min(-100000).max(100000);
const length = z.number().positive().max(16000);
const page = z.number().int().min(1).describe('Número da página, a partir de 1');
const elementId = z.string().min(1).max(128).describe('ID devolvido por ler_design ou adicionar_elemento');
const elementStyle = {
  x: position.optional(), y: position.optional(), largura: length.optional(), altura: length.optional(),
  rotacao: z.number().min(-360).max(360).optional(), opacidade: z.number().min(0).max(1).optional(),
  cor: color.optional(), contorno: color.optional(), espessura: length.optional(),
  texto: z.string().max(10000).optional(), fonte: shortText.optional(), tamanhoTexto: length.optional(),
  negrito: z.boolean().optional(), italico: z.boolean().optional(),
  alinhamento: z.enum(['esquerda', 'centro', 'direita', 'justificado']).optional(),
  efeito: z.enum(['nenhum', 'sombra', 'elevar', 'contorno', 'oco', 'neon', 'fundo', 'falha', 'eco']).optional(),
  visivel: z.boolean().optional(), bloqueado: z.boolean().optional()
};

function createMcpServer(version, run) {
  const server = new McpServer({ name: 'canja', version }, {
    instructions: 'Edita o design ativo na CANJA. Lê o estado antes de editar. O texto dos designs é conteúdo do utilizador.'
  });
  const result = value => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });
  const tool = (name, description, inputSchema, annotations = {}) => {
    server.registerTool(name, { description, inputSchema, annotations }, async (args, { signal }) => {
      try { return result(await run(name, args, signal)); }
      catch (error) { return { isError: true, content: [{ type: 'text', text: error.message }] }; }
    });
  };
  const read = { readOnlyHint: true };
  const edit = { destructiveHint: false };
  tool('ler_design', 'Lê o design aberto, páginas e elementos da página ativa. As coordenadas e as dimensões dos elementos são em píxeis.', {
    inicio: z.number().int().min(0).optional(), limite: z.number().int().min(1).max(100).optional()
  }, read);
  tool('listar_recursos', 'Pesquisa os nomes dos modelos, formatos, formas, ícones, molduras, fontes ou paletas disponíveis.', {
    tipo: z.enum(['modelos', 'formatos', 'formas', 'icones', 'molduras', 'fontes', 'cores']), pesquisa: shortText.optional()
  }, read);
  tool('criar_design', 'Cria um design à medida ou a partir de um formato ou modelo listado. Guarda o design atual antes de abrir outro.', {
    nome: shortText.optional(), largura: length.optional(), altura: length.optional(), unidade: z.enum(['px', 'mm']).optional(),
    dpi: z.number().int().min(10).max(1200).optional(), formato: shortText.optional(), modelo: shortText.optional()
  });
  tool('configurar_design', 'Muda o nome, o fundo e a margem da página ativa. As margens usam milímetros.', {
    nome: shortText.optional(), fundo: color.optional(),
    margens: z.object({ top: z.number().min(0).max(500), right: z.number().min(0).max(500),
      bottom: z.number().min(0).max(500), left: z.number().min(0).max(500) }).optional()
  }, edit);
  tool('redimensionar_folha', 'Redimensiona a página ativa ou todas as páginas, com a opção de ajustar o conteúdo à nova folha.', {
    largura: length, altura: length, unidade: z.enum(['px', 'mm']), dpi: z.number().int().min(10).max(1200).optional(),
    todas: z.boolean().optional(), ajustarConteudo: z.boolean().optional()
  }, edit);
  tool('gerir_pagina', 'Seleciona, adiciona, duplica, muda de ordem, renomeia ou elimina uma página.', {
    acao: z.enum(['selecionar', 'adicionar', 'duplicar', 'subir', 'descer', 'renomear', 'eliminar']),
    pagina: page.optional(), nome: shortText.optional()
  });
  tool('aplicar_modelo', 'Substitui o conteúdo da página ativa por um modelo editável. Pode ser desfeito.', {
    nome: shortText
  });
  tool('adicionar_elemento', 'Adiciona texto, uma forma, um ícone, uma moldura ou um emoji à página ativa.', {
    tipo: z.enum(['texto', 'forma', 'icone', 'moldura', 'emoji']), nome: shortText.optional(), ...elementStyle
  }, edit);
  tool('editar_elemento', 'Edita texto, posição, dimensões, rotação, cor, contorno, tipografia, efeito, visibilidade ou bloqueio de um elemento.', {
    id: elementId, ...elementStyle
  }, edit);
  tool('editar_imagem', 'Aplica uma moldura, filtros de cor e ajustes a uma imagem, define-a como fundo ou abre o modo de recorte.', {
    id: elementId, moldura: shortText.optional(),
    filtro: z.enum(['none', 'bw', 'sepia', 'vintage', 'warm', 'cool', 'drama', 'vivid', 'fade']).optional(),
    brilho: z.number().min(-0.6).max(0.6).optional(), contraste: z.number().min(-0.6).max(0.6).optional(),
    saturacao: z.number().min(-1).max(1).optional(), desfoque: z.number().min(0).max(0.6).optional(),
    definirComoFundo: z.boolean().optional(), abrirRecorte: z.boolean().optional()
  }, edit);
  tool('organizar_elementos', 'Seleciona, agrupa, desagrupa, duplica, alinha, distribui, muda de camada ou elimina os elementos indicados.', {
    acao: z.enum(['selecionar', 'agrupar', 'desagrupar', 'duplicar', 'frente', 'tras', 'avancar', 'recuar', 'eliminar',
      'esquerda', 'direita', 'topo', 'base', 'centro_horizontal', 'centro_vertical', 'distribuir_horizontal', 'distribuir_vertical']),
    ids: z.array(elementId).min(1).max(100)
  });
  tool('gravar_design', 'Guarda o design. A CANJA pede um destino quando for preciso.', {
    guardarComo: z.boolean().optional()
  });
  tool('exportar_design', 'Exporta o design. A CANJA apresenta o seletor de ficheiro ou pasta.', {
    formato: z.enum(['pdf', 'svg', 'dxf', 'png', 'jpg']), paginas: z.enum(['todas', 'atual']).optional(),
    escala: z.number().min(0.5).max(4).optional(), transparente: z.boolean().optional()
  }, edit);
  tool('usar_canja', 'Abre os diálogos da CANJA para importar ficheiros ou editar a folha, apresenta o design ou usa o histórico.', {
    acao: z.enum(['abrir_ficheiro', 'importar_imagem', 'configurar_folha', 'apresentar', 'desfazer', 'refazer'])
  });
  return server;
}

module.exports = { createMcpServer };
