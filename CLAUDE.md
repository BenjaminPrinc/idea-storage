# IdeaStorage – notes for Claude

Local-first PWA for business ideas. No backend, no login, data in IndexedDB (Dexie).
Stack: Vite, TypeScript 7, React 19, vite-plugin-pwa, Dexie, Zod 4.

## Commands

- `npm run dev` / `npm run build` / `npm run preview`
- `npm run check`: validates the model and example, regenerates `schema/idea-file.schema.json`
- `npm run typecheck`: `tsc -b` over `tsconfig.app.json` (src) and `tsconfig.node.json`
  (scripts, model, configs)
- `npm run test:e2e`: Playwright tests in `tests/e2e/` against the production build on port
  4174 (local Chrome; `CI=1` uses Playwright's Chromium). Add a test for every new feature.
- `npm run format` / `npm run format:check` (Prettier; `src/model/`, `scripts/check.ts`,
  `schema/`, `examples/`, `docs/FORMAT.md` are excluded so they stay byte-identical)

## Rules

- **The data model is binding.** `src/model/*` and `docs/FORMAT.md` are only extended,
  never restructured. App code lives in `src/app/`.
- **Every change goes through `commit()`** and then `saveIdea()` in `src/app/db.ts`, which
  validates with `Idea.safeParse` before writing. Never `db.ideas.put` directly.
- **Edits are batched** in `src/app/useIdeaDraft.ts`: leaving an area (title, pitch card, a
  section, the rating card) commits only that area's targets; everything else is saved
  after idle time, on unmount, page hide and export. Do not commit per keystroke
  (`LIMITS.history` is 2 000).
- **Never rewrite or merge stored history entries.** Their ids are how import detects
  diverged copies. Similar consecutive entries are only grouped in the display
  (`groupHistory` in `src/app/format.ts`).
- **Import:** `new` and `incoming-newer` ideas are stored exactly as received. Adding a
  local history entry there would make the sender's next version look `diverged`. Only a
  "keep both" copy gets a new id and an `imported` entry.
- **Untrusted input:** no `dangerouslySetInnerHTML`, no `innerHTML`, no URLs built from file
  data. Text is rendered as JSX text only. Check `file.size` before reading files.
- **Titles are unique per device** (case and spaces ignored, `titleKey` in `src/app/format.ts`).
  This is an app rule, not part of the file format: an imported idea with a new id may
  still share a title. "Keep both" copies get a free `(Kopie n)` title.
- **Assumptions** are one commit target (`"assumptions"`). Blank ones stay in the draft only
  (the schema requires a text). Committing them also commits pending sections they link to.
- **Deleting** an idea must call `discard()` of the draft hook first, otherwise the unmount
  flush writes it again.
- **Accent colors** come only from the `AccentColor` enum and are applied as `.accent-<key>`
  classes. Never put values from a file into `style`.
- **Sections:** optional sections come from `SECTION_CATALOG` (`src/model/templates.ts`) and are
  inserted in catalog order (`src/app/catalog.ts`). Removing a section must also drop
  `assumption.sectionId` links to it (`removeSection`, `pruneAssumptionLinks`).
- UI texts in German, code and comments in English.
- Hash routing and `base: "./"` so the build works under any path.

## Git

- Conventional Commits in English, e.g. `feat(import): …`, `fix(detail): …`, `docs: …`
  (details in CONTRIBUTING.md). Small, logical commits; checks green before committing.

## Backlog (shown in the mockups, not part of milestone 1)

- Link teilen (share an idea via URL fragment; `parseIdeaFile` already accepts that text)
- Markdown export (`.md`, read-only, see FORMAT.md; no Markdown import in format v1)
- Vorlagen (template management beyond `STANDARD_TEMPLATE`)
- Archiv view (e.g. discarded ideas hidden from the main list)
- Jump bar for sections on mobile
- ESLint: `typescript-eslint` does not support TypeScript 7 yet (peer `<6.1`), add when it does
- `npm audit`: moderate findings in `workbox-build` → `glob`/`minimatch`, build-time only;
  revisit when vite-plugin-pwa updates
- GitHub Pages deployment (workflow + final base path; the app already uses relative paths)
