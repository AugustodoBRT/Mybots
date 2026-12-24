import errors from './ai-errors.cjs';
import { aiBinary } from './ai-runtimes.mjs';
import agyRunner from './agy-runner.cjs';

/** Antigravity (agy): its login is the Google account made with `agy`; if the models list, the account is in. */
export class Agy {
  // Without a binary given, the IA's current one at each call (an update from the app takes effect without restarting).
  get binary() { return this.fixedBinary || aiBinary('agy'); }
  set binary(value) { this.fixedBinary = value; }
  constructor(binary = null, env = null) { this.fixedBinary = binary; this.env = env; this.cache = null; }
  async models({ refresh = false } = {}) {
    if (!refresh && this.cache && Date.now() - this.cache.at < 300000) return this.cache.models.map(item => ({ ...item, efforts: [...item.efforts] }));
    const models = await agyRunner.discoverModels(this.binary, { env: this.env }); this.cache = { at: Date.now(), models };
    return models.map(item => ({ ...item, efforts: [...item.efforts] }));
  }
  limits() { return agyRunner.readLimits(this.binary, { env: this.env }); }
  async status() {
    const result = await this.models({ refresh: true }).then(() => ({ code: 0 }), error => error);
    const state = await errors.connectionStatus('Gemini', result, Boolean(this.cache && Date.now() - this.cache.at < 300000));
    if (!state.loggedIn && !state.unknown) this.cache = null;
    return state;
  }
}
