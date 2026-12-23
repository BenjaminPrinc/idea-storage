# IdeaStorage

Open-Source-PWA, um Business-Ideen strukturiert zu erfassen, zu bewerten und als Datei
weiterzugeben.

- **Local-first:** Alle Daten liegen im Browser (IndexedDB). Kein Login, der Server liefert nur die App aus.
- **Offline-fähig und installierbar** als Progressive Web App.
- **Dateien statt Cloud:** Ideen werden als `.idea.json` exportiert und importiert.
  Beim Import erkennt die App, ob eine Datei neuer, älter oder parallel geändert ist.
- **Strukturiert bewerten:** Pitch, Hauptfunktionen, Use-Cases, Zielgruppe, Wettbewerb und
  offene Fragen, ergänzbar um Abschnitte wie Problem, Geschäftsmodell, Risiken oder nächste
  Schritte. Dazu eine ICE-Bewertung und ein Verlauf aller Änderungen.

![Übersicht aller Ideen mit Statusfilter, Fortschritt und ICE-Score](docs/screenshots/overview.png)

![Detailansicht einer Idee mit Abschnitten, Bewertung, Export und Verlauf](docs/screenshots/detail.png)

## Loslegen

Voraussetzung: [Deno](https://deno.com) 2.9 oder neuer.

```sh
deno install
deno task dev       # Entwicklungsserver
deno task build     # Typecheck + Produktions-Build nach dist/
deno task start     # Build mit dem Hono-Server ausliefern (http://localhost:8000)
```

Weitere Tasks:

| Task                     | Zweck                                                    |
| ------------------------ | -------------------------------------------------------- |
| `deno task check`        | Prüft Datenmodell und Beispieldatei, erzeugt JSON Schema |
| `deno task typecheck`    | TypeScript für App, Server, Skripte und Konfiguration    |
| `deno task format`       | Code mit Prettier formatieren                            |
| `deno task format:check` | Formatierung prüfen (läuft in der CI)                    |
| `deno task test:e2e`     | Browser-Tests mit Playwright gegen den Produktions-Build |

Die Browser-Tests nutzen lokal das installierte Chrome. Ohne Chrome einmalig
`deno run -A npm:@playwright/test/cli install chromium` ausführen und die Tests mit `CI=1`
starten.

## Selbst hosten

Mit dem fertigen Image (wird bei jedem Release gebaut, `linux/amd64`):

```sh
docker run -d --restart unless-stopped -p 127.0.0.1:8000:8000 ghcr.io/benjaminprinc/idea-storage:latest
```

Das Image gibt es erst ab dem nächsten Release nach v0.2.0. Mit `:0.3` oder `:0.3.0`
bleibst du auf einer Version, `:latest` folgt dem neuesten Release.

Oder selbst bauen:

```sh
docker build -t ideastorage .
docker run -d --restart unless-stopped -p 127.0.0.1:8000:8000 ideastorage
```

Der Server liefert nur die App aus. Er speichert nichts, der Container braucht also kein
Volume und kein Backup.

- **HTTPS ist Pflicht**, außer unter `localhost`. Über reines HTTP sperrt der Browser
  Funktionen, ohne die sich keine Idee anlegen lässt. Der Container spricht HTTP, davor
  gehört ein Reverse Proxy mit Zertifikat (z. B. Caddy, Traefik oder nginx).
- **Ideen hängen an der Adresse.** Unter einer neuen Domain startet die App leer. Zum
  Umziehen auf der alten Adresse „Alle exportieren“ wählen und die Datei auf der neuen
  importieren.
- Port und Adresse lassen sich über `PORT` und `HOST` ändern. Ohne Docker ist der Server
  standardmäßig nur vom eigenen Rechner aus erreichbar.

## Dateiformat

Das Format ist in [docs/FORMAT.md](docs/FORMAT.md) beschrieben. Die verbindliche
Definition steht in [src/model/schema.ts](src/model/schema.ts), daraus wird
[schema/idea-file.schema.json](schema/idea-file.schema.json) erzeugt. Ein Beispiel liegt
in [examples/](examples/).

## Mitmachen

Siehe [CONTRIBUTING.md](CONTRIBUTING.md).

## Lizenz

[MIT](LICENSE)
