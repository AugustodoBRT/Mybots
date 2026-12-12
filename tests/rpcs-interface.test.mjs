import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { createUi } from '../pc/ui.mjs';
import { DESKTOP_METHODS, SYNC_METHODS } from '../supervisor/link.mjs';
import { noteMethods } from '../supervisor/notes.mjs';
import { memoryMethods } from '../supervisor/person-memory.mjs';
import { goalMethods } from '../supervisor/goals.mjs';

const require = createRequire(new URL('../mobile/package.json', import.meta.url));
const { parse } = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const root = new URL('../', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');
const names = source => [...source.matchAll(/['"]([\w.]+)['"]/g)].map(match => match[1]);

// Exceções por canal. O teste também falha quando uma restrição é removida ou a chamada some.
const phoneOnly = {
  'backup.create': 'Cópia integral gravada no aparelho e gerenciada pelo app local.',
  'backup.list': 'Inventário dos backups locais.',
  'backup.read': 'Leitura integral dos dados pessoais no backup.',
  'backup.restore': 'Substitui dados locais a partir de uma cópia integral.',
  'computer.pair': 'O supervisor do celular lê o QR e inicia seu pareamento.',
  'computer.forget': 'Desfaz o pareamento do supervisor do celular.',
  'connectors.install': 'Instala código do pacote de conectores do app Android.',
  'connectors.status': 'Verificação do pacote antes da instalação local.',
  'device.timezone': 'A configuração vem do aparelho que roda o supervisor.',
  'environment.get': 'Diagnóstico local inclui informações do ambiente do supervisor.',
  'history.read': 'Pode ler históricos privados do Claude e do Codex fora do MyBots.',
  'history.sources': 'Enumera históricos de outras IAs no aparelho.',
  'negotiation.save': 'Pode autorizar o bot a fechar negócios dentro do mandato.',
  'negotiation.cancel': 'Altera o mandato local de negociação.',
  'outbox.ack': 'Só o app que exibe a notificação do supervisor local confirma a entrega.',
  'phone.control': 'Transfere o controle físico do Android pelo app local.',
  'secrets.unlock': 'Recebe a chave nativa do cofre do celular.'
};

function literals(node) {
  if (node?.type === 'StringLiteral') return [node.value];
  if (node?.type === 'ConditionalExpression') return [...literals(node.consequent), ...literals(node.alternate)];
  if (node?.type === 'SpreadElement') return literals(node.argument);
  if (node?.type === 'ArrayExpression') return literals(node.elements[0]);
  return [];
}

function appCalls() {
  const found = new Map();
  function scan(file) {
    const ast = parse(read(file), { sourceType: 'unambiguous', plugins: ['jsx'] });
    traverse(ast, {
      'CallExpression|OptionalCallExpression'({ node }) {
        // As chamadas indiretas (change, mutate, onRoutine etc.) passam o nome como
        // argumento ao manipulador. O nome também pode vir numa escolha entre dois RPCs.
        const callee = node.callee.name;
        if (['openAppSettings', 'webRead', 'webWrite'].includes(callee)) return;
        for (const method of literals(node.arguments[0])) {
          if (/^[a-z]+\.[a-z]+(?:\.[a-z]+)*$/i.test(method) || method === 'auth') {
            if (!found.has(method)) found.set(method, []);
            found.get(method).push(`${file}:${node.loc.start.line}`);
          }
        }
      }
    });
  }
  function walk(directory) {
    for (const entry of readdirSync(new URL(directory + '/', root), { withFileTypes: true })) {
      if (entry.isDirectory() && !['assets', 'node_modules', 'vendor'].includes(entry.name)) walk(directory + '/' + entry.name);
      if (entry.isFile() && /\.[cm]?js$/.test(entry.name)) scan(directory + '/' + entry.name);
    }
  }
  walk('mobile');
  return found;
}

test('RPCs usados pelo app existem no supervisor ou na ponte e respeitam cada canal', () => {
  const supervisor = read('supervisor/index.mjs');
  const ui = read('pc/ui.mjs');
  const local = new Set([...names([...supervisor.matchAll(/case '[\w.]+'/g)].join(' ')), ...noteMethods, ...memoryMethods, ...goalMethods, 'auth']);
  const pcHandlers = new Set(names([...ui.matchAll(/method === '[\w.]+'/g)].join(' ')));
  const remoteDenied = new Set(names(ui.match(/ws\.remote && \[([^\]]+)\]\.includes\(method\)/)?.[1] || ''));
  const desktop = new Set([...DESKTOP_METHODS, ...pcHandlers]);
  desktop.delete('passwords.sync');
  const remote = new Set([...DESKTOP_METHODS, ...pcHandlers].filter(method => !remoteDenied.has(method)));
  const calls = appCalls();
  assert.ok(remoteDenied.has('desktop.pair') && remoteDenied.has('desktop.source'), 'A janela e o acesso remoto têm permissões diferentes.');
  for (const method of ['routine.confirm', 'routine.preferences', 'routine.runs', 'notes.archive', 'notes.remove']) {
    assert.ok(calls.has(method), `Chamada indireta de ${method} ausente da auditoria.`);
  }
  assert.ok(local.has('passwords.sync') && remote.has('passwords.sync') && !desktop.has('passwords.sync'),
    'O app pareado sincroniza o cofre nativo. A janela do PC não usa esta ponte.');
  const problems = [];
  for (const [method, sites] of calls) {
    const at = sites[0];
    if (method === 'auth') continue; // Tratado na abertura do socket; o canal pareado comprova a identidade antes.
    if (!local.has(method) && !pcHandlers.has(method)) problems.push(`${at} ${method}: sem implementação`);
    if (!local.has(method) && !method.startsWith('desktop.')) problems.push(`${at} ${method}: falta no celular`);
    if (!desktop.has(method) && !phoneOnly[method] && method !== 'passwords.sync') problems.push(`${at} ${method}: falta na janela do PC`);
    if (!remote.has(method) && !phoneOnly[method] && !remoteDenied.has(method)) problems.push(`${at} ${method}: falta no app remoto`);
  }
  for (const method of Object.keys(phoneOnly)) {
    if (!calls.has(method) || !local.has(method) || desktop.has(method) || remote.has(method)) problems.push(`Reveja a exceção de ${method}: ${phoneOnly[method]}`);
  }
  for (const method of DESKTOP_METHODS) {
    if (!local.has(method) || SYNC_METHODS.includes(method)) problems.push(`${method}: método inválido na lista do PC`);
  }
  assert.deepEqual(problems, []);
});

test('a ponte do PC encaminha as chamadas corrigidas e mantém as restrições remotas', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-rpc-'));
  const token = 'a'.repeat(64);
  const tokenFile = join(directory, 'token');
  await writeFile(tokenFile, token);
  const ui = createUi({ tokenFile, local: () => ({
    session: async () => ({ call: async method => method, close() {} })
  }) });
  t.after(async () => { await ui.close(); await rm(directory, { recursive: true, force: true }); });

  const connect = async remote => {
    const socket = new EventEmitter();
    socket.readyState = 1;
    socket.send = raw => socket.emit('reply', JSON.parse(raw));
    socket.terminate = () => { socket.readyState = 3; socket.emit('close'); };
    ui.serve(socket, { remote });
    const call = async (method, params) => {
      const answer = once(socket, 'reply');
      socket.emit('message', JSON.stringify({ id: 1, method, params }));
      return (await answer)[0];
    };
    if (!remote) assert.deepEqual((await call('auth', { token })).result, { ok: true });
    return call;
  };

  const desktop = await connect(false), remote = await connect(true);
  for (const call of [desktop, remote]) {
    for (const method of [
      'routine.confirm', 'routine.preferences', 'routine.runs', 'feed.get', 'feed.instructions', 'feed.less',
      'notices.list', 'notices.read', 'tour.show', 'library.save_reply'
    ]) assert.equal((await call(method)).result, method);
    for (const method of ['backup.read', 'history.read', 'secrets.unlock', 'negotiation.save', 'passwords.export']) {
      assert.match((await call(method)).error, /só pode ser feito no celular/);
    }
  }
  assert.match((await remote('desktop.pair')).error, /só pode ser feito no computador/);
  assert.match((await desktop('passwords.sync')).error, /só pode ser feito pelo celular/);
  assert.equal((await remote('passwords.sync')).result, 'passwords.merge');
});
