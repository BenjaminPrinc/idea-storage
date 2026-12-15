import { liveQuery } from "dexie";
import { useLayoutEffect, useState } from "hono/jsx/dom";

type Result<T> = { value?: T; error?: unknown };

/**
 * Result of a Dexie query, updated whenever the data it read changes.
 * `undefined` while loading, so a query should return `null` for "not found".
 */
export function useLiveQuery<T>(query: () => Promise<T>, deps: readonly unknown[]): T | undefined {
  const [result, setResult] = useState<Result<T>>({});

  // Layout effect: useEffect waits for a frame, which never comes in a hidden tab.
  useLayoutEffect(() => {
    const subscription = liveQuery(query).subscribe({
      next: (value) => setResult({ value }),
      error: (error) => {
        console.error(error);
        setResult({ error });
      },
    });
    return () => subscription.unsubscribe();
  }, deps);

  if (result.error) throw result.error;
  return result.value;
}
