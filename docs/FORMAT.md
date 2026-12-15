# IdeaStorage file format, version 1

An IdeaStorage file is UTF-8 JSON with the extension `.idea.json`.
The authoritative definition is `src/model/schema.ts`; `schema/idea-file.schema.json`
is generated from it for editors and other tools.

## Structure

```
IdeaFile                      envelope, kind "idea" or "collection"
├─ format: "ideastorage"
├─ formatVersion: 1
├─ exportedAt, exportedBy
└─ idea | ideas[]
   Idea
   ├─ id (UUID), title, pitch, status, tags
   ├─ color?             accent color from a fixed palette (blue, teal, green, …)
   ├─ createdAt, updatedAt, revision
   ├─ origin?            template it was created from (informational)
   ├─ sections[]         self-describing: id, key, title, hint, content
   │  └─ content         text | list | cards | tags | table
   ├─ assumptions[]      text, status (untested, confirmed, refuted), sectionId?
   ├─ rating             ICE: impact, confidence, ease (1 to 10) or null
   └─ history[]          one entry per saved change
```

## Rules

1. **Self-contained.** Every section carries its title and type. A receiver does not
   need the sender's templates.
2. **Nothing derived is stored.** ICE score, progress and "section filled" are computed.
3. **Every change goes through `commit()`.** It increments `revision`, sets `updatedAt`
   and appends a history entry with a new UUID.
4. **Import compares history ids, not revision numbers.** Two people who both edit
   revision 4 both produce a revision 5. Only the history ids show that the copies
   diverged. Results: `new`, `identical`, `incoming-newer`, `local-newer`, `diverged`.
5. **Files are untrusted.** Objects are strict (unknown keys are rejected), sizes are
   limited, and all text is rendered as escaped text or sanitized Markdown, never as HTML.
6. **Versioning.** A file with a higher `formatVersion` than the app supports is
   rejected with a clear message. Breaking changes raise `formatVersion` and ship a
   migration from the previous version.

## Markdown export

Markdown is an export for reading and for GitHub, not a second source of truth.
Version 1 does not import Markdown.
