import { useState } from "hono/jsx/dom";
import { createIdea } from "../../model/logic";
import { LIMITS, type Author } from "../../model/schema";
import { STANDARD_TEMPLATE } from "../../model/templates";
import { saveIdea } from "../db";
import { valueOf } from "../dom";
import { navigate } from "../router";
import { TITLE_TAKEN, titleKey } from "../format";
import { Dialog } from "./Dialog";

interface Props {
  author: Author;
  /** Titles of existing ideas (see titleKey). */
  taken: Set<string>;
  onClose: () => void;
}

export function NewIdeaDialog({ author, taken, onClose }: Props) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const duplicate = taken.has(titleKey(title));

  return (
    <Dialog title="Neue Idee" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (duplicate) return setError(TITLE_TAKEN);
          const result = await saveIdea(createIdea(STANDARD_TEMPLATE, author, title.trim()));
          if (!result.ok) return setError(result.message);
          onClose();
          navigate({ name: "detail", id: result.idea.id });
        }}
      >
        <label className="field">
          <span>Titel</span>
          <input
            autofocus
            value={title}
            maxLength={LIMITS.title}
            aria-invalid={String(duplicate)}
            onChange={(e) => {
              setTitle(valueOf(e));
              setError("");
            }}
            placeholder="z. B. Werkzeugverleih im Wohnhaus"
          />
        </label>
        <p className="muted small">Vorlage: {STANDARD_TEMPLATE.name}</p>
        {(error || duplicate) && (
          <p className="error" role="alert">
            {duplicate ? TITLE_TAKEN : error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className="btn btn-primary" disabled={!title.trim() || duplicate}>
            Anlegen
          </button>
        </div>
      </form>
    </Dialog>
  );
}
