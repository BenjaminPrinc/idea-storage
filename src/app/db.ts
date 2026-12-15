import Dexie, { type EntityTable } from "dexie";
import { Idea, type Idea as IdeaType } from "../model/schema";

interface Setting {
  key: string;
  value: unknown;
}

class IdeenbankDB extends Dexie {
  ideas!: EntityTable<IdeaType, "id">;
  settings!: EntityTable<Setting, "key">;

  constructor() {
    super("ideenbank");
    this.version(1).stores({
      ideas: "id, status, updatedAt",
      settings: "key",
    });
  }
}

export const db = new IdeenbankDB();

export type SaveResult = { ok: true; idea: IdeaType } | { ok: false; message: string };

/**
 * The only write path for ideas. Validates against the schema, because
 * commit() itself checks nothing (e.g. an empty title would slip through).
 */
export async function saveIdea(idea: IdeaType): Promise<SaveResult> {
  const result = Idea.safeParse(idea);
  if (!result.success) {
    return { ok: false, message: describeIssue(result.error.issues[0]) };
  }
  await db.ideas.put(result.data);
  return { ok: true, idea: result.data };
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
