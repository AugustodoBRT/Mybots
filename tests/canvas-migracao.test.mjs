import './isolate-accounts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { gunzipSync } from 'node:zlib';
import { Database, SCHEMA, SYNC_SCHEMA } from '../supervisor/database.mjs';
import { createSupervisor } from '../supervisor/index.mjs';
import { notesRpc, noteTool } from '../supervisor/notes.mjs';
import { MCP_TOOLS } from '../supervisor/mcp/catalog.mjs';
import { TOOL_DEFINITIONS } from '../supervisor/tool-policy.mjs';
import { DESKTOP_METHODS } from '../supervisor/link.mjs';
import { createSync } from '../pc/sync.mjs';

const archive = 'arquivo/importado-privado/canvas-antigo.md';
const bytes = gunzipSync(readFileSync(new URL('./fixtures/canvas-v25.db.gz', import.meta.url)));
const selection = { provider: 'codex', model: 'teste', reasoningEffort: 'low' };
const codex = { status: async () => ({ available: true, loggedIn: true }), models: async () => [{ ...selection, isDefault: true, efforts: ['low'], defaultEffort: 'low' }] };
const notes = db => notesRpc(db, 'notes.list', { kind: 'arquivo' }).notes;
const read = (db, path) => notesRpc(db, 'notes.read', { path });

function directory(t, legacy = true, cleanup = true) {
  const dir = mkdtempSync(join(tmpdir(), 'mybots-canvas-migracao-'));
  if (cleanup) t.after(() => rmSync(dir, { recursive: true, force: true }));
  if (legacy) writeFileSync(join(dir, 'mybots.db'), bytes);
  return dir;
}

function addLegacyCard(db, title) {
  const at = '2026-12-12T12:00:00.000Z';
  const id = randomUUID();
  db.prepare('INSERT INTO canvas_items VALUES(?,?,?,?,?,?)').run(id, 'note', JSON.stringify({ title, text: 'Guardado no outro aparelho.' }), null, at, at);
  return id;
}

test('migra o banco da versão 25 uma vez e abre na Biblioteca os cartões e as continuações', t => {
  const dir = directory(t);
  const previous = new DatabaseSync(join(dir, 'mybots.db'));
  assert.equal(previous.prepare('PRAGMA user_version').get().user_version, 25);
  assert.equal(previous.prepare('SELECT count(*) AS n FROM canvas_items').get().n, 4);
  const botId = previous.prepare('SELECT id FROM bots LIMIT 1').get().id;
  previous.prepare('INSERT INTO grants VALUES(?,?,?,?)').run(botId + ':canvas.add', botId, 'canvas.add', 'true');
  previous.close();

  const db = new Database(dir);
  assert.equal(db.get('PRAGMA user_version').user_version, SCHEMA);
  assert.equal(db.get("SELECT name FROM sqlite_master WHERE name='canvas_items'"), undefined);
  assert.equal(db.get("SELECT * FROM changes WHERE tbl='canvas_items'"), undefined);
  assert.equal(db.get("SELECT * FROM grants WHERE tool='canvas.add'"), undefined);
  assert.deepEqual(notes(db).map(row => row.title), ['Canvas antigo']);
  const index = read(db, archive);
  assert.deepEqual(index.links.map(row => row.title).sort(), ['Página de teste', 'Referência', 'Sua nota', 'Vagas']);
  const path = title => index.links.find(row => row.title === title).path;
  assert.match(read(db, path('Sua nota')).body, /Priorizar vagas remotas/);
  assert.match(read(db, path('Vagas')).body, /Remoto/);
  assert.deepEqual(new Set(read(db, path('Referência')).links.map(row => row.title)), new Set(['Página de teste', 'Sua nota']));
  assert.throws(() => noteTool(db, db.bot(botId), 'shared.note_read', { path: path('Sua nota') }), /disponível na Biblioteca/);

  let html = read(db, path('Página de teste'));
  assert.match(html.body, /Início da página/);
  const bodies = [];
  do {
    bodies.push(html.body);
    html = html.links.length ? read(db, html.links[0].path) : null;
  } while (html);
  assert.ok(bodies.length > 1);
  assert.match(bodies.at(-1), /Fim da página/);
  assert.equal(bodies.join('').match(/😀/gu).length, 9000);
  assert.ok(bodies.every(body => body.length <= 8000));

  const before = db.snapshot().toolsState.notes;
  db.close();
  const reopened = new Database(dir);
  t.after(() => reopened.close());
  assert.deepEqual(reopened.snapshot().toolsState.notes, before);
});

test('dois aparelhos que atualizam antes de sincronizar juntam cartões sem duplicação', t => {
  const a = new Database(directory(t));
  t.after(() => a.close());
  const other = directory(t);
  const legacy = new DatabaseSync(join(other, 'mybots.db'));
  legacy.prepare('UPDATE sync_state SET device=?').run(randomUUID());
  addLegacyCard(legacy, 'Só no computador');
  legacy.close();
  const b = new Database(other);
  t.after(() => b.close());

  a.applyChanges(b.changesSince(0, 1000, a.syncState().device).changes);
  b.applyChanges(a.changesSince(0, 1000, b.syncState().device).changes);
  for (const db of [a, b]) {
    assert.deepEqual(notes(db).map(row => row.title), ['Canvas antigo']);
    assert.deepEqual(read(db, archive).links.map(row => row.title).sort(), ['Página de teste', 'Referência', 'Sua nota', 'Só no computador', 'Vagas']);
  }
});

test('a sincronização avança o cursor ao receber uma página só de Canvas antigo', async t => {
  const dir = directory(t, false, false);
  const app = await createSupervisor({ directory: dir, port: null, codex });
  t.after(async () => { await app.close(); rmSync(dir, { recursive: true, force: true }); });
  assert.equal((await app.rpc('sync.status', { basic: true })).schema, SYNC_SCHEMA);
  const old = new DatabaseSync(join(directory(t), 'mybots.db'));
  t.after(() => old.close());
  const { device, counter } = old.prepare('SELECT device,counter FROM sync_state').get();
  const id = addLegacyCard(old, 'Cartão enviado pela versão 25');
  const row = old.prepare('SELECT * FROM canvas_items WHERE id=?').get(id);
  const change = { table: 'canvas_items', key: id, seq: counter + 1, lamport: counter + 1, at: row.updated_at, origin: device, deleted: false, data: row };
  const cursors = [];
  const phone = { online: () => true, call: async (method, params) => {
    if (method === 'sync.status') return { schema: 25, device, counter: change.seq, reset: '' };
    if (method === 'sync.changes') {
      cursors.push(params.after);
      return { device, reset: '', changes: params.after < change.seq ? [change] : [], next: change.seq, more: false };
    }
    return {};
  } };
  const merged = [];
  const local = { online: () => true, call: async (method, params) => {
    const response = await app.rpc(method, params);
    if (method === 'sync.apply') merged.push(response);
    return response;
  } };
  const sync = createSync({ directory: directory(t, false), phone, local });
  t.after(() => sync.close());
  for (let i = 0; i < 2; i++) assert.equal((await sync.now()).state, 'idle');
  assert.deepEqual(merged, [{ applied: 0, skipped: 1, conflicts: 0, files: [] }]);
  assert.deepEqual(cursors, [0, change.seq]);
  assert.deepEqual(notes(app.db), []);
});

test('o quadro saiu do catálogo MCP, das permissões e da RPC, e o tamanho do navegador segue disponível', async t => {
  assert.ok(!MCP_TOOLS.some(tool => tool.name.startsWith('canvas_')));
  assert.ok(!TOOL_DEFINITIONS.some(tool => tool.name.startsWith('canvas.')));
  assert.ok(!DESKTOP_METHODS.some(method => method.startsWith('canvas.')));
  assert.ok(MCP_TOOLS.some(tool => tool.name === 'browser_viewport'));
  const dir = directory(t, false, false);
  const app = await createSupervisor({ directory: dir, port: null, codex });
  t.after(async () => { await app.close(); rmSync(dir, { recursive: true, force: true }); });
  await assert.rejects(app.rpc('canvas.state'), /não permitida/i);
});
