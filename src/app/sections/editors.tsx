import { useState } from "hono/jsx/dom";
import { LIMITS, type SectionContent } from "../../model/schema";
import { CloseIcon, DownIcon, PlusIcon, UpIcon } from "../components/Icons";
import { focusOnMount, onFocusLeave, valueOf } from "../dom";

type ContentOf<T extends SectionContent["type"]> = Extract<SectionContent, { type: T }>;

interface EditorProps<T extends SectionContent["type"]> {
  content: ContentOf<T>;
  onChange: (content: ContentOf<T>) => void;
  addLabel?: string;
}

function move<T>(arr: T[], from: number, to: number): T[] {
  if (to < 0 || to >= arr.length) return arr;
  const next = [...arr];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * Removes an entry that is still empty when focus leaves it, so clicking
 * "hinzufügen" and then elsewhere leaves no blank rows behind.
 */
export function removeIfEmptyOnLeave(isEmpty: () => boolean, remove: () => void) {
  return onFocusLeave(() => {
    if (isEmpty()) remove();
  });
}

// The editors below keep state of their own, so each needs exactly one root
// element: with several, hono/jsx/dom moves them on every update, and a moved
// field loses its focus.

const blank = (text: string) => text.trim().length === 0;

function RowActions({
  index,
  count,
  onMove,
  onRemove,
}: {
  index: number;
  count: number;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  return (
    <div className="row-actions">
      <button
        type="button"
        className="icon-btn"
        aria-label="Nach oben"
        disabled={index === 0}
        onClick={() => onMove(index - 1)}
      >
        <UpIcon width={16} height={16} />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="Nach unten"
        disabled={index === count - 1}
        onClick={() => onMove(index + 1)}
      >
        <DownIcon width={16} height={16} />
      </button>
      <button type="button" className="icon-btn" aria-label="Entfernen" onClick={onRemove}>
        <CloseIcon width={16} height={16} />
      </button>
    </div>
  );
}

function AddButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button type="button" className="link-btn add-btn" onClick={onClick} disabled={disabled}>
      <PlusIcon width={16} height={16} /> {label}
    </button>
  );
}

// ---------------------------------------------------------------------------

export function TextEditor({ content, onChange }: EditorProps<"text">) {
  return (
    <textarea
      className="textarea"
      rows={4}
      value={content.text}
      maxLength={LIMITS.longText}
      onChange={(e) => onChange({ ...content, text: valueOf(e) })}
      placeholder="Text eingeben"
    />
  );
}

/**
 * A checkbox is shown for entries that have a `done` field. New entries get
 * one when the section is checkable or already uses it, so the receiver of a
 * file sees the same thing without knowing our section keys.
 */
export function ListEditor({
  content,
  onChange,
  addLabel = "Eintrag hinzufügen",
  checkable = false,
}: EditorProps<"list"> & { checkable?: boolean }) {
  const [focusId, setFocusId] = useState<string | null>(null);
  const items = content.items;
  const withDone = checkable || items.some((it) => it.done !== undefined);
  const set = (next: typeof items) => onChange({ ...content, items: next });
  const add = () => {
    const id = crypto.randomUUID();
    setFocusId(id);
    set([...items, withDone ? { id, text: "", done: false } : { id, text: "" }]);
  };

  return (
    <div>
      {items.length > 0 && (
        <ol className="list">
          {items.map((item, i) => (
            <li
              key={item.id}
              className={item.done ? "list-item is-done" : "list-item"}
              onFocusOut={removeIfEmptyOnLeave(
                () => blank(item.text),
                () => set(items.filter((it) => it.id !== item.id)),
              )}
            >
              {item.done !== undefined ? (
                <input
                  type="checkbox"
                  className="list-check"
                  checked={item.done}
                  aria-label={`Eintrag ${i + 1} erledigt`}
                  onChange={(e) =>
                    set(
                      items.map((it) =>
                        it.id === item.id
                          ? { ...it, done: (e.target as HTMLInputElement).checked }
                          : it,
                      ),
                    )
                  }
                />
              ) : (
                <span className="list-number">{i + 1}</span>
              )}
              <textarea
                className="input-plain grow"
                rows={1}
                value={item.text}
                maxLength={LIMITS.shortText}
                ref={item.id === focusId ? focusOnMount : undefined}
                aria-label={`Eintrag ${i + 1}`}
                onChange={(e) =>
                  set(items.map((it) => (it.id === item.id ? { ...it, text: valueOf(e) } : it)))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.isComposing) {
                    e.preventDefault();
                    if (!blank(item.text) && items.length < LIMITS.items) add();
                  }
                }}
              />
              <RowActions
                index={i}
                count={items.length}
                onMove={(to) => set(move(items, i, to))}
                onRemove={() => set(items.filter((it) => it.id !== item.id))}
              />
            </li>
          ))}
        </ol>
      )}
      <AddButton label={addLabel} onClick={add} disabled={items.length >= LIMITS.items} />
    </div>
  );
}

export function CardsEditor({
  content,
  onChange,
  addLabel = "Karte hinzufügen",
  placeholders = { label: "Wer?", text: "In welcher Situation?" },
}: EditorProps<"cards"> & { placeholders?: { label: string; text: string } }) {
  const [focusId, setFocusId] = useState<string | null>(null);
  const items = content.items;
  const set = (next: typeof items) => onChange({ ...content, items: next });
  const patch = (id: string, change: Partial<(typeof items)[number]>) =>
    set(items.map((it) => (it.id === id ? { ...it, ...change } : it)));

  return (
    <div>
      {items.length > 0 && (
        <div className="cards">
          {items.map((item, i) => (
            <div
              key={item.id}
              className="use-case"
              onFocusOut={removeIfEmptyOnLeave(
                () => blank(item.label) && blank(item.text),
                () => set(items.filter((it) => it.id !== item.id)),
              )}
            >
              <div className="use-case-head">
                <input
                  className="input-plain"
                  value={item.label}
                  maxLength={LIMITS.name}
                  ref={item.id === focusId ? focusOnMount : undefined}
                  placeholder={placeholders.label}
                  aria-label={`Bezeichnung ${i + 1}`}
                  onChange={(e) => patch(item.id, { label: valueOf(e) })}
                />
                <RowActions
                  index={i}
                  count={items.length}
                  onMove={(to) => set(move(items, i, to))}
                  onRemove={() => set(items.filter((it) => it.id !== item.id))}
                />
              </div>
              <textarea
                className="textarea"
                value={item.text}
                maxLength={LIMITS.shortText}
                placeholder={placeholders.text}
                aria-label={`Beschreibung ${i + 1}`}
                onChange={(e) => patch(item.id, { text: valueOf(e) })}
              />
            </div>
          ))}
        </div>
      )}
      <AddButton
        label={addLabel}
        disabled={items.length >= LIMITS.items}
        onClick={() => {
          const id = crypto.randomUUID();
          setFocusId(id);
          set([...items, { id, label: "", text: "" }]);
        }}
      />
    </div>
  );
}

interface TagsProps {
  tags: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
}

/** Shared by the "tags" section type and the idea's own tags. */
export function TagInput({ tags, onChange, placeholder = "+ Tag" }: TagsProps) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");

  const add = () => {
    const tag = value.trim();
    if (!tag) return setValue("");
    if (tags.length >= LIMITS.tags) return setError(`Höchstens ${LIMITS.tags} Einträge.`);
    if (tags.some((t) => t.toLocaleLowerCase("de") === tag.toLocaleLowerCase("de"))) {
      return setError("Gibt es schon.");
    }
    onChange([...tags, tag]);
    setValue("");
    setError("");
  };

  return (
    <div>
      <div className="tags">
        {tags.map((tag) => (
          <span key={tag} className="tag">
            {tag}
            <button
              type="button"
              className="icon-btn"
              aria-label={`${tag} entfernen`}
              onClick={() => onChange(tags.filter((t) => t !== tag))}
            >
              <CloseIcon width={14} height={14} />
            </button>
          </span>
        ))}
        <input
          className="tag-input"
          value={value}
          maxLength={LIMITS.name}
          placeholder={placeholder}
          aria-label="Neuer Eintrag"
          onChange={(e) => {
            setValue(valueOf(e));
            setError("");
          }}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === ",") && !e.isComposing) {
              e.preventDefault();
              add();
            }
          }}
          onBlur={add}
        />
      </div>
      {error && <p className="error small">{error}</p>}
    </div>
  );
}

export function TagsEditor({ content, onChange }: EditorProps<"tags">) {
  return (
    <TagInput
      tags={content.tags}
      placeholder="+ Segment"
      onChange={(tags) => onChange({ ...content, tags })}
    />
  );
}

export function TableEditor({
  content,
  onChange,
  addLabel = "Zeile hinzufügen",
}: EditorProps<"table">) {
  const [focusId, setFocusId] = useState<string | null>(null);
  const { columns, rows } = content;
  const set = (next: typeof rows) => onChange({ ...content, rows: next });

  return (
    <div>
      {rows.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.id} scope="col">
                    {c.label}
                  </th>
                ))}
                <th>
                  <span className="sr-only">Aktionen</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                <tr
                  key={row.id}
                  onFocusOut={removeIfEmptyOnLeave(
                    () => Object.values(row.cells).every(blank),
                    () => set(rows.filter((x) => x.id !== row.id)),
                  )}
                >
                  {columns.map((c, ci) => (
                    <td key={c.id}>
                      <textarea
                        className="input-plain"
                        rows={1}
                        value={row.cells[c.id] ?? ""}
                        maxLength={LIMITS.shortText}
                        ref={ci === 0 && row.id === focusId ? focusOnMount : undefined}
                        placeholder={c.label}
                        aria-label={`${c.label}, Zeile ${r + 1}`}
                        onChange={(e) =>
                          set(
                            rows.map((x) =>
                              x.id === row.id
                                ? { ...x, cells: { ...x.cells, [c.id]: valueOf(e) } }
                                : x,
                            ),
                          )
                        }
                      />
                    </td>
                  ))}
                  <td className="actions-cell">
                    <RowActions
                      index={r}
                      count={rows.length}
                      onMove={(to) => set(move(rows, r, to))}
                      onRemove={() => set(rows.filter((x) => x.id !== row.id))}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AddButton
        label={addLabel}
        disabled={rows.length >= LIMITS.rows}
        onClick={() => {
          const id = crypto.randomUUID();
          setFocusId(id);
          set([...rows, { id, cells: {} }]);
        }}
      />
    </div>
  );
}
