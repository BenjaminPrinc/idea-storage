/**
 * IdeaStorage data model, format version 1.
 *
 * Design rules:
 * - An idea file is self-contained: every section carries its own title and
 *   type, so the receiver needs neither the sender's templates nor the app version
 *   the file was made with, as long as formatVersion is supported.
 * - Derived values (ICE score, progress, "section filled") are never stored.
 *   They are computed, so they can never contradict the data.
 * - Every imported file is untrusted input: strict objects, hard size limits,
 *   no HTML. Text is plain text or Markdown and must be rendered escaped.
 */
import { z } from "zod";

export const FORMAT = "ideastorage" as const;
export const FORMAT_VERSION = 1 as const;

/** Upper bounds against oversized or manipulated files. */
export const LIMITS = {
  name: 60,
  title: 120,
  shortText: 1_000,
  longText: 20_000,
  tags: 30,
  items: 200,
  sections: 50,
  columns: 12,
  rows: 200,
  assumptions: 200,
  history: 2_000,
  ideasPerCollection: 1_000,
} as const;

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

export const Id = z.uuid();
export const Timestamp = z.iso.datetime({ offset: true });
/** Stable, human readable key, e.g. "competition". */
export const Key = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/, "invalid key");
const Name = z.string().trim().min(1).max(LIMITS.name);
const Title = z.string().trim().min(1).max(LIMITS.title);
const ShortText = z.string().max(LIMITS.shortText);
const LongText = z.string().max(LIMITS.longText);

export const Author = z
  .object({
    /** Generated once per person on first start, no account needed. */
    id: Id,
    name: Name,
  })
  .strict();

export const IdeaStatus = z.enum(["new", "review", "pursued", "discarded"]);

/**
 * Accent color of an idea. A fixed palette instead of free CSS values, so a
 * file can neither break the contrast nor inject anything into styles.
 */
export const AccentColor = z.enum(["blue", "teal", "green", "amber", "orange", "red", "pink", "violet", "slate"]);

// ---------------------------------------------------------------------------
// Section content: one variant per section type
// ---------------------------------------------------------------------------

/** Free text, e.g. a description or notes. */
export const TextContent = z
  .object({ type: z.literal("text"), text: LongText })
  .strict();

/** Ordered list, e.g. main features or open questions. */
export const ListItem = z
  .object({ id: Id, text: ShortText, done: z.boolean().optional() })
  .strict();
export const ListContent = z
  .object({ type: z.literal("list"), items: z.array(ListItem).max(LIMITS.items) })
  .strict();

/** Labelled cards, e.g. use cases with the actor as label. */
export const CardItem = z
  .object({ id: Id, label: z.string().max(LIMITS.name), text: ShortText })
  .strict();
export const CardsContent = z
  .object({ type: z.literal("cards"), items: z.array(CardItem).max(LIMITS.items) })
  .strict();

/** Short labels, e.g. target group segments. */
export const TagsContent = z
  .object({ type: z.literal("tags"), tags: z.array(Name).max(LIMITS.tags) })
  .strict();

/** Table with user defined columns, e.g. competition. */
export const TableColumn = z.object({ id: Key, label: Name }).strict();
export const TableRow = z
  .object({ id: Id, cells: z.record(Key, ShortText) })
  .strict();
export const TableContent = z
  .object({
    type: z.literal("table"),
    columns: z.array(TableColumn).min(1).max(LIMITS.columns),
    rows: z.array(TableRow).max(LIMITS.rows),
  })
  .strict()
  .superRefine((t, ctx) => {
    const cols = t.columns.map((c) => c.id);
    if (new Set(cols).size !== cols.length) {
      ctx.addIssue({ code: "custom", message: "duplicate column id", path: ["columns"] });
    }
    t.rows.forEach((row, r) => {
      for (const key of Object.keys(row.cells)) {
        if (!cols.includes(key)) {
          ctx.addIssue({ code: "custom", message: `unknown column "${key}"`, path: ["rows", r, "cells", key] });
        }
      }
    });
  });

export const SectionContent = z.discriminatedUnion("type", [
  TextContent,
  ListContent,
  CardsContent,
  TagsContent,
  TableContent,
]);
export type SectionType = z.infer<typeof SectionContent>["type"];

export const Section = z
  .object({
    id: Id,
    /** Same key across ideas, used for comparing ideas and for Markdown export. */
    key: Key,
    title: Name,
    /** Guiding question shown below the title. */
    hint: ShortText.optional(),
    content: SectionContent,
  })
  .strict();

// ---------------------------------------------------------------------------
// Idea level objects
// ---------------------------------------------------------------------------

/** A belief the idea depends on, to be tested before investing more. */
export const Assumption = z
  .object({
    id: Id,
    text: ShortText.min(1),
    status: z.enum(["untested", "confirmed", "refuted"]),
    /** Optional link to the section it belongs to. */
    sectionId: Id.optional(),
  })
  .strict();

const Score = z.number().int().min(1).max(10);
export const IceRating = z
  .object({ model: z.literal("ice"), impact: Score, confidence: Score, ease: Score })
  .strict();

export const HistoryAction = z.enum([
  "created",
  "updated",
  "status-changed",
  "section-added",
  "section-removed",
  "imported",
]);

export const HistoryEntry = z
  .object({
    /** Unique per change. Used to detect diverging copies on import. */
    id: Id,
    revision: z.number().int().min(1),
    at: Timestamp,
    author: Author,
    action: HistoryAction,
    /** Section key, "status", "pitch", "rating" etc. */
    target: z.string().max(LIMITS.name).optional(),
    summary: ShortText.optional(),
  })
  .strict();

export const Idea = z
  .object({
    id: Id,
    title: Title,
    pitch: ShortText,
    status: IdeaStatus,
    /** Optional accent color; missing means the default (blue). */
    color: AccentColor.optional(),
    tags: z.array(Name).max(LIMITS.tags),
    createdAt: Timestamp,
    updatedAt: Timestamp,
    /** Increases by one with every saved change. */
    revision: z.number().int().min(1),
    /** Template the idea was created from. Informational only. */
    origin: z.object({ templateId: Key, templateVersion: z.number().int().min(1) }).strict().optional(),
    sections: z.array(Section).max(LIMITS.sections),
    assumptions: z.array(Assumption).max(LIMITS.assumptions),
    rating: IceRating.nullable(),
    history: z.array(HistoryEntry).min(1).max(LIMITS.history),
  })
  .strict()
  .superRefine((idea, ctx) => {
    const issue = (message: string, path: (string | number)[]) =>
      ctx.addIssue({ code: "custom", message, path });

    const sectionIds = idea.sections.map((s) => s.id);
    if (new Set(sectionIds).size !== sectionIds.length) issue("duplicate section id", ["sections"]);
    const sectionKeys = idea.sections.map((s) => s.key);
    if (new Set(sectionKeys).size !== sectionKeys.length) issue("duplicate section key", ["sections"]);

    idea.assumptions.forEach((a, i) => {
      if (a.sectionId && !sectionIds.includes(a.sectionId)) {
        issue("assumption points to unknown section", ["assumptions", i, "sectionId"]);
      }
    });

    const historyIds = idea.history.map((h) => h.id);
    if (new Set(historyIds).size !== historyIds.length) issue("duplicate history id", ["history"]);
    const maxRevision = Math.max(...idea.history.map((h) => h.revision));
    if (maxRevision !== idea.revision) issue("revision does not match history", ["revision"]);

    if (Date.parse(idea.updatedAt) < Date.parse(idea.createdAt)) {
      issue("updatedAt is before createdAt", ["updatedAt"]);
    }
  });

// ---------------------------------------------------------------------------
// File envelope: what gets exported, shared and imported
// ---------------------------------------------------------------------------

const EnvelopeBase = {
  $schema: z.string().max(300).optional(),
  format: z.literal(FORMAT),
  formatVersion: z.literal(FORMAT_VERSION),
  exportedAt: Timestamp,
  exportedBy: Author,
};

export const IdeaFile = z.discriminatedUnion("kind", [
  z.object({ ...EnvelopeBase, kind: z.literal("idea"), idea: Idea }).strict(),
  z
    .object({
      ...EnvelopeBase,
      kind: z.literal("collection"),
      ideas: z.array(Idea).max(LIMITS.ideasPerCollection),
    })
    .strict(),
]);

// ---------------------------------------------------------------------------
// Templates: stored in the app, used only to create new ideas
// ---------------------------------------------------------------------------

export const SectionDefinition = z
  .object({
    key: Key,
    title: Name,
    hint: ShortText.optional(),
    type: z.enum(["text", "list", "cards", "tags", "table"]),
    /** Only for type "table". */
    columns: z.array(TableColumn).max(LIMITS.columns).optional(),
  })
  .strict();

export const Template = z
  .object({
    id: Key,
    name: Name,
    version: z.number().int().min(1),
    sections: z.array(SectionDefinition).max(LIMITS.sections),
  })
  .strict();

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type Author = z.infer<typeof Author>;
export type IdeaStatus = z.infer<typeof IdeaStatus>;
export type AccentColor = z.infer<typeof AccentColor>;
export type Section = z.infer<typeof Section>;
export type SectionContent = z.infer<typeof SectionContent>;
export type Assumption = z.infer<typeof Assumption>;
export type IceRating = z.infer<typeof IceRating>;
export type HistoryEntry = z.infer<typeof HistoryEntry>;
export type HistoryAction = z.infer<typeof HistoryAction>;
export type Idea = z.infer<typeof Idea>;
export type IdeaFile = z.infer<typeof IdeaFile>;
export type SectionDefinition = z.infer<typeof SectionDefinition>;
export type Template = z.infer<typeof Template>;
