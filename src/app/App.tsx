import { useLiveQuery } from "./useLiveQuery";
import { useCallback, useEffect, useRef, useState } from "hono/jsx/dom";
import type { Author, Idea } from "../model/schema";
import { useAuthor } from "./author";
import { AuthorDialog } from "./components/AuthorDialog";
import { Guard } from "./components/Guard";
import { BulbIcon, ExportIcon, ImportIcon } from "./components/Icons";
import { ImportDialog, type ImportPlan } from "./components/ImportDialog";
import { NewIdeaDialog } from "./components/NewIdeaDialog";
import { db } from "./db";
import { downloadCollection, planImport, readErrorMessage, readIdeaFile } from "./importExport";
import { takenTitles } from "./format";
import { navigate, useRoute } from "./router";
import { Detail } from "./views/Detail";
import { Overview } from "./views/Overview";

const byUpdatedDesc = (a: Idea, b: Idea) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt);

export function App() {
  const author = useAuthor();
  if (author === undefined) return null;
  return <Guard>{author ? <Main author={author} /> : <AuthorDialog author={null} />}</Guard>;
}

type DialogState =
  { kind: "new" } | { kind: "author" } | { kind: "import"; plan: ImportPlan } | null;

function Main({ author }: { author: Author }) {
  const route = useRoute();
  const ideas = useLiveQuery(async () => (await db.ideas.toArray()).sort(byUpdatedDesc), []);
  const [dialog, setDialog] = useState<DialogState>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const importFiles = useCallback(async (files: File[]) => {
    const plan: ImportPlan = { items: [], errors: [] };
    for (const file of files) {
      const result = await readIdeaFile(file);
      if (result.ok) plan.items.push(...(await planImport(result.file)));
      else plan.errors.push({ fileName: file.name, message: readErrorMessage(result) });
    }
    setDialog({ kind: "import", plan });
  }, []);

  const dragging = useFileDrop(importFiles);
  const openPicker = () => fileInput.current?.click();

  if (!ideas) return null;

  return (
    <Guard>
      {route.name === "overview" ? (
        <div className="shell">
          <Sidebar
            author={author}
            count={ideas.length}
            onImport={openPicker}
            onExportAll={() => downloadCollection(ideas, author)}
            onRename={() => setDialog({ kind: "author" })}
          />
          <Overview
            ideas={ideas}
            onNewIdea={() => setDialog({ kind: "new" })}
            onImport={openPicker}
          />
        </div>
      ) : (
        <Detail key={route.id} id={route.id} author={author} taken={takenTitles(ideas, route.id)} />
      )}

      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        multiple
        hidden
        onChange={(e) => {
          const input = e.target as HTMLInputElement;
          const files = [...(input.files ?? [])];
          input.value = "";
          if (files.length) void importFiles(files);
        }}
      />
      {dragging && <div className="drop-overlay">Datei loslassen zum Importieren</div>}

      {dialog?.kind === "new" && (
        <NewIdeaDialog author={author} taken={takenTitles(ideas)} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === "author" && (
        <AuthorDialog author={author} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === "import" && (
        <ImportDialog plan={dialog.plan} author={author} onClose={() => setDialog(null)} />
      )}
    </Guard>
  );
}

/** Window-wide drag & drop of files. Returns whether files are dragged over the page. */
function useFileDrop(onFiles: (files: File[]) => void): boolean {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes("Files") ?? false;
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onOver = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const files = [...(e.dataTransfer?.files ?? [])];
      if (files.length) onFiles(files);
    };
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("dragover", onOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [onFiles]);

  return dragging;
}

interface SidebarProps {
  author: Author;
  count: number;
  onImport: () => void;
  onExportAll: () => void;
  onRename: () => void;
}

function Sidebar({ author, count, onImport, onExportAll, onRename }: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-logo">
          <BulbIcon />
        </span>
        IdeaStorage
      </div>
      <nav aria-label="Hauptnavigation">
        <button
          className="nav-item nav-item-active"
          aria-current="page"
          onClick={() => navigate({ name: "overview" })}
        >
          Alle Ideen <span className="nav-count">{count}</span>
        </button>
        <div className="nav-heading">Dateien</div>
        <button className="nav-item" onClick={onImport}>
          <ImportIcon /> Idee importieren
        </button>
        <button className="nav-item" onClick={onExportAll} disabled={count === 0}>
          <ExportIcon /> Alle exportieren
        </button>
      </nav>
      <div className="sidebar-footer">
        <div className="offline-note">
          <span className="offline-dot" />
          Lokal auf diesem Gerät gespeichert. Funktioniert auch offline.
        </div>
        <div className="me small muted">
          Du bist <strong>{author.name}</strong> · <button onClick={onRename}>ändern</button>
        </div>
      </div>
    </aside>
  );
}
