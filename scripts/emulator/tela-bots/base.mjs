// O que os roteiros da tela dos bots usam: o adb, a ponte dentro do MyBots (ponte/teste/Ponte.java) e o placar.
import { execFileSync, spawn } from 'node:child_process';
import { connect } from 'node:net';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const [apks, out] = process.argv.slice(2); mkdirSync(out, { recursive: true });
export const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', timeout: 90000, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
export const sh = text => { try { return adb('shell', text); } catch (error) { return String(error.stdout || '').trim(); } };
export const wait = ms => new Promise(done => setTimeout(done, ms));
export const until = async (check, seconds = 15) => { const end = Date.now() + seconds * 1000; for (;;) { const value = await check(); if (value || Date.now() > end) return value; await wait(300); } };
export const results = []; export const say = (ok, name, detail = '') => { results.push({ ok: Boolean(ok), name, detail }); console.log(`${ok ? 'ok    ' : 'FALHOU'} ${name}${detail ? ` · ${detail}` : ''}`); };
export const picture = name => { try { writeFileSync(join(out, `${name}.png`), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26, timeout: 30000 })); } catch {} };

/** Um pedido à ponte dentro do MyBots. */
export const ask = body => new Promise((resolve, reject) => {
  const socket = connect(43301, '127.0.0.1'); let text = ''; socket.setTimeout(60000, () => socket.destroy(new Error('sem resposta')));
  socket.on('connect', () => socket.write(JSON.stringify(body) + '\n')); socket.on('data', part => { text += part; }); socket.on('error', reject);
  socket.on('close', () => { try { resolve(JSON.parse(text)); } catch { reject(new Error('ponte fechada')); } });
});
export const screen = async op => { const answer = await ask({ tela: op }); if (answer.erro) throw new Error(answer.erro); return answer.valor; };
export const install = () => { for (const name of ['mybots', 'pessoa', 'alvo', 'ponte']) adb('install', '-r', '-g', join(apks, `${name}.apk`)); };
export async function bridge() {
  spawn('adb', ['shell', 'am instrument -w teste.ponte/teste.Ponte'], { stdio: 'ignore' });
  adb('forward', 'tcp:43301', 'tcp:43301');
  if (!await until(() => ask({ tela: 'estado' }).then(answer => answer.valor, () => null), 60)) throw new Error('a ponte não abriu dentro do MyBots');
}
export function finish(name) {
  writeFileSync(join(out, `${name}-logcat.txt`), adb('logcat', '-d')); writeFileSync(join(out, `${name}.json`), JSON.stringify(results, null, 1));
  const failed = results.filter(item => !item.ok).length; console.log(`\n${results.length - failed} certos, ${failed} com falha`); process.exit(failed ? 1 : 0);
}
