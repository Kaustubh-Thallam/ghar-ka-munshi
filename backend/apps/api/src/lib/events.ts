export interface AppEventMap {
  'entries:mutated': { householdId: string };
}

type Listener<T> = (payload: T) => void;

export interface AppEventBus {
  on<K extends keyof AppEventMap>(
    event: K,
    listener: Listener<AppEventMap[K]>,
  ): () => void;
  emit<K extends keyof AppEventMap>(event: K, payload: AppEventMap[K]): void;
  clear(): void;
}

export function createAppEventBus(): AppEventBus {
  const listeners = new Map<keyof AppEventMap, Set<Listener<never>>>();

  return {
    on(event, listener) {
      let set = listeners.get(event);
      if (!set) {
        set = new Set();
        listeners.set(event, set);
      }
      set.add(listener as Listener<never>);
      return () => {
        set.delete(listener as Listener<never>);
      };
    },
    emit(event, payload) {
      const set = listeners.get(event);
      if (!set) {
        return;
      }
      for (const listener of set) {
        (listener as Listener<typeof payload>)(payload);
      }
    },
    clear() {
      listeners.clear();
    },
  };
}

export const appEvents = createAppEventBus();
