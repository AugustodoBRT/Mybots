const text = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 180) : '';
const quoted = value => text(value) ? ` “${text(value)}”` : '';
const website = value => {
  try { return new URL(value).hostname.replace(/^www\./, ''); } catch { return ''; }
};

export function describeAction(tool, args, result, page = {}) {
  const site = website(page.url || result?.url || args.url);
  const name = quoted(result?.name || args.name || args.title);
  switch (tool) {
    case 'sms.send': return { type: 'messages', action: `enviou um SMS para ${args.number}`, icon: 'chat' };
    case 'sms.search': return { type: 'messages', action: 'buscou mensagens SMS', icon: 'chat' };
    case 'email.search': return { type: 'messages', action: `buscou e-mails${args.subject || args.query ? ' sobre' + quoted(args.subject || args.query) : ''}`, icon: 'mail' };
    case 'email.read': return { type: 'messages', action: `leu o e-mail${quoted(result?.subject)}`, icon: 'mail', repeat: 'leu {n} e-mails' };
    case 'notify.user': return { type: 'messages', action: `enviou a notificação${quoted(args.title)}`, icon: 'bell' };
    case 'browser.open': return { type: 'web', action: site ? `abriu ${site}` : 'abriu uma página', icon: 'globe' };
    case 'browser.read': return { type: 'web', action: `leu ${text(page.title || result?.title) ? 'a página' + quoted(page.title || result.title) : site ? 'uma página em ' + site : 'uma página'}`,
      icon: 'globe', repeat: `leu {n} páginas${site ? ' em ' + site : ''}` };
    case 'browser.login': return { type: 'web', action: site ? `entrou em ${site}` : 'entrou no site', icon: 'globe' };
    case 'browser.find': return { type: 'web', action: `procurou${quoted(args.query)} na página`, icon: 'search', repeat: 'fez {n} buscas na página' };
    case 'browser.screenshot': return { type: 'web', action: 'viu a página no navegador', icon: 'globe', repeat: 'viu {n} páginas no navegador' };
    case 'browser.submit': {
      const recipients = (args.fields || []).filter(field => field.label === 'Destinatário').map(field => text(field.value)).join(', ');
      const mail = /^(mail\.google\.com|outlook\.(live|office)\.com)$/.test(site);
      if (recipients) return { type: 'messages', action: `enviou ${mail ? 'um e-mail' : 'uma mensagem'} para ${recipients}`, icon: 'chat' };
      if (/^(apagar|excluir|delete)/i.test(args.label)) return { type: 'web', action: `acionou a exclusão${site ? ' em ' + site : ''}`, icon: 'globe' };
      return { type: 'web', action: `enviou um formulário${site ? ' em ' + site : ''}`, icon: 'globe' };
    }
    case 'browser.upload': return { type: 'files', action: `enviou um arquivo${site ? ' para ' + site : ''}`, icon: 'folder' };
    case 'file.create': return { type: 'files', action: `criou o arquivo${name}`, icon: 'folder' };
    case 'file.send': return { type: 'files', action: `enviou o arquivo${name}`, icon: 'folder' };
    case 'file.list': return { type: 'files', action: 'consultou os arquivos', icon: 'folder' };
    case 'attachment.read': return { type: 'files', action: `leu um anexo${name}`, icon: 'folder', repeat: 'leu {n} anexos' };
    case 'person_memory.save':
    case 'memory.write': return { type: 'memory', action: 'guardou uma lembrança', icon: 'memory', repeat: 'guardou {n} lembranças' };
    case 'person_memory.read':
    case 'memory.read': return { type: 'memory', action: 'consultou a memória', icon: 'memory' };
    case 'person_memory.forget':
    case 'memory.delete': return { type: 'memory', action: 'removeu uma lembrança', icon: 'memory' };
    case 'task.create_item': return { type: 'work', action: `criou a pendência${name}`, icon: 'check' };
    case 'task.update_item': return { type: 'work', action: `atualizou a pendência${name}`, icon: 'check' };
    case 'routine.list': return { type: 'work', action: 'consultou as rotinas', icon: 'clock' };
    case 'phone.screen': return { type: 'device', action: 'consultou a tela do celular', icon: 'phone', repeat: 'consultou a tela do celular {n} vezes' };
    case 'phone.open_app': return { type: 'device', action: `abriu ${text(args.app)} no celular`, icon: 'phone' };
    case 'contacts.search': return { type: 'device', action: 'buscou nos contatos', icon: 'phone' };
    case 'notifications.recent': return { type: 'device', action: 'consultou as notificações do celular', icon: 'bell' };
    default: return null;
  }
}

const events = {
  item_created: ['work', 'criou uma pendência', 'check'],
  item_updated: ['work', 'atualizou uma pendência', 'check'],
  item_reminder: ['work', 'avisou sobre um prazo', 'bell'],
  routine_created: ['work', 'programou uma rotina', 'clock'],
  routine_updated: ['work', 'alterou uma rotina', 'clock'],
  routine_deleted: ['work', 'apagou uma rotina', 'clock'],
  routine_done: ['work', 'executou uma rotina', 'clock'],
  routine_failed: ['work', 'teve um problema numa rotina', 'clock'],
  initiative_morning: ['work', 'enviou o resumo da manhã', 'clock'],
  initiative_round: ['work', 'fez uma ronda', 'search'],
  initiative_diary: ['work', 'escreveu o diário', 'memory'],
  file_created: ['files', 'criou um arquivo', 'folder'],
  browser_downloaded: ['files', 'baixou um arquivo', 'folder'],
  wallet_pay: ['money', 'preparou um pagamento', 'wallet'],
  negotiation_closed: ['money', 'fechou um negócio', 'wallet'],
  note_written: ['memory', 'guardou uma nota', 'memory'],
  note_archived: ['memory', 'arquivou uma nota', 'memory'],
  note_removed: ['memory', 'removeu uma nota', 'memory'],
  negotiation_accepted: ['money', 'recebeu a confirmação de uma proposta', 'wallet'],
  negotiation_refused: ['money', 'recebeu uma recusa da proposta', 'wallet'],
  approval_expired: ['approvals', 'ficou sem aprovação no prazo', 'shield'],
  approval_denied: ['approvals', 'recebeu uma recusa', 'shield']
};

const previous = {
  'Buscar e-mails': ['messages', 'buscou e-mails', 'mail'],
  'Ler e-mail': ['messages', 'leu um e-mail', 'mail'],
  'Navegador: abrir site': ['web', 'abriu uma página', 'globe'],
  'Navegador: ler página': ['web', 'leu uma página', 'globe'],
  'Enviar SMS': ['messages', 'enviou um SMS', 'chat']
};

export function activityTimeline(db) {
  return db.all(`SELECT activity.*,room_turns.room_id FROM activity LEFT JOIN room_turns USING(task_id)
    WHERE kind IN (${['action', ...Object.keys(events)].map(() => '?').join(',')})
       OR kind='tool_done' AND detail IN (${Object.keys(previous).map(() => '?').join(',')})
       AND NOT EXISTS (SELECT 1 FROM activity AS saved WHERE saved.task_id=activity.task_id AND saved.kind='action')
    ORDER BY activity.id DESC LIMIT 240`, 'action', ...Object.keys(events), ...Object.keys(previous).map(label => label + ': concluído.')).flatMap(row => {
    const bot = db.bot(row.bot_id);
    if (!bot) return [];
    const converted = row.kind === 'action' ? JSON.parse(row.detail) : null;
    const old = row.kind === 'tool_done' && previous[row.detail.replace(/: concluído\.$/, '')];
    const [type, action, icon] = converted ? [] : old || events[row.kind];
    const words = converted || { type, action, icon, ...(old ? {} : { detail: row.detail }) };
    return [{ ...words, id: row.id, botId: row.bot_id, botName: bot.name, at: row.created_at,
      roomId: row.room_id, taskId: row.task_id }];
  });
}
