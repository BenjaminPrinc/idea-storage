import type { SectionDefinition } from "../../model/schema";
import { SECTION_CATALOG } from "../../model/templates";
import { Dialog } from "./Dialog";

interface Props {
  existingKeys: Set<string>;
  onAdd: (def: SectionDefinition) => void;
  onClose: () => void;
}

const TYPE_LABELS: Record<SectionDefinition["type"], string> = {
  text: "Text",
  list: "Liste",
  cards: "Karten",
  tags: "Schlagwörter",
  table: "Tabelle",
};

/** Catalog of sections, grouped. Keys must be unique, so existing ones are disabled. */
export function AddSectionDialog({ existingKeys, onAdd, onClose }: Props) {
  return (
    <Dialog title="Abschnitt hinzufügen" onClose={onClose} wide>
      <div className="catalog">
        {SECTION_CATALOG.map((group) => (
          <section key={group.id} className="catalog-group">
            <h3>{group.title}</h3>
            <ul>
              {group.sections.map((def) => {
                const exists = existingKeys.has(def.key);
                return (
                  <li key={def.key}>
                    <button
                      type="button"
                      className="catalog-item"
                      disabled={exists}
                      onClick={() => onAdd(def)}
                    >
                      <span className="catalog-item-head">
                        <strong>{def.title}</strong>
                        <span className="muted small">
                          {exists ? "vorhanden" : TYPE_LABELS[def.type]}
                        </span>
                      </span>
                      {def.hint && <span className="muted small">{def.hint}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <div className="dialog-actions">
        <button type="button" className="btn" onClick={onClose}>
          Schließen
        </button>
      </div>
    </Dialog>
  );
}
