import { useState } from "react";
import { createIdea } from "../../model/logic";
import { LIMITS, type Author } from "../../model/schema";
import { STANDARD_TEMPLATE } from "../../model/templates";
import { saveIdea } from "../db";
import { navigate } from "../router";
import { Dialog } from "./Dialog";

interface Props {
  author: Author;
  onClose: () => void;
}

export function NewIdeaDialog({ author, onClose }: Props) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");

  return (
    <Dialog title="Neue Idee" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const result = await saveIdea(createIdea(STANDARD_TEMPLATE, author, title.trim()));
          if (!result.ok) return setError(result.message);
          onClose();
          navigate({ name: "detail", id: result.idea.id });
        }}
      >
        <label className="field">
          <span>Titel</span>
          <input
            autoFocus
            value={title}
            maxLength={LIMITS.title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="z. B. Werkzeugverleih im Wohnhaus"
          />
        </label>
        <p className="muted small">Vorlage: {STANDARD_TEMPLATE.name}</p>
        {error && <p className="error">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className="btn btn-primary" disabled={!title.trim()}>
            Anlegen
          </button>
        </div>
      </form>
    </Dialog>
  );
}
