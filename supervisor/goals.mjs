import { randomUUID } from 'node:crypto';
import { uuid } from './validation.mjs';

export const GOAL_AREAS = ['saude', 'relacionamentos', 'financas', 'carreira', 'interesses', 'produtividade', 'outra'];
export const GOALS_FILTER = "key LIKE 'goal.%'";
const fields = ['area', 'title', 'progress', 'nextStep', 'nextDate'];
const methods = {
  'goal.list': [],
  'goal.create': fields,
  'goal.edit': ['id', ...fields],
  'goal.update': ['id', 'progress', 'nextStep', 'nextDate'],
  'goal.complete': ['id'],
  'goal.delete': ['id']
};
export const goalMethods = Object.keys(methods);

export function goalArguments(method, args = {}) {
  if (!Object.hasOwn(methods, method) || !args || typeof args !== 'object' || Array.isArray(args) || Object.keys(args).some(key => !methods[method].includes(key)))
    throw new Error('Dados da meta inválidos.');
  const clean = {};
  if (methods[method].includes('id')) {
    if (!uuid(args.id)) throw new Error('Escolha uma meta válida.');
    clean.id = args.id;
  }
  if (method === 'goal.create' || Object.hasOwn(args, 'area')) {
    if (!GOAL_AREAS.includes(args.area)) throw new Error('Escolha a área da meta.');
    clean.area = args.area;
  }
  for (const [key, max] of [['title', 120], ['progress', 160], ['nextStep', 160], ['nextDate', 10]]) {
    if (!Object.hasOwn(args, key) && !(method === 'goal.create' && key === 'title')) continue;
    const value = args[key];
    if (typeof value !== 'string' || value.length > max || /[\r\n\u0000]/.test(value) || (key === 'title' && !value.trim()))
      throw new Error('Use um título e textos curtos de uma linha para a situação.');
    clean[key] = value.trim();
  }
  const date = clean.nextDate;
  if (date) {
    const day = new Date(date + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(+day) || day.toISOString().slice(0, 10) !== date)
      throw new Error('Informe uma data válida no formato AAAA-MM-DD.');
  }
  if (['goal.edit', 'goal.update'].includes(method) && Object.keys(clean).length === 1) throw new Error('Informe o que mudou na meta.');
  return clean;
}

export function readGoal(value, id) {
  const goal = JSON.parse(value);
  if (!uuid(id) || goal.id !== id) throw new Error('Identificador de meta inválido.');
  const { area, title, progress, nextStep, nextDate } = goal;
  goalArguments('goal.create', { area, title, progress, nextStep, nextDate });
  if (!['createdAt', 'updatedAt'].every(key => typeof goal[key] === 'string' && goal[key].length <= 30 && Number.isFinite(Date.parse(goal[key]))) ||
      (goal.completedAt !== null && (typeof goal.completedAt !== 'string' || !Number.isFinite(Date.parse(goal.completedAt)))))
    throw new Error('Histórico da meta inválido.');
  return goal;
}

export function listGoals(db) {
  return db.all(`SELECT value FROM metadata WHERE ${GOALS_FILTER} ORDER BY json_extract(value,'$.updatedAt') DESC, key`).map(row => JSON.parse(row.value));
}

export function goalsRpc(db, method, params) {
  const args = goalArguments(method, params);
  if (method === 'goal.list') return { goals: listGoals(db) };
  return db.transaction(() => {
    const { id = randomUUID(), ...patch } = args;
    const key = 'goal.' + id, at = new Date().toISOString();
    let goal;
    if (method === 'goal.create') {
      goal = { id, progress: '', nextStep: '', nextDate: '', completedAt: null, ...patch, createdAt: at, updatedAt: at };
    } else {
      const row = db.get('SELECT value FROM metadata WHERE key=?', key);
      if (!row) throw new Error('Meta não encontrada.');
      goal = JSON.parse(row.value);
      if (method === 'goal.delete') {
        db.run('DELETE FROM metadata WHERE key=?', key);
        db.notify('activity.new', {});
        return { id };
      }
      if (method === 'goal.complete') {
        if (goal.completedAt) return goal;
        patch.completedAt = at;
      }
      if (method === 'goal.update' && goal.completedAt) throw new Error('Esta meta já foi concluída.');
      if (Object.keys(patch).every(field => goal[field] === patch[field])) return goal;
      goal = { ...goal, ...patch, updatedAt: at };
    }
    db.run('INSERT INTO metadata VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, JSON.stringify(goal));
    db.notify('activity.new', {});
    return goal;
  });
}
