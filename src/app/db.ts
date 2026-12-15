import Dexie, { type EntityTable } from "dexie";
import { compareForImport } from "../model/logic";
import { Idea, type Idea as IdeaType } from "../model/schema";

interface Setting {
  key: string;
  value: unknown;
}

class IdeaStorageDB extends Dexie {
  ideas!: EntityTable<IdeaType, "id">;
  settings!: EntityTable<Setting, "key">;

  constructor() {
    super("ideastorage");
    this.version(1).stores({
      ideas: "id, status, updatedAt",
      settings: "key",
    });
  }
}

export const db = new IdeaStorageDB();

export type SaveResult =
  { ok: true; idea: IdeaType } | { ok: false; message: string; conflict?: boolean };

/**
 * The only write path for ideas.
 *
 * - Validates against the schema, because commit() itself checks nothing
 *   (e.g. an empty title would slip through).
 * - Refuses to drop history: the stored version must be contained in the new
 *   one (same rule as compareForImport). This catches a stale draft or import
 *   plan, e.g. a second tab or an edit saved while the import dialog was open.
 *   Only an explicit "take the imported version" passes `overwrite`.
 */
export async function saveIdea(
  idea: IdeaType,
  opts?: { overwrite?: boolean },
): Promise<SaveResult> {
  const result = Idea.safeParse(idea);
  if (!result.success) {
    return { ok: false, message: describeIssue(result.error.issues[0]) };
  }
  const data = result.data;
  return db.transaction("rw", db.ideas, async (): Promise<SaveResult> => {
    const existing = await db.ideas.get(data.id);
    const decision = compareForImport(existing, data);
    if (!opts?.overwrite && (decision === "local-newer" || decision === "diverged")) {
      return {
        ok: false,
        message: "Die Idee wurde inzwischen an anderer Stelle geändert. Bitte Seite neu laden.",
        conflict: true,
      };
    }
    await db.ideas.put(data);
    return { ok: true, idea: data };
  });
}

/** Removes an idea from this device. There is no undo; export it first to keep it. */
export async function deleteIdea(id: string): Promise<void> {
  await db.ideas.delete(id);
}

function describeIssue(issue: { path: PropertyKey[]; code: string; message: string }): string {
  const path = issue.path.map(String);
  if (path[0] === "title") return "Der Titel darf nicht leer sein.";
  if (path[0] === "history") return "Die Idee hat zu viele Verlaufseinträge.";
  if (path.at(-1) === "label" || path.includes("tags")) {
    return "Ein Name oder Tag ist leer oder zu lang.";
  }
  return `Ungültige Eingabe (${path.join(".") || "Idee"}): ${issue.message}`;
}
