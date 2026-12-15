import {
  FORMAT,
  FORMAT_VERSION,
  IdeaFile,
  type Author,
  type HistoryAction,
  type Idea,
  type IdeaFile as IdeaFileType,
  type IceRating,
  type Section,
  type SectionContent,
  type SectionDefinition,
  type Template,
} from "./schema";

const uuid = () => crypto.randomUUID();
const now = () => new Date().toISOString();

// ---------------------------------------------------------------------------
// Derived values (never stored)
// ---------------------------------------------------------------------------

/** ICE score rounded to one decimal, or null if not rated. */
export function iceScore(rating: IceRating | null): number | null {
  if (!rating) return null;
  return Math.round(((rating.impact + rating.confidence + rating.ease) / 3) * 10) / 10;
}

export function isSectionFilled(section: Section): boolean {
  const c = section.content;
  switch (c.type) {
    case "text":
      return c.text.trim().length > 0;
    case "list":
    case "cards":
      return c.items.some((i) => i.text.trim().length > 0);
    case "tags":
      return c.tags.length > 0;
    case "table":
      return c.rows.some((r) => Object.values(r.cells).some((v) => v.trim().length > 0));
  }
}

/** Pitch + every section + rating, as shown on the idea cards. */
export function progress(idea: Idea): { filled: number; total: number } {
  const parts = [idea.pitch.trim().length > 0, ...idea.sections.map(isSectionFilled), idea.rating !== null];
  return { filled: parts.filter(Boolean).length, total: parts.length };
}

// ---------------------------------------------------------------------------
// Creating and changing ideas
// ---------------------------------------------------------------------------

function emptyContent(def: SectionDefinition): SectionContent {
  switch (def.type) {
    case "text":
      return { type: "text", text: "" };
    case "list":
      return { type: "list", items: [] };
    case "cards":
      return { type: "cards", items: [] };
    case "tags":
      return { type: "tags", tags: [] };
    case "table":
      return { type: "table", columns: def.columns ?? [{ id: "name", label: "Name" }], rows: [] };
  }
}

export function sectionFromDefinition(def: SectionDefinition): Section {
  return { id: uuid(), key: def.key, title: def.title, hint: def.hint, content: emptyContent(def) };
}

export function createIdea(template: Template, author: Author, title: string): Idea {
  const at = now();
  return {
    id: uuid(),
    title,
    pitch: "",
    status: "new",
    tags: [],
    createdAt: at,
    updatedAt: at,
    revision: 1,
    origin: { templateId: template.id, templateVersion: template.version },
    sections: template.sections.map(sectionFromDefinition),
    assumptions: [],
    rating: null,
    history: [{ id: uuid(), revision: 1, at, author, action: "created" }],
  };
}

/**
 * The only way an idea should be saved after a change: bumps the revision,
 * sets updatedAt and appends a history entry, so the invariants hold.
 */
export function commit(
  idea: Idea,
  author: Author,
  action: HistoryAction,
  target?: string,
  summary?: string,
): Idea {
  const at = now();
  const revision = idea.revision + 1;
  return {
    ...idea,
    revision,
    updatedAt: at,
    history: [...idea.history, { id: uuid(), revision, at, author, action, target, summary }],
  };
}

// ---------------------------------------------------------------------------
// Import and export
// ---------------------------------------------------------------------------

export function exportIdea(idea: Idea, author: Author): IdeaFileType {
  return { format: FORMAT, formatVersion: FORMAT_VERSION, kind: "idea", exportedAt: now(), exportedBy: author, idea };
}

export function exportCollection(ideas: Idea[], author: Author): IdeaFileType {
  return { format: FORMAT, formatVersion: FORMAT_VERSION, kind: "collection", exportedAt: now(), exportedBy: author, ideas };
}

export type ParseResult =
  | { ok: true; file: IdeaFileType }
  | { ok: false; reason: "not-json" | "not-ideastorage" | "newer-version" | "invalid"; detail?: string };

/** Max accepted file size in bytes, checked before JSON.parse. */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** Parses untrusted text from a file, URL fragment or clipboard. */
export function parseIdeaFile(text: string): ParseResult {
  if (new TextEncoder().encode(text).length > MAX_FILE_BYTES) {
    return { ok: false, reason: "invalid", detail: "file too large" };
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: "not-json" };
  }
  if (typeof data !== "object" || data === null || (data as { format?: unknown }).format !== FORMAT) {
    return { ok: false, reason: "not-ideastorage" };
  }
  const version = (data as { formatVersion?: unknown }).formatVersion;
  if (typeof version === "number" && version > FORMAT_VERSION) {
    return { ok: false, reason: "newer-version", detail: `file uses format ${version}, app supports ${FORMAT_VERSION}` };
  }
  const result = IdeaFile.safeParse(data);
  if (!result.success) {
    const first = result.error.issues[0];
    return { ok: false, reason: "invalid", detail: `${first.path.join(".")}: ${first.message}` };
  }
  return { ok: true, file: result.data };
}

/**
 * Decides what happens when an idea with a known id is imported.
 * Compares the sets of history entry ids, because revision numbers alone
 * can't tell whether two people changed the same version independently.
 */
export type ImportDecision = "new" | "identical" | "incoming-newer" | "local-newer" | "diverged";

export function compareForImport(local: Idea | undefined, incoming: Idea): ImportDecision {
  if (!local) return "new";
  const localIds = new Set(local.history.map((h) => h.id));
  const incomingIds = new Set(incoming.history.map((h) => h.id));
  const localInIncoming = [...localIds].every((id) => incomingIds.has(id));
  const incomingInLocal = [...incomingIds].every((id) => localIds.has(id));
  if (localInIncoming && incomingInLocal) return "identical";
  if (localInIncoming) return "incoming-newer";
  if (incomingInLocal) return "local-newer";
  return "diverged";
}
