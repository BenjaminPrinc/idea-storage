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

const FIELDS = ["title", "pitch", "tags", "rating", "status", "color"] as const;
type Field = (typeof FIELDS)[number];
const isField = (t: string): t is Field => (FIELDS as readonly string[]).includes(t);

/** Copies the given targets from `from` onto `base`. */
function applyTargets(base: Idea, from: Idea, targets: string[]): Idea {
  let next = base;
  for (const t of targets) {
    if (isField(t)) {
      next = { ...next, [t]: from[t] };
    } else if (from.sections.some((s) => s.key === t) && next.sections.some((s) => s.key === t)) {
      const section = from.sections.find((s) => s.key === t)!;
      next = { ...next, sections: next.sections.map((s) => (s.key === t ? section : s)) };
    } else {
      // Unknown target (e.g. a future section add/remove): take the whole draft.
      return { ...from, revision: base.revision, updatedAt: base.updatedAt, history: base.history };
    }
  }
  return next;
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

  const scheduleIdle = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), IDLE_MS);
  };

  /** Commits the given targets (captured when the save was triggered). */
  const runFlush = useCallback(async (targets: string[]): Promise<Idea | null> => {
    const snapshot = draftRef.current;
    const saved = savedRef.current;
    if (!snapshot || !saved) return null;

    // Only targets that are still pending; skip those that ended up unchanged,
    // e.g. an entry added and removed again.
    const batch: [string, HistoryAction][] = [];
    for (const target of targets) {
      const action = pending.current.get(target);
      if (!action) continue;
      pending.current.delete(target);
      if (targetValue(saved, target) !== targetValue(snapshot, target))
        batch.push([target, action]);
    }
    if (batch.length === 0) {
      setSaveState({ kind: pending.current.size > 0 ? "pending" : "saved" });
      return saved;
    }
    saving.current = true;
    setSaveState({ kind: "saving" });

    // Start from the saved version and take over only the batched targets, so
    // a change that arrives in the same event (e.g. leaving the pitch by
    // clicking a slider) stays pending and gets its own, later commit.
    let committed = applyTargets(
      saved,
      snapshot,
      batch.map(([t]) => t),
    );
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

    // Keep all draft edits, but take the new revision and history.
    const latest = draftRef.current ?? snapshot;
    savedRef.current = result.idea;
    setBoth({
      ...latest,
      revision: result.idea.revision,
      updatedAt: result.idea.updatedAt,
      history: result.idea.history,
    });
    if (pending.current.size > 0) {
      setSaveState({ kind: "pending" });
      scheduleIdle();
    } else {
      setSaveState({ kind: "saved" });
    }
    return result.idea;
  }, []);

  /**
   * Saves what is pending right now, or only the given targets (e.g. the
   * section focus just left). Resolves to the saved idea or null on error.
   */
  const flush = useCallback(
    (only?: string[]): Promise<Idea | null> => {
      const targets = only ?? [...pending.current.keys()];
      if (!only) window.clearTimeout(timer.current);
      const run = () => runFlush(targets);
      chain.current = chain.current.then(run, run);
      return chain.current;
    },
    [runFlush],
  );

  const update = useCallback(
    (target: string, action: HistoryAction, recipe: Recipe, opts?: { immediate?: boolean }) => {
      const cur = draftRef.current;
      if (!cur) return;
      setBoth(recipe(cur));
      if (!pending.current.has(target)) pending.current.set(target, action);
      setSaveState({ kind: "pending" });
      if (opts?.immediate) void flush([target]);
      else scheduleIdle();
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
