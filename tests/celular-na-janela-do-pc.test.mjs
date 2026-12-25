import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createUi } from '../pc/ui.mjs';

const busy = { controller: { botId: 'bot', name: 'Pipo' }, control: 'bot', caption: 'Abrindo YouTube', own: true, help: {} };
const idle = { controller: null, control: 'bot', caption: '', own: false, help: {} };

test('a janela do PC, com os dados do próprio PC, mostra o que o bot faz no celular pareado', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'mybots-celular-'));
  const token = 'a'.repeat(64), tokenFile = join(directory, 'token'); await writeFile(tokenFile, token);
  const asked = []; let online = true, now = busy;
  const phone = { online: () => online, call: async (method, params) => { asked.push(method); if (method === 'phone.status') return now; if (method === 'phone.frame') return { own: true, image: 'aaaa' }; if (method === 'phone.stop') return { stopped: true, params }; throw new Error('inesperado'); } };
  const ui = createUi({ tokenFile, phone, statusDelay: 1, local: () => ({ session: async () => ({ call: async method => method === 'state.get' ? { bots: [], phone: idle } : 'do-pc:' + method, close() {} }) }) });
  t.after(async () => { await ui.close(); await rm(directory, { recursive: true, force: true }); });
  const connect = async remote => {
    const socket = new EventEmitter(); socket.readyState = 1; socket.events = [];
    socket.send = raw => { const value = JSON.parse(raw); if (value.event) { socket.events.push(value); socket.emit('told', value); } else socket.emit('reply', value); };
    socket.terminate = () => { socket.readyState = 3; socket.emit('close'); };
    ui.serve(socket, { remote });
    socket.call = async (method, params) => { const answer = once(socket, 'reply'); socket.emit('message', JSON.stringify({ id: 1, method, params })); return (await answer)[0].result; };
    if (!remote) await socket.call('auth', { token });
    return socket;
  };
  const window = await connect(false), app = await connect(true);
  assert.deepEqual((await window.call('state.get')).phone, idle);

  // The phone connects while a bot is already at work on it.
  const told = once(window, 'told', { signal: AbortSignal.timeout(5000) }); ui.broadcast('desktop.phone', { online: true }); await told;
  while (!window.events.some(item => item.event === 'phone.changed')) await once(window, 'told', { signal: AbortSignal.timeout(5000) });
  assert.deepEqual((await window.call('state.get')).phone, busy);
  assert.equal((await window.call('phone.frame', { botId: 'bot' })).image, 'aaaa');
  assert.equal((await window.call('phone.stop')).stopped, true);

  // Each step arrives by itself, and the end clears the card.
  ui.broadcast('phone.changed', { ...busy, caption: 'Rolando para baixo' });
  assert.equal(window.events.at(-1).data.caption, 'Rolando para baixo');
  ui.broadcast('phone.changed', idle); assert.deepEqual((await window.call('state.get')).phone, idle);

  // The phone goes away in the middle: nothing stays stuck on the computer.
  ui.broadcast('phone.changed', busy); online = false; ui.broadcast('desktop.phone', { online: false });
  assert.deepEqual((await window.call('state.get')).phone, idle);
  assert.equal(await window.call('phone.frame'), 'do-pc:phone.frame');

  // A phone app that uses this computer's MyBots keeps seeing only the computer's.
  online = true; const before = asked.length; ui.broadcast('phone.changed', busy);
  assert.deepEqual((await app.call('state.get')).phone, idle); assert.equal(await app.call('phone.frame'), 'do-pc:phone.frame');
  assert.equal(asked.length, before); assert.ok(!app.events.some(item => item.event === 'phone.changed'));
});
