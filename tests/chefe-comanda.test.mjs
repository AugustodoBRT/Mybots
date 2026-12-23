import './isolate-accounts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Database } from '../supervisor/database.mjs';
import { Queue } from '../supervisor/queue.mjs';
import { Rooms } from '../supervisor/rooms.mjs';
import { Team } from '../supervisor/team.mjs';
import { Tools } from '../supervisor/tools.mjs';
import { toolArguments } from '../supervisor/tool-policy.mjs';
import { CHIEF_TEXT, promptFor } from '../mobile/local.js';

const model = (provider, name, extra = {}) => ({ provider, model: name, displayName: name, efforts: ['medium'], defaultEffort: 'medium', ...extra });
const CATALOG = [model('claude', 'opus', { isDefault: true }), model('claude', 'haiku'), model('codex', 'gpt-6.2-sol', { isDefault: true }), model('codex', 'gpt-6-luna')];
const chiefSelection = { provider: 'claude', model: 'opus', reasoningEffort: 'medium' };

function setup(t, execute) {
  const dir = mkdtempSync(join(tmpdir(), 'mybots-comanda-'));
  const db = new Database(dir), tools = new Tools(db);
  const chief = db.create({ name: 'Lua', isChief: true, access: 'full' }, chiefSelection);
  const queue = new Queue(db, async (bot, prompt, options) => {
    const bridgeId = randomUUID(); tools.context(options.tools.token, bridgeId, true);
    return execute(bot, prompt, (name, args = {}) => tools.callMcp(options.tools.token, { name, args, bridgeId, callId: randomUUID() }));
  }, tools);
  const rooms = new Rooms(db, { schedule: () => queue.schedule() }); queue.rooms = rooms;
  const team = tools.team = new Team(db, { rooms, schedule: () => queue.schedule(), catalog: () => CATALOG, createBot: (data, selection) => db.create(data, selection) });
  queue.on('changed', change => { if (change?.event === 'task.done') team.settled(change.taskId); });
  t.after(async () => { await queue.close(); db.close(); rmSync(dir, { recursive: true, force: true }); });
  return { db, chief, queue, team, tools };
}
const until = async check => { for (let n = 0; n < 400; n++) { if (check()) return; await new Promise(resolve => setTimeout(resolve, 10)); } assert.fail('Estado esperado não chegou.'); };

test('numa chamada só o Chefe cria o auxiliar, passa a tarefa, fica livre e volta com o resultado', async t => {
  const prompts = [], ran = [];
  const { db, chief, queue } = setup(t, async (bot, prompt, call) => {
    ran.push([bot.name, bot.provider, bot.model]);
    if (bot.name === 'Clara') return { text: 'Achei três notebooks.' };
    prompts.push(prompt);
    if (prompt.includes('[Retorno automático da equipe]')) return { text: 'A Clara achou três opções.' };
    const made = await call('team_create_bot', { name: 'Clara', instructions: 'Pesquisadora: compara preços.', task: 'Ache notebooks até R$ 3.000.' });
    assert.equal(made.created, true); assert.ok(made.taskId);
    return { text: 'Pedi à Clara, já volto.' };
  });
  db.enqueue(chief.id, randomUUID(), 'Pesquisa notebooks pra mim', chiefSelection); queue.schedule();
  await until(() => db.latest(chief.id, 'assistant')?.text === 'A Clara achou três opções.');
  const clara = db.bots().find(bot => bot.name === 'Clara');
  assert.equal(clara.createdBy, chief.id);
  assert.deepEqual([clara.provider, clara.model], ['codex', 'gpt-6-luna'], 'econômico, na IA menos usada pela equipe');
  assert.deepEqual([clara.fallback.provider, clara.fallback.model], ['claude', 'haiku'], 'se o limite acabar, outra IA continua');
  assert.match(prompts[0], /Sua equipe agora: ninguém ainda/);
  assert.match(prompts[1], /- Clara: Pesquisadora: compara preços\. \(livre\)/);
  assert.deepEqual(ran.map(item => item[0]), ['Lua', 'Clara', 'Lua']);
});

test('auxiliar que já existe recebe a tarefa em vez de dar erro, e cada bot novo nasce com uma cor livre', async t => {
  const { db, chief, team } = setup(t, async () => ({ text: 'ok' }));
  const run = { botId: chief.id, taskId: randomUUID() };
  team.create(run, { name: 'Clara', instructions: 'Pesquisa' }, chief);
  const again = team.create(run, { name: 'clara', task: 'Veja isso' }, chief);
  assert.equal(again.reused, true); assert.ok(again.taskId);
  assert.equal(db.bots().filter(bot => bot.name.toLowerCase() === 'clara').length, 1);
  for (const name of ['Beto', 'Nina', 'Téo']) team.create(run, { name }, chief);
  const colors = db.bots().filter(bot => !bot.isChief && bot.createdBy).map(bot => bot.face.color);
  assert.equal(new Set(colors).size, 4);
});

test('o MyBots escolhe o modelo: econômico por padrão, forte quando o Chefe diz que é difícil, e foge da IA quase no limite', async t => {
  const { db, team } = setup(t, async () => ({ text: 'ok' }));
  assert.equal(team.defaultSelection({ provider: 'claude' }).model, 'haiku');
  assert.equal(team.defaultSelection({ provider: 'claude' }, { power: 'strong' }).model, 'opus');
  assert.equal(team.defaultSelection().provider, 'codex');
  db.run('INSERT INTO metadata VALUES(?,?)', 'limits.codex', JSON.stringify({ plan: 'plus', windows: [{ key: 'week', used: 97, resetsAt: new Date(Date.now() + 86400000).toISOString() }] }));
assert.equal(team.defaultSelection().provider, 'claude');
});

test('só o Chefe cria já passando tarefa, e o pedido é validado', async t => {
  const { db, team } = setup(t, async () => ({ text: 'ok' }));
  const helper = db.create({ name: 'Sol' }, chiefSelection);
  assert.throws(() => team.create({ botId: helper.id, taskId: 'x' }, { name: 'Novo', task: 'oi' }, helper), /Só o Chefe/);
  assert.throws(() => toolArguments('team.create_bot', { name: 'A', power: 'max' }), /power/);
  assert.deepEqual(toolArguments('team.create_bot', { name: 'A', power: 'strong', task: 'Faça' }), { name: 'A', instructions: '', power: 'strong', task: 'Faça' });
});

test('o texto do Chefe manda comandar e não traz o freio dos outros bots', () => {
  const bot = { name: 'Lua', messages: [{ id: '1', role: 'user', text: 'oi', status: 'complete' }] };
  const chief = promptFor({ ...bot, isChief: true }, '1', { tools: true });
  assert.ok(chief.includes(CHIEF_TEXT)); assert.doesNotMatch(chief, /não crie bots nem salas à toa/);
  assert.match(promptFor(bot, '1', { tools: true }), /não crie bots nem salas à toa/);
});

test('o auxiliar nasce igual ao Chefe: mesmas contas, GitHub e tela do computador, até a pessoa separar', async t => {
  const { db, chief, team, tools } = setup(t, async () => ({ text: 'ok' }));
  db.configure(chief.id, {}, { googleAccount: 'eu@example.com' });
  const run = { botId: chief.id, taskId: randomUUID() };
  tools.grant(chief.id, 'github', true);
  const made = team.create(run, { name: 'Clara' }, db.bot(chief.id));
  const clara = db.bot(made.id);
  assert.equal(clara.googleAccount, 'eu@example.com'); assert.equal(clara.access, 'full');
  assert.equal(tools.policy(clara.id, 'github'), 'allow'); assert.equal(tools.policy(clara.id, 'desktop'), 'deny');
  tools.grant(chief.id, 'desktop', true); assert.equal(tools.policy(clara.id, 'desktop'), 'allow', 'acompanha o Chefe');
  tools.grant(clara.id, 'github', false); assert.equal(tools.policy(clara.id, 'github'), 'deny', 'a escolha da pessoa para o bot vale mais');
  const own = db.create({ name: 'Da pessoa' }, chiefSelection);
  assert.equal(tools.policy(own.id, 'github'), 'deny', 'bot criado pela pessoa segue o perfil dele');
});

test('pesquisa da própria IA antes do navegador, e o auxiliar não desiste na primeira busca', () => {
  const helper = promptFor({ name: 'Clara', messages: [{ id: 'a', role: 'user', text: 'oi', status: 'complete' }] }, 'a', { tools: true });
  assert.match(helper, /comece pela pesquisa na internet e pela leitura de páginas da sua própria IA/);
  assert.match(helper, /pelo menos três caminhos diferentes/);
  assert.doesNotMatch(helper, /consultar ou ver um site, link ou página, use browser_open/);
  assert.match(CHIEF_TEXT, /O que você supôs .* vai como preferência/);
});
