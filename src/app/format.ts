import type { Assumption, HistoryEntry, Idea, IdeaStatus } from "../model/schema";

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

export function lastEntry(idea: Idea): HistoryEntry {
  return idea.history.reduce((a, b) => (b.revision > a.revision ? b : a));
}

const FIELD_LABELS: Record<string, string> = {
  title: "den Titel",
  pitch: "den Pitch",
  tags: "die Tags",
  rating: "die Bewertung",
  status: "den Status",
};

/** "hat Wettbewerb geändert" for a history entry (author name not included). */
export function describeHistory(entry: HistoryEntry, idea: Idea): string {
  const section = idea.sections.find((s) => s.key === entry.target);
  const target = section?.title ?? (entry.target ? FIELD_LABELS[entry.target] : undefined);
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
