import './isolate-accounts.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { nextStepsFor } from '../mobile/next-step.js';
import { createSupervisor } from '../supervisor/index.mjs';

const selection = { model: 'teste', reasoningEffort: 'low' };
const codex = {
  status: async () => ({ available: true, loggedIn: true }),
  models: async () => [{ ...selection, displayName: 'Teste', isDefault: true, efforts: ['low'], defaultEffort: 'low' }]
};
const deadline = 'As inscrições para a bolsa fecham sexta-feira.';
const report = 'Plano de estudos\n\n' + 'Revise o conteúdo do último módulo, anote suas dúvidas e faça um exercício por assunto antes da próxima aula. '.repeat(4);

test('uma semana de conversas e entregas só gera cartões e avisos pertinentes', async t => {
  const instant = (day, time) => Date.parse(`2026-12-${String(day).padStart(2, '0')}T${time}:00-03:00`);
  t.mock.timers.enable({ apis: ['Date'], now: instant(7, '07:30') });
  const directory = await mkdtemp(join(tmpdir(), 'mybots-semana-util-'));
  const notices = [], turns = [];
  const app = await createSupervisor({ directory, port: null, codex, routineTickMs: 3600000, clock: Date.now,
    notify: async (notice, options) => { notices.push({ ...notice, ...options }); return { notified: true }; },
    execute: async (_bot, prompt, { tools: { token, taskId } }) => {
      const source = app.db.message(app.db.task(taskId).message_id);
      turns.push(prompt);
      const bridgeId = randomUUID();
      app.tools.context(token, bridgeId, true);
      const tool = (name, args) => app.tools.callMcp(token, { bridgeId, callId: randomUUID(), name, args });
      const suggest = actions => tool('message_next_steps', { actions });
      let text = '[NADA]';
      if (source.initiative === 'morning') {
        // Na sexta, a IA simulada repete indevidamente o aviso da manhã anterior.
        text = source.text.includes('Matrícula abre às 9h') || Date.now() === instant(11, '08:00') ? 'A matrícula abre hoje às 9h.' : 'Bom dia! Sem novidades hoje.';
        await assert.rejects(suggest([{ kind: 'save' }]), /sem sugestões/);
      } else if (source.initiative === 'round') {
        assert.match(source.text, /inscrições|bolsa/i);
        await assert.rejects(tool('notify_user', { title: 'Bolsa', body: deadline }), /resposta final/);
        text = deadline;
      } else if (source.initiative === 'diary') {
        assert.match(source.text, /Não mande mensagem/);
        const [path] = source.text.match(/chefe\/diario\/\d{4}-\d{2}-\d{2}\.md/);
        await tool('shared_note_write', { path, text: '## Ajudou\nConversamos sobre os estudos.\n\n## Para amanhã\nRever os prazos.' });
      } else if (source.text.includes('Monte um plano de estudos')) {
        await suggest([{ kind: 'expand' }, { kind: 'save' }, { kind: 'open_pc' }]);
        text = report;
      } else if (source.text === 'Oi, bom dia!') {
        await assert.rejects(suggest([{ kind: 'routine' }]), /cumprimentos/i);
        text = 'Bom dia!';
      } else {
        assert.match(source.text, /Quanto é 2\+2/);
        await suggest([{ kind: 'save' }, { kind: 'open_pc' }, { kind: 'share' }]);
        text = '4.';
      }
      return { ...selection, text };
    }
  });
  t.after(async () => { await app.close(); await rm(directory, { recursive: true, force: true }); });
  await app.rpc('state.get');
  app.routines.setTimeZone('America/Sao_Paulo');
  const chief = app.db.create({ name: 'Lua', isChief: true, autonomy: 'local' }, selection);
  const move = (day, time) => t.mock.timers.setTime(instant(day, time));
  const drain = async () => {
    await new Promise(resolve => setImmediate(resolve));
    await Promise.all([...app.queue.running.values()].map(run => run.done));
    await new Promise(resolve => setImmediate(resolve));
  };
  const tick = async (day, time) => { move(day, time); app.routines.tick(); await drain(); };
  const mail = subject => app.db.run('INSERT INTO events(id,kind,body,created_at) VALUES(?,?,?,?)',
    randomUUID(), 'email.new', JSON.stringify({ from: 'Secretaria <secretaria@example.com>', subject }), new Date().toISOString());
  const send = async text => {
    await app.rpc('chat.send', { botId: chief.id, requestId: randomUUID(), text });
    await drain();
  };
  const replies = async () => (await app.rpc('chat.page', { botId: chief.id, limit: 100 })).messages.filter(message => message.role === 'assistant');
  const buttons = message => nextStepsFor(message, { desktop: true, hasChief: true }).map(step => step.kind);

  await tick(7, '07:31');
  await tick(7, '08:00');
  assert.deepEqual(await replies(), []);
  assert.equal(notices.length, 0);
  await send('Oi, bom dia!');
  assert.deepEqual(buttons((await replies()).at(-1)), []);
  const before = turns.length;
  await tick(7, '11:00');
  assert.equal(turns.length, before, 'ronda vazia não chama a IA');
  await tick(7, '21:30');
  assert.equal(notices.length, 0, 'diário não avisa');
  assert.match((await app.rpc('notes.read', { path: 'chefe/diario/2026-12-07.md' })).body, /Rever os prazos/);

  await tick(8, '08:00');
  await send('Quanto é 2+2?');
  assert.deepEqual(buttons((await replies()).at(-1)), []);
  await send('Monte um plano de estudos para a prova.');
  const delivery = (await replies()).at(-1);
  assert.deepEqual(buttons(delivery), ['save']);
  await app.rpc('library.save_reply', { id: delivery.id });
  assert.ok((await app.rpc('notes.list', {})).notes.some(note => note.title === 'Plano de estudos'));
  await tick(8, '21:30');

  await tick(9, '08:00');
  mail('Inscrições da bolsa fecham na sexta');
  await tick(9, '11:00');
  mail('Re: prazo da bolsa');
  await tick(9, '15:00');
  assert.equal((await replies()).filter(item => item.text === deadline).length, 1);
  assert.deepEqual(notices.map(notice => notice.body), [deadline]);
  await tick(9, '21:30');
  move(9, '23:00');
  mail('Matrícula abre às 9h');
  await tick(10, '08:00');
  assert.equal(notices.at(-1).body, 'A matrícula abre hoje às 9h.');
  assert.deepEqual(buttons((await replies()).at(-1)), []);
  await tick(10, '11:00');
  await send('Me lembra de entregar o formulário toda sexta às 9h.');
  const proposal = (await replies()).at(-1);
  assert.deepEqual(buttons(proposal), []);
  await app.rpc('routine.confirm', { id: proposal.routineProposal.id });
  await tick(10, '21:30');

  await tick(11, '08:00');
  const beforeReminder = turns.length;
  await tick(11, '09:00');
  await tick(11, '09:01');
  assert.equal(turns.length, beforeReminder, 'lembrete com horário usa a rotina direta');
  const reminder = (await replies()).filter(message => message.routineDelivery);
  assert.equal(reminder.length, 1);
  assert.deepEqual(buttons(reminder[0]), []);
  assert.equal((await app.rpc('routine.runs', { id: proposal.routineProposal.id })).length, 1);
  await tick(11, '21:30');
  for (const day of [12, 13]) {
    await tick(day, '08:00');
    await tick(day, '11:00');
    await tick(day, '15:00');
    await tick(day, '19:00');
    await tick(day, '21:30');
  }
  assert.deepEqual(notices.map(notice => notice.body), [deadline, 'A matrícula abre hoje às 9h.', 'entregar o formulário']);
  const history = await app.rpc('notices.list', {});
  assert.equal(history.items.length, 3);
  assert.equal((await replies()).filter(message => message.initiativeDelivery).length, 2);
});

test('o PC não gera um segundo aviso para mensagens que o supervisor já notifica', () => {
  const require = createRequire(new URL('../mobile/package.json', import.meta.url));
  const source = readFileSync(new URL('../mobile/desktop-notify.js', import.meta.url), 'utf8');
  const { code } = require('@babel/core').transformSync(source, {
    babelrc: false, configFile: false, plugins: [require('@babel/plugin-transform-modules-commonjs')]
  });
  const exports = {};
  runInNewContext(code, {
    exports,
    require: name => name === './desktop' ? { desktop: true } : {
      plain: value => value, quietHoursState: () => ({ active: false })
    }
  });
  const message = { role: 'assistant', status: 'complete', text: 'Uma resposta', botId: 'lua' };
  const context = { NotificationClass: class {}, open() {} };
  for (const fields of [
    { routineProposal: {} }, { routineDelivery: {} }, { initiativeDelivery: 'round' }, { decision: {} }, { noticeDelivery: true }
  ]) {
    assert.equal(exports.notifyReply({ message: { ...message, ...fields }, routineNotify: true }, context), null);
  }
  assert.ok(exports.notifyReply({ message }, context));
});
