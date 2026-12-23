import { useMemo, useSyncExternalStore } from 'react';
import { appStore, share } from './store';

export function useStore(selector) {
  const snapshot = useMemo(() => {
    let input, previous;
    return () => {
      const next = appStore.getSnapshot();
      if (next !== input) {
        previous = share(previous, selector(next));
        input = next;
      }
      return previous;
    };
  }, [selector]);
  return useSyncExternalStore(appStore.subscribe, snapshot, snapshot);
}

export function useDraftText(key) {
  const selector = useMemo(() => state => state.drafts[key] || '', [key]);
  return useStore(selector);
}
