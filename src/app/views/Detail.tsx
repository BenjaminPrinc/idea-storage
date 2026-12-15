import { useEffect, useRef, useState, type FocusEvent, type ReactNode } from "react";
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
import { insertSection, removeSection } from "../catalog";
import { AddSectionDialog } from "../components/AddSectionDialog";
import { ColorPicker } from "../components/ColorPicker";
import {
  BackIcon,
  CheckIcon,
  CircleIcon,
  ExportIcon,
  PlusIcon,
  TrashIcon,
} from "../components/Icons";
import {
  ASSUMPTION_LABELS,
  STATUS_LABELS,
  STATUS_ORDER,
  describeHistory,
  formatScore,
  groupHistory,
  historyRange,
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

/** List sections whose entries can be ticked off. */
const CHECKABLE = new Set(["next-steps"]);

const CARD_PLACEHOLDERS: Record<string, { label: string; text: string }> = {
  team: { label: "Rolle", text: "Was wird gebraucht, wer bringt es ein?" },
};

const DEFAULT_RATING: IceRating = { model: "ice", impact: 5, confidence: 5, ease: 5 };

interface Props {
  id: string;
  author: Author;
}

export function Detail({ id, author }: Props) {
  const { stored, draft, saveState, update, flush } = useIdeaDraft(id, author);
  const [adding, setAdding] = useState(false);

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

  const removeSectionNow = (section: Section) =>
    update(section.key, "section-removed", (i) => removeSection(i, section.id), {
      immediate: true,
    });

  return (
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
          onChange={(title) => setField("title", (i) => ({ ...i, title }))}
          onLeave={() => flush(["title"])}
        />
        <label className="status-select">
          <span className="muted small desktop-only">Status</span>
          <select
            className={`badge-${draft.status}`}
            value={draft.status}
            onChange={(e) => {
              const status = e.target.value as IdeaStatus;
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
        <SectionNav idea={draft} onAdd={() => setAdding(true)} />

        <div className="detail-main">
          <SectionCard
            id="sec-pitch"
            title="Pitch"
            hint="Die Idee in ein bis zwei Sätzen."
            empty={!draft.pitch.trim()}
            onLeave={() => flush(["pitch", "tags"])}
          >
            <textarea
              className="textarea"
              rows={2}
              value={draft.pitch}
              maxLength={LIMITS.shortText}
              aria-label="Pitch"
              onChange={(e) => setField("pitch", (i) => ({ ...i, pitch: e.target.value }))}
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
              onLeave={() => flush([section.key])}
              onRemove={() => removeSectionNow(section)}
            >
              <SectionEditor
                section={section}
                onChange={(content) =>
                  setField(section.key, (i) => ({
                    ...i,
                    sections: i.sections.map((s) => (s.id === section.id ? { ...s, content } : s)),
                  }))
                }
              />
              <Assumptions items={draft.assumptions.filter((a) => a.sectionId === section.id)} />
            </SectionCard>
          ))}

          <button type="button" className="add-section" onClick={() => setAdding(true)}>
            <PlusIcon width={16} height={16} /> Abschnitt hinzufügen
          </button>

          <UnlinkedAssumptions idea={draft} />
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
        </aside>
      </div>
      {adding && (
        <AddSectionDialog
          existingKeys={new Set(draft.sections.map((s) => s.key))}
          onAdd={addSection}
          onClose={() => setAdding(false)}
        />
      )}
    </div>
  );
}

/**
 * Keeps its own text so an empty title never reaches the draft: a commit
 * carries the whole idea, so one invalid field would block every other edit.
 */
function TitleInput({
  title,
  onChange,
  onLeave,
}: {
  title: string;
  onChange: (title: string) => void;
  onLeave: () => unknown;
}) {
  const [value, setValue] = useState(title);
  const ref = useRef<HTMLInputElement>(null);

  // Follow outside changes (e.g. an import) unless the user is typing.
  useEffect(() => {
    if (document.activeElement !== ref.current) setValue(title);
  }, [title]);

  return (
    <input
      ref={ref}
      className="title-input"
      value={value}
      maxLength={LIMITS.title}
      aria-label="Titel"
      onChange={(e) => {
        setValue(e.target.value);
        if (e.target.value.trim()) onChange(e.target.value);
      }}
      onBlur={() => {
        if (!value.trim()) setValue(title);
        onLeave();
      }}
    />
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

function SectionNav({ idea, onAdd }: { idea: Idea; onAdd: () => void }) {
  const entries: { id: string; label: string; filled: boolean }[] = [
    { id: "sec-pitch", label: "Pitch", filled: idea.pitch.trim().length > 0 },
    ...idea.sections.map((s) => ({
      id: `sec-${s.id}`,
      label: s.title,
      filled: isSectionFilled(s),
    })),
    { id: "sec-rating", label: "Bewertung", filled: idea.rating !== null },
  ];
  return (
    <nav className="section-nav" aria-label="Abschnitte">
      <div className="nav-heading">Abschnitte</div>
      <ul>
        {entries.map((e) => (
          <li key={e.id}>
            <button
              className="nav-item"
              onClick={() => document.getElementById(e.id)?.scrollIntoView({ behavior: "smooth" })}
            >
              <span>{e.label}</span>
              {e.filled ? (
                <CheckIcon className="check-done" width={16} height={16} aria-label="ausgefüllt" />
              ) : (
                <CircleIcon className="check-open" width={16} height={16} aria-label="offen" />
              )}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="add-section add-section-nav" onClick={onAdd}>
        <PlusIcon width={16} height={16} /> Abschnitt hinzufügen
      </button>
    </nav>
  );
}

interface SectionCardProps {
  id: string;
  title: string;
  hint?: string;
  empty: boolean;
  onLeave: () => unknown;
  /** Present for removable sections (not for the pitch). */
  onRemove?: () => void;
  children: ReactNode;
}

/** Saves when focus leaves the card, not on every field change inside it. */
function onFocusLeave(onLeave: () => unknown) {
  return (e: FocusEvent<HTMLElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onLeave();
  };
}

function SectionCard({ id, title, hint, empty, onLeave, onRemove, children }: SectionCardProps) {
  const [confirming, setConfirming] = useState(false);
  return (
    <section
      id={id}
      className={empty ? "card section-card is-empty" : "card section-card"}
      onBlur={onFocusLeave(onLeave)}
    >
      <div className="section-head">
        <h2>{title}</h2>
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
            autoFocus
          >
            Abbrechen
          </button>
          <button type="button" className="btn btn-small btn-danger" onClick={onRemove}>
            Entfernen
          </button>
        </div>
      )}
      {hint && (
        <p className="section-hint muted">
          {empty && "Noch leer. "}
          {hint}
        </p>
      )}
      <div className="section-body">{children}</div>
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

function Assumptions({ items }: { items: Assumption[] }) {
  return items.map((a) => (
    <p key={a.id} className={`assumption ${a.status}`}>
      <strong>Annahme:</strong> {a.text} {ASSUMPTION_LABELS[a.status]}.
    </p>
  ));
}

function UnlinkedAssumptions({ idea }: { idea: Idea }) {
  const items = idea.assumptions.filter((a) => !a.sectionId);
  if (items.length === 0) return null;
  return (
    <section className="card section-card">
      <h2>Annahmen</h2>
      <Assumptions items={items} />
    </section>
  );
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
      onBlur={onFocusLeave(onLeave)}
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
            onChange={(e) => onChange({ ...values, [f.key]: Number(e.target.value) })}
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

function HistoryCard({ idea }: { idea: Idea }) {
  const [all, setAll] = useState(false);
  const groups = groupHistory(idea.history);
  const shown = all ? groups : groups.slice(0, 5);
  return (
    <section className="card aside-card">
      <div className="aside-head">
        <h2>Verlauf</h2>
        <span className="muted small">Version {idea.revision}</span>
      </div>
      <ol className="history">
        {shown.map(({ latest, oldest, entries }) => {
          const summaries = [...new Set(entries.map((e) => e.summary).filter(Boolean))];
          return (
            <li key={latest.id}>
              <span className="avatar" aria-hidden="true">
                {latest.author.name.charAt(0).toLocaleUpperCase("de")}
              </span>
              <span className="history-text">
                <strong>{latest.author.name}</strong> {describeHistory(latest, idea)}
                {entries.length > 1 && <span className="muted"> ({entries.length}×)</span>}
                {summaries.length > 0 && <span className="muted"> · {summaries.join(" · ")}</span>}
                <br />
                <span className="muted small">{historyRange(oldest.at, latest.at)}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {groups.length > 5 && (
        <button className="link-btn" style={{ padding: "10px 0 0" }} onClick={() => setAll(!all)}>
          {all ? "Weniger anzeigen" : `Alle ${groups.length} anzeigen`}
        </button>
      )}
    </section>
  );
}
