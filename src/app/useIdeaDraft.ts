import { useLiveQuery } from "./useLiveQuery";
import { useCallback, useLayoutEffect, useRef, useState } from "hono/jsx/dom";
import { commit } from "../model/logic";
import type { Author, HistoryAction, Idea } from "../model/schema";
import { pruneAssumptionLinks } from "./catalog";
import { db, saveIdea } from "./db";

/** Fallback save after this much idle time; leaving a section saves at once. */
const IDLE_MS = 4000;

export type SaveState =
  { kind: "saved" } | { kind: "pending" } | { kind: "saving" } | { kind: "error"; message: string };

export type Recipe = (idea: Idea) => Idea;

const FIELDS = ["title", "pitch", "tags", "rating", "status", "color", "assumptions"] as const;
type Field = (typeof FIELDS)[number];
const isField = (t: string): t is Field => (FIELDS as readonly string[]).includes(t);

const sectionByKey = (idea: Idea, key: string) => idea.sections.find((s) => s.key === key);

/** Assumptions that may be saved: the schema requires a text, so blank drafts stay local. */
const committableAssumptions = (idea: Idea) => idea.assumptions.filter((a) => a.text.trim());

/** Value a commit target refers to: a top-level field or a section (by key). */
function targetValue(idea: Idea, target: string): string {
  const value =
    target === "assumptions"
      ? committableAssumptions(idea)
      : isField(target)
        ? idea[target]
        : sectionByKey(idea, target)?.content;
  return JSON.stringify(value ?? null);
}

const isStructural = (action: HistoryAction) =>
  action === "section-added" || action === "section-removed";

interface PendingChange {
  action: HistoryAction;
  /** Optional note for the history entry, e.g. "Bestätigt: …". */
  summary?: string;
}

/**
 * Copies the given targets from `from` onto `base`. Section targets also
 * cover structure: a section only in `from` is inserted at the same place,
 * one only in `base` is removed.
 */
function applyTargets(base: Idea, from: Idea, targets: string[]): Idea {
  let next = base;
  for (const t of targets) {
    if (t === "assumptions") {
      next = { ...next, assumptions: committableAssumptions(from) };
      continue;
    }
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
  const stored = useLiveQuery(async () => (await db.ideas.get(id)) ?? null, [id]);

  const [draft, setDraft] = useState<Idea | null>(null);
  const [saveState, setSaveState] = useState<SaveState>({ kind: "saved" });

  const draftRef = useRef<Idea | null>(null);
  /** Last version known to be in the database. */
  const savedRef = useRef<Idea | null>(null);
  const pending = useRef(new Map<string, PendingChange>());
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
  useLayoutEffect(() => {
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
    const batch: [string, PendingChange][] = [];
    for (const target of targets) {
      const change = pending.current.get(target);
      if (!change) continue;
      pending.current.delete(target);
      if (targetValue(saved, target) !== targetValue(snapshot, target))
        batch.push([target, change]);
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
    for (const [target, { action, summary }] of batch) {
      committed = commit(committed, authorRef.current, action, target, summary);
    }
    const result = await saveIdea(committed);
    saving.current = false;

    if (!result.ok) {
      // Put the batch back, unless the target was changed again meanwhile.
      for (const [target, change] of batch) {
        if (!pending.current.has(target)) pending.current.set(target, change);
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
   * Assumptions may point to a section that is still pending (just added).
   * Commit that section along with them, or the link would be dropped.
   */
  const withLinkedSections = (targets: string[]): string[] => {
    const d = draftRef.current;
    if (!d || !targets.includes("assumptions")) return targets;
    const linked = new Set(d.assumptions.map((a) => a.sectionId).filter(Boolean));
    const extra = d.sections
      .filter((s) => linked.has(s.id) && pending.current.has(s.key))
      .map((s) => s.key);
    return [...new Set([...extra, ...targets])];
  };

  /**
   * Saves what is pending right now, or only the given targets (e.g. the
   * section focus just left). Resolves to the saved idea or null on error.
   */
  const flush = useCallback(
    (only?: string[]): Promise<Idea | null> => {
      const targets = withLinkedSections(only ?? [...pending.current.keys()]);
      if (!only) window.clearTimeout(timer.current);
      const run = () => runFlush(targets);
      chain.current = chain.current.then(run, run);
      return chain.current;
    },
    [runFlush],
  );

  const update = useCallback(
    (
      target: string,
      action: HistoryAction,
      recipe: Recipe,
      opts?: { immediate?: boolean; summary?: string },
    ) => {
      const cur = draftRef.current;
      if (!cur) return;
      setBoth(recipe(cur));
      const prev = pending.current.get(target);
      pending.current.set(target, {
        // The first action of a batch counts, but adding or removing a section
        // wins over earlier edits of it ("bearbeitet, dann entfernt" = entfernt).
        action: !prev || isStructural(action) ? action : prev.action,
        summary: opts?.summary ?? prev?.summary,
      });
      setSaveState({ kind: "pending" });
      if (opts?.immediate) void flush([target]);
      else scheduleIdle();
    },
    [flush],
  );

  useLayoutEffect(() => {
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
