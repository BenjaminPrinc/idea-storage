import { serveStatic } from "@hono/deno";
import { Hono } from "hono";
import { compress } from "hono/compress";
import { etag } from "hono/etag";
import { secureHeaders } from "hono/secure-headers";

/** Serves the built app. It has no API: all ideas stay in the browser. */
export const app = new Hono();

// HTTPS is the job of the reverse proxy, and so is the decision on HSTS: it
// would also apply to every other subdomain.
app.use(secureHeaders({ strictTransportSecurity: false }));
app.use(compress());
app.use(etag());

// No fallback to index.html for unknown paths: the app uses hash routes.
app.use(
  serveStatic({
    root: "./dist",
    onFound: (_path, c) => {
      // Only files in assets/ have a hash in their name. The rest, above all the
      // page and the service worker, must be checked so that updates arrive.
      const hashed = c.req.path.startsWith("/assets/");
      c.header("Cache-Control", hashed ? "public, max-age=31536000, immutable" : "no-cache");
    },
  }),
);
