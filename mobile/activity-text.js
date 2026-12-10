export const ACTIVITY_TYPES = {
  messages: 'Mensagens', web: 'Navegação', files: 'Arquivos', memory: 'Memória',
  work: 'Tarefas e rotinas', device: 'Celular', money: 'Compras', approvals: 'Aprovações'
};

export function groupActivity(entries, botId, type) {
  const groups = [];
  for (const item of entries) {
    if ((botId && item.botId !== botId) || (type && item.type !== type)) continue;
    const day = new Date(item.at).toDateString();
    let group = groups.at(-1);
    if (!group || group.day !== day) {
      group = { day, at: item.at, rows: [] };
      groups.push(group);
    }
    const previous = group.rows.at(-1);
    const sameTurn = item.taskId && previous?.taskId === item.taskId && item.botId === previous.botId;
    const close = previous && Date.parse(previous.entries.at(-1).at) - Date.parse(item.at) <= 5 * 60_000;
    if (sameTurn && close && item.repeat && item.repeat === previous.repeat && item.type === previous.type) {
      previous.entries.push(item);
      previous.title = `${item.botName} ${item.repeat.replace('{n}', previous.entries.length)}`;
    } else group.rows.push({ ...item, title: `${item.botName} ${item.action}`, entries: [item] });
  }
  return groups;
}
