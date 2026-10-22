import { useSyncExternalStore } from 'react';

// Tiny external store for the graphql-ws connection state, so UI (e.g. Chat V2's "Connected"
// badge) can reflect the shared WebSocket that Apollo's GraphQLWsLink manages.
let connected = false;
const listeners = new Set<() => void>();

export function setWsConnected(value: boolean): void {
  if (connected === value) {
    return;
  }
  connected = value;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

export function useWsConnected(): boolean {
  return useSyncExternalStore(subscribe, () => connected);
}
