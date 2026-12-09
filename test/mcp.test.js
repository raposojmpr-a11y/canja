const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { createLocalMcp } = require('../mcp/local');

test('ligação MCP local autenticada, com dois clientes e reativação no mesmo endereço', async t => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'canja-mcp-'));
  const calls = [];
  const service = createLocalMcp({
    file: path.join(temp, 'config.json'),
    version: '1.2.0',
    run(name, args) {
      calls.push(name);
      return args;
    }
  });
  const first = new Client({ name: 'primeiro', version: '1.0.0' });
  const second = new Client({ name: 'segundo', version: '1.0.0' });
  t.after(async () => {
    await first.close();
    await second.close();
    await service.stop();
    await fs.rm(temp, { recursive: true, force: true });
  });

  await service.start();
  const { url, headers } = service.connection();
  const noToken = await fetch(url, { method: 'POST' });
  assert.equal(noToken.status, 401);
  await noToken.body.cancel();
  const browser = await fetch(url, { method: 'POST', headers: { ...headers, Origin: 'https://example.test' } });
  assert.equal(browser.status, 403);
  await browser.body.cancel();

  const transport = () => new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } });
  await first.connect(transport());
  await second.connect(transport());
  assert.ok((await first.listTools()).tools.some(tool => tool.name === 'criar_design'));

  const bad = await first.callTool({ name: 'editar_elemento', arguments: { id: 'a', cor: 'vermelho' } });
  assert.equal(bad.isError, true);
  assert.deepEqual(calls, []);

  const result = await second.callTool({ name: 'editar_elemento', arguments: { id: 'a', cor: '#ff0000' } });
  assert.deepEqual(JSON.parse(result.content[0].text), { id: 'a', cor: '#ff0000' });
  assert.deepEqual(calls, ['editar_elemento']);

  await service.stop();
  await assert.rejects(() => fetch(url));
  await service.start();
  assert.deepEqual(service.connection(), { url, headers });
});
