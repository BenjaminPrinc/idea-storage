import type { Child } from "hono/jsx";
import { useEffect, useRef, useState } from "hono/jsx/dom";
import { iceScore, isSectionFilled, sectionFromDefinition } from "../../model/logic";
import {
  LIMITS,
  type Assumption,
  type Author,
  type IceRating,
  type Idea,
  type IdeaStatus,
  type Section,
  type SectionContent,
  type SectionDefinition,
} from "../../model/schema";
import { groupOf, insertSection, removeSection } from "../catalog";
import { deleteIdea } from "../db";
import { focusOnMount, onFocusLeave, valueOf } from "../dom";
import { AddSectionDialog } from "../components/AddSectionDialog";
import { ColorPicker } from "../components/ColorPicker";
import { Dialog } from "../components/Dialog";
import { Guard } from "../components/Guard";
import {
  BackIcon,
  CheckIcon,
  CircleIcon,
  DownIcon,
  ExportIcon,
  PlusIcon,
  TrashIcon,
} from "../components/Icons";
import {
  ASSUMPTION_LABELS,
  shorten,
  STATUS_LABELS,
  STATUS_ORDER,
  describeHistory,
  formatScore,
  TITLE_TAKEN,
  titleKey,
  groupHistory,
  historyDate,
  historyRange,
  type HistoryGroup,
} from "../format";
import { downloadIdea, ideaFileName } from "../importExport";
import { navigate } from "../router";
import {
  CardsEditor,
  ListEditor,
  TableEditor,
  TagInput,
  TagsEditor,
  TextEditor,
} from "../sections/editors";
import { useCollapsed } from "../useCollapsed";
import { AssumptionList } from "../sections/AssumptionList";
import { useIdeaDraft, type Recipe, type SaveState } from "../useIdeaDraft";

const ADD_LABELS: Record<string, string> = {
  features: "Funktion hinzufügen",
  "use-cases": "Use-Case hinzufügen",
  competition: "Alternative hinzufügen",
  "open-questions": "Frage hinzufügen",
  revenue: "Einnahmequelle hinzufügen",
  costs: "Posten hinzufügen",
  channels: "Kanal hinzufügen",
  risks: "Risiko hinzufügen",
  metrics: "Kennzahl hinzufügen",
  "next-steps": "Schritt hinzufügen",
  team: "Rolle hinzufügen",
};

/** Example assumption per section, shown as placeholder of a new assumption. */
const ASSUMPTION_PLACEHOLDERS: Record<string, string> = {
  features: "z. B. Ohne diese Funktion würde es niemand nutzen.",
  "use-cases": "z. B. Diese Situation kommt bei der Zielgruppe oft vor.",
  "target-group": "z. B. Diese Gruppe ist bereit, dafür zu zahlen.",
  competition: "z. B. Die heutigen Alternativen lösen das Problem nur halb.",
  "open-questions": "Vermutete Antwort, z. B. Ja, wenn der Preis stimmt.",
  problem: "z. B. Das Problem tritt mindestens einmal pro Woche auf.",
  solution: "z. B. Die Lösung ist einfacher als das, was heute genutzt wird.",
  usp: "z. B. Das kann kein Wettbewerber schnell nachbauen.",
  revenue: "z. B. Kundinnen und Kunden zahlen dafür monatlich.",
  costs: "z. B. Der Betrieb kostet weniger als 500 € im Monat.",
  channels: "z. B. Die meisten finden über Empfehlungen zu uns.",
  risks: "z. B. Das größte Risiko lässt sich mit wenig Aufwand absichern.",
  metrics: "z. B. Diese Kennzahl zeigt früh, ob es funktioniert.",
  "next-steps": "z. B. Fünf Gespräche reichen für eine erste Einschätzung.",
  team: "z. B. Wir finden jemanden für den Vertrieb.",
};
const ASSUMPTION_PLACEHOLDER_SECTION = "Welche Annahme steckt in diesem Abschnitt?";
const ASSUMPTION_PLACEHOLDER_GENERAL = "Was muss stimmen, damit die Idee funktioniert?";

/** List sections whose entries can be ticked off. */
const CHECKABLE = new Set(["next-steps"]);

const CARD_PLACEHOLDERS: Record<string, { label: string; text: string }> = {
  team: { label: "Rolle", text: "Was wird gebraucht, wer bringt es ein?" },
};

const DEFAULT_RATING: IceRating = { model: "ice", impact: 5, confidence: 5, ease: 5 };

interface Props {
  id: string;
  author: Author;
  /** Titles of the other ideas (see titleKey), to keep titles unique. */
  taken: Set<string>;
}

export function Detail({ id, author, taken }: Props) {
  const { stored, draft, saveState, update, flush, discard } = useIdeaDraft(id, author);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [assumptionFocus, setAssumptionFocus] = useState<string | null>(null);
  const fold = useCollapsed(id);

  if (stored === undefined) return null;
  if (stored === null) {
    return (
      <main className="overview">
        <h1>Idee nicht gefunden</h1>
        <p className="muted">Vielleicht wurde sie auf diesem Gerät nie gespeichert.</p>
        <button className="btn" onClick={() => navigate({ name: "overview" })}>
          Zur Übersicht
        </button>
      </main>
    );
  }
  if (!draft) return null;

  const exportNow = async () => {
    // On a failed save the error is already shown; never export a stale version.
    const saved = await flush();
    if (saved) downloadIdea(saved, author);
  };

  const setField = (target: string, recipe: Recipe) => update(target, "updated", recipe);

  const addSection = (def: SectionDefinition) => {
    const section = sectionFromDefinition(def);
    // Not immediate: saved when focus leaves the new section or after idle
    // time, so adding and removing it right away leaves no history entry.
    update(def.key, "section-added", (i) => ({
      ...i,
      sections: insertSection(i.sections, section),
    }));
    setAdding(false);
    requestAnimationFrame(() =>
      document
        .getElementById(`sec-${section.id}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" }),
    );
  };

  const setAssumptions = (
    recipe: (list: Assumption[]) => Assumption[],
    opts?: { immediate?: boolean; summary?: string },
  ) =>
    update("assumptions", "updated", (i) => ({ ...i, assumptions: recipe(i.assumptions) }), opts);

  /** Props for the assumptions of one section, or the ones without a section. */
  const assumptionProps = (section?: Section) => ({
    items: draft.assumptions.filter((a) => a.sectionId === section?.id),
    placeholder: section
      ? (ASSUMPTION_PLACEHOLDERS[section.key] ?? ASSUMPTION_PLACEHOLDER_SECTION)
      : ASSUMPTION_PLACEHOLDER_GENERAL,
    focusId: assumptionFocus,
    canAdd: draft.assumptions.length < LIMITS.assumptions,
    onAdd: () => {
      const id = crypto.randomUUID();
      setAssumptionFocus(id);
      const fresh: Assumption = { id, text: "", status: "untested" };
      setAssumptions((list) => [...list, section ? { ...fresh, sectionId: section.id } : fresh]);
    },
    onText: (id: string, text: string) =>
      setAssumptions((list) => list.map((a) => (a.id === id ? { ...a, text } : a))),
    onStatus: (id: string, status: Assumption["status"]) => {
      const text = draft.assumptions.find((a) => a.id === id)?.text.trim() ?? "";
      setAssumptions((list) => list.map((a) => (a.id === id ? { ...a, status } : a)), {
        immediate: true,
        summary: text ? `${ASSUMPTION_LABELS[status]}: ${shorten(text, 80)}` : undefined,
      });
    },
    onRemove: (id: string) =>
      setAssumptions((list) => list.filter((a) => a.id !== id), { immediate: true }),
  });

  const deleteNow = async () => {
    discard(); // otherwise the unmount flush would write the idea again
    await deleteIdea(draft.id);
    navigate({ name: "overview" });
  };

  const removeSectionNow = (section: Section) =>
    update(section.key, "section-removed", (i) => removeSection(i, section.id), {
      immediate: true,
    });

  return (
    <Guard>
      <div className={`detail-page accent-${draft.color ?? "blue"}`}>
        <header className="detail-header">
          <button
            className="back-link"
            aria-label="Alle Ideen"
            onClick={() => navigate({ name: "overview" })}
          >
            <BackIcon /> <span className="desktop-only">Alle Ideen</span>
          </button>
          <TitleInput
            title={draft.title}
            isTaken={(value) => taken.has(titleKey(value))}
            onChange={(title) => setField("title", (i) => ({ ...i, title }))}
            onLeave={() => flush(["title"])}
          />
          <label className="status-select">
            <span className="muted small desktop-only">Status</span>
            <select
              className={`badge-${draft.status}`}
              value={draft.status}
              onChange={(e) => {
                const status = valueOf(e) as IdeaStatus;
                update("status", "status-changed", (i) => ({ ...i, status }), { immediate: true });
              }}
            >
              {STATUS_ORDER.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
          <ColorPicker
            value={draft.color ?? "blue"}
            onChange={(color) =>
              update("color", "updated", (i) => ({ ...i, color }), { immediate: true })
            }
          />
          <SaveIndicator state={saveState} />
          <button className="btn btn-primary" onClick={exportNow}>
            <ExportIcon /> <span className="desktop-only">Exportieren</span>
          </button>
        </header>

        <div className="detail">
          <SectionNav
            idea={draft}
            collapsed={fold.collapsed}
            onAdd={() => setAdding(true)}
            onJump={(cardId) => {
              fold.expand(cardId);
              requestAnimationFrame(() =>
                document.getElementById(cardId)?.scrollIntoView({ behavior: "smooth" }),
              );
            }}
            onSetAll={(value) =>
              fold.setAll(["sec-pitch", ...draft.sections.map((s) => `sec-${s.id}`)], value)
            }
          />

          <div className="detail-main">
            <SectionCard
              id="sec-pitch"
              title="Pitch"
              hint="Die Idee in ein bis zwei Sätzen."
              empty={!draft.pitch.trim()}
              onLeave={() => flush(["pitch", "tags"])}
              collapsed={fold.collapsed.has("sec-pitch")}
              onToggle={() => fold.toggle("sec-pitch")}
              summary={draft.pitch.trim() || "leer"}
            >
              <textarea
                className="textarea"
                rows={2}
                value={draft.pitch}
                maxLength={LIMITS.shortText}
                aria-label="Pitch"
                onChange={(e) => setField("pitch", (i) => ({ ...i, pitch: valueOf(e) }))}
              />
              <div className="section-body">
                <TagInput
                  tags={draft.tags}
                  onChange={(tags) => setField("tags", (i) => ({ ...i, tags }))}
                  placeholder="+ Schlagwort"
                />
              </div>
            </SectionCard>

            {draft.sections.map((section) => (
              <SectionCard
                key={section.id}
                id={`sec-${section.id}`}
                title={section.title}
                hint={section.hint}
                empty={!isSectionFilled(section)}
                onLeave={() => flush([section.key, "assumptions"])}
                onRemove={() => removeSectionNow(section)}
                collapsed={fold.collapsed.has(`sec-${section.id}`)}
                onToggle={() => fold.toggle(`sec-${section.id}`)}
                summary={sectionSummary(section)}
              >
                <SectionEditor
                  section={section}
                  onChange={(content) =>
                    setField(section.key, (i) => ({
                      ...i,
                      sections: i.sections.map((s) =>
                        s.id === section.id ? { ...s, content } : s,
                      ),
                    }))
                  }
                />
                <AssumptionList {...assumptionProps(section)} />
              </SectionCard>
            ))}

            <button type="button" className="add-section" onClick={() => setAdding(true)}>
              <PlusIcon width={16} height={16} /> Abschnitt hinzufügen
            </button>

            <section
              id="sec-assumptions"
              className="card section-card"
              onFocusOut={onFocusLeave(() => flush(["assumptions"]))}
            >
              <h2>Annahmen</h2>
              <p className="section-hint muted">
                Was muss stimmen, damit die Idee funktioniert? Annahmen zu einem Abschnitt legst du
                direkt dort an.
              </p>
              <AssumptionList {...assumptionProps(undefined)} />
            </section>
          </div>

          <aside className="detail-aside">
            <RatingCard
              rating={draft.rating}
              onLeave={() => flush(["rating"])}
              onChange={(rating) => setField("rating", (i) => ({ ...i, rating }))}
            />
            <section className="card aside-card">
              <h2>Exportieren</h2>
              <p className="muted small">JSON zum Weiterbearbeiten in IdeaStorage.</p>
              <div className="file-name">{ideaFileName(draft)}</div>
              <button className="btn btn-dark" onClick={exportNow}>
                Datei herunterladen
              </button>
            </section>
            <HistoryCard idea={draft} />
            <button type="button" className="delete-idea" onClick={() => setDeleting(true)}>
              <TrashIcon width={16} height={16} /> Idee löschen
            </button>
          </aside>
        </div>
        {deleting && (
          <Dialog title="Idee löschen?" onClose={() => setDeleting(false)}>
            <p>
              <strong>{draft.title}</strong> wird von diesem Gerät gelöscht. Das lässt sich nicht
              rückgängig machen.
            </p>
            <p className="muted small">
              Wer die Idee als Datei bekommen hat, behält seine Kopie. Willst du sie aufheben,{" "}
              <button type="button" className="inline-link" onClick={exportNow}>
                exportiere sie jetzt
              </button>
              .
            </p>
            <div className="dialog-actions">
              <button type="button" className="btn" onClick={() => setDeleting(false)} autofocus>
                Abbrechen
              </button>
              <button type="button" className="btn btn-danger" onClick={deleteNow}>
                Endgültig löschen
              </button>
            </div>
          </Dialog>
        )}
        {adding && (
          <AddSectionDialog
            existingKeys={new Set(draft.sections.map((s) => s.key))}
            onAdd={addSection}
            onClose={() => setAdding(false)}
          />
        )}
      </div>
    </Guard>
  );
}

/**
 * Keeps its own text so an empty title never reaches the draft: a commit
 * carries the whole idea, so one invalid field would block every other edit.
 */
function TitleInput({
  title,
  isTaken,
  onChange,
  onLeave,
}: {
  title: string;
  isTaken: (value: string) => boolean;
  onChange: (title: string) => void;
  onLeave: () => unknown;
}) {
  const [value, setValue] = useState(title);
  const ref = useRef<HTMLInputElement>(null);
  const duplicate = value.trim() !== "" && isTaken(value);

  // Follow outside changes (e.g. an import) unless the user is typing.
  useEffect(() => {
    if (document.activeElement !== ref.current) setValue(title);
  }, [title]);

  // Empty or duplicate titles never reach the draft; on blur the last valid one returns.
  return (
    <div className="title-field">
      <input
        ref={ref}
        className="title-input"
        value={value}
        maxLength={LIMITS.title}
        aria-label="Titel"
        aria-invalid={String(duplicate)}
        aria-describedby={duplicate ? "title-error" : undefined}
        onChange={(e) => {
          const next = valueOf(e);
          setValue(next);
          if (next.trim() && !isTaken(next)) onChange(next);
        }}
        onBlur={() => {
          if (!value.trim() || duplicate) setValue(title);
          onLeave();
        }}
      />
      {duplicate && (
        <span id="title-error" className="title-error" role="alert">
          {TITLE_TAKEN}
        </span>
      )}
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  switch (state.kind) {
    case "saved":
      return <span className="save-state muted">Gespeichert</span>;
    case "pending":
      return <span className="save-state muted">Ungespeicherte Änderungen</span>;
    case "saving":
      return <span className="save-state muted">Speichert …</span>;
    case "error":
      return (
        <span className="save-state error" role="alert">
          Nicht gespeichert: {state.message}
        </span>
      );
  }
}

interface NavEntry {
  id: string;
  label: string;
  filled: boolean;
}

function NavItem({ entry, onJump }: { entry: NavEntry; onJump: (id: string) => void }) {
  return (
    <li>
      <button className="nav-item" onClick={() => onJump(entry.id)}>
        <span>{entry.label}</span>
        {entry.filled ? (
          <CheckIcon className="check-done" width={16} height={16} aria-label="ausgefüllt" />
        ) : (
          <CircleIcon className="check-open" width={16} height={16} aria-label="offen" />
        )}
      </button>
    </li>
  );
}

/**
 * Sections grouped like the catalog. Group headings only appear once an idea
 * uses more than one group, so a fresh idea looks as simple as before.
 */
function SectionNav({
  idea,
  collapsed,
  onAdd,
  onJump,
  onSetAll,
}: {
  idea: Idea;
  collapsed: Set<string>;
  onAdd: () => void;
  onJump: (id: string) => void;
  onSetAll: (collapsed: boolean) => void;
}) {
  const groups: { id: string; title: string; entries: NavEntry[] }[] = [];
  for (const s of idea.sections) {
    const g = groupOf(s.key);
    let group = groups.find((x) => x.id === g.id);
    if (!group) groups.push((group = { ...g, entries: [] }));
    group.entries.push({ id: `sec-${s.id}`, label: s.title, filled: isSectionFilled(s) });
  }
  const showHeadings = groups.length > 1;
  const allCollapsed = ["sec-pitch", ...idea.sections.map((s) => `sec-${s.id}`)].every((id) =>
    collapsed.has(id),
  );

  return (
    <nav className="section-nav" aria-label="Abschnitte">
      <div className="nav-heading nav-heading-row">
        Abschnitte
        <button type="button" className="nav-fold" onClick={() => onSetAll(!allCollapsed)}>
          {allCollapsed ? "Alle ausklappen" : "Alle einklappen"}
        </button>
      </div>
      <ul>
        <NavItem
          entry={{ id: "sec-pitch", label: "Pitch", filled: idea.pitch.trim().length > 0 }}
          onJump={onJump}
        />
      </ul>
      {groups.map((g) => (
        <div key={g.id} className="nav-group">
          {showHeadings && <div className="nav-subheading">{g.title}</div>}
          <ul>
            {g.entries.map((e) => (
              <NavItem key={e.id} entry={e} onJump={onJump} />
            ))}
          </ul>
        </div>
      ))}
      <ul className="nav-group">
        <NavItem
          entry={{ id: "sec-rating", label: "Bewertung", filled: idea.rating !== null }}
          onJump={onJump}
        />
      </ul>
      <button type="button" className="add-section add-section-nav" onClick={onAdd}>
        <PlusIcon width={16} height={16} /> Abschnitt hinzufügen
      </button>
    </nav>
  );
}

/** One-line content hint for a collapsed section. */
function sectionSummary(section: Section): string {
  const c = section.content;
  const count = (n: number, one: string, many: string) =>
    n === 0 ? "leer" : `${n} ${n === 1 ? one : many}`;
  switch (c.type) {
    case "text":
      return c.text.trim() || "leer";
    case "list": {
      const filled = c.items.filter((i) => i.text.trim());
      const done = filled.filter((i) => i.done).length;
      const base = count(filled.length, "Eintrag", "Einträge");
      return c.items.some((i) => i.done !== undefined) && filled.length
        ? `${base}, ${done} erledigt`
        : base;
    }
    case "cards":
      return count(c.items.length, "Karte", "Karten");
    case "tags":
      return c.tags.length ? c.tags.join(", ") : "leer";
    case "table":
      return count(c.rows.length, "Zeile", "Zeilen");
  }
}

interface SectionCardProps {
  id: string;
  title: string;
  hint?: string;
  empty: boolean;
  onLeave: () => unknown;
  /** Present for removable sections (not for the pitch). */
  onRemove?: () => void;
  collapsed: boolean;
  onToggle: () => void;
  /** Shown instead of the content while collapsed. */
  summary: string;
  children: Child;
}

function SectionCard({
  id,
  title,
  hint,
  empty,
  onLeave,
  onRemove,
  collapsed,
  onToggle,
  summary,
  children,
}: SectionCardProps) {
  const [confirming, setConfirming] = useState(false);
  const bodyId = `${id}-body`;
  const classes = ["card", "section-card", empty && "is-empty", collapsed && "is-collapsed"];
  return (
    <section
      id={id}
      className={classes.filter(Boolean).join(" ")}
      onFocusOut={onFocusLeave(onLeave)}
    >
      <div className="section-head">
        <h2>
          <button
            type="button"
            className="section-toggle"
            aria-expanded={String(!collapsed)}
            aria-controls={bodyId}
            onClick={onToggle}
          >
            <DownIcon className="section-chevron" width={18} height={18} aria-hidden="true" />
            {title}
          </button>
        </h2>
        {onRemove && (
          <button
            type="button"
            className="icon-btn section-remove"
            aria-label={`${title} entfernen`}
            title="Abschnitt entfernen"
            onClick={() => (empty ? onRemove() : setConfirming(true))}
          >
            <TrashIcon width={16} height={16} />
          </button>
        )}
      </div>
      {confirming && onRemove && (
        <div className="confirm-bar" role="alert">
          <span>Der Inhalt dieses Abschnitts geht verloren.</span>
          <button
            type="button"
            className="btn btn-small"
            onClick={() => setConfirming(false)}
            ref={focusOnMount}
          >
            Abbrechen
          </button>
          <button type="button" className="btn btn-small btn-danger" onClick={onRemove}>
            Entfernen
          </button>
        </div>
      )}
      {collapsed ? (
        <p className="section-summary muted">{summary}</p>
      ) : (
        <>
          {hint && (
            <p className="section-hint muted">
              {empty && "Noch leer. "}
              {hint}
            </p>
          )}
          <div className="section-body" id={bodyId}>
            {children}
          </div>
        </>
      )}
    </section>
  );
}

function SectionEditor({
  section,
  onChange,
}: {
  section: Section;
  onChange: (content: SectionContent) => void;
}) {
  const c = section.content;
  const addLabel = ADD_LABELS[section.key];
  switch (c.type) {
    case "text":
      return <TextEditor content={c} onChange={onChange} />;
    case "list":
      return (
        <ListEditor
          content={c}
          onChange={onChange}
          addLabel={addLabel}
          checkable={CHECKABLE.has(section.key)}
        />
      );
    case "cards":
      return (
        <CardsEditor
          content={c}
          onChange={onChange}
          addLabel={addLabel}
          placeholders={CARD_PLACEHOLDERS[section.key]}
        />
      );
    case "tags":
      return <TagsEditor content={c} onChange={onChange} />;
    case "table":
      return <TableEditor content={c} onChange={onChange} addLabel={addLabel} />;
  }
}

const RATING_FIELDS: { key: "impact" | "confidence" | "ease"; label: string }[] = [
  { key: "impact", label: "Impact" },
  { key: "confidence", label: "Confidence" },
  { key: "ease", label: "Ease" },
];

function RatingCard({
  rating,
  onChange,
  onLeave,
}: {
  rating: IceRating | null;
  onChange: (rating: IceRating | null) => void;
  onLeave: () => unknown;
}) {
  const values = rating ?? DEFAULT_RATING;
  return (
    <section
      id="sec-rating"
      className={rating ? "card aside-card" : "card aside-card unrated"}
      onFocusOut={onFocusLeave(onLeave)}
    >
      <div className="aside-head">
        <h2>Bewertung</h2>
        <span className="score">{formatScore(iceScore(rating))}</span>
      </div>
      {RATING_FIELDS.map((f) => (
        <label key={f.key} className="slider">
          <span className="slider-label">
            <span>{f.label}</span>
            <span>{rating ? `${values[f.key]} / 10` : "–"}</span>
          </span>
          <input
            type="range"
            min={1}
            max={10}
            step={1}
            value={values[f.key]}
            onChange={(e) => onChange({ ...values, [f.key]: Number(valueOf(e)) })}
          />
        </label>
      ))}
      <p className="muted small">
        ICE-Score: Durchschnitt aus Wirkung, Sicherheit der Annahmen und Umsetzbarkeit.
        {!rating && " Noch nicht bewertet, Regler bewegen zum Bewerten."}
      </p>
      {rating && (
        <button
          className="link-btn"
          style={{ padding: 0 }}
          onClick={() => {
            onChange(null);
            onLeave();
          }}
        >
          Bewertung zurücksetzen
        </button>
      )}
    </section>
  );
}

function HistoryRow({
  group,
  idea,
  expandable,
}: {
  group: HistoryGroup;
  idea: Idea;
  expandable?: boolean;
}) {
  const { latest, oldest, entries } = group;
  const [open, setOpen] = useState(false);
  const summaries = [...new Set(entries.map((e) => e.summary).filter(Boolean))];
  const many = entries.length > 1;
  return (
    <li>
      <span className="avatar" aria-hidden="true">
        {latest.author.name.charAt(0).toLocaleUpperCase("de")}
      </span>
      <span className="history-text">
        <strong>{latest.author.name}</strong> {describeHistory(latest, idea)}
        {many &&
          (expandable ? (
            <button
              type="button"
              className="history-count"
              aria-expanded={String(open)}
              onClick={() => setOpen(!open)}
            >
              {entries.length}× {open ? "zuklappen" : "einzeln zeigen"}
            </button>
          ) : (
            <span className="muted"> ({entries.length}×)</span>
          ))}
        {summaries.length > 0 && <span className="muted"> · {summaries.join(" · ")}</span>}
        <br />
        <span className="muted small">
          {historyRange(oldest.at, latest.at)}
          {expandable &&
            (many
              ? ` · Version ${oldest.revision}–${latest.revision}`
              : ` · Version ${latest.revision}`)}
        </span>
        {expandable && open && (
          <ol className="history-entries small muted">
            {entries.map((e) => (
              <li key={e.id}>
                {historyDate(e.at)} · Version {e.revision}
                {e.summary && ` · ${e.summary}`}
              </li>
            ))}
          </ol>
        )}
      </span>
    </li>
  );
}

const HISTORY_PREVIEW = 5;

function HistoryCard({ idea }: { idea: Idea }) {
  const [dialog, setDialog] = useState(false);
  const groups = groupHistory(idea.history);
  return (
    <section className="card aside-card">
      <div className="aside-head">
        <h2>Verlauf</h2>
        <span className="muted small">Version {idea.revision}</span>
      </div>
      <ol className="history">
        {groups.slice(0, HISTORY_PREVIEW).map((g) => (
          <HistoryRow key={g.latest.id} group={g} idea={idea} />
        ))}
      </ol>
      {groups.length > HISTORY_PREVIEW && (
        <button
          className="link-btn"
          style={{ padding: "10px 0 0" }}
          onClick={() => setDialog(true)}
        >
          Alle {groups.length} anzeigen
        </button>
      )}
      {dialog && (
        <Dialog title={`Verlauf: ${idea.title}`} onClose={() => setDialog(false)} wide>
          <p className="muted small">
            {idea.history.length} Änderungen, aktuell Version {idea.revision}. Gleichartige
            Änderungen kurz hintereinander sind zusammengefasst.
          </p>
          <ol className="history history-full">
            {groups.map((g) => (
              <HistoryRow key={g.latest.id} group={g} idea={idea} expandable />
            ))}
          </ol>
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={() => setDialog(false)} autofocus>
              Schließen
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
