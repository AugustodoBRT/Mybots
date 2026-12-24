import errors from './ai-errors.cjs';
import { aiBinary } from './ai-runtimes.mjs';
import cli from './cli-bin.cjs';
import { discoverModels, readLimits } from './models.mjs';

import runner from './codex-runner.cjs';
import { promptFor } from '../mobile/local.js';
export { promptFor } from '../mobile/local.js';
export const chatArguments = runner.chatArguments;

export function command(binary, args, { input, cwd, timeout = 180000, signal, env } = {}) {
  return new Promise((resolve, reject) => {
    const child = cli.spawnCli(binary, args, null, { cwd, stdio: ['pipe', 'pipe', 'pipe'], signal, ...(env ? { env: { ...process.env, ...env } } : {}) });
    let stdout = '', stderr = '', timedOut = false;
    const timer = setTimeout(() => { timedOut = true; stop(); }, timeout);
    let killTimer;
    const stop = () => {
      child.kill('SIGTERM');
      killTimer = setTimeout(() => child.kill('SIGKILL'), 2000);
      killTimer.unref();
    };
    timer.unref();
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
    child.stdout.on('data', chunk => { stdout = (stdout + chunk).slice(-16000); });
    child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-16000); });
    child.on('error', error => {
      if (error.name === 'AbortError') return; // Wait for close after cancellation so cleanup happens after the process exits.
      clearTimeout(timer); clearTimeout(killTimer); signal?.removeEventListener('abort', stop); reject(error);
    });
    child.on('close', code => {
      clearTimeout(timer); clearTimeout(killTimer); signal?.removeEventListener('abort', stop);
      if (timedOut) reject(Object.assign(new Error('A verificação demorou mais que o esperado.'), { timedOut: true }));
      else if (signal?.aborted) reject(new Error('A resposta foi interrompida.'));
      else resolve({ code, stdout, stderr });
    });
    signal?.addEventListener('abort', stop, { once: true });
    child.stdin.on('error', () => {});
    child.stdin.end(input || '');
  });
}

export class Codex {
  // `env` points the command at one account's login folder (lib/accounts.mjs); without it the Codex's own login is used.
  // Without a binary given, the IA's current one at each call (an update from the app takes effect without restarting).
  get binary() { return this.fixedBinary || aiBinary('codex'); }
  set binary(value) { this.fixedBinary = value; }
  constructor(binary = null, env = null) { this.fixedBinary = binary; this.env = env; }

  models() { return discoverModels(this.binary, { env: this.env }); }
  limits() { return readLimits(this.binary, { env: this.env }); }

  async status() {
    const result = await command(this.binary, ['login', 'status'], { timeout: 10000, env: this.env }).catch(error => error);
    return errors.connectionStatus('ChatGPT', result);
  }

  async reply(bot, messageId, signal) {
    try {
      if (!bot.model) throw new Error('Escolha um modelo antes de conversar.');
      return await runner.runReply(bot, promptFor(bot, messageId), { binary: this.binary, signal, env: this.env });
    } catch (error) {
      await errors.explain(error, 'ChatGPT');
      if (error.code === 'ENOENT') error.message = 'O comando codex não foi encontrado. Instale o Codex neste aparelho.';
      throw error;
    }
  }
}
