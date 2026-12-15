import { useState } from "hono/jsx/dom";
import type { Author } from "../../model/schema";
import { focusOnMount } from "../dom";
import {
  DECISION_LABELS,
  applyImport,
  type DivergedChoice,
  type ImportItem,
  type ImportOutcome,
} from "../importExport";
import { Dialog } from "./Dialog";

export interface ImportPlan {
  items: ImportItem[];
  /** Files that could not be read, with a German message. */
  errors: { fileName: string; message: string }[];
}

interface Props {
  plan: ImportPlan;
  author: Author;
  onClose: () => void;
}

const CHOICES: { value: DivergedChoice; label: string }[] = [
  { value: "keep-both", label: "Beide behalten (importierte als Kopie)" },
  { value: "keep-local", label: "Meine Version behalten" },
  { value: "take-incoming", label: "Importierte Version übernehmen" },
];

const ACTIONABLE = new Set<ImportItem["decision"]>(["new", "incoming-newer", "diverged"]);

function tone(decision: ImportItem["decision"]): string {
  if (decision === "new" || decision === "incoming-newer") return "tone-ok";
  if (decision === "diverged") return "tone-warn";
  return "tone-skip";
}

export function ImportDialog({ plan, author, onClose }: Props) {
  const [choices, setChoices] = useState(() => new Map<string, DivergedChoice>());
  const [outcomes, setOutcomes] = useState<ImportOutcome[] | null>(null);
  const [busy, setBusy] = useState(false);

  const actionable = plan.items.some((i) => ACTIONABLE.has(i.decision));

  return (
    <Dialog title="Import" onClose={onClose} wide>
      {plan.errors.map((e) => (
        <p key={e.fileName} className="error">
          <strong>{e.fileName}:</strong> {e.message}
        </p>
      ))}

      {outcomes ? (
        <ul className="import-list">
          {outcomes.map((o, i) => (
            <li key={i} className="import-item">
              <strong>{o.title}</strong>
              <div className={o.ok ? "small tone-ok" : "small tone-error"}>{o.message}</div>
            </li>
          ))}
        </ul>
      ) : (
        plan.items.length > 0 && (
          <ul className="import-list">
            {plan.items.map((item, i) => (
              <li key={i} className="import-item">
                <strong>{item.incoming.title}</strong>
                <div className={`small ${tone(item.decision)}`}>
                  {DECISION_LABELS[item.decision]}
                </div>
                {item.decision === "diverged" && (
                  <fieldset
                    className="choice"
                    style={{ border: "none", padding: 0, margin: "8px 0 0" }}
                  >
                    <legend className="sr-only">Was soll passieren?</legend>
                    {CHOICES.map((c) => (
                      <label key={c.value}>
                        <input
                          type="radio"
                          name={`choice-${i}`}
                          checked={(choices.get(item.incoming.id) ?? "keep-both") === c.value}
                          onChange={() =>
                            setChoices(new Map(choices).set(item.incoming.id, c.value))
                          }
                        />
                        {c.label}
                      </label>
                    ))}
                  </fieldset>
                )}
              </li>
            ))}
          </ul>
        )
      )}

      <div className="dialog-actions">
        {outcomes || !actionable ? (
          <button className="btn btn-primary" onClick={onClose} autofocus ref={focusOnMount}>
            Schließen
          </button>
        ) : (
          <>
            <button className="btn" onClick={onClose}>
              Abbrechen
            </button>
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setOutcomes(await applyImport(plan.items, choices, author));
                setBusy(false);
              }}
            >
              Importieren
            </button>
          </>
        )}
      </div>
    </Dialog>
  );
}
