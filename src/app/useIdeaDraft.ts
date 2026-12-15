import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useRef, useState } from "react";
import { commit } from "../model/logic";
import type { Author, HistoryAction, Idea } from "../model/schema";
import { pruneAssumptionLinks } from "./catalog";
import { db, saveIdea } from "./db";

/** Fallback save after this much idle time; leaving a section saves at once. */
const IDLE_MS = 4000;

export type SaveState =
  { kind: "saved" } | { kind: "pending" } | { kind: "saving" } | { kind: "error"; message: string };

export type Recipe = (idea: Idea) => Idea;

const FIELDS = ["title", "pitch", "tags", "rating", "status", "color"] as const;
type Field = (typeof FIELDS)[number];
const isField = (t: string): t is Field => (FIELDS as readonly string[]).includes(t);

const sectionByKey = (idea: Idea, key: string) => idea.sections.find((s) => s.key === key);

/** Value a commit target refers to: a top-level field or a section (by key). */
function targetValue(idea: Idea, target: string): string {
  const value = isField(target) ? idea[target] : sectionByKey(idea, target)?.content;
  return JSON.stringify(value ?? null);
}

/**
 * Copies the given targets from `from` onto `base`. Section targets also
 * cover structure: a section only in `from` is inserted at the same place,
 * one only in `base` is removed.
 */
function applyTargets(base: Idea, from: Idea, targets: string[]): Idea {
  let next = base;
  for (const t of targets) {
    if (isField(t)) {
      next = { ...next, [t]: from[t] };
      continue;
    }
    const incoming = sectionByKey(from, t);
    const existing = sectionByKey(next, t);
    if (incoming && existing) {
      next = { ...next, sections: next.sections.map((s) => (s.key === t ? incoming : s)) };
    } else if (incoming) {
      // Insert after the nearest preceding section that also exists in next.
      const before = from.sections.slice(0, from.sections.indexOf(incoming)).reverse();
      const anchor = before.find((s) => sectionByKey(next, s.key));
      const at = anchor ? next.sections.findIndex((s) => s.key === anchor.key) + 1 : 0;
      next = {
        ...next,
        sections: [...next.sections.slice(0, at), incoming, ...next.sections.slice(at)],
      };
    } else if (existing) {
      next = { ...next, sections: next.sections.filter((s) => s.key !== t) };
    }
  }
  return pruneAssumptionLinks(next);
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
  /** Set when the idea is deleted: nothing may be written any more. */
  const discarded = useRef(false);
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
    if (!snapshot || !saved || discarded.current) return null;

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
        // Structural actions win over earlier edits of the same section.
        const structural = action === "section-added" || action === "section-removed";
        if (structural || !pending.current.has(target)) pending.current.set(target, action);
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

  /** Drops pending edits for good, e.g. before the idea is deleted. */
  const discard = useCallback(() => {
    discarded.current = true;
    window.clearTimeout(timer.current);
    pending.current.clear();
  }, []);

  return { stored, draft, saveState, update, flush, discard };
}
