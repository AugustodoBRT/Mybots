const DAY = 86_400_000;

export const ideaCatalog = [
  { title: 'Produtividade', ideas: [
    { icon: 'list', title: 'Priorizar minhas pendências', prompt: 'Veja as pendências da equipe, indique as três prioridades e sugira por onde começo.' },
    { icon: 'calendar', title: 'Preparar uma rotina semanal', prompt: 'Ajude-me a montar uma rotina semanal para revisar minhas pendências. Proponha um horário antes de criar.' }
  ] },
  { title: 'E-mail', ideas: [
    { icon: 'mail', title: 'Separar e-mails que pedem resposta', prompt: 'Veja os e-mails recentes da minha conta conectada e separe os que precisam de resposta. Se eu ainda não tiver conectado a conta, me mostre como fazer.' }
  ] },
  { title: 'Estudos', ideas: [
    { icon: 'file', title: 'Montar um plano de estudo', prompt: 'Monte um plano de estudo a partir dos prazos já anotados. Se faltar a matéria ou algum prazo, me pergunte.' }
  ] },
  { title: 'Finanças', ideas: [
    { icon: 'file', title: 'Montar uma planilha de gastos', prompt: 'Crie uma planilha simples para registrar gastos do mês, com data, categoria, valor e total por categoria.' }
  ] },
  { title: 'Casa', ideas: [
    { icon: 'bell', title: 'Lembrar de uma tarefa da casa', prompt: 'Ajude-me a configurar um lembrete recorrente para uma tarefa da casa. Vamos escolher a tarefa e o horário.' }
  ] }
];

export function offersFor(data = {}, now = Date.now()) {
  const parts = new Intl.DateTimeFormat('pt-BR', { timeZone: data.timeZone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const { year, month, day } = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const todayAt = Date.parse(`${year}-${month}-${day}T00:00:00Z`);
  const dueSoon = (data.pendingItems || []).filter(item => {
    if (item.state !== 'open' || !item.due) return false;
    const days = (Date.parse(item.due.slice(0, 10) + 'T00:00:00Z') - todayAt) / DAY;
    return days >= 0 && days <= 7;
  }).sort((a, b) => a.due.localeCompare(b.due));
  const offers = [];
  if (dueSoon.length) {
    const next = dueSoon[0];
    offers.push({ icon: 'clock', title: 'Preparar o próximo prazo', sub: `${next.title} · ${next.dueLabel || next.due.slice(0, 10).split('-').reverse().join('/')}`,
      prompt: `Ajude-me a planejar a pendência “${next.title}”. Confira o prazo anotado e sugira o primeiro passo.` });
  }
  if (dueSoon.length >= 2 && !(data.routines || []).some(routine => routine.enabled && routine.trigger?.type === 'daily')) {
    offers.push({ icon: 'calendar', title: 'Revisar prazos todo dia', sub: `${dueSoon.length} pendências vencem nos próximos dias.`,
      prompt: 'Proponha uma rotina diária para revisar minhas pendências com prazo. Confirme comigo o horário antes de criar.' });
  }
  const account = (data.googleAccounts || []).find(email =>
    !(data.bots || []).some(bot => !bot.deletedAt && bot.googleAccount === email) && data.email?.address !== email);
  if (account) offers.push({ icon: 'mail', title: 'Aproveitar uma conta Google', sub: `${account} ainda está sem bot associado.`,
    prompt: `Minha conta Google ${account} está cadastrada. Mostre como posso usá-la no MyBots para consultar e-mails ou a agenda.` });
  return offers;
}
