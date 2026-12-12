const DAY = 86_400_000;
const activeBots = data => (data.bots || []).filter(bot => !bot.deletedAt);
export const canDraftWithChief = data => Boolean(data?.supervisorConnected && data.chiefReady);
const openItems = data => (data.pendingItems || []).filter(item => item.state === 'open');
const activeDaily = data => (data.routines || []).some(routine => routine.enabled && routine.trigger?.type === 'daily');

export function canOfferWeekly(data = {}) {
  return canDraftWithChief(data) && activeBots(data).length >= 2 &&
    (openItems(data).length > 0 || (data.routines || []).some(routine => routine.enabled)) &&
    !(data.routines || []).some(routine => routine.origin === 'weekly');
}

export function chiefSuggestions(data = {}) {
  if (!canDraftWithChief(data)) return [];
  const suggestions = [];
  if (openItems(data).length) suggestions.push({
    key: 'today', icon: 'sun', label: 'O que temos para hoje?', prompt: 'Veja o que está pendente e me diga por onde vale começar hoje.'
  });
  if (!(data.routines || []).some(routine => routine.enabled)) suggestions.push({
    key: 'routine', icon: 'bolt', label: 'Criar uma rotina', prompt: 'Quero criar uma rotina. Ajude-me a definir a tarefa e o horário.'
  });
  if (activeBots(data).length === 1) suggestions.push({
    key: 'bot', icon: 'users', label: 'Montar um bot', prompt: 'Quero criar um novo bot para cuidar de uma tarefa. Me ajude a definir o que ele vai fazer.'
  });
  return suggestions;
}

export function ideaCatalog(data = {}) {
  const ideas = [];
  const productivity = [];
  if (openItems(data).length) {
    productivity.push({ icon: 'list', title: 'Priorizar minhas pendências', prompt: 'Veja minhas pendências em aberto e indique por onde começar.' });
    if (!activeDaily(data)) productivity.push({
      icon: 'calendar', title: 'Preparar uma rotina semanal',
      prompt: 'Ajude-me a montar uma rotina semanal para revisar minhas pendências. Proponha um horário antes de criar.'
    });
  }
  if (productivity.length) ideas.push({ title: 'Produtividade', ideas: productivity });
  if (data.email?.status === 'connected' && data.chiefCanReadEmail) ideas.push({ title: 'E-mail', ideas: [
    { icon: 'mail', title: 'Separar e-mails que pedem resposta', prompt: 'Veja os e-mails recentes da minha conta conectada e separe os que precisam de resposta.' }
  ] });
  if ((data.goals || []).some(goal => goal.area === 'financas' && !goal.completedAt)) ideas.push({ title: 'Finanças', ideas: [
    { icon: 'file', title: 'Montar uma planilha de gastos', prompt: 'Crie uma planilha simples para registrar gastos do mês, com data, categoria, valor e total por categoria.' }
  ] });
  return ideas;
}

export function offersFor(data = {}, now = Date.now()) {
  const parts = new Intl.DateTimeFormat('pt-BR', { timeZone: data.timeZone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const { year, month, day } = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const todayAt = Date.parse(`${year}-${month}-${day}T00:00:00Z`);
  const dueSoon = openItems(data).filter(item => {
    if (!item.due) return false;
    const days = (Date.parse(item.due.slice(0, 10) + 'T00:00:00Z') - todayAt) / DAY;
    return days >= 0 && days <= 7;
  }).sort((a, b) => a.due.localeCompare(b.due));
  const offers = [];
  if (dueSoon.length) {
    const next = dueSoon[0];
    offers.push({ icon: 'clock', title: 'Preparar o próximo prazo', sub: `${next.title} · ${next.dueLabel || next.due.slice(0, 10).split('-').reverse().join('/')}`,
      prompt: `Ajude-me a planejar a pendência “${next.title}”. Confira o prazo anotado e sugira o primeiro passo.` });
  }
  if (dueSoon.length >= 2 && !activeDaily(data)) {
    offers.push({ icon: 'calendar', title: 'Revisar prazos todo dia', sub: `${dueSoon.length} pendências vencem nos próximos dias.`,
      prompt: 'Prepare uma rotina diária para revisar minhas pendências com prazo.' });
  }
  const account = data.chiefCanBrowse && (data.googleAccounts || []).find(email =>
    !activeBots(data).some(bot => bot.googleAccount === email) && data.email?.address !== email);
  if (account) offers.push({ icon: 'mail', title: 'Aproveitar uma conta Google', sub: `${account} ainda está sem bot associado.`,
    prompt: `Minha conta Google ${account} está cadastrada. Mostre como posso usá-la no MyBots para consultar e-mails ou a agenda.` });
  return offers;
}
