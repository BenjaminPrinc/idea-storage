import { useState } from "hono/jsx/dom";
import { LIMITS, type Author } from "../../model/schema";
import { saveAuthorName } from "../author";
import { valueOf } from "../dom";
import { Dialog } from "./Dialog";

interface Props {
  author: Author | null;
  onClose?: () => void;
}

/** First-start onboarding and later renaming. */
export function AuthorDialog({ author, onClose }: Props) {
  const [name, setName] = useState(author?.name ?? "");
  const [error, setError] = useState("");

  return (
    <Dialog title={author ? "Namen ändern" : "Willkommen bei IdeaStorage"} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await saveAuthorName(name.trim(), author)) onClose?.();
          else setError("Bitte gib einen Namen mit höchstens 60 Zeichen ein.");
        }}
      >
        {!author && (
          <p className="muted">
            Deine Ideen bleiben auf diesem Gerät. Der Name steht im Verlauf und in exportierten
            Dateien, damit andere sehen, wer was geändert hat.
          </p>
        )}
        <label className="field">
          <span>Wie heißt du?</span>
          <input
            autofocus
            value={name}
            maxLength={LIMITS.name}
            onChange={(e) => setName(valueOf(e))}
            placeholder="z. B. Sarah"
          />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="dialog-actions">
          {onClose && author && (
            <button type="button" className="btn" onClick={onClose}>
              Abbrechen
            </button>
          )}
          <button type="submit" className="btn btn-primary" disabled={!name.trim()}>
            {author ? "Speichern" : "Los geht's"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
