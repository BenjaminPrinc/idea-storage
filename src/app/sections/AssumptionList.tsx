import { LIMITS, type Assumption } from "../../model/schema";
import { CloseIcon, PlusIcon } from "../components/Icons";
import { focusOnMount, valueOf } from "../dom";
import { ASSUMPTION_LABELS } from "../format";
import { removeIfEmptyOnLeave } from "./editors";

const STATUSES = Object.keys(ASSUMPTION_LABELS) as Assumption["status"][];

interface Props {
  items: Assumption[];
  /** Example that fits the section, shown in empty assumptions. */
  placeholder: string;
  /** Newly added assumption that should get the focus. */
  focusId: string | null;
  canAdd: boolean;
  onAdd: () => void;
  onText: (id: string, text: string) => void;
  onStatus: (id: string, status: Assumption["status"]) => void;
  onRemove: (id: string) => void;
}

/**
 * Editable assumptions of one section (or the ones without a section).
 * Blank assumptions are removed when focus leaves them; they are never saved
 * because the schema requires a text.
 */
export function AssumptionList({
  items,
  placeholder,
  focusId,
  canAdd,
  onAdd,
  onText,
  onStatus,
  onRemove,
}: Props) {
  return (
    <div className="assumptions">
      {items.map((a) => (
        <div
          key={a.id}
          className={`assumption assumption-edit ${a.status}`}
          onFocusOut={removeIfEmptyOnLeave(
            () => !a.text.trim(),
            () => onRemove(a.id),
          )}
        >
          <strong className="assumption-label">Annahme:</strong>
          <textarea
            className="input-plain grow assumption-text"
            rows={1}
            value={a.text}
            maxLength={LIMITS.shortText}
            placeholder={placeholder}
            aria-label="Annahme"
            ref={a.id === focusId ? focusOnMount : undefined}
            onChange={(e) => onText(a.id, valueOf(e))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
                e.preventDefault();
                (e.currentTarget as HTMLElement).blur();
              }
            }}
          />
          <select
            className="assumption-status"
            aria-label="Status der Annahme"
            value={a.status}
            onChange={(e) => onStatus(a.id, valueOf(e) as Assumption["status"])}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {ASSUMPTION_LABELS[s]}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="icon-btn"
            aria-label="Annahme entfernen"
            onClick={() => onRemove(a.id)}
          >
            <CloseIcon width={16} height={16} />
          </button>
        </div>
      ))}
      <button type="button" className="add-assumption" onClick={onAdd} disabled={!canAdd}>
        <PlusIcon width={14} height={14} /> Annahme hinzufügen
      </button>
    </div>
  );
}
