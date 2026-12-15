import type { Child } from "hono/jsx";
import { ErrorBoundary } from "hono/jsx/dom";

function Crashed() {
  return (
    <main className="overview" role="alert">
      <h1>Da ist etwas schiefgelaufen</h1>
      <p className="muted">Deine gespeicherten Ideen sind noch da. Bitte lade die Seite neu.</p>
      <button className="btn" onClick={() => window.location.reload()}>
        Neu laden
      </button>
    </main>
  );
}

/**
 * Logs render errors and shows a message. Without it hono/jsx/dom drops them
 * silently. A boundary is only known to components drawn together with it, so
 * one at the top is not enough: every large component that updates itself
 * wraps its own output.
 */
export function Guard({ children }: { children: Child }) {
  return (
    <ErrorBoundary fallback={<Crashed />} onError={(error) => console.error(error)}>
      {children}
    </ErrorBoundary>
  );
}
