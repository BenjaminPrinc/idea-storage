# Contributing

Thanks for helping with IdeaStorage. Code, comments and commit messages are in English,
user-facing texts are in German.

## Setup

Needs [Deno](https://deno.com) 2.9 or newer.

```sh
deno install
deno task dev
```

Before you open a pull request, make sure all checks pass (the CI runs the same):

```sh
deno task format:check
deno task check
deno task build
deno task test:e2e
```

Browser tests live in `tests/e2e/` and run against the production build (port 4174).
Locally they use the installed Chrome; set `CI=1` to use Playwright's Chromium instead
(`deno run -A npm:@playwright/test/cli install chromium` once). New features should come with a test there.

## Commit messages

We use [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<optional scope>): <summary in imperative mood>

<optional body: what and why, wrapped at 72 characters>
```

- **Types:** `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`,
  `chore`
- **Scopes** (optional): `model`, `storage`, `overview`, `detail`, `import`, `export`,
  `pwa`, `server`, `e2e`
- Subject: imperative, lower case, no trailing period, at most 72 characters
- One logical change per commit; every commit should build

Examples:

```
feat(import): ask what to do with diverged copies
fix(detail): keep edits made while saving
docs: describe the file format limits
```

## Ground rules

- `src/model/` and `docs/FORMAT.md` define the file format. Extend them, don't break
  them. A breaking change needs a new `formatVersion` and a migration.
- Every saved change goes through `commit()` and is validated before it is written.
- Imported files are untrusted: never render file content as HTML.
