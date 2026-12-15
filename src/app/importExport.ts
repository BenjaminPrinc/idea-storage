import {
  MAX_FILE_BYTES,
  commit,
  compareForImport,
  exportCollection,
  exportIdea,
  parseIdeaFile,
  type ImportDecision,
  type ParseResult,
} from "../model/logic";
import { IdeaFile, LIMITS, type Author, type Idea } from "../model/schema";
import { db, saveIdea } from "./db";
import { fileSlug, takenTitles, titleKey } from "./format";

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

function download(fileName: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ideaFileName(idea: Idea): string {
  return `${fileSlug(idea.title)}.idea.json`;
}

export function downloadIdea(idea: Idea, author: Author) {
  // Guard: never hand out a file our own parser would reject.
  const file = IdeaFile.parse(exportIdea(idea, author));
  download(ideaFileName(idea), file);
}

export function downloadCollection(ideas: Idea[], author: Author) {
  const file = IdeaFile.parse(exportCollection(ideas, author));
  const date = new Date().toISOString().slice(0, 10);
  download(`ideastorage-${date}.idea.json`, file);
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

export type ReadResult = ParseResult | { ok: false; reason: "too-large" | "unreadable" };

/** Reads an untrusted file. The size is checked before reading it into memory. */
export async function readIdeaFile(file: File): Promise<ReadResult> {
  if (file.size > MAX_FILE_BYTES) return { ok: false, reason: "too-large" };
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { ok: false, reason: "unreadable" };
  }
  return parseIdeaFile(text);
}

export function readErrorMessage(result: Exclude<ReadResult, { ok: true }>): string {
  switch (result.reason) {
    case "too-large":
      return `Die Datei ist größer als ${MAX_FILE_BYTES / 1024 / 1024} MB.`;
    case "unreadable":
      return "Die Datei konnte nicht gelesen werden.";
    case "not-json":
      return "Die Datei ist kein gültiges JSON.";
    case "not-ideastorage":
      return "Das ist keine IdeaStorage-Datei.";
    case "newer-version":
      return "Die Datei stammt aus einer neueren Version von IdeaStorage. Bitte aktualisiere die App.";
    case "invalid":
      return result.detail === "file too large"
        ? `Die Datei ist größer als ${MAX_FILE_BYTES / 1024 / 1024} MB.`
        : `Die Datei ist beschädigt oder unvollständig${result.detail ? ` (${result.detail})` : ""}.`;
  }
}

export type DivergedChoice = "keep-local" | "take-incoming" | "keep-both";

export interface ImportItem {
  incoming: Idea;
  local?: Idea;
  decision: ImportDecision | "duplicate-in-file";
}

/** Compares every idea in the file with the local database. */
export async function planImport(file: IdeaFile): Promise<ImportItem[]> {
  const ideas = file.kind === "idea" ? [file.idea] : file.ideas;
  const seen = new Set<string>();
  const items: ImportItem[] = [];
  for (const incoming of ideas) {
    if (seen.has(incoming.id)) {
      items.push({ incoming, decision: "duplicate-in-file" });
      continue;
    }
    seen.add(incoming.id);
    const local = await db.ideas.get(incoming.id);
    items.push({ incoming, local, decision: compareForImport(local, incoming) });
  }
  return items;
}

export const DECISION_LABELS: Record<ImportItem["decision"], string> = {
  new: "Neu, wird hinzugefügt",
  "incoming-newer": "Neuere Version, wird aktualisiert",
  identical: "Schon vorhanden und identisch",
  "local-newer": "Deine Version ist neuer, wird übersprungen",
  diverged: "Beide Seiten haben geändert",
  "duplicate-in-file": "Doppelt in der Datei, wird übersprungen",
};

export type ImportOutcome = { title: string; ok: boolean; message: string };

/** "Titel (Kopie)", "Titel (Kopie 2)", ... whichever is still free. */
async function copyTitle(title: string): Promise<string> {
  const taken = takenTitles(await db.ideas.toArray());
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? " (Kopie)" : ` (Kopie ${n})`;
    const candidate = title.slice(0, LIMITS.title - suffix.length).trimEnd() + suffix;
    if (!taken.has(titleKey(candidate))) return candidate;
  }
}

async function copyOf(idea: Idea, author: Author): Promise<Idea> {
  const title = await copyTitle(idea.title);
  return commit(
    { ...idea, id: crypto.randomUUID(), title },
    author,
    "imported",
    undefined,
    "Als Kopie importiert",
  );
}

/**
 * Applies the plan. New and newer ideas are stored exactly as received: an
 * extra local history entry would make the sender's next version look diverged.
 */
export async function applyImport(
  items: ImportItem[],
  choices: Map<string, DivergedChoice>,
  author: Author,
): Promise<ImportOutcome[]> {
  const outcomes: ImportOutcome[] = [];
  for (const item of items) {
    const title = item.incoming.title;
    let toSave: Idea | null = null;
    let overwrite = false;
    let message = "";
    switch (item.decision) {
      case "new":
        toSave = item.incoming;
        message = "Hinzugefügt";
        break;
      case "incoming-newer":
        toSave = item.incoming;
        message = "Aktualisiert";
        break;
      case "diverged": {
        const choice = choices.get(item.incoming.id) ?? "keep-both";
        if (choice === "take-incoming") {
          toSave = item.incoming;
          overwrite = true;
          message = "Durch importierte Version ersetzt";
        } else if (choice === "keep-both") {
          toSave = await copyOf(item.incoming, author);
          message = "Als Kopie hinzugefügt";
        } else {
          message = "Deine Version behalten";
        }
        break;
      }
      default:
        message = DECISION_LABELS[item.decision];
    }
    if (!toSave) {
      outcomes.push({ title, ok: true, message });
      continue;
    }
    const result = await saveIdea(toSave, { overwrite });
    if (result.ok) outcomes.push({ title, ok: true, message });
    else if (result.conflict) {
      outcomes.push({
        title,
        ok: false,
        message:
          "Wurde während des Imports lokal geändert, nicht übernommen. Bitte erneut importieren.",
      });
    } else outcomes.push({ title, ok: false, message: result.message });
  }
  return outcomes;
}
