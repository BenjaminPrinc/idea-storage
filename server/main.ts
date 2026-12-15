import { app } from "./app.ts";

// Only reachable from this machine unless HOST says otherwise (the Docker image does).
const hostname = Deno.env.get("HOST") ?? "127.0.0.1";
const port = Number(Deno.env.get("PORT") ?? 8000);

Deno.serve({ hostname, port }, app.fetch);
