import { useCallback, useState } from "hono/jsx/dom";

/**
 * Which section cards are collapsed, per idea and device. Pure display state:
 * kept in localStorage, never in the idea or its export.
 */
export function useCollapsed(ideaId: string) {
  const key = `ideastorage:collapsed:${ideaId}`;
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(key);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : []);
    } catch {
      return new Set();
    }
  });

  const store = useCallback(
    (next: Set<string>) => {
      setCollapsed(next);
      try {
        localStorage.setItem(key, JSON.stringify([...next]));
      } catch {
        // Storage unavailable (private mode etc.): keep it for this session only.
      }
    },
    [key],
  );

  const toggle = (id: string) => {
    const next = new Set(collapsed);
    if (!next.delete(id)) next.add(id);
    store(next);
  };
  const expand = (id: string) => {
    if (!collapsed.has(id)) return;
    const next = new Set(collapsed);
    next.delete(id);
    store(next);
  };
  const setAll = (ids: string[], value: boolean) => store(new Set(value ? ids : []));

  return { collapsed, toggle, expand, setAll };
}
