export const NEXT_STEP_KINDS = ['expand', 'share', 'save', 'library', 'routine', 'open_pc', 'view_routine'];
// What a bot may still offer. The others stay known only so older messages can be read: asking for details is just typing, and a
// file or a routine already opens from its own card.
export const OFFERED_STEP_KINDS = ['share', 'save', 'routine', 'open_pc'];
const SAVE_MIN = 300;

const personName = /^[\p{L}\p{M}][\p{L}\p{M} .’'-]{0,39}$/u;
export function normalizeNextStep(value) {
  if (!value || !NEXT_STEP_KINDS.includes(value.kind)) return null;
  if (Object.keys(value).some(key => key !== 'kind' && key !== 'recipient')) return null;
  if (value.recipient === undefined) return { kind: value.kind };
  if (value.kind !== 'share' || typeof value.recipient !== 'string' || !personName.test(value.recipient.trim())) return null;
  return { kind: value.kind, recipient: value.recipient.trim() };
}

export function suggestedNextSteps(values) {
  if (!Array.isArray(values) || !values.length || values.length > 3) throw new Error('Sugira de uma a três ações para a resposta.');
  const steps = values.map(normalizeNextStep);
  if (steps.some(step => !step) || new Set(steps.map(step => step.kind)).size !== steps.length) {
    throw new Error('Escolha ações diferentes da lista. Só o envio aceita um nome de destinatário.');
  }
  return steps.filter(step => OFFERED_STEP_KINDS.includes(step.kind));
}

export function nextStepFile(message) {
  // Actions that target one file must be unambiguous.
  return message.attachments?.length === 1 && message.attachments[0]?.id ? message.attachments[0] : null;
}

function canOpenOnPc(file) {
  return /\.(pdf|docx?|xlsx?|pptx?|odt|ods|txt|md|csv|png|jpe?g|gif|webp|mp4|webm)$/i.test(file?.name || '');
}

/** Only what the bot chose for this answer, and only where it makes sense: nothing is added to fill the row. */
export function nextStepsFor(message, { desktop = false, hasChief = false } = {}) {
  if (message.role !== 'assistant' || message.status !== 'complete' || message.streaming || message.progress || message.routineProposal || message.decision) return [];
  const suggested = Array.isArray(message.nextSteps) ? message.nextSteps.map(normalizeNextStep).filter(Boolean) : [];
  if (!suggested.length) return [];
  const file = nextStepFile(message);
  const text = typeof message.text === 'string' ? message.text.trim() : '';
  // A good morning, a round, a notice or a routine's result passes by: there is nothing to keep or to repeat.
  const passing = Boolean(message.initiativeDelivery || message.noticeDelivery || message.routineDelivery);
  const available = {
    share: step => Boolean(step.recipient) && Boolean(text || file),
    save: () => !passing && !message.attachments?.length && text.length >= SAVE_MIN && message.text.length <= 8000,
    routine: () => !passing && hasChief && Boolean(text || file),
    open_pc: () => desktop && canOpenOnPc(file)
  };
  const steps = new Map();
  for (const step of suggested) if (available[step.kind]?.(step) && !steps.has(step.kind)) steps.set(step.kind, step);
  return [...steps.values()].slice(0, 3);
}

export function nextStepLabel({ kind, recipient }) {
  if (kind === 'share') return recipient ? `Preparar envio para ${recipient}` : 'Preparar envio';
  return {
    expand: 'Pedir mais detalhes', save: 'Salvar na Biblioteca', library: 'Ver na Biblioteca',
    routine: 'Transformar em rotina', open_pc: 'Abrir no PC', view_routine: 'Ver rotina'
  }[kind];
}

export function nextStepDraft({ kind, recipient }, message) {
  const file = nextStepFile(message);
  const title = String(file?.name || message.text || '').trim().split('\n')[0].slice(0, 160);
  const context = title ? `\n\n> ${title}` : '';
  if (kind === 'expand') return `Pode explicar melhor este resultado?${context}`;
  if (kind === 'share') return `Prepare o envio deste resultado${recipient ? ` para ${recipient}` : ''} e me mostre antes de enviar.${context}`;
  if (kind === 'routine') return `Quero transformar este resultado em rotina.${context}\n\nHorário: `;
  return '';
}

export function mergeNextStepDraft(previous, text) {
  if (!previous.trim()) return text;
  if (previous === text || previous.endsWith(`\n\n${text}`)) return previous;
  return `${previous.trimEnd()}\n\n${text}`;
}
