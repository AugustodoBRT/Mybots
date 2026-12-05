import { saveNote, checkBody } from './notes.mjs';

/**
 * "O seu jeito" (redesign, stage 3): nobody picks a personality for the bot; it starts the same for everyone and learns how the person
 * talks. The Chefe keeps a short list (chefe/jeito.md, a note, so it travels with the other device and shows in the memory map), written
 * in its nightly diary or when the person says something about it; every bot reads it with its instructions. The person sees the list in
 * Meu bot and can take any line out.
 */
export const STYLE_NOTE = 'chefe/jeito.md';
export const STYLE_TITLE = 'O seu jeito';
export const STYLE_LIMIT = { lines: 12, chars: 160 };

export function styleLines(db) {
  const body = db.get('SELECT body FROM notes WHERE path=?', STYLE_NOTE)?.body || '';
  return body.split('\n').map(line => line.replace(/^\s*[-*]\s*/, '').trim()).filter(Boolean).slice(0, STYLE_LIMIT.lines);
}

export function validStyle(lines) {
  if (!Array.isArray(lines) || lines.length > STYLE_LIMIT.lines || lines.some(line => typeof line !== 'string' || !line.trim() || line.length > STYLE_LIMIT.chars || /\n/.test(line)))
    throw new Error(`lines é a lista inteira, com até ${STYLE_LIMIT.lines} linhas curtas (até ${STYLE_LIMIT.chars} caracteres cada).`);
  return [...new Set(lines.map(line => line.trim()))];
}

/** Replaces the whole list (an empty list removes the note). */
export function writeStyle(db, lines, { botId = null } = {}) {
  const list = validStyle(lines), body = checkBody(list.map(line => '- ' + line).join('\n'));
  const at = new Date().toISOString(), previous = db.get('SELECT body FROM notes WHERE path=?', STYLE_NOTE);
  if (!list.length) { if (previous) { db.run('DELETE FROM notes WHERE path=?', STYLE_NOTE); db.notify('notes.changed', { path: STYLE_NOTE }); } return { lines: [] }; }
  if (previous?.body === body) return { lines: list };
  if (previous) { db.run('UPDATE notes SET body=?,bot_id=?,updated_at=? WHERE path=?', body, botId, at, STYLE_NOTE); db.notify('notes.changed', { path: STYLE_NOTE }); }
  else saveNote(db, { path: STYLE_NOTE, bot_id: botId, kind: 'chefe', title: STYLE_TITLE, body, created_at: at, updated_at: at });
  db.record('style_updated', `O seu jeito: ${list.length} ${list.length > 1 ? 'linhas' : 'linha'}.`, botId);
  return { lines: list };
}

/** The part of every bot's instructions that carries the list, or '' when nothing was learned yet. */
export function styleText(db) {
  const lines = styleLines(db);
  return lines.length ? `Como a pessoa costuma falar (aprendido conversando; acompanhe o tom e o tamanho das mensagens dela, sem forçar gírias):\n${lines.map(line => '- ' + line).join('\n')}\n` : '';
}

// Diary entries of the Chefe: chefe/diario/AAAA-MM-DD.md, written at night by the initiative's diary turn.
export const DIARY_DIR = 'chefe/diario/';
export const diaryPath = day => `${DIARY_DIR}${day}.md`;
export function latestDiary(db) {
  const row = db.get("SELECT path, body, updated_at FROM notes WHERE path LIKE 'chefe/diario/%' ORDER BY path DESC LIMIT 1");
  return row ? { day: row.path.slice(DIARY_DIR.length, -3), body: row.body, updatedAt: row.updated_at } : null;
}
