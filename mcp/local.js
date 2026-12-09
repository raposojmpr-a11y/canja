const http = require('node:http');
const { randomBytes, timingSafeEqual } = require('node:crypto');
const { readFile, writeFile, rename } = require('node:fs/promises');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const { createMcpServer } = require('./server');

const host = '127.0.0.1';
const maxBodySize = 1024 * 1024;

async function settingsFrom(file) {
  try {
    const settings = JSON.parse(await readFile(file, 'utf8'));
    if (Number.isInteger(settings?.port) && settings.port > 0 && settings.port <= 65535 &&
        /^[a-f0-9]{64}$/.test(settings.token)) return settings;
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
  }
  return { port: 0, token: randomBytes(32).toString('hex') };
}

function reply(response, status, message) {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32000, message } }));
}

function createLocalMcp({ file, version, run }) {
  let httpServer = null;
  let configuration = null;
  let changing = Promise.resolve();
  const status = () => ({ ativo: Boolean(configuration) });

  async function start() {
    if (configuration) return status();
    const settings = await settingsFrom(file);
    const expectedToken = Buffer.from('Bearer ' + settings.token);
    const onRequest = async (request, response) => {
      if (request.headers.host !== host + ':' + settings.port || request.headers.origin) {
        reply(response, 403, 'Origem recusada');
        return;
      }
      if (request.url !== '/mcp') { reply(response, 404, 'Endpoint desconhecido'); return; }
      const auth = Buffer.from(request.headers.authorization || '');
      if (auth.length !== expectedToken.length || !timingSafeEqual(auth, expectedToken)) {
        response.setHeader('WWW-Authenticate', 'Bearer');
        reply(response, 401, 'Ligação CANJA não autorizada');
        return;
      }
      if (request.method !== 'POST') {
        response.setHeader('Allow', 'POST');
        reply(response, 405, 'Método não suportado');
        return;
      }
      let transport, server;
      try {
        const chunks = [];
        let size = 0;
        for await (const chunk of request.iterator({ destroyOnReturn: false })) {
          size += chunk.length;
          if (size > maxBodySize) {
            response.setHeader('Connection', 'close');
            reply(response, 413, 'Pedido demasiado grande');
            return;
          }
          chunks.push(chunk);
        }
        let body;
        try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
        catch { reply(response, 400, 'Pedido JSON inválido'); return; }
        transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
        server = createMcpServer(version, run);
        response.once('close', () => { server.close().catch(console.error); });
        await server.connect(transport);
        await transport.handleRequest(request, response, body);
      } catch (error) {
        console.error('MCP CANJA', error);
        if (!response.headersSent) reply(response, 500, 'Erro na ligação CANJA');
        else response.end();
      }
    };
    const listener = http.createServer(onRequest);
    listener.requestTimeout = 15000;
    try {
      await new Promise((resolve, reject) => {
        listener.once('error', reject);
        listener.listen(settings.port, host, resolve);
      });
      settings.port = listener.address().port;
      const temporary = file + '.tmp';
      await writeFile(temporary, JSON.stringify(settings), { mode: 0o600 });
      await rename(temporary, file);
    } catch (error) {
      listener.close();
      if (error.code === 'EADDRINUSE') throw new Error('A porta MCP da CANJA já está ocupada. Fecha a outra aplicação e tenta novamente.');
      throw error;
    }
    httpServer = listener;
    configuration = { url: 'http://' + host + ':' + settings.port + '/mcp', headers: { Authorization: expectedToken.toString() } };
    return status();
  }

  function stop() {
    configuration = null;
    const listener = httpServer;
    httpServer = null;
    if (!listener) return status();
    return new Promise(resolve => {
      listener.close(() => resolve(status()));
      listener.closeAllConnections();
    });
  }

  const queue = operation => {
    const next = changing.then(operation);
    changing = next.catch(() => {});
    return next;
  };
  return { status, start: () => queue(start), stop: () => queue(stop), connection: () => configuration };
}

module.exports = { createLocalMcp };
