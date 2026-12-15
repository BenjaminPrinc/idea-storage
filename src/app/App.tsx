import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import type { Author, Idea } from "../model/schema";
import { useAuthor } from "./author";
import { AuthorDialog } from "./components/AuthorDialog";
import { BulbIcon, ExportIcon, ImportIcon } from "./components/Icons";
import { NewIdeaDialog } from "./components/NewIdeaDialog";
import { db } from "./db";
import { navigate, useRoute } from "./router";
import { Overview } from "./views/Overview";

const byUpdatedDesc = (a: Idea, b: Idea) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt);

export function App() {
  const author = useAuthor();
  if (author === undefined) return null;
  if (author === null) return <AuthorDialog author={null} />;
  return <Main author={author} />;
}

function Main({ author }: { author: Author }) {
  const route = useRoute();
  const ideas = useLiveQuery(async () => (await db.ideas.toArray()).sort(byUpdatedDesc), []);
  const [dialog, setDialog] = useState<"new" | "author" | null>(null);

  if (!ideas) return null;

  return (
    <>
      <div className="shell">
        <Sidebar
          author={author}
          count={ideas.length}
          onImport={() => {}}
          onExportAll={() => {}}
          onRename={() => setDialog("author")}
        />
        {route.name === "overview" ? (
          <Overview ideas={ideas} onNewIdea={() => setDialog("new")} onImport={() => {}} />
        ) : (
          <main>Detail {route.id}</main>
        )}
      </div>
      {dialog === "new" && <NewIdeaDialog author={author} onClose={() => setDialog(null)} />}
      {dialog === "author" && <AuthorDialog author={author} onClose={() => setDialog(null)} />}
    </>
  );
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
        Ideenbank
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
