import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

/**
 * Returns `false` during SSR and initial client hydration, then `true` once
 * mounted on the client. Prevents React hydration mismatches for components
 * reading persisted client stores (`localStorage`).
 */
export function useIsHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}
