import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useRef, useState } from "react";
import { commit } from "../model/logic";
import type { Author, HistoryAction, Idea } from "../model/schema";
import { db, saveIdea } from "./db";

/** Fallback save after this much idle time; leaving a section saves at once. */
const IDLE_MS = 4000;

export type SaveState =
  { kind: "saved" } | { kind: "pending" } | { kind: "saving" } | { kind: "error"; message: string };

export type Recipe = (idea: Idea) => Idea;

/** Value a commit target refers to: a section (by key) or a top-level field. */
function targetValue(idea: Idea, target: string): string {
  const section = idea.sections.find((s) => s.key === target);
  const value = section ? section.content : (idea as Record<string, unknown>)[target];
  return JSON.stringify(value ?? null);
}

/**
 * Local working copy of one idea.
 *
 * Edits change the draft immediately but are written in batches: when focus
 * leaves a section, after IDLE_MS, on unmount and when the page is hidden.
 * Each batch produces one commit() per changed target (section key, "pitch",
 * "title", ...), so the history stays meaningful and far below LIMITS.history
 * instead of growing with every keystroke.
 */
export function useIdeaDraft(id: string, author: Author) {
  // undefined while loading, null if not found
  const stored = useLiveQuery(async () => (await db.ideas.get(id)) ?? null, [id], undefined);

  const [draft, setDraft] = useState<Idea | null>(null);
  const [saveState, setSaveState] = useState<SaveState>({ kind: "saved" });

  const draftRef = useRef<Idea | null>(null);
  /** Last version known to be in the database. */
  const savedRef = useRef<Idea | null>(null);
  const pending = useRef(new Map<string, HistoryAction>());
  const saving = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const chain = useRef<Promise<Idea | null>>(Promise.resolve(null));
  const authorRef = useRef(author);
  authorRef.current = author;

  const setBoth = (idea: Idea | null) => {
    draftRef.current = idea;
    setDraft(idea);
  };

  // Take over the stored version on load, and when it was replaced from
  // outside (e.g. an import) while nothing is pending here.
  useEffect(() => {
    if (!stored) return;
    const cur = draftRef.current;
    const outdated = !cur || cur.id !== stored.id || cur.revision !== stored.revision;
    if (outdated && pending.current.size === 0 && !saving.current) {
      savedRef.current = stored;
      setBoth(stored);
    }
  }, [stored]);

  const runFlush = useCallback(async (): Promise<Idea | null> => {
    window.clearTimeout(timer.current);
    const snapshot = draftRef.current;
    if (!snapshot) return null;
    if (pending.current.size === 0) return snapshot;

    // Skip targets that ended up unchanged, e.g. an entry added and removed again.
    const saved = savedRef.current;
    const batch = [...pending.current].filter(
      ([target]) => !saved || targetValue(saved, target) !== targetValue(snapshot, target),
    );
    pending.current.clear();
    if (batch.length === 0) {
      setSaveState({ kind: "saved" });
      return saved ?? snapshot;
    }
    saving.current = true;
    setSaveState({ kind: "saving" });

    let committed = snapshot;
    for (const [target, action] of batch) {
      committed = commit(committed, authorRef.current, action, target);
    }
    const result = await saveIdea(committed);
    saving.current = false;

    if (!result.ok) {
      for (const [target, action] of batch) {
        if (!pending.current.has(target)) pending.current.set(target, action);
      }
      setSaveState({ kind: "error", message: result.message });
      return null;
    }

    // Keep edits made while saving, but take the new revision and history.
    const latest = draftRef.current ?? snapshot;
    const merged =
      latest === snapshot
        ? result.idea
        : {
            ...latest,
            revision: result.idea.revision,
            updatedAt: result.idea.updatedAt,
            history: result.idea.history,
          };
    savedRef.current = result.idea;
    setBoth(merged);
    setSaveState({ kind: pending.current.size > 0 ? "pending" : "saved" });
    return result.idea;
  }, []);

  /** Saves pending changes; resolves to the saved idea or null on error. */
  const flush = useCallback((): Promise<Idea | null> => {
    chain.current = chain.current.then(runFlush, runFlush);
    return chain.current;
  }, [runFlush]);

  const update = useCallback(
    (target: string, action: HistoryAction, recipe: Recipe, opts?: { immediate?: boolean }) => {
      const cur = draftRef.current;
      if (!cur) return;
      setBoth(recipe(cur));
      if (!pending.current.has(target)) pending.current.set(target, action);
      setSaveState({ kind: "pending" });
      window.clearTimeout(timer.current);
      if (opts?.immediate) void flush();
      else timer.current = window.setTimeout(() => void flush(), IDLE_MS);
    },
    [flush],
  );

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    const onPageHide = () => void flush();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      void flush();
    };
  }, [flush]);

  return { stored, draft, saveState, update, flush };
}
