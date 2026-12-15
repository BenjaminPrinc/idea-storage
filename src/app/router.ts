import { useSyncExternalStore } from "hono/jsx/dom";
import { Id } from "../model/schema";

/** Hash routes, because static hosting has no SPA fallback. */
export type Route = { name: "overview" } | { name: "detail"; id: string };

function parse(hash: string): Route {
  const match = /^#\/idea\/([^/]+)$/.exec(hash);
  if (match) {
    const id = Id.safeParse(decodeURIComponent(match[1]));
    if (id.success) return { name: "detail", id: id.data };
  }
  return { name: "overview" };
}

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parse(hash);
}

export function navigate(route: Route) {
  window.location.hash = route.name === "detail" ? `#/idea/${route.id}` : "#/";
}
