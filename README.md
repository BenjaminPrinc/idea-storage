# IdeaStorage

Open-Source-PWA, um Business-Ideen strukturiert zu erfassen, zu bewerten und als Datei
weiterzugeben.

- **Local-first:** Alle Daten liegen im Browser (IndexedDB). Kein Backend, kein Login.
- **Offline-fähig und installierbar** als Progressive Web App.
- **Dateien statt Cloud:** Ideen werden als `.idea.json` exportiert und importiert.
  Beim Import erkennt die App, ob eine Datei neuer, älter oder parallel geändert ist.

## Loslegen

Voraussetzung: Node.js 22 oder neuer.

```sh
npm install
npm run dev       # Entwicklungsserver
npm run build     # Typecheck + Produktions-Build nach dist/
npm run preview   # Build lokal ausliefern (inkl. Service Worker)
```

Weitere Skripte:

| Skript                 | Zweck                                                    |
| ---------------------- | -------------------------------------------------------- |
| `npm run check`        | Prüft Datenmodell und Beispieldatei, erzeugt JSON Schema |
| `npm run typecheck`    | TypeScript für App, Skripte und Konfiguration            |
| `npm run format`       | Code mit Prettier formatieren                            |
| `npm run format:check` | Formatierung prüfen (läuft in der CI)                    |

## Dateiformat

Das Format ist in [docs/FORMAT.md](docs/FORMAT.md) beschrieben. Die verbindliche
Definition steht in [src/model/schema.ts](src/model/schema.ts), daraus wird
[schema/idea-file.schema.json](schema/idea-file.schema.json) erzeugt. Ein Beispiel liegt
in [examples/](examples/).

## Mitmachen

Siehe [CONTRIBUTING.md](CONTRIBUTING.md).

## Lizenz

[MIT](LICENSE)
