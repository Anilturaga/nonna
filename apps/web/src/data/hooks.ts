import { useEffect, useState, useSyncExternalStore } from "react";
import { dataStore, type DataState } from "./store";

export function useData<T>(select: (s: DataState) => T): T {
  return useSyncExternalStore(dataStore.subscribe, () => select(dataStore.get()));
}

/** Wall clock, ticking every `ms`. Timers derive from `endsAt`, never from a counter. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
