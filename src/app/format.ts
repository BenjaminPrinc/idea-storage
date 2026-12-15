import type { Assumption, HistoryEntry, Idea, IdeaStatus } from "../model/schema";
import { catalogTitle } from "./catalog";

export const STATUS_LABELS: Record<IdeaStatus, string> = {
  new: "Neu",
  review: "In Prüfung",
  pursued: "Verfolgt",
  discarded: "Verworfen",
};

export const STATUS_ORDER: IdeaStatus[] = ["new", "review", "pursued", "discarded"];

export const ASSUMPTION_LABELS: Record<Assumption["status"], string> = {
  untested: "Noch nicht geprüft",
  confirmed: "Bestätigt",
  refuted: "Widerlegt",
};

const decimal = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function formatIce(score: number | null): string {
  return score === null ? "Nicht bewertet" : `ICE ${decimal.format(score)}`;
}

export function formatScore(score: number | null): string {
  return score === null ? "–" : decimal.format(score);
}

const rtf = new Intl.RelativeTimeFormat("de", { numeric: "auto" });
const DAY = 24 * 60 * 60 * 1000;

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** "heute", "gestern", "vor 2 Tagen", "vor 3 Wochen" ... */
export function relativeDay(iso: string, now = new Date()): string {
  const days = Math.round((startOfDay(now) - startOfDay(new Date(iso))) / DAY);
  if (days <= 0) return "heute";
  if (days < 7) return rtf.format(-days, "day");
  if (days < 30) return rtf.format(-Math.floor(days / 7), "week");
  if (days < 365) return rtf.format(-Math.floor(days / 30), "month");
  return rtf.format(-Math.floor(days / 365), "year");
}

const dateFmt = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long" });
const dateYearFmt = new Intl.DateTimeFormat("de-DE", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const timeFmt = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });

/** "heute, 14:32" for the last week, otherwise "28. November, 14:32" (local time). */
export function historyDate(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const days = Math.round((startOfDay(now) - startOfDay(d)) / DAY);
  const day =
    days < 7
      ? relativeDay(iso, now)
      : (d.getFullYear() === now.getFullYear() ? dateFmt : dateYearFmt).format(d);
  return `${day}, ${timeFmt.format(d)}`;
}

/** "heute, 14:02–14:31" within one day, otherwise "gestern, 18:00 bis heute, 09:15". */
export function historyRange(fromIso: string, toIso: string, now = new Date()): string {
  const from = new Date(fromIso);
  const to = new Date(toIso);
  if (startOfDay(from) === startOfDay(to)) {
    // Same minute: "heute, 17:50" instead of "heute, 17:50–17:50".
    if (timeFmt.format(from) === timeFmt.format(to)) return historyDate(toIso, now);
    return `${historyDate(fromIso, now)}–${timeFmt.format(to)}`;
  }
  return `${historyDate(fromIso, now)} bis ${historyDate(toIso, now)}`;
}

/** Consecutive entries within this gap are shown as one line. */
const GROUP_GAP_MS = 60 * 60 * 1000;

export interface HistoryGroup {
  /** Newest first. */
  entries: HistoryEntry[];
  latest: HistoryEntry;
  oldest: HistoryEntry;
}

/**
 * Display only: folds consecutive entries by the same author, with the same
 * action and target, into one line. The stored history is never changed,
 * because its entry ids are what import uses to detect diverged copies.
 */
export function groupHistory(history: HistoryEntry[]): HistoryGroup[] {
  const sorted = [...history].sort((a, b) => b.revision - a.revision);
  const groups: HistoryGroup[] = [];
  for (const entry of sorted) {
    const g = groups.at(-1);
    const fits =
      g &&
      entry.action !== "created" &&
      entry.action !== "imported" &&
      entry.action === g.oldest.action &&
      entry.target === g.oldest.target &&
      entry.author.id === g.oldest.author.id &&
      Date.parse(g.oldest.at) - Date.parse(entry.at) <= GROUP_GAP_MS;
    if (fits) {
      g.entries.push(entry);
      g.oldest = entry;
    } else {
      groups.push({ entries: [entry], latest: entry, oldest: entry });
    }
  }
  return groups;
}

/** Cuts text to `max` characters at a word boundary, with an ellipsis. */
export function shorten(text: string, max: number): string {
  const t = text.trim().replace(/\s+/g, " ");
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return cut.slice(0, cut.lastIndexOf(" ") > max / 2 ? cut.lastIndexOf(" ") : max) + " …";
}

/** Comparison key for titles: trimmed, single spaces, case-insensitive. */
export function titleKey(title: string): string {
  return title.trim().replace(/\s+/g, " ").toLocaleLowerCase("de");
}

/** Titles in use by ideas other than `exceptId`, as comparison keys. */
export function takenTitles(ideas: Idea[], exceptId?: string): Set<string> {
  return new Set(ideas.filter((i) => i.id !== exceptId).map((i) => titleKey(i.title)));
}

export const TITLE_TAKEN = "Es gibt schon eine Idee mit diesem Titel.";

export function lastEntry(idea: Idea): HistoryEntry {
  return idea.history.reduce((a, b) => (b.revision > a.revision ? b : a));
}

const FIELD_LABELS: Record<string, string> = {
  title: "den Titel",
  pitch: "den Pitch",
  tags: "die Tags",
  rating: "die Bewertung",
  status: "den Status",
  color: "die Farbe",
  assumptions: "die Annahmen",
};

/** "hat Wettbewerb geändert" for a history entry (author name not included). */
export function describeHistory(entry: HistoryEntry, idea: Idea): string {
  const section = idea.sections.find((s) => s.key === entry.target);
  const target =
    section?.title ??
    catalogTitle(entry.target) ??
    (entry.target ? FIELD_LABELS[entry.target] : undefined);
  switch (entry.action) {
    case "created":
      return "hat die Idee angelegt";
    case "imported":
      return "hat die Idee importiert";
    case "status-changed":
      return "hat den Status geändert";
    case "section-added":
      return `hat ${target ?? "einen Abschnitt"} hinzugefügt`;
    case "section-removed":
      return `hat ${target ?? "einen Abschnitt"} entfernt`;
    case "updated":
      return `hat ${target ?? "die Idee"} geändert`;
  }
}

/** File name like "regionale-gemuesekiste.idea.json". */
export function fileSlug(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return slug || "idee";
}
