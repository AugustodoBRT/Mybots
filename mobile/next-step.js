export const NEXT_STEP_KINDS = ['expand', 'share', 'save', 'library', 'routine', 'open_pc', 'view_routine'];

const personName = /^[\p{L}\p{M}][\p{L}\p{M} .’'-]{0,39}$/u;
export function normalizeNextStep(value) {
  if (!value || !NEXT_STEP_KINDS.includes(value.kind)) return null;
  if (Object.keys(value).some(key => key !== 'kind' && key !== 'recipient')) return null;
  if (value.recipient === undefined) return { kind: value.kind };
  if (value.kind !== 'share' || typeof value.recipient !== 'string' || !personName.test(value.recipient.trim())) return null;
  return { kind: value.kind, recipient: value.recipient.trim() };
}

export function suggestedNextSteps(values) {
  if (!Array.isArray(values) || values.length < 2 || values.length > 3) throw new Error('Sugira duas ou três ações para a resposta.');
  const steps = values.map(normalizeNextStep);
  if (steps.some(step => !step) || new Set(steps.map(step => step.kind)).size !== steps.length) {
    throw new Error('Escolha ações diferentes da lista. Só o envio aceita um nome de destinatário.');
  }
  return steps;
}

export function nextStepFile(message) {
  // Actions that target one file must be unambiguous.
  return message.attachments?.length === 1 && message.attachments[0]?.id ? message.attachments[0] : null;
}

function canOpenOnPc(file) {
  return /\.(pdf|docx?|xlsx?|pptx?|odt|ods|txt|md|csv|png|jpe?g|gif|webp|mp4|webm)$/i.test(file?.name || '');
}

export function nextStepsFor(message, { desktop = false, hasChief = false } = {}) {
  if (message.role !== 'assistant' || message.status !== 'complete' || message.streaming || message.progress || message.routineProposal || message.decision) return [];
  const file = nextStepFile(message);
  const hasText = typeof message.text === 'string' && Boolean(message.text.trim());
  const suggested = Array.isArray(message.nextSteps) ? message.nextSteps.slice(0, 3) : [];
  const routineResult = Boolean(message.routineDelivery?.id);
  const hasFiles = Boolean(message.attachments?.length);
  if (!suggested.length && !hasFiles && !routineResult && !message.initiativeDelivery && !message.noticeDelivery) return [];

  const defaults = [
    ...(hasFiles ? ['library', 'share', 'open_pc'] : []),
    ...(routineResult ? ['view_routine'] : []),
    'save', 'expand', 'routine'
  ];
  const available = {
    expand: hasText, share: hasText || Boolean(file), save: hasText && !hasFiles && message.text.length <= 8000,
    library: hasFiles, routine: hasChief && (hasText || Boolean(file)),
    open_pc: desktop && canOpenOnPc(file), view_routine: routineResult
  };
  const steps = new Map();
  const valid = suggested.map(normalizeNextStep).filter(step => step && available[step.kind]);
  const count = valid.length ? Math.max(2, valid.length) : 3;
  for (const step of [...valid, ...defaults.map(kind => ({ kind }))]) {
    if (available[step.kind] && !steps.has(step.kind)) steps.set(step.kind, step);
    if (steps.size === count) break;
  }
  return steps.size >= 2 ? [...steps.values()] : [];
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
