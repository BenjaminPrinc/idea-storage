import { useMemo, useState } from "hono/jsx/dom";
import { iceScore, progress } from "../../model/logic";
import type { Idea, IdeaStatus } from "../../model/schema";
import { FileIcon, ImportIcon, PlusIcon, SearchIcon } from "../components/Icons";
import { StatusBadge } from "../components/StatusBadge";
import { valueOf } from "../dom";
import { STATUS_LABELS, STATUS_ORDER, formatIce, lastEntry, relativeDay } from "../format";
import { navigate } from "../router";

interface Props {
  ideas: Idea[];
  onNewIdea: () => void;
  onImport: () => void;
}

type Filter = IdeaStatus | "all";

function matches(idea: Idea, query: string): boolean {
  if (!query) return true;
  const q = query.toLocaleLowerCase("de");
  return [idea.title, idea.pitch, ...idea.tags].some((t) => t.toLocaleLowerCase("de").includes(q));
}

export function Overview({ ideas, onNewIdea, onImport }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const searched = useMemo(() => ideas.filter((i) => matches(i, query.trim())), [ideas, query]);
  const visible = filter === "all" ? searched : searched.filter((i) => i.status === filter);
  const count = (s: IdeaStatus) => searched.filter((i) => i.status === s).length;

  const subtitle =
    ideas.length === 0
      ? "Noch keine Ideen"
      : `${ideas.length} ${ideas.length === 1 ? "Idee" : "Ideen"}, zuletzt bearbeitet ${relativeDay(ideas[0].updatedAt)}`;

  return (
    <main className="overview">
      <header className="overview-header">
        <div className="overview-heading">
          <h1>Alle Ideen</h1>
          <p className="muted">{subtitle}</p>
        </div>
        <button
          className="icon-btn mobile-only"
          onClick={onImport}
          aria-label="Idee importieren"
          title="Idee importieren"
        >
          <ImportIcon />
        </button>
        <div className="overview-actions">
          <label className="search">
            <SearchIcon />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(valueOf(e))}
              placeholder="Ideen durchsuchen"
              aria-label="Ideen durchsuchen"
            />
          </label>
          <button className="btn btn-primary desktop-only" onClick={onNewIdea}>
            <PlusIcon /> Neue Idee
          </button>
        </div>
      </header>

      <div className="chips" role="group" aria-label="Nach Status filtern">
        <button
          className={filter === "all" ? "chip chip-active" : "chip"}
          aria-pressed={String(filter === "all")}
          onClick={() => setFilter("all")}
        >
          Alle ({searched.length})
        </button>
        {STATUS_ORDER.map((s) => (
          <button
            key={s}
            className={filter === s ? "chip chip-active" : "chip"}
            aria-pressed={String(filter === s)}
            onClick={() => setFilter(s)}
          >
            {STATUS_LABELS[s]} ({count(s)})
          </button>
        ))}
      </div>

      <div className="card-grid">
        {visible.map((idea) => (
          <IdeaCard key={idea.id} idea={idea} />
        ))}
        <button className="card drop-card" onClick={onImport}>
          <FileIcon width={22} height={22} />
          <strong>Datei hier ablegen</strong>
          <span className="muted small">.idea.json importieren</span>
        </button>
      </div>
      {visible.length === 0 && ideas.length > 0 && (
        <p className="muted empty-hint">Keine Idee passt zu Suche und Filter.</p>
      )}

      <button className="fab mobile-only" onClick={onNewIdea} aria-label="Neue Idee">
        <PlusIcon width={24} height={24} />
      </button>
    </main>
  );
}

function IdeaCard({ idea }: { idea: Idea }) {
  const { filled, total } = progress(idea);
  const last = lastEntry(idea);
  const open = () => navigate({ name: "detail", id: idea.id });

  return (
    <article
      className={`card idea-card status-${idea.status} accent-${idea.color ?? "blue"}${idea.color ? " has-accent" : ""}`}
    >
      <div className="idea-card-top">
        <StatusBadge status={idea.status} />
        <span className="muted small mobile-only">{formatIce(iceScore(idea.rating))}</span>
      </div>
      <h2 className="idea-card-title">
        <a
          href={`#/idea/${idea.id}`}
          onClick={(e) => {
            e.preventDefault();
            open();
          }}
        >
          {idea.title}
        </a>
      </h2>
      {idea.pitch && <p className="idea-card-pitch">{idea.pitch}</p>}
      <div className="idea-card-progress desktop-only">
        <div className="progress-labels small muted">
          <span>
            {filled} von {total} Abschnitten
          </span>
          <span>{formatIce(iceScore(idea.rating))}</span>
        </div>
        <div
          className="progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={filled}
          aria-label="Fortschritt"
        >
          <div className="progress-bar" style={{ width: `${(filled / total) * 100}%` }} />
        </div>
      </div>
      <footer className="idea-card-footer small muted">
        <span className="mobile-only">
          {filled} von {total} Abschnitten,{" "}
        </span>
        {last.author.name}
        <span className="desktop-only">,</span> {relativeDay(idea.updatedAt)}
      </footer>
    </article>
  );
}
