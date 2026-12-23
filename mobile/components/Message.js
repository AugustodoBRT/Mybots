import { useDraftText } from '../state/useStore';
import { desktop } from '../desktop';
import { sameMessage } from '../message-cache';
import { nextStepLabel, nextStepsFor } from '../next-step';
import { Pill } from './kit';
import { memo, useRef, useState } from 'react';
import { View, Pressable, Text, TextInput } from 'react-native';
import { styles } from '../styles';
import { Icon, C, F } from '../theme';
import { claudeName, findModel, EFFORT_NAMES, Avatar, tokensLabel } from './shared';
import { FileChip, FileCard, RichText } from '../RichMessage';
import { ImageBubble } from './ImageBubble';
import { isPicture } from '../attachment-images';
import { copyText } from '../native';
import { RoutineSwitch } from '../screens/Routines';

/** On the computer, a quiet button that opens the message options; it shows while the pointer is over the message. */
function MoreButton({ onPress }) {
  if (!desktop || !onPress) return null;
  return <Pressable accessibilityRole="button" accessibilityLabel="Opções da mensagem" dataSet={{ hoverOnly: 'true' }}
    onPress={onPress} style={({ hovered }) => [{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minWidth: 44, minHeight: 44, marginVertical: -11, borderRadius: 10 }, hovered && { backgroundColor: C.text + '12' }]}>
    <Icon name="more" size={14} color={C.muted} /></Pressable>;
}

/** On the computer, a quiet button that copies the message; it shows while the pointer is over the message. */
function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  if (!desktop || !String(text || '').trim()) return null;
  return <Pressable accessibilityRole="button" accessibilityLabel={copied ? 'Mensagem copiada' : 'Copiar mensagem'} dataSet={{ hoverOnly: copied ? 'shown' : 'true' }}
    onPress={async () => { try { await copyText(String(text).trim()); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch {} }}
    style={({ hovered }) => [{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minWidth: 44, minHeight: 44, marginVertical: -11, paddingHorizontal: 10, borderRadius: 10 }, hovered && { backgroundColor: C.text + '12' }]}>
    <Icon name={copied ? 'check' : 'copy'} size={13} color={copied ? C.good : C.muted} /><Text style={{ color: copied ? C.good : C.muted, fontFamily: F.m, fontSize: 11 }}>{copied ? 'Copiado' : 'Copiar'}</Text></Pressable>;
}

// Answers a bot's decision (user_decide); App sets it to the supervisor call, so the cards need no extra prop through the lists.
export const decisionHandler = { current: null };

/** A bot's question with options to tap and, always last, "Escrever minha resposta"; after the answer, what was chosen stays marked. */
export function DecisionCard({ decision }) {
  const [writing, setWriting] = useState(false), [text, setText] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const done = decision.answer !== undefined && decision.answer !== null, closed = done || decision.expired;
  const send = async answer => {
    if (busy || closed || !decisionHandler.current) return;
    setBusy(true); setError('');
    try { await decisionHandler.current(decision.id, answer); setWriting(false); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const pill = (label, chosen, onPress, key) => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: chosen, disabled: closed || busy }} disabled={closed || busy} onPress={onPress}
    style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 14, borderRadius: desktop ? 14 : 22, maxWidth: '100%', borderWidth: 1, borderColor: chosen ? C.accent : C.line2, backgroundColor: chosen ? C.accent + '22' : C.surface2 }, pressed && { opacity: 0.7 }, closed && !chosen && { opacity: 0.45 }]}>
    {chosen ? <Icon name="check" size={15} color={C.accent} /> : !desktop ? <Icon name="reply" size={14} color={C.muted} /> : null}<Text style={{ flex: desktop ? 1 : undefined, flexShrink: 1, color: chosen ? C.accent : C.text, fontFamily: F.s, fontSize: 14.5 }}>{label}</Text></Pressable>;
  return <View style={desktop ? { gap: 8, marginTop: 10 } : { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
    {decision.options.map((option, index) => pill(option, done && !decision.written && decision.answer === option, () => send({ option: index + 1 }), option))}
    {done && decision.written ? pill(decision.answer, true, null, 'written') : null}
    {!closed ? (writing ? <View style={{ gap: 8, width: '100%' }}>
      <TextInput value={text} onChangeText={setText} autoFocus multiline maxLength={4000} placeholder="Sua resposta…" placeholderTextColor={C.faint}
        style={{ minHeight: 44, borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: C.surface2, color: C.text, fontFamily: F.m, fontSize: 14.5, paddingHorizontal: 14, paddingVertical: 10 }} />
      <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancelar" onPress={() => setWriting(false)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14 }}><Text style={{ color: C.muted, fontFamily: F.m }}>Cancelar</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Enviar" disabled={!text.trim() || busy} onPress={() => send({ text: text.trim() })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 14, backgroundColor: C.accent, opacity: text.trim() && !busy ? 1 : 0.5 }}>
          <Icon name="send" size={14} color={C.accentInk} /><Text style={{ color: C.accentInk, fontFamily: F.b }}>Enviar</Text></Pressable>
      </View></View>
      : pill('Escrever minha resposta', false, () => setWriting(true), 'write')) : null}
    {decision.expired ? <Text style={{ color: C.muted, fontFamily: F.m, fontSize: 12.5 }}>{decision.replaced ? 'Substituída por uma pergunta mais nova logo abaixo.' : 'Expirou sem resposta; o bot seguiu sem essa escolha.'}</Text> : null}
    {decision.deadline && !closed ? <Text style={{ color: C.muted, fontFamily: F.m, fontSize: 12.5 }}>Responda até {new Date(decision.deadline).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</Text> : null}
    {error ? <Text style={styles.messageErrorText}>{error}</Text> : null}
  </View>;
}

export const routineHandler = { current: null };

const PROPOSAL_ACTION = {
  create: ['Criar rotina', 'Criar', 'Rotina criada'],
  update: ['Mudar rotina', 'Salvar mudança', 'Rotina alterada'],
  delete: ['Apagar rotina', 'Apagar', 'Rotina apagada'],
  pause: ['Pausar rotina', 'Pausar', 'Rotina pausada'],
  resume: ['Retomar rotina', 'Retomar', 'Rotina retomada']
};

function RoutineButton({ label, onPress, primary, disabled }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [{ minHeight: 44, borderRadius: 22, paddingHorizontal: 15, alignItems: 'center', justifyContent: 'center',
      backgroundColor: primary ? C.accent : C.surface2, opacity: disabled || pressed ? 0.55 : 1 }]}>
    <Text style={{ color: primary ? C.accentInk : C.text, fontFamily: F.b, fontSize: 13 }}>{label}</Text>
  </Pressable>;
}

function RoutineProposal({ proposal }) {
  const [pending, setPending] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [failure, setFailure] = useState('');
  const [quietChoice, setQuietChoice] = useState(undefined);
  const [heading, action, done] = PROPOSAL_ACTION[proposal.action];
  const reminder = proposal.kind === 'reminder';
  const canEdit = ['create', 'update'].includes(proposal.action);
  const evenQuiet = proposal.state === 'pending' ? quietChoice ?? Boolean(proposal.evenQuiet) : Boolean(proposal.evenQuiet);
  const confirm = async () => {
    if (pending || !routineHandler.current) return;
    setPending(true); setFailure('');
    try { await routineHandler.current.confirm(proposal.id, quietChoice); setAccepted(true); }
    catch (error) { setFailure(error.message); }
    finally { setPending(false); }
  };
  const state = accepted || proposal.state === 'accepted' ? done : proposal.state === 'replaced' ? 'Proposta substituída' : '';
  return <View style={{ gap: 8, paddingVertical: 4 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
      <Icon name={reminder ? 'bell' : 'clock'} size={17} color={C.accent} />
      <Text style={{ color: C.muted, fontFamily: F.s, fontSize: 13 }}>{heading}</Text>
    </View>
    <Text style={[styles.messageText, { fontFamily: F.b }]}>{proposal.title}</Text>
    <Text style={styles.messageText} selectable>{proposal.instructions}</Text>
    <Text style={{ color: C.muted, fontFamily: F.m, lineHeight: 19, fontSize: 13 }}>{proposal.when}{'\n'}{proposal.botName} · {reminder ? 'Lembrete' : 'Tarefa'}{proposal.room ? ` · ${proposal.room}` : ''}</Text>
    {proposal.action !== 'delete' && <Text style={{ color: C.muted, fontFamily: F.m, lineHeight: 19, fontSize: 13 }}>
      {reminder ? 'Só entrega o lembrete.' : 'O bot usa as permissões atuais. Se uma ação pedir aprovação, você decide durante a execução.'}{' '}
      {proposal.notify ? 'Com notificação' : 'Sem notificação'}{state && evenQuiet ? ', mesmo no silêncio.' : '.'}
    </Text>}
    {!state && canEdit ? <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <Text style={{ flex: 1, color: C.text, fontFamily: F.m, fontSize: 13 }}>Mesmo no silêncio</Text>
      <RoutineSwitch label="Mesmo no silêncio" value={evenQuiet} disabled={pending} onPress={() => setQuietChoice(!evenQuiet)} />
    </View> : null}
    {state ? <Text style={{ color: C.muted, fontFamily: F.s, fontSize: 13 }}>{state}</Text> :
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <RoutineButton label={pending ? 'Salvando…' : action} onPress={confirm} primary disabled={pending} />
        {canEdit && <RoutineButton label="Mudar" onPress={() => routineHandler.current?.edit(proposal)} disabled={pending} />}
      </View>}
    {failure ? <Text accessibilityLiveRegion="polite" style={styles.messageErrorText}>{failure}</Text> : null}
  </View>;
}

function NextSteps({ message, steps, onPress }) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const pick = async step => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try {
      await onPress(step, message);
      if (step.kind === 'save') setSaved(true);
    } catch (failure) {
      setError(failure.message || 'Não foi possível concluir esta ação.');
    } finally {
      pending.current = false; setBusy(false);
    }
  };
  return <View style={{ gap: 6, marginTop: 10 }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {steps.map(step => {
        const done = step.kind === 'save' && saved;
        return <Pill key={step.kind} ghost title={done ? 'Salvo na Biblioteca' : nextStepLabel(step)} icon={done ? 'check' : undefined}
          disabled={busy || done} onPress={() => pick(step)} style={{ minHeight: 44, maxWidth: '100%', paddingHorizontal: 14, paddingVertical: 7,
            backgroundColor: 'transparent', borderWidth: 1.5, borderColor: C.line2 }}
          textStyle={{ flexShrink: 1, textAlign: 'center', fontFamily: F.s, fontSize: 14 }} />;
      })}
    </View>
    {error ? <Text accessibilityLiveRegion="polite" style={styles.messageErrorText}>{error}</Text> : null}
  </View>;
}

export function MessageView({ message, bot, models, onRetry, busy, onFile, fileBusy, group = false, onHold, focused = false, onNextStep, hasChief }) {
  const routine = message.origin === 'routine' || message.origin === 'team' || message.origin === 'decision' || message.origin === 'job';
  const user = message.role === 'user' && !routine;
  const [expanded, setExpanded] = useState(false);
  const steps = onNextStep ? nextStepsFor(message, { desktop, hasChief }) : [];
  const time = new Date(message.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (routine) return <View style={styles.routineRow}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Rotina ${message.routineTitle}`} onPress={() => setExpanded(value => !value)} style={styles.routineChip}>
      <View style={styles.routineChipHead}><Icon name={message.initiative === 'morning' ? 'sun' : message.initiative ? 'bell' : 'bolt'} size={14} color={C.sky} /><Text style={styles.routineChipText} numberOfLines={1}>{message.origin === 'decision' ? 'Sua decisão foi entregue ao bot' : message.origin === 'team' || message.origin === 'job' || message.initiative ? '' : 'Rotina · '}{message.origin === 'decision' ? '' : message.routineTitle} · {time}</Text><Icon name={expanded ? 'back' : 'down'} size={14} color={C.faint} /></View>
      {expanded && <Text selectable style={styles.routineDetail}>{message.text}</Text>}
    </Pressable>
    {message.status === 'error' && <Text style={styles.messageErrorText}>{message.error || 'A rotina não foi concluída.'}{message.routineId ? <Text accessibilityRole="button" onPress={() => routineHandler.current?.open(message.routineId)}> · Ver rotina</Text> : null}</Text>}
  </View>;
  const model = message.model ? `${message.fallback ? 'Reserva · ' : ''}${claudeName(message.modelId) || findModel(models, message)?.displayName || message.model}${message.reasoningEffort ? ` · ${EFFORT_NAMES[message.reasoningEffort] || message.reasoningEffort}` : ''}` : '';
  const error = message.status === 'error' && <View style={styles.messageError}>
    <Icon name="alert" size={16} color={C.red} /><Text style={styles.messageErrorText}>{message.error || 'A resposta não foi concluída.'}</Text>
    {/* On the phone, an IA whose limit ran out is answered by the card under the conversation (use another IA or wait). */}
    {message.limit && !desktop ? null : <Pressable accessibilityRole="button" disabled={busy} onPress={() => onRetry(message.text, message)} style={styles.retryButton}><Icon name="refresh" size={14} color={C.text} /><Text style={styles.retryText}>Tentar de novo</Text></Pressable>}
  </View>;
  const files = message.attachments?.length ? <View style={styles.messageFiles}>{message.attachments.map(file => isPicture(file) ? <ImageBubble key={file.id} file={file} onPress={onFile} /> : user ? <FileChip key={file.id} file={file} busy={fileBusy === file.id} onPress={onFile} /> : <FileCard key={file.id} file={file} busy={fileBusy === file.id} onPress={onFile} />)}</View> : null;
  if (user) return <View dataSet={desktop ? { desktopMessage: "user" } : undefined} style={[styles.messageRow, styles.userMessageRow, ...(message.reaction ? [{ marginBottom: 14 }] : [])]}>
    <View style={focused ? [styles.messageBubble, styles.userBubble, { borderWidth: 1.5, borderColor: C.accent }] : [styles.messageBubble, styles.userBubble]}>
      {files}
      {message.text && message.text !== 'Veja o anexo.' ? <Text selectable style={styles.messageText}>{message.text}</Text> : null}
      {(() => { const stamp = (message.via === 'chief' ? `${message.asker || 'Você'} · ` : '') + time + (message.live ? (message.delivered === 'live' ? ' · entregue ao bot enquanto ele trabalhava' : ' · chega ao bot na próxima ação dele') : '');
        return desktop ? <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6, marginTop: 5 }}>{message.text !== 'Veja o anexo.' ? <CopyButton text={message.text} /> : null}{onHold ? <MoreButton onPress={() => onHold(message)} /> : null}<Text style={[styles.userTime, { marginTop: 0 }]}>{stamp}</Text></View>
          : <Text style={styles.userTime}>{stamp}</Text>; })()}
      {message.reaction ? <>{error}<View accessible accessibilityLabel={`Reação: ${message.reaction}`} style={styles.reaction}><Text style={styles.reactionText}>{message.reaction}</Text></View></> : error}
    </View>
  </View>;
  return <View dataSet={desktop ? { desktopMessage: "assistant" } : undefined} style={message.reaction ? [styles.messageRow, { marginBottom: 14 }] : styles.messageRow}>
    {group ? <Avatar bot={bot} size={30} animated={false} tile={false} /> : null}
    <View style={focused ? [styles.messageBubble, styles.assistantBubble, { borderWidth: 1.5, borderColor: C.accent }] : [styles.messageBubble, styles.assistantBubble]}>
      {desktop ? <View style={styles.messageMeta}>{group || desktop ? <Text style={styles.messageSpeaker}>{bot.name}</Text> : null}<Text style={styles.messageTime}>{time}{model ? ` · ${model}` : ''}{message.usage ? ` · ${tokensLabel(message.usage.input + message.usage.output)} tokens` : ''}</Text>{desktop ? <View style={{ flex: 1, minWidth: 8 }} /> : null}<CopyButton text={message.text} />{onHold ? <MoreButton onPress={() => onHold(message)} /> : null}</View>
        : group ? <View style={styles.messageMeta}><Text style={styles.messageSpeaker}>{bot.name}</Text><Text style={styles.messageTime}>{time}</Text></View>
        : message.fallback ? <View style={styles.messageMeta}><Text style={styles.messageTime}>Respondido pela IA reserva</Text></View> : null}
      {files}
      {message.routineProposal ? <RoutineProposal proposal={message.routineProposal} /> : message.routineDelivery ?
        <View style={{ gap: 8 }}>
          <Text style={{ color: C.muted, fontFamily: F.s, fontSize: 13 }}>{message.routineDelivery.title}{message.routineDelivery.delayed ? ' · Chegou com atraso' : ''}</Text>
          <RichText files={message.attachments} botId={bot.id} onFile={desktop ? onFile : undefined} id={message.id} text={message.text} textStyle={styles.messageText} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {!steps.some(step => step.kind === 'view_routine') && <RoutineButton label="Ver rotina" onPress={() => routineHandler.current?.open(message.routineDelivery.id)} />}
            {message.routineDelivery.botId && <RoutineButton label="Ver conversa do bot" onPress={() => routineHandler.current?.openBot(message.routineDelivery.botId)} />}
          </View>
        </View> : <RichText files={message.attachments} botId={bot.id} onFile={desktop ? onFile : undefined} id={message.id} text={message.text} textStyle={styles.messageText} />}
      {(() => { const tail = message.decision ? <><DecisionCard decision={message.decision} />{error}</> : steps.length ?
        <NextSteps message={message} steps={steps} onPress={onNextStep} /> : error; return message.reaction ? <>{tail}<View accessible accessibilityLabel={`Reação: ${message.reaction}`} style={styles.reaction}><Text style={styles.reactionText}>{message.reaction}</Text></View></> : tail; })()}
    </View>
  </View>;
}

export const Message = memo(MessageView, sameMessage);

/** One row of the conversation from the first word to the saved message: while `stream` is set the text comes as it is written. */
export function LiveMessage({ stream, message, ...props }) {
  const text = useDraftText(stream);
  return <Message {...props} message={stream ? { ...message, text } : message} />;
}
