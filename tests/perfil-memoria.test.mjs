import './isolate-accounts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSupervisor } from '../supervisor/index.mjs';

test('o perfil dos bots mostra os tópicos em uso e sinaliza quando a memória está pausada', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-perfil-memoria-'));
  let app;
  t.after(async () => {
    await app?.close();
    await rm(directory, { recursive: true, force: true });
  });
  const selection = { model: 'teste', reasoningEffort: 'low' };
  const codex = {
    status: async () => ({ available: true, loggedIn: true }),
    models: async () => [{ ...selection, displayName: 'Teste', efforts: ['low'], defaultEffort: 'low' }]
  };
  const at = '2026-12-10T14:00:00.000Z';
  app = await createSupervisor({ directory, port: 0, codex, clock: () => Date.parse(at) });
  const chief = await app.rpc('bot.create', { name: 'Lua', isChief: true, ...selection });
  const other = await app.rpc('bot.create', { name: 'Sol', ...selection });
  const text = 'Prefere respostas curtas.';
  const { id } = await app.rpc('memory.save', { topic: 'preferences', text });
  const profile = bot => app.rpc('bot.profile', { botId: bot.id });
  const expected = [{ id, key: 'Preferências', text, updatedAt: at }];
  for (const bot of [chief, other]) {
    const result = await profile(bot);
    assert.equal(result.memoryPaused, false);
    assert.deepEqual(result.memories, expected);
  }

  await app.rpc('memory.settings', { paused: true });
  const paused = await profile(other);
  assert.equal(paused.memoryPaused, true);
  assert.deepEqual(paused.memories, []);

  await app.rpc('memory.settings', { paused: false });
  const resumed = await profile(other);
  assert.equal(resumed.memoryPaused, false);
  assert.deepEqual(resumed.memories, expected);
});
