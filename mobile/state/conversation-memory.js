import { useEffect, useState } from 'react';

export function useConversationMemory(call, id, room, version, messages, onError) {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const key = room ? 'roomId' : 'botId';
  useEffect(() => {
    if (!call || !id) return;
    let live = true;
    call('chat.memory', { [key]: id }).then(result => {
      if (live) setState({ ...result, id });
    }, () => {});
    return () => { live = false; };
  }, [id, key, version, messages, Boolean(call)]);
  const current = state?.id === id ? state : null;
  const toggle = async () => {
    if (!current?.canChange || busy) return;
    setBusy(true);
    try {
      const result = await call('chat.memory', { [key]: id, memoryless: !current.memoryless });
      setState({ ...result, id });
    } catch (error) { onError(error.message); }
    finally { setBusy(false); }
  };
  return { memoryless: current?.memoryless, canChange: current?.canChange && !busy, busy, toggle };
}

export function memoryMenu(memory) {
  return memory.canChange ? [{
    key: 'memory', label: memory.memoryless ? 'Usar a memória' : 'Conversa sem memória', icon: 'memory',
    sub: memory.memoryless ? 'Retomar nesta conversa' : 'Começar sem usar ou guardar lembranças', onPress: memory.toggle
  }] : [];
}
