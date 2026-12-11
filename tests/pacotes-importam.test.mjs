import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// The supervisor, the PC node and lib reach app files with ../mobile/x.js. The PC installer (scripts/stage-desktop.mjs) and the
// phone's supervisor package (scripts/package-supervisor.mjs) copy only the files they list: a missing one stops the supervisor
// at start (0.94.47 on the PC: notifications.mjs imports mascot-state.js).
const root = new URL('..', import.meta.url).pathname;
const mobileImports = folder => readdirSync(join(root, folder)).filter(name => /\.(mjs|cjs|js)$/.test(name) && !/\.test\./.test(name))
  .flatMap(name => [...readFileSync(join(root, folder, name), 'utf8').matchAll(/['"]\.\.\/mobile\/([\w.-]+\.js)['"]/g)].map(match => match[1]));
const withNeighbours = files => { const all = new Set(files); for (const file of all) for (const match of readFileSync(join(root, 'mobile', file), 'utf8').matchAll(/from ['"]\.\/([\w.-]+\.js)['"]/g)) all.add(match[1]); return all; };
const listed = (script, pattern) => { const line = readFileSync(join(root, 'scripts', script), 'utf8').split('\n').find(text => pattern.test(text)); return new Set([...line.matchAll(/'([\w.-]+\.js)'/g)].map(match => match[1])); };

test('o instalador do PC leva todo arquivo do app que o supervisor, o nó do PC e lib importam', () => {
  const needed = withNeighbours([...mobileImports('supervisor'), ...mobileImports('pc'), ...mobileImports('lib')]);
  const staged = listed('stage-desktop.mjs', /copy\(`mobile\/\$\{file\}`\)/);
  assert.deepEqual([...needed].filter(file => !staged.has(file)), []);
});

test('o pacote do supervisor do celular leva todo arquivo do app que o supervisor e lib importam', () => {
  const needed = withNeighbours([...mobileImports('supervisor'), ...mobileImports('lib')]);
  const packaged = listed('package-supervisor.mjs', /cpSync\(join\(root,'mobile',file\)/);
  assert.deepEqual([...needed].filter(file => !packaged.has(file)), []);
});
